import { describe, expect, it } from "vitest";
import { splitSquad, withSubMinutes, type SubEvent } from "@/lib/substitutions";

const p = (id: string, starting: boolean) => ({ player_id: id, player_name: `Spieler ${id}`, starting, subbed_in_min: null, subbed_out_min: null });
const sub = (minute: number, out: string, into: string, over: Partial<SubEvent> = {}): SubEvent =>
  ({ event_type: "substitution", team: "home", minute, player_id: out, related_player_id: into, ...over });
const squad = [p("a", true), p("b", true), p("c", false), p("d", false)];
const ids = (rows: { player_id: string | null }[]) => rows.map((r) => r.player_id);

describe("Wechsel", () => {
  it("rechnet Rückwechsel mit, unabhängig von der Reihenfolge der Daten", () => {
    const events = [sub(60, "c", "a"), sub(30, "a", "c")];
    expect(ids(splitSquad(squad, events).onPitch)).toEqual(["a", "b"]);
    expect(ids(splitSquad(squad, [events[1]]).onPitch)).toEqual(["b", "c"]);
  });
  it("findet Spieler ohne Verknüpfung über den Namen und ignoriert den Gegner", () => {
    const byName = sub(30, "", "", { player_id: null, related_player_id: null, player_name: "spieler a ", related_player_name: "Spieler C" });
    expect(ids(splitSquad(squad, [byName, sub(40, "b", "d", { team: "away" })]).onPitch)).toEqual(["b", "c"]);
  });
  it("trägt Einwechselminute nach, ohne vorhandene Werte oder Startelf zu ändern", () => {
    const rows = withSubMinutes([...squad, { ...p("e", false), subbed_in_min: 10 }], [sub(30, "a", "c"), sub(60, "c", "a"), sub(70, "b", "e")]);
    expect(rows.map((r) => [r.player_id, r.subbed_in_min, r.subbed_out_min])).toEqual([
      ["a", null, 30], ["b", null, 70], ["c", 30, 60], ["d", null, null], ["e", 10, null],
    ]);
  });
});
