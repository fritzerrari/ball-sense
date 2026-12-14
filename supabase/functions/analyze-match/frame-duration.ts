import { durationFromValidTimestamps } from "../_shared/frame-timing.ts";

export function fallbackChunkDuration(
  chunks: Array<{ ts: number; realTs?: boolean }>,
): number {
  if (chunks.length === 0) return 0;
  if (chunks.every((chunk) => chunk.realTs === true)) {
    return durationFromValidTimestamps(chunks.map((chunk) => chunk.ts), chunks.length);
  }
  return chunks.length * 30;
}
