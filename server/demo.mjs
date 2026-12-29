import { computeTokenStats } from './activity.mjs';

const DEMO_SCRIPTS = [
  {
    id: 'demo-coord',
    name: 'Coordinator',
    source: 'demo',
    model: 'gemini-neon',
    cwd: '/home/tieens/Github/agent-office',
    steps: [
      { activity: 'thinking', tool: 'update_focus', target: 'Coordinating virtual studio sprint', focus: 'Coordinating virtual studio sprint', dIn: 620, dCache: 8400, dOut: 210 },
      { activity: 'subagent', tool: 'invoke_subagent', target: 'Browser Visual Verifier', focus: 'Delegating visual verification', dIn: 480, dCache: 9100, dOut: 340 },
      { activity: 'reading', tool: 'read_file', target: 'docs/ARCHITECTURE.md', focus: 'Checking architecture invariants', dIn: 910, dCache: 9800, dOut: 190 },
      { activity: 'coding', tool: 'edit_file', target: 'src/simulation.ts', focus: 'Tuning BFS idle routing', dIn: 540, dCache: 10200, dOut: 490 },
      { activity: 'done', tool: 'Stop', target: 'Milestone verified', focus: 'Waiting for next prompt', dIn: 0, dCache: 0, dOut: 0 },
      { activity: 'coffee', tool: '', target: 'Espresso break', focus: 'Recharging in lounge', dIn: 0, dCache: 0, dOut: 0 },
    ],
  },
  {
    id: 'demo-ui',
    name: 'Pixel Crafter',
    source: 'subagent',
    parentId: 'demo-coord',
    model: 'gemini-neon',
    cwd: '/home/tieens/Github/agent-office',
    steps: [
      { activity: 'coding', tool: 'write_file', target: 'src/sprites.ts', focus: 'Drawing CRT monitor animations', dIn: 800, dCache: 6100, dOut: 920 },
      { activity: 'coding', tool: 'edit_file', target: 'src/styles.css', focus: 'Polishing OKLCH studio chrome', dIn: 520, dCache: 6800, dOut: 410 },
      { activity: 'reading', tool: 'read_file', target: 'src/palette.ts', focus: 'Auditing lamp amber contrast', dIn: 310, dCache: 7000, dOut: 120 },
      { activity: 'done', tool: 'Stop', target: 'Sprites shipped', focus: 'Ready for review', dIn: 0, dCache: 0, dOut: 0 },
    ],
  },
  {
    id: 'demo-test',
    name: 'Test Runner',
    source: 'antigravity',
    model: 'gemini-flash',
    cwd: '/home/tieens/Github/bat-hoang-luc',
    steps: [
      { activity: 'terminal', tool: 'run_command', target: 'pnpm test', focus: 'Running Vitest suite', dIn: 450, dCache: 4900, dOut: 180 },
      { activity: 'error', tool: 'run_command', target: 'Exit 1: timeout edge case', focus: 'Investigating flaky boundary test', dIn: 760, dCache: 5100, dOut: 290, isError: true },
      { activity: 'coding', tool: 'edit_file', target: 'tests/store.test.ts', focus: 'Fixing deterministic clock mock', dIn: 530, dCache: 5800, dOut: 460 },
      { activity: 'terminal', tool: 'run_command', target: 'pnpm test (all green)', focus: 'Verifying green test run', dIn: 390, dCache: 6300, dOut: 150 },
      { activity: 'coffee', tool: '', target: 'Pour-over coffee', focus: 'Taking a short break', dIn: 0, dCache: 0, dOut: 0 },
    ],
  },
  {
    id: 'demo-res',
    name: 'Researcher',
    source: 'subagent',
    parentId: 'demo-coord',
    model: 'gemini-flash',
    cwd: '/home/tieens/Github/NSO',
    steps: [
      { activity: 'searching', tool: 'search_web', target: 'BFS grid pathfinding 2D', focus: 'Checking pathfinding heuristics', dIn: 680, dCache: 3200, dOut: 340 },
      { activity: 'reading', tool: 'read_file', target: 'model/Char.java#L8768', focus: 'Inspecting combat call chain', dIn: 1120, dCache: 3900, dOut: 240 },
      { activity: 'terminal', tool: 'run_command', target: 'codebase-memory-mcp trace_path', focus: 'Tracing Char.attackCharacter', dIn: 410, dCache: 5000, dOut: 260 },
      { activity: 'thinking', tool: 'update_focus', target: 'Drafting architecture brief', focus: 'Summarizing verified edges', dIn: 330, dCache: 5400, dOut: 420 },
    ],
  },
  {
    id: 'demo-dbg',
    name: 'Inspector',
    source: 'antigravity',
    model: 'gemini-neon',
    cwd: '/home/tieens/Github/personal-portfolio',
    steps: [
      { activity: 'reading', tool: 'read_file', target: 'README.md', focus: 'Checking live URL sync', dIn: 280, dCache: 2600, dOut: 110 },
      { activity: 'terminal', tool: 'run_command', target: 'rtk git status', focus: 'Auditing clean working tree', dIn: 220, dCache: 2900, dOut: 95 },
      { activity: 'coffee', tool: '', target: 'Waiting near sofa', focus: 'Idle between reviews', dIn: 0, dCache: 0, dOut: 0 },
      { activity: 'idle', tool: '', target: '', focus: 'Standing by', dIn: 0, dCache: 0, dOut: 0 },
    ],
  },
  {
    id: 'demo-opencode',
    name: 'DeepSeek Worker',
    source: 'opencode',
    model: 'deepseek-v4.1-flash',
    cwd: '/home/tieens/Github/agent-office',
    steps: [
      { activity: 'coding', tool: 'write_file', target: 'tests/transcripts.test.ts', focus: 'Generating fixture test cases', dIn: 1450, dCache: 11200, dOut: 1280 },
      { activity: 'terminal', tool: 'run_command', target: 'vitest run tests/', focus: 'Checking offloaded tests', dIn: 480, dCache: 12600, dOut: 210 },
      { activity: 'coding', tool: 'edit_file', target: 'server/demo.mjs', focus: 'Adding edge-case fixtures', dIn: 620, dCache: 13000, dOut: 690 },
      { activity: 'done', tool: 'Stop', target: 'Offload batch done', focus: 'Awaiting coordinator diff', dIn: 0, dCache: 0, dOut: 0 },
    ],
  },
];

