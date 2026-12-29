# Agent Office

Standalone 16-bit pixel-art virtual studio that visualizes live AI coding agent activity (Antigravity IDE sessions, subagents, and optional OpenCode workers) with **zero runtime dependencies** and **zero LLM token overhead**.

## Architecture

```mermaid
flowchart LR
    Hooks["Lifecycle Hooks (agent-office-telemetry)"] --> NDJSON["events.ndjson (secret-redacted, 5MB cap)"]
    Logs["Antigravity transcript.jsonl (read-only)"] --> Collector["Node.js Collector (node:http + node:fs)"]
    NDJSON --> Collector
    Collector -->|"SSE Stream"| Canvas["Pixel Studio Canvas (480x270, Vanilla TS)"]
```

## Highlights

- **Zero Token / Context Tax**: Operates out-of-band via read-only log tailing and lightweight local lifecycle hooks (zero MCP servers, zero extra LLM calls).
- **16-Bit Pixel Studio**: `480x270` virtual canvas (`30x17` tiles) with BFS pathfinding, activity-reactive monitors (`coding`, `reading`, `terminal`, `searching`, `thinking`, `subagent`, `error`, `done`, `coffee`, `idle`), and Demo Studio mode.
- **Token & Cache Telemetry**: Live tracking of `input_tokens`, `cache_read_tokens`, `output_tokens`, `cacheHitRate`, active model, and step timeline.
- **Privacy by Design**: Secret redaction inside the hook emitter and zero writes inside `~/.gemini/`.

## Verification & Usage

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

Run locally:

```bash
pnpm start
```

Open `http://127.0.0.1:4318`. Switch between Live telemetry and the 6-agent Demo Studio directly in the UI.
