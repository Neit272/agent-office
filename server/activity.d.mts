export function redactText(value: unknown, limit?: number): string;
export function computeTokenStats(
  input?: number,
  cacheRead?: number,
  output?: number,
): { input: number; cacheRead: number; output: number; total: number; cacheHitRate: number };
export function mapEventToActivity(args: {
  event?: string;
  tool?: string;
  error?: string;
  terminationReason?: string;
}): string;
