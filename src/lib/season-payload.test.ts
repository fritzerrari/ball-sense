import { describe, expect, it } from "vitest";
import { normalizeSeasonPayload } from "./season-payload";

describe("normalizeSeasonPayload", () => {
  it("ergänzt fehlende Listen statt abzustürzen", () => {
    const p = normalizeSeasonPayload<Record<string, unknown>>({ data: { club: { name: "SV" }, standings: null } });
    expect(p?.standings).toEqual([]);
    expect(p?.last_results).toEqual([]);
    expect(p?.upcoming).toEqual([]);
  });

  it("erkennt Antworten ohne Saisondaten", () => {
    expect(normalizeSeasonPayload({ success: true, cameras: [] })).toBeUndefined();
    expect(normalizeSeasonPayload(null)).toBeUndefined();
  });

  it("lässt vollständige Daten unverändert", () => {
    const raw = { club: { name: "SV" }, standings: [{ rank: 1 }], last_results: [], upcoming: [{ opponent: "X" }] };
    expect(normalizeSeasonPayload<Record<string, unknown>>(raw)?.upcoming).toEqual([{ opponent: "X" }]);
  });
});
