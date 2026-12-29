import { ACTIVITY_LABELS } from './palette';
import type { AgentState, OfficeSnapshot } from './types';

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function shortCwd(cwd: string): string {
  if (!cwd) return '-';
  const parts = cwd.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts.length >= 2 ? parts.slice(-2).join('/') : parts.join('/');
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class OfficeHud {
  private connDot = document.getElementById('conn-dot')!;
  private modePill = document.getElementById('mode-pill')!;
  private kpiActive = document.getElementById('kpi-active')!;
  private kpiTokens = document.getElementById('kpi-tokens')!;
  private kpiCache = document.getElementById('kpi-cache')!;
  private kpiErrorWrap = document.getElementById('kpi-error-wrap')!;
  private kpiErrors = document.getElementById('kpi-errors')!;
  private btnMode = document.getElementById('btn-mode') as HTMLButtonElement;
  private rosterCount = document.getElementById('roster-count')!;
  private rosterEl = document.getElementById('roster')!;
  private inspectorEl = document.getElementById('inspector')!;
  private btnClearSel = document.getElementById('btn-clear-sel') as HTMLButtonElement;
  private feedCount = document.getElementById('feed-count')!;
  private feedEl = document.getElementById('feed')!;

  constructor(private onSelectAgent: (id: string | null) => void) {
    this.btnClearSel.addEventListener('click', () => this.onSelectAgent(null));
  }

  setConnection(state: 'live' | 'demo' | 'offline') {
    this.connDot.className = `brand-dot ${state}`;
  }

  render(snap: OfficeSnapshot, selectedId: string | null) {
    const isDemo = snap.mode === 'demo';
    this.modePill.textContent = isDemo ? 'DEMO' : 'LIVE';
    this.modePill.className = isDemo ? 'brand-sub demo' : 'brand-sub';
    this.btnMode.textContent = isDemo ? 'Live' : 'Demo';
    this.btnMode.setAttribute('aria-pressed', String(isDemo));
    this.connDot.className = `brand-dot ${isDemo ? 'demo' : 'live'}`;

    this.kpiActive.textContent = `${snap.totals.active}/${snap.totals.agents}`;
    this.kpiTokens.textContent = fmtTokens(snap.totals.tokens.total);
    this.kpiCache.textContent = `${snap.totals.tokens.cacheHitRate}%`;
    this.kpiErrorWrap.hidden = snap.totals.errors === 0;
    this.kpiErrors.textContent = String(snap.totals.errors);

    // Roster
    this.rosterCount.textContent = String(snap.agents.length);
    this.rosterEl.replaceChildren();
    for (const agent of snap.agents) {
      const li = document.createElement('li');
      const btn = el('button', `roster-btn${agent.id === selectedId ? ' selected' : ''}`);
      btn.type = 'button';
      btn.addEventListener('click', () => this.onSelectAgent(agent.id));

      const dot = el('span', `act-dot ${agent.activity}`);
      const main = el('div', 'roster-main');
      main.appendChild(el('div', 'roster-name', agent.name));
      const subText = `${ACTIVITY_LABELS[agent.activity]} - ${agent.model}`;
      main.appendChild(el('div', 'roster-sub', subText));
      const tok = el('span', 'roster-tok', fmtTokens(agent.tokens.total));

      btn.append(dot, main, tok);
      li.appendChild(btn);
      this.rosterEl.appendChild(li);
    }

    // Inspector
    const selected = snap.agents.find((a) => a.id === selectedId) ?? null;
    this.btnClearSel.hidden = !selected;
    this._renderInspector(selected);

    // Feed
    this.feedCount.textContent = String(snap.feed.length);
    this.feedEl.replaceChildren();
    for (const item of snap.feed.slice(0, 24)) {
      const li = el('li', `feed-item${item.isError ? ' is-error' : ''}`);
      li.addEventListener('click', () => this.onSelectAgent(item.agentId));
      li.appendChild(el('span', `act-dot ${item.activity}`));
      li.appendChild(el('span', 'tl-time', fmtTime(item.ts)));
      const text = el('span', 'feed-text');
      text.appendChild(el('b', undefined, `${item.agentName}: `));
      text.appendChild(document.createTextNode(item.label));
      li.appendChild(text);
      this.feedEl.appendChild(li);
    }
  }

  private _renderInspector(agent: AgentState | null) {
    this.inspectorEl.replaceChildren();
    if (!agent) {
      this.inspectorEl.appendChild(
        el(
          'div',
          'empty-state',
          'Select any agent desk, character, or roster item to inspect model, token usage, cache hit rate, and tool timeline.',
        ),
      );
      return;
    }

    const head = el('div', 'ins-header');
    const titleWrap = document.createElement('div');
    titleWrap.appendChild(el('h3', 'ins-title', agent.name));
    const pills = el('div', 'ins-pills');
    pills.appendChild(el('span', `pill act-${agent.activity}`, ACTIVITY_LABELS[agent.activity]));
    pills.appendChild(el('span', 'pill', agent.source));
    pills.appendChild(el('span', 'pill', agent.model));
    titleWrap.appendChild(pills);
    head.appendChild(titleWrap);
    this.inspectorEl.appendChild(head);

    const kv = el('div', 'ins-kv');
    const rows: Array<[string, string, boolean?]> = [
      ['Focus', agent.focus || 'No active focus label', true],
      ['Repo', shortCwd(agent.cwd)],
      ['Tool', agent.lastTool ? `${agent.lastTool}${agent.lastTarget ? ': ' + agent.lastTarget : ''}` : '-'],
      ['Steps', String(agent.stepCount)],
    ];
    if (agent.lastError) {
      rows.push(['Error', agent.lastError]);
    }
    for (const [k, v, wrap] of rows) {
      kv.appendChild(el('span', 'ins-k', k));
      kv.appendChild(el('span', wrap ? 'ins-v ins-focus' : 'ins-v', v));
    }
    this.inspectorEl.appendChild(kv);

    // Token stacked bar
    const tokBox = el('div', 'tok-box');
    const tokHead = el('div', 'section-head');
    tokHead.style.marginBottom = '0';
    tokHead.appendChild(el('span', 'ins-k', 'Tokens'));
    tokHead.appendChild(
      el('span', 'section-meta', `${fmtTokens(agent.tokens.total)} (${agent.tokens.cacheHitRate}% cache)`),
    );
    tokBox.appendChild(tokHead);

    const bar = el('div', 'tok-bar');
    const total = Math.max(1, agent.tokens.total);
    const cacheSeg = el('div', 'tok-seg-cache');
    cacheSeg.style.width = `${(agent.tokens.cacheRead / total) * 100}%`;
    const inputSeg = el('div', 'tok-seg-input');
    inputSeg.style.width = `${(agent.tokens.input / total) * 100}%`;
    const outputSeg = el('div', 'tok-seg-output');
    outputSeg.style.width = `${(agent.tokens.output / total) * 100}%`;
    bar.append(cacheSeg, inputSeg, outputSeg);
    tokBox.appendChild(bar);

    const legend = el('div', 'tok-legend');
    const mk = (lbl: string, val: string) => {
      const s = document.createElement('span');
      s.appendChild(document.createTextNode(lbl));
      s.appendChild(el('b', undefined, val));
      return s;
    };
    legend.append(
      mk('Cache', fmtTokens(agent.tokens.cacheRead)),
      mk('Input', fmtTokens(agent.tokens.input)),
      mk('Output', fmtTokens(agent.tokens.output)),
    );
    tokBox.appendChild(legend);
    this.inspectorEl.appendChild(tokBox);

    // Recent tool timeline
    if (agent.timeline.length > 0) {
      const tl = el('ul', 'timeline');
      for (const item of agent.timeline.slice(0, 8)) {
        const li = el('li', item.isError ? 'is-error' : undefined);
        li.appendChild(el('span', 'tl-time', fmtTime(item.ts)));
        li.appendChild(el('span', 'tl-label', item.label));
        tl.appendChild(li);
      }
      this.inspectorEl.appendChild(tl);
    }
  }
}
