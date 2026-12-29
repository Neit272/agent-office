import {
  computeTokenStats,
  formatToolLabel,
  isActiveActivity,
  mapEventToActivity,
  redactText,
  shortAgentName,
  shortModelName,
} from './activity.mjs';
import { DemoSimulator } from './demo.mjs';
import { EventTailer } from './events.mjs';
import { TranscriptScanner } from './transcripts.mjs';

const MAX_FEED = 60;
const MAX_TIMELINE = 18;
const DONE_TO_COFFEE_MS = 45 * 1000;
const COFFEE_TO_IDLE_MS = 3 * 60 * 1000;
const ACTIVE_STALE_MS = 2 * 60 * 1000;

export class OfficeStore {
  constructor(options = {}) {
    this.mode = options.initialMode === 'demo' ? 'demo' : 'live';
    this.transcriptScanner = new TranscriptScanner({
      brainDir: options.brainDir,
      maxConversations: options.maxConversations || 8,
    });
    this.eventTailer = new EventTailer({
      eventsFile: options.eventsFile,
      pollMs: options.pollMs ?? 500,
      onEvent: (ev) => this.ingestEvent(ev),
    });
    this.demo = new DemoSimulator();
    this.liveHookAgents = new Map();
    this.transcriptAgents = new Map();
    this.feed = [];
    this.nextFeedId = 1;
    this.listeners = new Set();
    this.notifyTimer = null;
    this.scanTimer = null;
    this.demoTimer = null;
    this.lastEmitMs = 0;
  }

  start() {
    this._refreshTranscripts();
    this.eventTailer.start({ readExisting: true });

    this.scanTimer = setInterval(() => {
      if (this.mode === 'live') {
        this._refreshTranscripts();
        this._scheduleEmit();
      }
    }, 2000);
    if (typeof this.scanTimer.unref === 'function') this.scanTimer.unref();

    this.demoTimer = setInterval(() => {
      if (this.mode === 'demo') {
        this.demo.advance();
        this._scheduleEmit();
      }
    }, 2600);
    if (typeof this.demoTimer.unref === 'function') this.demoTimer.unref();
  }

  stop() {
    this.eventTailer.stop();
    if (this.scanTimer) clearInterval(this.scanTimer);
    if (this.demoTimer) clearInterval(this.demoTimer);
    if (this.notifyTimer) clearTimeout(this.notifyTimer);
    this.scanTimer = null;
    this.demoTimer = null;
    this.notifyTimer = null;
  }

