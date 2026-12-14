const LIVE_PARTIAL_RAW_RESULT_TYPES = new Set([
  "frame_positions",
  "scenes",
  "goal_candidates",
  "camera_perspective",
  "team_size_detected",
]);

/**
 * Live previews may contribute raw observations, never aggregate match totals.
 * Final and H1 jobs retain the complete existing result set.
 */
export function shouldPersistAnalysisResult(phase: string | undefined, resultType: string): boolean {
  return phase !== "live_partial" || LIVE_PARTIAL_RAW_RESULT_TYPES.has(resultType);
}
