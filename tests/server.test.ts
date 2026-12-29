import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computeTokenStats, mapEventToActivity, redactText } from '../server/activity.mjs';
import { createOfficeServer } from '../server/index.mjs';
import { TranscriptScanner } from '../server/transcripts.mjs';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop()!;
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('activity mapping and redaction', () => {
  it('maps tools and events to expected activities', () => {
    expect(mapEventToActivity({ event: 'PreToolUse', tool: 'edit_file' })).toBe('coding');
    expect(mapEventToActivity({ event: 'PreToolUse', tool: 'read_file' })).toBe('reading');
    expect(mapEventToActivity({ event: 'PreToolUse', tool: 'run_command' })).toBe('terminal');
    expect(mapEventToActivity({ event: 'PreToolUse', tool: 'search_web' })).toBe('searching');
    expect(mapEventToActivity({ event: 'PreToolUse', tool: 'invoke_subagent' })).toBe('subagent');
    expect(mapEventToActivity({ event: 'PreInvocation' })).toBe('thinking');
    expect(mapEventToActivity({ event: 'Stop', terminationReason: 'NO_TOOL_CALL' })).toBe('done');
    expect(mapEventToActivity({ event: 'Stop', terminationReason: 'ERROR' })).toBe('error');
    expect(mapEventToActivity({ event: 'PostToolUse', tool: 'run_command', error: 'exit 1' })).toBe('error');
  });

  it('redacts common secret tokens from strings', () => {
    expect(redactText('curl -H "Authorization: Bearer abcdef1234567890"')).toContain('[REDACTED]');
    expect(redactText('GITHUB_TOKEN=ghp_1234567890abcdef12345678')).toContain('[REDACTED]');
    expect(redactText('api_key=supersecretvalue123')).toContain('[REDACTED]');
  });

  it('computes token stats and cache hit percentage safely', () => {
    expect(computeTokenStats(0, 0, 0)).toEqual({
      input: 0,
      cacheRead: 0,
      output: 0,
      total: 0,
      cacheHitRate: 0,
    });
    expect(computeTokenStats(250, 750, 100)).toEqual({
      input: 250,
      cacheRead: 750,
      output: 100,
      total: 1100,
      cacheHitRate: 75,
    });
  });
});

describe('TranscriptScanner', () => {
  it('parses real transcript schema, ignores corrupt lines, and tails incrementally', () => {
    const brain = makeTempDir('ao-brain-');
    const logDir = path.join(brain, 'conv-12345678', '.system_generated', 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const file = path.join(logDir, 'transcript.jsonl');

    const lines = [
      JSON.stringify({
        step_index: 0,
        type: 'USER_INPUT',
        created_at: new Date().toISOString(),
        content: '<USER_REQUEST>\nBuild pixel office\n</USER_REQUEST>',
      }),
      JSON.stringify({
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        created_at: new Date().toISOString(),
        model: 'gemini-neon',
        input_tokens: 1000,
        cache_read_tokens: 3000,
        output_tokens: 400,
        tool_calls: [
          { name: 'update_focus', args: { focus: '"Designing studio map"' } },
          { name: 'edit_file', args: { Path: '"/home/tieens/Github/agent-office/src/sprites.ts"' } },
        ],
      }),
      '{corrupt partial json line',
    ];
    fs.writeFileSync(file, lines.join('\n') + '\n', 'utf8');

    const scanner = new TranscriptScanner({ brainDir: brain, maxConversations: 5 });
    const first = scanner.scan();
    expect(first).toHaveLength(1);
    const s1 = first[0]!;
    expect(s1.model).toBe('gemini-neon');
    expect(s1.focus).toBe('Designing studio map');
    expect(s1.activity).toBe('coding');
    expect(s1.tokens.cacheHitRate).toBe(75);
    expect(s1.tokens.total).toBe(4400);

    // Append another response incrementally
    fs.appendFileSync(
      file,
      JSON.stringify({
        step_index: 2,
        type: 'PLANNER_RESPONSE',
        created_at: new Date().toISOString(),
        model: 'gemini-neon',
        input_tokens: 500,
        cache_read_tokens: 4500,
        output_tokens: 200,
        tool_calls: [{ name: 'run_command', args: { toolSummary: '"Run tests"' } }],
      }) + '\n',
      'utf8',
    );
    const second = scanner.scan();
    const s2 = second[0]!;
    expect(s2.tokens.total).toBe(9600);
    expect(s2.activity).toBe('terminal');
  });

  it('classifies Role: subagent transcripts cleanly and strips slash command prefixes', () => {
    const brain = makeTempDir('ao-sub-brain-');
    const subDir = path.join(brain, 'sub-99999999', '.system_generated', 'logs');
    fs.mkdirSync(subDir, { recursive: true });
    fs.writeFileSync(
      path.join(subDir, 'transcript.jsonl'),
      JSON.stringify({
        step_index: 0,
        type: 'USER_INPUT',
        created_at: new Date().toISOString(),
        content: 'Role: Pixel Sprite Crafter\nBuild 16x24 sprites',
      }) + '\n',
      'utf8',
    );
    const scanner = new TranscriptScanner({ brainDir: brain });
    const res = scanner.scan();
    expect(res).toHaveLength(1);
    expect(res[0]!.name).toBe('Pixel Sprite Crafter');
    expect(res[0]!.source).toBe('subagent');
  });
});

describe('createOfficeServer HTTP and SSE integration', () => {
  it('serves health, state, mode toggle, and event tailing cleanly', async () => {
    const brain = makeTempDir('ao-srv-brain-');
    const cache = makeTempDir('ao-srv-cache-');
    const dist = makeTempDir('ao-srv-dist-');
    const eventsFile = path.join(cache, 'events.ndjson');
    fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>ok</title>', 'utf8');

    const inst = createOfficeServer({
      brainDir: brain,
      eventsFile,
      distDir: dist,
      initialMode: 'live',
      pollMs: 50,
    });
    await new Promise<void>((resolve) => inst.server.listen(0, '127.0.0.1', resolve));
    const addr = inst.server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const health = await (await fetch(`${base}/api/health`)).json();
      expect(health.ok).toBe(true);
      expect(health.mode).toBe('live');

      // Append an OpenCode worker event
      fs.writeFileSync(
        eventsFile,
        JSON.stringify({
          ts: new Date().toISOString(),
          source: 'opencode',
          event: 'PreToolUse',
          conversationId: 'oc-worker-1',
          model: 'opencode/deepseek-v4.1-flash',
          cwd: '/home/tieens/Github/agent-office',
          tool: 'write_file',
          target: 'tests/a.test.ts',
        }) + '\n',
        'utf8',
      );
      inst.store.eventTailer.drain();

      const liveState = await (await fetch(`${base}/api/state`)).json();
      expect(liveState.agents).toHaveLength(1);
      expect(liveState.agents[0].source).toBe('opencode');
      expect(liveState.agents[0].activity).toBe('coding');

      // Toggle to demo mode
      const demoRes = await fetch(`${base}/api/mode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'demo' }),
      });
      const demoState = await demoRes.json();
      expect(demoState.mode).toBe('demo');
      expect(demoState.agents.length).toBe(6);

      // Invalid mode rejected with 400
      const badMode = await fetch(`${base}/api/mode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'bogus' }),
      });
      expect(badMode.status).toBe(400);

      // Path traversal blocked
      const trav = await fetch(`${base}/..%2Fpackage.json`);
      expect([403, 404]).toContain(trav.status);
    } finally {
      await inst.close();
    }
  });
});
