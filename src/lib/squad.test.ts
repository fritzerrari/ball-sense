import { describe, expect, it } from "vitest";
import { buildSquadGroups, consentKey, lineOf, matchesSearch, numberTakenBy, sortPlayers, squadCounts, type SquadPlayer } from "./squad";

const p = (id: string, name: string, number: number | null, position: string | null, extra: Partial<SquadPlayer> = {}): SquadPlayer => ({
  id, name, number, position, active: true, tracking_consent_status: "granted", ...extra,
});

const SQUAD: SquadPlayer[] = [
  p("1", "Jonas Weber", 1, "TW"),
  p("2", "Jan Schwarz", 12, "GK", { tracking_consent_status: "unknown" }),
  p("3", "Luca Müller", 4, "IV"),
  p("4", "Noah Becker", 2, "RV", { tracking_consent_status: "denied" }),
  p("5", "Paul Schäfer", 8, "ZM"),
  p("6", "Max Wolf", 9, "ST"),
  p("7", "Tim Groß", null, null),
  p("8", "Erik Werner", 14, "LM", { active: false, tracking_consent_status: "unknown" }),
];

describe("lineOf", () => {
  it("ordnet deutsche und englische Kürzel dem Mannschaftsteil zu", () => {
    expect(lineOf("TW")).toBe("tor");
    expect(lineOf("gk")).toBe("tor");
    expect(lineOf("LIV")).toBe("abwehr");
    expect(lineOf("ZOM")).toBe("mittelfeld");
    expect(lineOf("HS")).toBe("sturm");
    expect(lineOf("Libero")).toBe("offen");
    expect(lineOf(null)).toBe("offen");
  });
});

describe("consentKey", () => {
  it("behandelt alles außer granted/denied als offen", () => {
    expect(consentKey("granted")).toBe("granted");
    expect(consentKey("denied")).toBe("denied");
    expect(consentKey("approved")).toBe("unknown");
    expect(consentKey(null)).toBe("unknown");
  });
});

describe("matchesSearch", () => {
  it("findet Namen ohne Rücksicht auf Umlaute und ß", () => {
    expect(matchesSearch(SQUAD[2], "muller")).toBe(true);
    expect(matchesSearch(SQUAD[2], "MÜLL")).toBe(true);
    expect(matchesSearch(SQUAD[6], "gross")).toBe(true);
    expect(matchesSearch(SQUAD[4], "schafer")).toBe(true);
  });

  it("findet Rückennummern mit und ohne #", () => {
    expect(matchesSearch(SQUAD[5], "9")).toBe(true);
    expect(matchesSearch(SQUAD[5], "#9")).toBe(true);
    expect(matchesSearch(SQUAD[1], "1")).toBe(false);
    expect(matchesSearch(SQUAD[0], "1")).toBe(true);
  });
});

describe("sortPlayers", () => {
  it("sortiert nach Nummer, ohne Nummer ans Ende", () => {
    expect(sortPlayers(SQUAD, "number").map((x) => x.number)).toEqual([1, 2, 4, 8, 9, 12, 14, null]);
  });
  it("sortiert nach Namen auf Deutsch", () => {
    expect(sortPlayers(SQUAD, "name")[0].name).toBe("Erik Werner");
  });
});

describe("squadCounts", () => {
  it("zählt aktive Spieler je Mannschaftsteil, offene Einwilligungen und nicht aktive", () => {
    const c = squadCounts(SQUAD);
    expect(c.all).toBe(7);
    expect(c.tor).toBe(2);
    expect(c.abwehr).toBe(2);
    expect(c.mittelfeld).toBe(1);
    expect(c.sturm).toBe(1);
    expect(c.offen).toBe(1);
    expect(c.consent).toBe(2); // Schwarz offen, Becker abgelehnt; Werner ist nicht aktiv
    expect(c.inactive).toBe(1);
  });
});

describe("buildSquadGroups", () => {
  it("zeigt bei „Alle“ die Mannschaftsteile in Spielreihenfolge und nicht aktive am Ende", () => {
    const groups = buildSquadGroups(SQUAD, { filter: "all", search: "", sortBy: "number" });
    expect(groups.map((g) => g.key)).toEqual(["tor", "abwehr", "mittelfeld", "sturm", "offen", "inactive"]);
    expect(groups[0].players.map((x) => x.name)).toEqual(["Jonas Weber", "Jan Schwarz"]);
  });

  it("filtert offene Einwilligungen nur unter aktiven Spielern", () => {
    const groups = buildSquadGroups(SQUAD, { filter: "consent", search: "", sortBy: "number" });
    expect(groups).toHaveLength(1);
    expect(groups[0].players.map((x) => x.name)).toEqual(["Noah Becker", "Jan Schwarz"]);
  });

  it("lässt leere Gruppen weg und kombiniert Suche mit Filter", () => {
    expect(buildSquadGroups(SQUAD, { filter: "sturm", search: "weber", sortBy: "number" })).toEqual([]);
    const found = buildSquadGroups(SQUAD, { filter: "all", search: "werner", sortBy: "number" });
    expect(found.map((g) => g.key)).toEqual(["inactive"]);
  });
});

describe("numberTakenBy", () => {
  it("meldet doppelte Nummern unter aktiven Spielern, nicht beim Bearbeiten derselben Person", () => {
    expect(numberTakenBy(SQUAD, 9)?.name).toBe("Max Wolf");
    expect(numberTakenBy(SQUAD, 9, "6")).toBeUndefined();
    expect(numberTakenBy(SQUAD, 14)).toBeUndefined();
    expect(numberTakenBy(SQUAD, null)).toBeUndefined();
  });
});
