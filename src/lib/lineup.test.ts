import { describe, expect, it } from "vitest";
import { countRoles, lineupChanges, selectionFromRows, togglePlayer, type LineupRow, type Selection } from "./lineup";

const players = [1, 2, 3].map((n) => ({ id: `p${n}`, name: `Spieler ${n}`, number: n }));
const row = (id: string, player_id: string | null, starting: boolean): LineupRow => ({ id, player_id, player_name: null, shirt_number: null, starting });

describe("Aufstellung", () => {
  it("füllt erst die Startplätze, dann die Bank", () => {
    let s: Selection = {};
    for (const p of players) s = togglePlayer(s, p.id, 2);
    expect(s).toEqual({ p1: "start", p2: "start", p3: "bench" });
    expect(countRoles(togglePlayer(s, "p1", 2))).toEqual({ start: 1, bench: 1 });
  });

  it("speichert nur den Unterschied und lässt fremde Zeilen stehen", () => {
    const rows = [row("a", "p1", true), row("b", "p2", true), row("x", null, true)];
    const changes = lineupChanges("m", rows, { p2: "bench", p3: "start" }, players);
    expect(changes.removeIds).toEqual(["a"]);
    expect(changes.benchIds).toEqual(["b"]);
    expect(changes.startIds).toEqual([]);
    expect(changes.insert).toEqual([{ match_id: "m", team: "home", player_id: "p3", player_name: "Spieler 3", shirt_number: 3, starting: true }]);
  });

  it("räumt doppelte Zeilen desselben Spielers auf", () => {
    const changes = lineupChanges("m", [row("a", "p1", true), row("b", "p1", true)], { p1: "start" }, players);
    expect(changes.removeIds).toEqual(["b"]);
    expect(changes.insert).toEqual([]);
  });

  it("übernimmt nur Spieler, die noch im Kader sind", () => {
    expect(selectionFromRows([row("a", "p1", false), row("b", "weg", true)], new Set(["p1"]))).toEqual({ p1: "bench" });
  });
});
