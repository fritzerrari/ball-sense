import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { formatClubContext, playerTallies, type CtxEvent } from "./context.ts";

const ev = (e: Partial<CtxEvent>): CtxEvent => ({
  match_id: "m1",
  minute: 10,
  event_type: "goal",
  team: "home",
  player_name: null,
  related_player_name: null,
  ...e,
});

Deno.test("Torschützen und Vorlagen aus Ereignissen, doppelte Vorlage nur einmal", () => {
  const lines = playerTallies([
    ev({ player_name: "Max Wolf", related_player_name: "Tim Neumann", minute: 12 }),
    ev({ event_type: "assist", player_name: "Tim Neumann", minute: 13 }),
    ev({ player_name: "Max Wolf", minute: 70 }),
    ev({ event_type: "yellow_card", player_name: "Tim Neumann", minute: 80 }),
    ev({ team: "away", player_name: "Gegner Spieler", minute: 30 }),
  ]);
  assertEquals(lines, ["- Max Wolf: 2 Tore, 0 Vorlagen", "- Tim Neumann: 0 Tore, 1 Vorlage, 1× Gelb"]);
});

Deno.test("Kontext enthält keine Laufwerte und nennt die Datenlage", () => {
  const text = formatClubContext({
    club: { name: "SV Test", league: "Kreisliga A" },
    players: [{ id: "p1", name: "Max Wolf", number: 9, position: "ST", active: true }],
    matches: [
      { id: "m1", date: "2026-12-14", status: "done", away_club_name: "FC Gast", home_score: 2, away_score: 1, home_formation: "4-3-3", away_formation: null },
    ],
    events: [ev({ player_name: "Max Wolf" }), ev({ event_type: "shot", minute: 20 }), ev({ event_type: "shot", team: "away", minute: 25 })],
    latest: {
      match: { id: "m1", date: "2026-12-14", status: "done", away_club_name: "FC Gast", home_score: 2, away_score: 1, home_formation: "4-3-3", away_formation: null },
      lineups: [{ team: "home", starting: true, shirt_number: 9, player_name: null, players: { name: "Max Wolf", number: 9, position: "ST" } }],
      teamStats: [{ team: "home", possession_pct: 54.6 }],
    },
  });
  assert(text.includes("2026-12-14 gegen FC Gast, 2:1 (Sieg)"), "2026-12-14 gegen FC Gast, 2:1 (Sieg)");
  assert(text.includes("Schüsse 1:1"), "Schüsse 1:1");
  assert(text.includes("Ballbesitz, grob aus Fotos geschätzt: 55 % für uns"), "Ballbesitz, grob aus Fotos geschätzt: 55 % für uns");
  assert(text.includes("- #9 Max Wolf (ST), Startelf"), "- #9 Max Wolf (ST), Startelf");
  assert(!/\bkm\b|km\/h|Sprints\b/.test(text.replace("Laufstrecken, Sprints und Tempo werden nicht gemessen", "")));
});
