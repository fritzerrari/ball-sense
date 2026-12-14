import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { shouldPersistAnalysisResult } from "./result-scope.ts";
import { fallbackChunkDuration } from "./frame-duration.ts";

Deno.test("live_partial persistiert rohe Beobachtungen, aber keine Gesamtauswertungen", () => {
  assertEquals(shouldPersistAnalysisResult("live_partial", "frame_positions"), true);
  assertEquals(shouldPersistAnalysisResult("live_partial", "scenes"), true);
  assertEquals(shouldPersistAnalysisResult("live_partial", "goal_candidates"), true);
  assertEquals(shouldPersistAnalysisResult("live_partial", "danger_zones"), false);
  assertEquals(shouldPersistAnalysisResult("live_partial", "chances"), false);
  assertEquals(shouldPersistAnalysisResult("live_partial", "pressing_data"), false);
  assertEquals(shouldPersistAnalysisResult("live_partial", "transitions"), false);
  assertEquals(shouldPersistAnalysisResult("live_partial", "match_structure"), false);
});

Deno.test("finale und H1-Analysen behalten alle bisherigen Ergebnistypen", () => {
  for (const phase of ["full", "h1", "h2", undefined]) {
    assertEquals(shouldPersistAnalysisResult(phase, "danger_zones"), true);
    assertEquals(shouldPersistAnalysisResult(phase, "chances"), true);
    assertEquals(shouldPersistAnalysisResult(phase, "match_structure"), true);
  }
});

Deno.test("Chunk-Fallback nutzt echte Zeitspanne statt Frame-Anzahl", () => {
  assertEquals(fallbackChunkDuration([
    { ts: 1_000, realTs: true },
    { ts: 31_000, realTs: true },
    { ts: 91_000, realTs: true },
  ]), 90);
});

Deno.test("Chunk-Fallback behält legacy Schätzung bei fehlenden echten timestamps", () => {
  assertEquals(fallbackChunkDuration([
    { ts: 1_000, realTs: false },
    { ts: 31_000, realTs: false },
    { ts: 61_000, realTs: false },
  ]), 90);
});
