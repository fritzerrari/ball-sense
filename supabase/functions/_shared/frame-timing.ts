/** Return the real covered time span, or the legacy frame-count estimate. */
export function durationFromValidTimestamps(
  timestamps: number[],
  frameCount: number,
  fallbackIntervalSec = 30,
): number {
  const valid = timestamps.filter((timestamp) => Number.isFinite(timestamp) && timestamp >= 0);
  if (valid.length >= 2) {
    const spanSec = (Math.max(...valid) - Math.min(...valid)) / 1000;
    if (spanSec > 0) return Math.round(spanSec * 1000) / 1000;
  }
  return frameCount * fallbackIntervalSec;
}
