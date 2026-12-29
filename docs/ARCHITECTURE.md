# Agent Office - Architecture

## Data Flow Overview

Three telemetry sources feed a single in-memory `OfficeStore` inside `server/store.mjs`:
1. **Hook Stream (`~/.cache/agent-office/events.ndjson`):** Written synchronously by `~/.agents/plugins/agent-office-telemetry/scripts/emit_event.py` on Antigravity lifecycle events (and optionally by OpenCode workers with `source: "opencode"`). Tailed incrementally by byte offset in `server/events.mjs`.
2. **Transcript Scanner (`~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl`):** Strictly read-only incremental byte-offset reader in `server/transcripts.mjs`. Extracts model names, `input_tokens`, `cache_read_tokens`, `output_tokens`, `step_index`, user prompt titles, `update_focus` labels, and recent tool calls.
3. **Demo Simulator (`server/demo.mjs`):** Synthesizes 6 diverse studio agents moving between zones with realistic token ticks and occasional error-to-recovery sequences when `mode === "demo"`.

`server/index.mjs` serves `GET /api/health`, `GET /api/state`, `GET /api/events` (SSE), `POST /api/mode`, and static files from `dist/`.

## Core Data Shapes

```ts
type AgentActivity =
  | 'coding'
  | 'reading'
  | 'terminal'
  | 'searching'
  | 'thinking'
  | 'subagent'
  | 'error'
  | 'done'
  | 'coffee'
  | 'idle';

type AgentSource = 'antigravity' | 'subagent' | 'opencode' | 'demo';

interface TokenStats {
  input: number;
  cacheRead: number;
  output: number;
  total: number;
  cacheHitRate: number; // 0..100 integer percentage
}

interface TimelineItem {
  ts: string;
  event: string;
  activity: AgentActivity;
  tool?: string;
  label: string;
  isError?: boolean;
}

interface AgentState {
  id: string;
  name: string;
  source: AgentSource;
  model: string;
  cwd: string;
  focus: string;
  activity: AgentActivity;
  lastTool: string;
  lastTarget: string;
  lastError: string;
  stepCount: number;
  tokens: TokenStats;
  updatedAt: string;
  startedAt: string;
  timeline: TimelineItem[]; // capped at 18 recent items
  parentId?: string;
}

interface FeedItem {
  id: string;
  ts: string;
  agentId: string;
  agentName: string;
  source: AgentSource;
  activity: AgentActivity;
  label: string;
  isError?: boolean;
}

interface OfficeSnapshot {
  mode: 'live' | 'demo';
  generatedAt: string;
  totals: {
    agents: number;
    active: number;
    errors: number;
    tokens: TokenStats;
  };
  agents: AgentState[];
  feed: FeedItem[]; // capped at 60 items
}
```

## Spatial Map (`30x17` Tiles, `480x270` Virtual Canvas)
- **Top Wall (rows 0-2):** Studio plaster wall, 2 wide time-of-day windows, hanging wall clock, whiteboard, and decorative frames.
- **Engineering Bay (cols 1-17, rows 3-9):** 6 workstations (2 rows x 3 columns) with dual monitors, desk lamps, keyboards, chairs, and potted plants.
- **Research & Server Alcove (cols 19-28, rows 3-9):** Tall wooden bookshelves (colored spines) and dual blinking server racks with reading/inspection standpoints.
- **Coffee & Break Lounge (cols 1-14, rows 11-15):** Woven rug, espresso bar counter with animated steam, 2-seat sofa, floor lamp, and monstera plant.
- **OpenCode Worker Bay (cols 19-28, rows 11-15):** Glass-partitioned external worker bay with amber floor trim and 2 dedicated worker desks reserved for `opencode` / subagent actors.

## Rendering Layer Order (`src/renderer.ts`)
1. Floor planks, zone trims, woven rug, top wall, windows (time-of-day sky + drifting clouds or twinkling stars + moon), clock, whiteboard, glass partition.
2. Back-wall static fixtures (bookshelves, server racks, espresso bar back).
3. Soft window light shafts on floor.
4. Y-sorted entities: desks/monitors (with activity-reactive screens), chairs, sofa, plants, floor lamp, and animated `16x24` pixel characters with floor shadows.
5. Ambient particle layer (espresso steam, dust motes, code sparks, completion stars).
6. Warm radial lamp pools and subtle vignette pass.
7. Crisp hover highlight, selection ring, status icons, and non-overlapping floating name/activity badges.

## Pathfinding & Failure Boundaries
- 4-directional BFS (`findPath`) over walkable `30x17` grid tiles guarantees agents route cleanly around furniture.
- Hook emitter wraps all work in `try/except`, redacts secret patterns (`ghp_`, `sk-`, `Bearer `, `apiKey`, `token=`), rotates `events.ndjson` at 5 MB, and always emits `{}` with exit code `0`.
- Transcript tailer ignores partial/corrupt JSONL lines and resets byte offsets on file truncation.
- Static file server normalizes paths and rejects traversal outside `dist/`.
