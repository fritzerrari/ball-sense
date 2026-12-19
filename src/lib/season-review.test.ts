import { describe, expect, it } from "vitest";
import { buildSeasonReview, reviewShareText, seasonOf, seasonsOf, type ReviewEvent, type ReviewMatch } from "./season-review";

const match = (id: string, date: string, us: number | null, them: number | null, extra: Partial<ReviewMatch> = {}): ReviewMatch => ({
  id,
  date,
  away_club_name: `Gegner ${id}`,
  home_score: us,
  away_score: them,
  match_type: "league",
  ...extra,
});

const goal = (match_id: string, minute: number, extra: Partial<ReviewEvent> = {}): ReviewEvent => ({
  match_id,
  minute,
  team: "home",
  event_type: "goal",
  ...extra,
});

const players = [
  { id: "p1", name: "Lena Wolf", tracking_consent_status: "granted" },
  { id: "p2", name: "Mia Krause", tracking_consent_status: "unknown" },
  { id: "p3", name: "Jonas Becker", tracking_consent_status: "granted" },
];

const build = (input: Partial<Parameters<typeof buildSeasonReview>[0]>) =>
  buildSeasonReview({ matches: [], events: [], lineups: [], players, stats: [], ...input });

describe("Saisons", () => {
  it("läuft vom 1. Juli bis zum 30. Juni", () => {
    expect(seasonOf("2026-07-01")).toEqual({ key: "2026", label: "2026/27", from: "2026-07-01", to: "2027-06-30" });
    expect(seasonOf("2027-06-30")?.label).toBe("2026/27");
    expect(seasonOf("2026-06-30")?.label).toBe("2025/26");
    expect(seasonOf("1999-12-01")?.label).toBe("1999/00");
    expect(seasonOf("kein Datum")).toBeNull();
  });

  it("listet jede Saison einmal, die neueste zuerst", () => {
    expect(seasonsOf(["2025-09-01", "2026-08-01", null, "2026-03-01", "2026-10-01"]).map((s) => s.label)).toEqual(["2026/27", "2025/26"]);
  });
});