export class DemoSimulator {
  constructor() {
    this.tickCount = 0;
    this.startedAt = new Date().toISOString();
    this.state = DEMO_SCRIPTS.map((def, idx) => {
      const step = def.steps[idx % def.steps.length];
      const baseIn = 1800 + idx * 950;
      const baseCache = 14000 + idx * 6200;
      const baseOut = 1100 + idx * 540;
      return {
        def,
        stepIdx: idx % def.steps.length,
        input: baseIn,
        cacheRead: baseCache,
        output: baseOut,
        stepsDone: 4 + idx * 2,
        lastError: '',
        timeline: [
          {
            ts: this.startedAt,
            event: 'tool',
            activity: step.activity,
            tool: step.tool,
            label: step.tool ? `${step.tool}: ${step.target}` : step.target || step.focus,
            isError: Boolean(step.isError),
          },
        ],
      };
    });
    this.feed = [];
    this.nextFeedId = 1;
    this._seedFeed();
  }

  _seedFeed() {
    const now = Date.now();
    this.state.forEach((entry, idx) => {
      const step = entry.def.steps[entry.stepIdx];
      this.feed.unshift({
        id: `demo-${this.nextFeedId++}`,
        ts: new Date(now - (this.state.length - idx) * 4000).toISOString(),
        agentId: entry.def.id,
        agentName: entry.def.name,
        source: entry.def.source,
        activity: step.activity,
        label: step.tool ? `${step.tool}: ${step.target}` : step.focus,
        isError: Boolean(step.isError),
      });
    });
  }

  advance() {
    this.tickCount++;
    const nowIso = new Date().toISOString();
    // Rotate 1-2 agents per tick for natural studio cadence
    for (let i = 0; i < this.state.length; i++) {
      if ((this.tickCount + i) % 3 !== 0) continue;
      const entry = this.state[i];
      entry.stepIdx = (entry.stepIdx + 1) % entry.def.steps.length;
      const step = entry.def.steps[entry.stepIdx];
      entry.input += step.dIn;
      entry.cacheRead += step.dCache;
      entry.output += step.dOut;
      entry.stepsDone += 1;
      entry.lastError = step.isError ? step.target : '';

      const label = step.tool ? `${step.tool}: ${step.target}` : step.focus;
      entry.timeline.unshift({
        ts: nowIso,
        event: step.isError ? 'error' : 'tool',
        activity: step.activity,
        tool: step.tool,
        label,
        isError: Boolean(step.isError),
      });
      if (entry.timeline.length > 18) entry.timeline.length = 18;

      this.feed.unshift({
        id: `demo-${this.nextFeedId++}`,
        ts: nowIso,
        agentId: entry.def.id,
        agentName: entry.def.name,
        source: entry.def.source,
        activity: step.activity,
        label,
        isError: Boolean(step.isError),
      });
      if (this.feed.length > 60) this.feed.length = 60;
    }
  }

  snapshot() {
    const nowIso = new Date().toISOString();
    const agents = this.state.map((entry) => {
      const step = entry.def.steps[entry.stepIdx];
      return {
        id: entry.def.id,
        name: entry.def.name,
        source: entry.def.source,
        model: entry.def.model,
        cwd: entry.def.cwd,
        focus: step.focus,
        activity: step.activity,
        lastTool: step.tool,
        lastTarget: step.target,
        lastError: entry.lastError,
        stepCount: entry.stepsDone,
        tokens: computeTokenStats(entry.input, entry.cacheRead, entry.output),
        updatedAt: nowIso,
        startedAt: this.startedAt,
        timeline: entry.timeline,
        parentId: entry.def.parentId,
      };
    });

    const totalIn = agents.reduce((s, a) => s + a.tokens.input, 0);
    const totalCache = agents.reduce((s, a) => s + a.tokens.cacheRead, 0);
    const totalOut = agents.reduce((s, a) => s + a.tokens.output, 0);
    const active = agents.filter(
      (a) => !['done', 'coffee', 'idle', 'error'].includes(a.activity),
    ).length;
    const errors = agents.filter((a) => a.activity === 'error').length;

    return {
      mode: 'demo',
      generatedAt: nowIso,
      totals: {
        agents: agents.length,
        active,
        errors,
        tokens: computeTokenStats(totalIn, totalCache, totalOut),
      },
      agents,
      feed: this.feed,
    };
  }
}
