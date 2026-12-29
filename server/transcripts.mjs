import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  cleanQuotedArg,
  computeTokenStats,
  formatToolLabel,
  mapEventToActivity,
  redactText,
  shortAgentName,
  shortModelName,
} from './activity.mjs';

const DEFAULT_BRAIN_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TIMELINE = 18;

/**
 * Strictly read-only incremental scanner for Antigravity transcript.jsonl logs.
 * Never writes or creates files inside ~/.gemini/.
 */
export class TranscriptScanner {
  constructor(options = {}) {
    this.brainDir = options.brainDir || DEFAULT_BRAIN_DIR;
    this.maxConversations = options.maxConversations || 8;
    this.sessions = new Map();
    this.offsets = new Map();
  }

  scan() {
    const candidates = [];
    let entries = [];
    try {
      entries = fs.readdirSync(this.brainDir, { withFileTypes: true });
    } catch {
      return [];
    }

    const now = Date.now();
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const transcriptPath = path.join(
        this.brainDir,
        entry.name,
        '.system_generated',
        'logs',
        'transcript.jsonl',
      );
      try {
        const st = fs.statSync(transcriptPath);
        if (!st.isFile()) continue;
        candidates.push({
          id: entry.name,
          transcriptPath,
          mtimeMs: st.mtimeMs,
          size: st.size,
        });
      } catch {
        // Missing or unreadable transcript — skip quietly
      }
    }

    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
    const recent = candidates.filter((c) => now - c.mtimeMs <= DAY_MS);
    const selected = (recent.length > 0 ? recent : candidates).slice(0, this.maxConversations);

    const activeIds = new Set(selected.map((c) => c.id));
    for (const id of Array.from(this.sessions.keys())) {
      if (!activeIds.has(id)) {
        this.sessions.delete(id);
        this.offsets.delete(id);
      }
    }

    for (const item of selected) {
      this._readIncremental(item);
    }