describe("Saison-Rückblick", () => {
  it("zählt Ergebnisse, Punkte, Zu-null-Spiele und lässt Spiele ohne Ergebnis und Training weg", () => {
    const review = build({
      matches: [
        match("a", "2026-08-10", 3, 0),
        match("b", "2026-08-17", 1, 1),
        match("c", "2026-08-24", 0, 2),
        match("d", "2026-08-31", null, null),
        match("t", "2026-09-01", 5, 0, { match_type: "training" }),
      ],
    });
    expect(review).toMatchObject({ games: 3, withoutScore: 1, wins: 1, draws: 1, losses: 1, goalsFor: 4, goalsAgainst: 3, points: 4, cleanSheets: 1 });
    expect(review.results.map((g) => g.matchId)).toEqual(["a", "b", "c"]);
  });

  it("findet den höchsten Sieg und die längste Serie ohne Niederlage", () => {
    const review = build({
      matches: [
        match("a", "2026-08-01", 2, 0),
        match("b", "2026-08-08", 1, 1),
        match("c", "2026-08-15", 4, 2),
        match("d", "2026-08-22", 0, 1),
        match("e", "2026-08-29", 3, 1),
      ],
    });
    // 2:0, 4:2 und 3:1 haben die gleiche Differenz; 4:2 hat die meisten eigenen Tore.
    expect(review.bestWin?.matchId).toBe("c");
    expect(review.longestUnbeaten).toBe(3);
  });

  it("zeigt Torzeiten erst, wenn genug Tore eine Minute haben", () => {
    const matches = [match("a", "2026-08-01", 3, 1), match("b", "2026-08-08", 1, 0)];
    const few = build({ matches, events: [goal("a", 80)] });
    expect(few.goalTiming).toMatchObject({ withMinute: 1, total: 5, reliable: false });

    const enough = build({
      matches,
      events: [goal("a", 78), goal("a", 85), goal("a", 12), { match_id: "a", minute: 40, team: "away", event_type: "goal" }, goal("b", 88)],
    });
    expect(enough.goalTiming?.reliable).toBe(true);
    expect(enough.goalTiming?.strongest).toMatchObject({ label: "76.–90.", for: 3 });
    expect(enough.goalTiming?.weakest).toMatchObject({ label: "31.–45.", against: 1 });
    expect(enough.goalTiming?.halves).toEqual({ first: { for: 1, against: 1 }, second: { for: 3, against: 0 } });
  });

  it("nennt keine stärkste Viertelstunde, wenn mehrere gleichauf liegen", () => {
    const review = build({
      matches: [match("a", "2026-08-01", 2, 2)],
      events: [goal("a", 5), goal("a", 20), { match_id: "a", minute: 70, team: "away", event_type: "goal" }, { match_id: "a", minute: 72, team: "away", event_type: "goal" }],
    });
    expect(review.goalTiming?.strongest).toBeNull();
    expect(review.goalTiming?.weakest).toMatchObject({ label: "61.–75.", against: 2 });
  });

  it("zählt ein Gegentor nicht doppelt, wenn es als Gegentor und als gegnerisches Tor eingetragen ist", () => {
    const review = build({
      matches: [match("a", "2026-08-01", 0, 1)],
      events: [
        { match_id: "a", minute: 30, team: "home", event_type: "conceded_goal" },
        { match_id: "a", minute: 30, team: "away", event_type: "goal" },
      ],
    });
    expect(review.goalTiming?.withMinute).toBe(1);
  });

  it("erkennt Punkte nach Rückstand und verspielte Führungen nur bei vollständigen Toren", () => {
    const review = build({
      matches: [
        match("comeback", "2026-08-01", 2, 1),
        match("lost-lead", "2026-08-08", 1, 1),
        match("incomplete", "2026-08-15", 2, 1),
      ],
      events: [
        { match_id: "comeback", minute: 10, team: "away", event_type: "goal" },
        goal("comeback", 50),
        goal("comeback", 70),
        goal("lost-lead", 5),
        { match_id: "lost-lead", minute: 89, team: "home", event_type: "conceded_goal" },
        goal("incomplete", 60),
      ],
    });
    expect(review.turnarounds).toEqual({ basis: 2, pointsAfterBehind: 1, leadsLost: 1 });
  });

  it("ordnet Torschützen per ID oder eindeutigem Namen zu und deckelt doppelt erfasste Tore", () => {
    const review = build({
      matches: [match("a", "2026-08-01", 2, 0), match("b", "2026-08-08", 1, 0)],
      events: [
        goal("a", 10, { player_id: "p1" }),
        goal("a", 20, { player_name: " lena  wolf " }),
        // drittes Tor-Ereignis bei 2:0 ist doppelt erfasst
        goal("a", 21, { player_name: "Lena Wolf" }),
        goal("b", 50, { player_name: "Gastspieler" }),
      ],
    });
    expect(review.scorers).toEqual([
      { key: "p1", name: "Lena Wolf", value: 2 },
      { key: "name:gastspieler", name: "Gastspieler", value: 1 },
    ]);
  });

  it("zählt eine Vorlage am Tor und als eigenes Ereignis nur einmal", () => {
    const review = build({
      matches: [match("a", "2026-08-01", 2, 0)],
      events: [
        goal("a", 10, { player_id: "p1", related_player_id: "p2" }),
        { match_id: "a", minute: 11, team: "home", event_type: "assist", player_id: "p2" },
        goal("a", 60, { player_id: "p2", related_player_name: "Jonas Becker" }),
      ],
    });
    expect(review.assisters).toEqual([
      { key: "p3", name: "Jonas Becker", value: 1 },
      { key: "p2", name: "Mia Krause", value: 1 },
    ]);
  });

  it("zählt Einsätze aus Startelf und Einwechslungen, nicht aus dem Kader", () => {
    const review = build({
      matches: [match("a", "2026-08-01", 1, 0), match("b", "2026-08-08", 1, 0)],
      lineups: [
        { match_id: "a", player_id: "p1", starting: true },
        { match_id: "b", player_id: "p1", starting: true },
        { match_id: "b", player_id: "p1", starting: true },
        { match_id: "a", player_id: "p2", starting: false, subbed_in_min: 60 },
        { match_id: "b", player_id: "p3", starting: false },
      ],
    });
    expect(review.appearances).toEqual({
      basis: 2,
      leaders: [
        { key: "p1", name: "Lena Wolf", value: 2 },
        { key: "p2", name: "Mia Krause", value: 1 },
      ],
    });
  });

  it("zeigt Schätzwerte nur für Spieler mit Einwilligung, Laufstrecke ab zwei Spielen", () => {
    const review = build({
      matches: [match("a", "2026-08-01", 1, 0), match("b", "2026-08-08", 1, 0)],
      stats: [
        { match_id: "a", player_id: "p1", distance_km: 6.2, top_speed_kmh: 24.4 },
        { match_id: "b", player_id: "p1", distance_km: 7.0, top_speed_kmh: 55 },
        { match_id: "a", player_id: "p2", distance_km: 9.5, top_speed_kmh: 30 },
        { match_id: "b", player_id: "p2", distance_km: 9.1 },
        { match_id: "a", player_id: "p3", distance_km: 8.0, top_speed_kmh: 26.6 },
      ],
    });
    expect(review.estimates).toEqual({
      km: [{ key: "p1", name: "Lena Wolf", value: 6.6 }],
      speed: [
        { key: "p3", name: "Jonas Becker", value: 27 },
        { key: "p1", name: "Lena Wolf", value: 24 },
      ],
    });
  });

  it("teilt nur Mannschaftszahlen", () => {
    const review = build({ matches: [match("a", "2026-08-01", 5, 0), match("b", "2026-08-08", 1, 1)] });
    const season = seasonOf("2026-08-01")!;
    expect(reviewShareText(review, season, "SV Hochheim", true)).toBe(
      "SV Hochheim, Saison 2026/27 bisher: 2 Spiele, 1 Sieg, 1 Unentschieden, 0 Niederlagen. Tore 6:1, 4 Punkte. Höchster Sieg: 5:0 gegen Gegner a. Längste Serie ohne Niederlage: 2 Spiele.",
    );
  });
});
