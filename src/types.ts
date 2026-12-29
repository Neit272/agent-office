export type AgentActivity =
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

export type AgentSource = 'antigravity' | 'subagent' | 'opencode' | 'demo';

export interface TokenStats {
  input: number;
  cacheRead: number;
  output: number;
  total: number;
  cacheHitRate: number;
}

export interface TimelineItem {
  ts: string;
  event: string;
  activity: AgentActivity;
  tool?: string;
  label: string;
  isError?: boolean;
}

export interface AgentState {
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
  timeline: TimelineItem[];
  parentId?: string;
}

export interface FeedItem {
  id: string;
  ts: string;
  agentId: string;
  agentName: string;
  source: AgentSource;
  activity: AgentActivity;
  label: string;
  isError?: boolean;
}

export interface OfficeSnapshot {
  mode: 'live' | 'demo';
  generatedAt: string;
  totals: {
    agents: number;
    active: number;
    errors: number;
    tokens: TokenStats;
  };
  agents: AgentState[];
  feed: FeedItem[];
}
