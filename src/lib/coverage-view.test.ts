import { describe, expect, it } from "vitest";
import { normalizeCoverageResult, windowLabel } from "./coverage-view";

describe("Abdeckung im Bericht", () => {
  it("Fußball-Zählweise mit Nachspielzeit", () => {
    expect(windowLabel({ from_min: 0, to_min: 15, nominal_end: null })).toBe("1.–15.");
    expect(windowLabel({ from_min: 30, to_min: 47, nominal_end: 45 })).toBe("31.–45.+");
    expect(windowLabel({ from_min: 60, to_min: 75, nominal_end: null })).toBe("61.–75.");
  });

  it("verwirft kaputte Einträge statt abzustürzen", () => {
    const result = normalizeCoverageResult({
      windows: [
        { half: 1, from_min: 0, to_min: 15, status: "overview", note: "Ganzes Feld im Bild." },
        { half: 1, from_min: 15, to_min: 10, status: "overview" },
        { half: 2, from_min: 60, to_min: 75, status: "weird" },
        null,
      ],
      summary: { tactics: "hack", text: 5 },
      cameras: [{ cam: 2, role: "scenes", label: "  Mama  ", frames: 40, minutes: 15 }, "x"],
    })!;
    expect(result.windows).toHaveLength(1);
    expect(result.summary.tactics).toBe("unsicher");
    expect(result.summary.text).toBe("");
    expect(result.cameras).toEqual([{ cam: 2, role: "scenes", label: "Mama", frames: 40, minutes: 15 }]);
    expect(normalizeCoverageResult(null)).toBeNull();
    expect(normalizeCoverageResult({ windows: "nein" })).toBeNull();
  });
});
