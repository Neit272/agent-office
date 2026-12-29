/**
 * Tool-to-activity classification and secret redaction shared by collectors.
 * Zero external dependencies.
 */

const SECRET_RE =
  /(?:ghp_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,}|sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{12,}|Bearer\s+[A-Za-z0-9._\-+/=]{8,}|(?:api[_-]?key|token|secret|password)\s*[=:]\s*['"]?[^\s'"&;,]{4,})/gi;

export function redactText(value, limit = 80) {
  if (value == null) return '';
  const cleaned = String(value)
    .replace(SECRET_RE, '[REDACTED]')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length > limit) {
    return cleaned.slice(0, Math.max(0, limit - 3)) + '...';
  }
  return cleaned;
}

export function cleanQuotedArg(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw.trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    try {
      s = JSON.parse(s);
    } catch {
      s = s.slice(1, -1);
    }
  }
  return redactText(s, 72);
}

export function shortModelName(model) {
  if (!model) return 'unknown';
  const m = String(model).trim();
  if (!m || m === 'auto') return 'auto';
  return m
    .replace(/^models\//, '')
    .replace(/^opencode\//, '')
    .replace(/-preview$/, '');
}

export function computeTokenStats(input = 0, cacheRead = 0, output = 0) {
  const inp = Math.max(0, Number(input) || 0);
  const cache = Math.max(0, Number(cacheRead) || 0);
  const out = Math.max(0, Number(output) || 0);
  const promptTotal = inp + cache;
  const cacheHitRate = promptTotal > 0 ? Math.round((cache / promptTotal) * 100) : 0;
  return {
    input: inp,
    cacheRead: cache,
    output: out,
    total: inp + cache + out,
    cacheHitRate,
  };
}

export function mapEventToActivity({ event = '', tool = '', error = '', terminationReason = '' } = {}) {
  if (error) return 'error';
  if (event === 'Stop') {
    if (terminationReason === 'ERROR' || terminationReason === 'MAX_TOKEN_BUDGET_EXCEEDED') {
      return 'error';
    }
    return 'done';
  }
  if (event === 'SessionStart') return 'idle';
  if (event === 'PreInvocation') return 'thinking';
  if (event === 'PostInvocation') return 'thinking';

  switch (tool) {
    case 'edit_file':
    case 'write_file':
      return 'coding';
    case 'read_file':
    case 'read_resource':
    case 'list_resources':
      return 'reading';
    case 'run_command':
    case 'manage_task':
    case 'schedule':
      return 'terminal';
    case 'search_web':
    case 'search_marketplace':
    case 'call_mcp_tool':
    case 'list_plugin_accounts':
      return 'searching';
    case 'invoke_subagent':
    case 'send_message':
    case 'manage_subagents':
    case 'swarm':
    case 'run_workflow':
      return 'subagent';
    case 'update_focus':
    case 'update_steps':
    case 'enter_plan_mode':
    case 'exit_plan_mode':
    case 'ask_question':
      return 'thinking';
    default:
      if (event === 'PreToolUse' || event === 'PostToolUse') return 'thinking';
      return 'idle';
  }
}

export function shortAgentName(convId, title = '', source = 'antigravity') {
  if (source === 'opencode') return title ? redactText(title, 20) : 'OpenCode';
  if (title) {
    const first = redactText(title, 22);
    if (first && first.toLowerCase() !== 'untitled') return first;
  }
  if (source === 'subagent') return `Sub-${String(convId).slice(0, 4)}`;
  return `AG-${String(convId).slice(0, 4)}`;
}

export function formatToolLabel(tool, target, event, error) {
  if (error) return redactText(`Error: ${error}`, 68);
  if (tool && target) return redactText(`${tool}: ${target}`, 68);
  if (tool) return redactText(tool, 68);
  if (event === 'PreInvocation') return 'Thinking...';
  if (event === 'Stop') return 'Turn completed';
  if (event === 'SessionStart') return 'Session started';
  return redactText(event || 'Idle', 68);
}

export function isActiveActivity(activity) {
  return (
    activity === 'coding' ||
    activity === 'reading' ||
    activity === 'terminal' ||
    activity === 'searching' ||
    activity === 'thinking' ||
    activity === 'subagent'
  );
}