    return Array.from(this.sessions.values()).sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );
  }

  _ensureSession(id, mtimeMs) {
    let s = this.sessions.get(id);
    if (!s) {
      const iso = new Date(mtimeMs).toISOString();
      s = {
        id,
        name: shortAgentName(id, '', 'antigravity'),
        source: 'antigravity',
        model: 'unknown',
        cwd: '',
        focus: '',
        activity: 'idle',
        lastTool: '',
        lastTarget: '',
        lastError: '',
        stepCount: 0,
        tokens: computeTokenStats(0, 0, 0),
        _input: 0,
        _cacheRead: 0,
        _output: 0,
        updatedAt: iso,
        startedAt: iso,
        timeline: [],
        parentId: undefined,
        mtimeMs,
      };
      this.sessions.set(id, s);
    }
    return s;
  }

  _readIncremental({ id, transcriptPath, mtimeMs, size }) {
    const prevOffset = this.offsets.get(id) ?? 0;
    let offset = prevOffset;

    // Handle file truncation/rotation
    if (size < offset) {
      offset = 0;
      this.sessions.delete(id);
    }

    const s = this._ensureSession(id, mtimeMs);
    s.mtimeMs = mtimeMs;

    if (size === offset) return;

    const toRead = size - offset;
    const maxChunk = 4 * 1024 * 1024;
    const startPos = toRead > maxChunk ? size - maxChunk : offset;

    let fd;
    let chunk = '';
    try {
      fd = fs.openSync(transcriptPath, 'r');
      const len = size - startPos;
      const buf = Buffer.allocUnsafe(len);
      const bytesRead = fs.readSync(fd, buf, 0, len, startPos);
      chunk = buf.subarray(0, bytesRead).toString('utf8');
      this.offsets.set(id, startPos + bytesRead);
    } catch {
      return;
    } finally {
      if (fd !== undefined) {
        try {
          fs.closeSync(fd);
        } catch {
          // ignore
        }
      }
    }

    const lines = chunk.split('\n');
    // If we jumped into the middle of the file, drop the first partial line
    const startIdx = startPos > offset ? 1 : 0;
    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i]?.trim();
      if (!line) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        // Partial or malformed trailing line — skip cleanly
        continue;
      }
      this._applyRecord(s, obj);
    }

    s.tokens = computeTokenStats(s._input, s._cacheRead, s._output);
  }

  _applyRecord(s, obj) {
    if (!obj || typeof obj !== 'object') return;
    const ts = typeof obj.created_at === 'string' ? obj.created_at : new Date(s.mtimeMs).toISOString();
    if (!s.startedAt || Date.parse(ts) < Date.parse(s.startedAt)) {
      s.startedAt = ts;
    }
    if (Date.parse(ts) >= Date.parse(s.updatedAt)) {
      s.updatedAt = ts;
    }
    if (typeof obj.step_index === 'number' && obj.step_index + 1 > s.stepCount) {
      s.stepCount = obj.step_index + 1;
    }

    const type = obj.type;
    if (type === 'USER_INPUT' && typeof obj.content === 'string') {
      const rawContent = obj.content
        .replace(/<\/?USER_REQUEST>/g, '')
        .replace(/<ADDITIONAL_METADATA>[\s\S]*$/m, '')
        .trim()
        .replace(/^\/(?:goal|plan|boost|compact|teamwork|schedule|browser|grill-me|learn)\s+/i, '')
        .trim();
      const roleMatch = rawContent.match(/^Role:\s*([^\n,|]+)/i);
      if (roleMatch && roleMatch[1]) {
        const roleName = redactText(roleMatch[1].trim(), 20);
        s.source = 'subagent';
        if (roleName && s.name.startsWith('AG-')) {
          s.name = roleName;
        }
        if (!s.focus) {
          s.focus = redactText(rawContent.replace(/^Role:\s*[^\n]+/i, '').trim() || roleName, 56);
        }
        return;
      }
      const cleaned = redactText(rawContent, 56);
      if (cleaned && s.name.startsWith('AG-')) {
        s.name = shortAgentName(s.id, cleaned.slice(0, 20), 'antigravity');
      }
      if (cleaned && !s.focus) {
        s.focus = cleaned;
      }
      return;
    }

    if (type === 'PLANNER_RESPONSE') {
      if (obj.model) {
        s.model = shortModelName(obj.model);
      }
      if (typeof obj.input_tokens === 'number') s._input += obj.input_tokens;
      if (typeof obj.cache_read_tokens === 'number') s._cacheRead += obj.cache_read_tokens;
      if (typeof obj.output_tokens === 'number') s._output += obj.output_tokens;

      const calls = Array.isArray(obj.tool_calls) ? obj.tool_calls : [];
      if (calls.length === 0) {
        s.activity = 'done';
        return;
      }

      for (const tc of calls) {
        if (!tc || typeof tc !== 'object') continue;
        const toolName = String(tc.name || '');
        const args = tc.args && typeof tc.args === 'object' ? tc.args : {};
        let target = '';
        if (toolName === 'update_focus') {
          const focusText = cleanQuotedArg(args.focus);
          if (focusText) {
            s.focus = focusText;
            target = focusText;
          }
        } else if (toolName === 'read_file' || toolName === 'write_file' || toolName === 'edit_file') {
          const rawPath = cleanQuotedArg(args.Path || args.path);
          if (rawPath) {
            const parts = rawPath.split('/');
            target = parts.slice(-2).join('/');
          }
        } else if (toolName === 'run_command') {
          target = cleanQuotedArg(args.toolSummary || args.CommandLine);
        } else if (toolName === 'search_web') {
          target = cleanQuotedArg(args.query);
        } else if (toolName === 'invoke_subagent') {
          target = cleanQuotedArg(args.Role || args.TypeName);
        }

        const act = mapEventToActivity({ event: 'PreToolUse', tool: toolName });
        s.activity = act;
        s.lastTool = toolName;
        s.lastTarget = target;
        s.timeline.unshift({
          ts,
          event: 'tool',
          activity: act,
          tool: toolName,
          label: formatToolLabel(toolName, target, 'PreToolUse', ''),
          isError: false,
        });
        if (s.timeline.length > MAX_TIMELINE) {
          s.timeline.length = MAX_TIMELINE;
        }
      }
    }
  }
}
