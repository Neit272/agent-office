# PRODUCT.md - Agent Office

## Vision
Agent Office is a standalone local 16-bit pixel-art virtual studio that visualizes live AI coding agent activity for Antigravity IDE (plus optional OpenCode worker feeds) without spending any LLM tokens.

## Aesthetic Direction
- Cozy late-night 16-bit pixel studio on a `480x270` virtual canvas (`30x17` tiles at `16x16` px), integer-scaled with crisp nearest-neighbor rendering.
- Warm walnut-charcoal studio surfaces, amber desk lamp pools, time-of-day windows, wood plank flooring, woven lounge rug, and activity-reactive CRT monitors.
- High-contrast dark UI chrome (OKLCH tokens, WCAG AA >= 4.5:1) framing the studio canvas without visual clutter.

## Core Features
- **Live Agent Visualization:** Each active Antigravity session, subagent, or OpenCode worker appears as an animated pixel character walking via BFS pathfinding between its assigned workstation, research bookshelf, server alcove, espresso lounge, and external worker bay.
- **Activity-Reactive Animations:** Monitor screens, poses, and status badges update immediately from lifecycle hooks (`coding`, `reading`, `terminal`, `searching`, `thinking`, `subagent`, `error`, `done`, `coffee`, `idle`).
- **Real Token & Cache Telemetry:** Read-only incremental parsing of Antigravity `transcript.jsonl` files displays `input_tokens`, `cache_read_tokens`, `output_tokens`, `cacheHitRate`, model name, step count, and recent tool timeline per agent.
- **Demo Studio Mode:** One-click switch to a lively 6-agent simulated office so visual motion and layout can be previewed even when no live agents are running.
- **Optional Retro Audio:** Muted by default; user-toggleable procedural Web Audio cues for completion chimes and error blips.

## Non-Goals
- No cloud backend, database server, authentication, or external telemetry uploads.
- Zero writes inside `~/.gemini/` (transcript logs are strictly read-only).
- Zero LLM API calls, zero MCP servers, and zero skill-prompt context overhead.

## Tech Stack Rationale
- **Backend:** Pure Node.js `node:http` + `node:fs` (zero runtime dependencies, ES modules).
- **Hook Emitter:** Stdlib Python 3 script inside `~/.agents/plugins/agent-office-telemetry/` (`< 25ms`, fail-open, secret redaction).
- **Frontend:** Vanilla TypeScript strict + Canvas 2D + native CSS + SSE (`EventSource`), bundled by Vite with Vitest for unit/integration tests.
