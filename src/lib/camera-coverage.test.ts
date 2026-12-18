import { describe, expect, it } from "vitest";
import { normalizeCoverage } from "./camera-coverage";

describe("normalizeCoverage", () => {
  it("liefert eine leere Kameraliste statt abzustürzen, wenn die Liste fehlt", () => {
    // genau dieser Fall machte vorher den ganzen Spielbericht weiß
    expect(normalizeCoverage({ success: true })).toEqual({
      recording_started_at: null,
      recording_ended_at: null,
      cameras: [],
    });
  });

  it("verwirft unbrauchbare Einträge und bereinigt Zahlen", () => {
    const result = normalizeCoverage({
      recording_started_at: "2026-12-14T14:00:00Z",
      cameras: [null, "x", { camera_index: "1", first_ts: 100, last_ts: "200", frame_count: -5 }, { camera_index: 2 }],
    });
    expect(result?.recording_started_at).toBe("2026-12-14T14:00:00Z");
    expect(result?.cameras).toEqual([
      { camera_index: 1, first_ts: 100, last_ts: 200, frame_count: 0 },
      { camera_index: 2, first_ts: null, last_ts: null, frame_count: 0 },
    ]);
  });

  it("gibt bei Unsinn null zurück", () => {
    expect(normalizeCoverage(null)).toBeNull();
    expect(normalizeCoverage("fehler")).toBeNull();
  });
});
