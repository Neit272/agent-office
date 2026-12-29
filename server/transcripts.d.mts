export class TranscriptScanner {
  constructor(options?: { brainDir?: string; maxConversations?: number });
  scan(): Array<{
    id: string;
    name: string;
    source: string;
    model: string;
    focus: string;
    activity: string;
    tokens: { input: number; cacheRead: number; output: number; total: number; cacheHitRate: number };
  }>;
}