  setMode(mode) {
    const next = mode === 'demo' ? 'demo' : 'live';
    if (this.mode === next) return this.getSnapshot();
    this.mode = next;
    if (next === 'live') {
      this._refreshTranscripts();
    }
    this._emitNow();
    return this.getSnapshot();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _refreshTranscripts() {
    const list = this.transcriptScanner.scan();
    this.transcriptAgents.clear();
    for (const s of list) {
      this.transcriptAgents.set(s.id, {
        id: s.id,
        name: s.name,
        source: s.source,
        model: s.model,
        cwd: s.cwd,
        focus: s.focus,
        activity: s.activity,
        lastTool: s.lastTool,
        lastTarget: s.lastTarget,
        lastError: s.lastError,
        stepCount: s.stepCount,
        tokens: s.tokens,
        updatedAt: s.updatedAt,
        startedAt: s.startedAt,
        timeline: [...s.timeline],
        parentId: s.parentId,
      });
    }
  }

  ingestEvent(ev) {
    if (!ev || typeof ev !== 'object') return;
    const convId = String(ev.conversationId || ev.agentId || 'unknown');
    const source = ev.source === 'opencode' || ev.source === 'subagent' ? ev.source : 'antigravity';
    const eventName = String(ev.event || '');
    const tool = String(ev.tool || '');
    const target = redactText(ev.target || '', 72);
    const error = redactText(ev.error || '', 80);
    const terminationReason = String(ev.terminationReason || '');
    const ts = typeof ev.ts === 'string' && ev.ts ? ev.ts : new Date().toISOString();
    const activity = mapEventToActivity({ event: eventName, tool, error, terminationReason });

    let existing = this.liveHookAgents.get(convId);
    if (!existing) {
      existing = {
        id: convId,
        name: shortAgentName(convId, ev.name || '', source),
        source,
        model: shortModelName(ev.model || ''),
        cwd: redactText(ev.cwd || '', 80),
        focus: '',
        activity: 'idle',
        lastTool: '',
        lastTarget: '',
        lastError: '',
        stepCount: 0,
        tokens: computeTokenStats(0, 0, 0),
        updatedAt: ts,
        startedAt: ts,
        timeline: [],
        parentId: ev.parentId ? String(ev.parentId) : undefined,
      };
      this.liveHookAgents.set(convId, existing);
    }

    if (ev.model && ev.model !== 'auto') existing.model = shortModelName(ev.model);
    if (ev.cwd) existing.cwd = redactText(ev.cwd, 80);
    if (tool === 'update_focus' && target) existing.focus = target;
    if (typeof ev.stepIdx === 'number' && ev.stepIdx + 1 > existing.stepCount) {
      existing.stepCount = ev.stepIdx + 1;
    }

    existing.activity = activity;
    if (tool) existing.lastTool = tool;
    if (target) existing.lastTarget = target;
    existing.lastError = error || (activity === 'error' ? terminationReason || 'error' : '');
    existing.updatedAt = ts;

    // Only record meaningful transitions in feed/timeline (avoid noisy duplicate PostToolUse ok lines)
    const shouldLog =
      eventName === 'PreToolUse' ||
      eventName === 'Stop' ||
      eventName === 'SessionStart' ||
      Boolean(error);
    if (shouldLog) {
      const label = formatToolLabel(tool, target, eventName, error);
      const item = {
        ts,
        event: eventName,
        activity,
        tool,
        label,
        isError: Boolean(error || activity === 'error'),
      };
      existing.timeline.unshift(item);
      if (existing.timeline.length > MAX_TIMELINE) {
        existing.timeline.length = MAX_TIMELINE;
      }

      this.feed.unshift({
        id: `live-${this.nextFeedId++}`,
        ts,
        agentId: convId,
        agentName: existing.name,
        source,
        activity,
        label,
        isError: item.isError,
      });
      if (this.feed.length > MAX_FEED) {
        this.feed.length = MAX_FEED;
      }
    }

    if (this.mode === 'live') {
      this._scheduleEmit();
    }
  }

  _applyLifecycle(agent, nowMs) {
    const updatedMs = Date.parse(agent.updatedAt) || nowMs;
    const ageMs = Math.max(0, nowMs - updatedMs);
    let activity = agent.activity;
    if (activity === 'done') {
      if (ageMs > COFFEE_TO_IDLE_MS) activity = 'idle';
      else if (ageMs > DONE_TO_COFFEE_MS) activity = 'coffee';
    } else if (isActiveActivity(activity) && ageMs > ACTIVE_STALE_MS) {
      activity = 'coffee';
      if (ageMs > COFFEE_TO_IDLE_MS) activity = 'idle';
    }
    return { ...agent, activity };
  }

  getSnapshot() {
    if (this.mode === 'demo') {
      return this.demo.snapshot();
    }

    const nowMs = Date.now();
    const merged = new Map();

    for (const [id, t] of this.transcriptAgents.entries()) {
      merged.set(id, { ...t, timeline: [...t.timeline] });
    }

    for (const [id, h] of this.liveHookAgents.entries()) {
      const existing = merged.get(id);
      if (!existing) {
        merged.set(id, { ...h, timeline: [...h.timeline] });
        continue;
      }
      const hookNewer = (Date.parse(h.updatedAt) || 0) >= (Date.parse(existing.updatedAt) || 0);
      merged.set(id, {
        ...existing,
        name: existing.name.startsWith('AG-') && !h.name.startsWith('AG-') ? h.name : existing.name,
        source: h.source !== 'antigravity' ? h.source : existing.source,
        model: h.model && h.model !== 'unknown' && h.model !== 'auto' ? h.model : existing.model,
        cwd: h.cwd || existing.cwd,
        focus: hookNewer && h.focus ? h.focus : existing.focus || h.focus,
        activity: hookNewer ? h.activity : existing.activity,
        lastTool: hookNewer && h.lastTool ? h.lastTool : existing.lastTool,
        lastTarget: hookNewer && h.lastTarget ? h.lastTarget : existing.lastTarget,
        lastError: hookNewer ? h.lastError : existing.lastError,
        stepCount: Math.max(existing.stepCount, h.stepCount),
        updatedAt: hookNewer ? h.updatedAt : existing.updatedAt,
        timeline: h.timeline.length > 0 ? [...h.timeline].slice(0, MAX_TIMELINE) : existing.timeline,
        parentId: h.parentId || existing.parentId,
      });
    }

    const agents = Array.from(merged.values())
      .map((a) => this._applyLifecycle(a, nowMs))
      .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
      .slice(0, 8);

    const totalIn = agents.reduce((s, a) => s + a.tokens.input, 0);
    const totalCache = agents.reduce((s, a) => s + a.tokens.cacheRead, 0);
    const totalOut = agents.reduce((s, a) => s + a.tokens.output, 0);
    const active = agents.filter((a) => isActiveActivity(a.activity)).length;
    const errors = agents.filter((a) => a.activity === 'error').length;

    // Seed feed from transcript timelines if live hook feed is empty, and always sync agent names
    const nameMap = new Map(agents.map((a) => [a.id, a.name]));
    let feed = this.feed.map((item) => ({
      ...item,
      agentName: nameMap.get(item.agentId) || item.agentName,
    }));
    if (feed.length === 0) {
      const synthesized = [];
      for (const a of agents.slice(0, 4)) {
        for (const item of a.timeline.slice(0, 5)) {
          synthesized.push({
            id: `tx-${a.id.slice(0, 6)}-${item.ts}-${item.label.slice(0, 12)}`,
            ts: item.ts,
            agentId: a.id,
            agentName: a.name,
            source: a.source,
            activity: item.activity,
            label: item.label,
            isError: Boolean(item.isError),
          });
        }
      }
      synthesized.sort((x, y) => (Date.parse(y.ts) || 0) - (Date.parse(x.ts) || 0));
      feed = synthesized.slice(0, MAX_FEED);
    }

    return {
      mode: 'live',
      generatedAt: new Date(nowMs).toISOString(),
      totals: {
        agents: agents.length,
        active,
        errors,
        tokens: computeTokenStats(totalIn, totalCache, totalOut),
      },
      agents,
      feed,
    };
  }

  _scheduleEmit() {
    if (this.listeners.size === 0) return;
    const now = Date.now();
    const minInterval = 200; // <= 5 broadcasts / sec
    const wait = Math.max(0, minInterval - (now - this.lastEmitMs));
    if (this.notifyTimer) return;
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null;
      this._emitNow();
    }, wait);
    if (typeof this.notifyTimer.unref === 'function') this.notifyTimer.unref();
  }

  _emitNow() {
    this.lastEmitMs = Date.now();
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // ignore closed clients
      }
    }
  }
}
