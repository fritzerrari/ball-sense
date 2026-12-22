import { describe, expect, it } from "vitest";
import { resultHeadline, scorerLines } from "./share-card";

const goal = (minute: number, player_name: string | null, team = "home") => ({ event_type: "goal", team, minute, player_name });

describe("Ergebniskarte", () => {
  it("nennt nur eigene Schützen mit Vornamen, Minuten gebündelt", () => {
    expect(scorerLines([goal(54, "Ben Koch"), goal(12, "Ben Koch"), goal(30, "Max Gegner", "away"), goal(70, null)])).toEqual(["Ben 12', 54'"]);
  });
  it("hält gleiche Vornamen auseinander", () => {
    expect(scorerLines([goal(1, "Tim A"), goal(2, "Tim B")])).toEqual(["Tim 1'", "Tim 2'"]);
  });
  it("findet die passende Überschrift", () => {
    expect([resultHeadline(2, 1), resultHeadline(0, 1), resultHeadline(1, 1)]).toEqual(["Sieg!", "Endstand", "Unentschieden"]);
  });
});
