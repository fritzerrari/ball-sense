import { describe, expect, it } from "vitest";
import { NAV_AREAS, activeItem, areaForPath, showsAreaTabs, visibleItems } from "./navigation";

const area = (key: string) => NAV_AREAS.find((a) => a.key === key)!;

describe("navigation", () => {
  it("hat genau fünf Bereiche", () => {
    expect(NAV_AREAS.map((a) => a.label)).toEqual(["Start", "Spiele", "Team", "Saison", "Verein"]);
  });

  it("ordnet Detailseiten ihrem Bereich zu", () => {
    expect(areaForPath("/matches/abc")?.key).toBe("spiele");
    expect(areaForPath("/match-prep")?.key).toBe("spiele");
    expect(areaForPath("/trends")?.key).toBe("saison");
    expect(areaForPath("/fields/1/calibrate")?.key).toBe("verein");
    expect(areaForPath("/matchesx")).toBeNull();
    expect(areaForPath("/login")).toBeNull();
  });

  it("wählt den genauesten Unterpunkt", () => {
    expect(activeItem(area("saison"), "/season/wrapped")?.label).toBe("Rückblick");
    expect(activeItem(area("saison"), "/season")?.label).toBe("Übersicht");
    expect(activeItem(area("spiele"), "/matches/abc")?.label).toBe("Alle Spiele");
  });

  it("zeigt Admin nur Admins und Unterreiter nur auf Bereichsseiten", () => {
    expect(visibleItems(area("verein"), false).map((i) => i.label)).toEqual(["Einstellungen", "Plätze"]);
    expect(visibleItems(area("verein"), true).map((i) => i.label)).toContain("Admin");
    expect(showsAreaTabs(area("spiele"), "/matches", false)).toBe(true);
    expect(showsAreaTabs(area("spiele"), "/matches/abc", false)).toBe(false);
  });
});
