import type http from 'node:http';
export function createOfficeServer(options?: {
  brainDir?: string;
  eventsFile?: string;
  distDir?: string;
  initialMode?: 'live' | 'demo';
  pollMs?: number;
  maxConversations?: number;
}): {
  server: http.Server;
  store: { eventTailer: { drain(): number } };
  close(): Promise<void>;
};
