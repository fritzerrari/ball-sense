import { describe, expect, it } from "vitest";
import { buildPlayerSeason, escapeLike, type SeasonMatchInfo } from "./player-season";

const NOW = new Date("2026-12-19T12:00:00");
const m = (id: string, date: string, extra: Partial<SeasonMatchInfo> = {}): SeasonMatchInfo => ({
  id, date, kickoff: "14:00", status: "done", away_club_name: `Gegner ${id}`, home_score: 2, away_score: 1, match_type: "league", ...extra,
});

const M1 = m("m1", "2026-12-14");
const M2 = m("m2", "2026-12-07", { home_score: 0, away_score: 0 });
const FUTURE = m("m3", "2026-12-28", { status: "planned", home_score: null, away_score: null });
const TRAINING = m("t1", "2026-12-10", { match_type: "training" });

describe("buildPlayerSeason", () => {
  it("zählt Spiele im Kader, Startelf, Tore, Vorlagen und Karten aus echten Einträgen", () => {
    const season = buildPlayerSeason({
      playerId: "p1",
      now: NOW,
      lineups: [
        { match_id: "m1", starting: true, matches: M1 },
        { match_id: "m2", starting: false, subbed_in_min: 61, matches: M2 },
        { match_id: "m3", starting: true, matches: FUTURE },
        { match_id: "t1", starting: true, matches: TRAINING },
      ],
      events: [
        { id: "e1", match_id: "m1", event_type: "goal", player_id: "p1", matches: M1 },
        { id: "e2", match_id: "m1", event_type: "goal", player_id: "p9", related_player_id: "p1", matches: M1 },
        { id: "e3", match_id: "m2", event_type: "yellow_card", player_id: "p1", matches: M2 },
        { id: "e4", match_id: "m2", event_type: "own_goal", player_id: "p1", matches: M2 },
        { id: "e1", match_id: "m1", event_type: "goal", player_id: "p1", matches: M1 }, // doppelt geladen
      ],
      stats: [],
    });
    expect(season.appearances).toBe(2);
    expect(season.starts).toBe(1);
    expect(season.goals).toBe(1);
    expect(season.assists).toBe(1);
    expect(season.yellow).toBe(1);
    expect(season.red).toBe(0);
    expect(season.matches.map((x) => [x.matchId, x.role, x.result])).toEqual([["m1", "start", "S"], ["m2", "sub", "U"]]);
    expect(season.matches[1].subbedInMin).toBe(61);
  });

  it("macht aus einem Wechsel-Ereignis einen Einsatz mit Einwechselminute", () => {
    const season = buildPlayerSeason({
      playerId: "p1",
      now: NOW,
      lineups: [{ match_id: "m1", starting: false, matches: M1 }, { match_id: "m2", starting: true, matches: M2 }],
      events: [
        { id: "s2", match_id: "m1", event_type: "substitution", minute: 70, player_id: "p3", related_player_id: "p1", matches: M1 },
        { id: "s1", match_id: "m1", event_type: "substitution", minute: 41, player_id: "p2", related_player_id: "p1", matches: M1 },
        { id: "s3", match_id: "m2", event_type: "substitution", minute: 60, player_id: "p2", related_player_id: "p1", matches: M2 },
      ],
      stats: [],
    });
    expect(season.matches.map((x) => [x.matchId, x.role, x.subbedInMin])).toEqual([["m1", "sub", 41], ["m2", "start", null]]);
    expect(season.assists).toBe(0);
  });

  it("zählt eine Vorlage ohne Torschützen nicht als eigenes Tor", () => {
    const season = buildPlayerSeason({
      playerId: "p1",
      now: NOW,
      lineups: [],
      events: [{ id: "e1", match_id: "m1", event_type: "goal", player_id: null, related_player_id: "p1", matches: M1 }],
      stats: [],
    });
    expect(season.goals).toBe(0);
    expect(season.assists).toBe(1);
  });

  it("ergänzt importierte Werte ohne doppelt zu zählen", () => {
    const season = buildPlayerSeason({
      playerId: "p1",
      now: NOW,
      lineups: [{ match_id: "m1", starting: true, matches: M1 }],
      events: [{ id: "e1", match_id: "m1", event_type: "goal", player_id: "p1", matches: M1 }],
      stats: [{ match_id: "m1", goals: 1, assists: 2, pass_accuracy: 80, matches: M1 }],
    });
    expect(season.goals).toBe(1);
    expect(season.assists).toBe(2);
    expect(season.measured.passAccuracy).toBe(80);
    expect(season.measured.rating).toBeNull();
  });

  it("hält Foto-Schätzungen getrennt und nur, wenn es sie gibt", () => {
    const none = buildPlayerSeason({ playerId: "p1", now: NOW, lineups: [{ match_id: "m1", starting: true, matches: M1 }], events: [], stats: [] });
    expect(none.estimates).toBeNull();
    expect(none.heatmap).toBeNull();

    const grid = [[0, 1], [2, 3]];
    const season = buildPlayerSeason({
      playerId: "p1",
      now: NOW,
      lineups: [],
      events: [],
      stats: [
        { match_id: "m1", distance_km: 6, top_speed_kmh: 18.5, sprint_count: 2, heatmap_grid: grid, raw_metrics: { sample_count: 40 }, matches: M1 },
        { match_id: "m2", distance_km: 4, top_speed_kmh: 21, sprint_count: null, heatmap_grid: grid, raw_metrics: { sample_count: 35 }, matches: M2 },
        { match_id: "m3", distance_km: 9, matches: FUTURE },
      ],
    });
    expect(season.estimates).toEqual({ matches: 2, avgKm: 5, topSpeedKmh: 21, sprints: 2 });
    expect(season.heatmap?.grids).toHaveLength(2);
    expect(season.heatmap?.photos).toBe(75);
  });
});

describe("escapeLike", () => {
  it("maskiert Platzhalter für die Namenssuche", () => {
    expect(escapeLike("Max_Müller 100%")).toBe("Max\\_Müller 100\\%");
  });
});
