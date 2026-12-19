/**
 * Saison-Rückblick aus dem, was wirklich eingetragen wurde: Ergebnisse, Tor-Ereignisse und
 * Aufstellungen. Laufwerte aus den Spielfotos stehen getrennt und nur als grobe Schätzung,
 * weil Einzelbilder im Abstand von 15–60 s keine echten Laufwege messen.
 *
 * Seiten: "home" ist immer der eigene Verein (matches.home_club_id), wie in der Auswertungs-Engine.
 */
import { PHASES, goalFor, phaseIndex, type EngineEvent } from "@/lib/engine/match-engine";
import { resultOf, type MatchResult } from "@/lib/match-result";

// ---------------------------------------------------------------------------
// Saisons

export interface Season {
  /** Startjahr, z. B. "2026" */
  key: string;
  /** z. B. "2026/27" */
  label: string;
  from: string;
  to: string;
}

/** Eine Saison läuft vom 1. Juli bis zum 30. Juni. */
export function seasonOf(date: string | null | undefined): Season | null {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(date ?? "");
  if (!m) return null;
  const year = Number(m[1]);
  const start = Number(m[2]) >= 7 ? year : year - 1;
  return {
    key: String(start),
    label: `${start}/${String((start + 1) % 100).padStart(2, "0")}`,
    from: `${start}-07-01`,
    to: `${start + 1}-06-30`,
  };
}

/** Alle Saisons, in denen Spiele liegen, die neueste zuerst. */
export function seasonsOf(dates: (string | null | undefined)[]): Season[] {
  const byKey = new Map<string, Season>();
  for (const date of dates) {
    const season = seasonOf(date);
    if (season && !byKey.has(season.key)) byKey.set(season.key, season);
  }
  return [...byKey.values()].sort((a, b) => b.key.localeCompare(a.key));
}

export function inSeason(date: string | null | undefined, season: Season): boolean {
  return !!date && date.slice(0, 10) >= season.from && date.slice(0, 10) <= season.to;
}

// ---------------------------------------------------------------------------
// Eingaben

export interface ReviewMatch {
  id: string;
  date: string | null;
  away_club_name?: string | null;
  home_score?: number | null;
  away_score?: number | null;
  match_type?: string | null;
}

export interface ReviewEvent extends EngineEvent {
  match_id: string;
  player_id?: string | null;
  related_player_id?: string | null;
  related_player_name?: string | null;
}

export interface ReviewLineup {
  match_id: string;
  player_id: string | null;
  starting?: boolean | null;
  subbed_in_min?: number | null;
}

export interface ReviewPlayer {
  id: string;
  name: string;
  tracking_consent_status?: string | null;
}

export interface ReviewStat {
  match_id: string;
  player_id: string | null;
  distance_km?: number | null;
  top_speed_kmh?: number | null;
}

// ---------------------------------------------------------------------------
// Ergebnis

export interface Leader {
  key: string;
  name: string;
  value: number;
}

export interface ReviewGame {
  matchId: string;
  date: string | null;
  opponent: string;
  us: number;
  them: number;
  result: MatchResult;
}

export interface PhaseGoals {
  label: string;
  for: number;
  against: number;
}

export interface SeasonReview {
  games: number;
  /** Abgeschlossene Spiele ohne eingetragenes Ergebnis; nicht mitgezählt. */
  withoutScore: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  cleanSheets: number;
  /** Chronologisch, ältestes Spiel zuerst. */
  results: ReviewGame[];
  bestWin: ReviewGame | null;
  longestUnbeaten: number;
  /** Tore je Viertelstunde. `reliable` erst, wenn genug Tore eine Minute haben. */
  goalTiming: {
    phases: PhaseGoals[];
    withMinute: number;
    total: number;
    reliable: boolean;
    /** Nur gesetzt, wenn eine Viertelstunde klar heraussticht (kein Gleichstand an der Spitze). */
    strongest: PhaseGoals | null;
    weakest: PhaseGoals | null;
    halves: { first: { for: number; against: number }; second: { for: number; against: number } };
  } | null;
  /** Nur aus Spielen, in denen jedes Tor mit Minute eingetragen ist. */
  turnarounds: { basis: number; pointsAfterBehind: number; leadsLost: number } | null;
  scorers: Leader[];
  assisters: Leader[];
  appearances: { leaders: Leader[]; basis: number } | null;
  /** Aus Spielfotos geschätzt, nur für Spieler mit Einwilligung. */
  estimates: { km: Leader[]; speed: Leader[] } | null;
}

const TOP = 3;
/** Ab diesem Anteil an Toren mit Minute zeigen wir die Torzeiten. */
const TIMING_MIN_SHARE = 0.6;
const TIMING_MIN_GOALS = 4;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE");
const byMinute = <T extends { minute: number }>(a: T, b: T) => a.minute - b.minute;

function topLeaders(counts: Map<string, Leader>, round = (v: number) => v): Leader[] {
  return [...counts.values()]
    .filter((l) => l.value > 0)
    .map((l) => ({ ...l, value: round(l.value) }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "de"))
    .slice(0, TOP);
}

/** Spieler-Zuordnung: zuerst per ID, sonst per eindeutigem Namen im Kader, sonst der eingetragene Name. */
function makeResolver(players: ReviewPlayer[]) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const nameCount = new Map<string, number>();
  for (const p of players) nameCount.set(nameKey(p.name), (nameCount.get(nameKey(p.name)) ?? 0) + 1);
  const byName = new Map(players.filter((p) => nameCount.get(nameKey(p.name)) === 1).map((p) => [nameKey(p.name), p]));

  return (id: string | null | undefined, name: string | null | undefined): { key: string; name: string } | null => {
    if (id) {
      const player = byId.get(id);
      return { key: id, name: player?.name ?? name?.trim() ?? "Ehemaliger Spieler" };
    }
    const trimmed = name?.trim();
    if (!trimmed) return null;
    const player = byName.get(nameKey(trimmed));
    return player ? { key: player.id, name: player.name } : { key: `name:${nameKey(trimmed)}`, name: trimmed };
  };
}

function bump(counts: Map<string, Leader>, who: { key: string; name: string } | null, by = 1) {
  if (!who) return;
  const entry = counts.get(who.key) ?? { key: who.key, name: who.name, value: 0 };
  entry.value += by;
  counts.set(who.key, entry);
}

/** Gegentore: "conceded_goal" und ein gegnerisches "goal" in derselben Minute sind dasselbe Tor. */
function theirGoalMinutes(events: ReviewEvent[]): number[] {
  const perMinute = new Map<number, { conceded: number; goal: number }>();
  for (const e of events) {
    if (goalFor(e) !== "them") continue;
    const minute = Math.round(e.minute);
    const entry = perMinute.get(minute) ?? { conceded: 0, goal: 0 };
    if (e.event_type === "conceded_goal") entry.conceded += 1;
    else entry.goal += 1;
    perMinute.set(minute, entry);
  }
  const minutes: number[] = [];
  for (const [minute, { conceded, goal }] of perMinute) {
    for (let i = 0; i < Math.max(conceded, goal); i++) minutes.push(minute);
  }
  return minutes.sort((a, b) => a - b);
}

export function buildSeasonReview({
  matches,
  events,
  lineups,
  players,
  stats,
}: {
  matches: ReviewMatch[];
  events: ReviewEvent[];
  lineups: ReviewLineup[];
  players: ReviewPlayer[];
  stats: ReviewStat[];
}): SeasonReview {
  const games = matches.filter((m) => m.match_type !== "training");
  const results: ReviewGame[] = [];
  let withoutScore = 0;
  for (const m of games) {
    const result = resultOf(m.home_score, m.away_score);
    if (!result) {
      withoutScore += 1;
      continue;
    }
    results.push({
      matchId: m.id,
      date: m.date,
      opponent: m.away_club_name?.trim() || "Gegner",
      us: m.home_score as number,
      them: m.away_score as number,
      result,
    });
  }
  results.sort((a, b) => String(a.date ?? "").localeCompare(String(b.date ?? "")));
  const gameIds = new Set(results.map((g) => g.matchId));

  const wins = results.filter((g) => g.result === "S").length;
  const draws = results.filter((g) => g.result === "U").length;
  const losses = results.filter((g) => g.result === "N").length;
  const goalsFor = results.reduce((s, g) => s + g.us, 0);
  const goalsAgainst = results.reduce((s, g) => s + g.them, 0);

  // Höchster Sieg: größte Differenz, dann mehr eigene Tore, dann das jüngere Spiel.
  const bestWin =
    results
      .filter((g) => g.result === "S")
      .sort((a, b) => b.us - b.them - (a.us - a.them) || b.us - a.us || String(b.date ?? "").localeCompare(String(a.date ?? "")))[0] ?? null;

  let longestUnbeaten = 0;
  let run = 0;
  for (const g of results) {
    run = g.result === "N" ? 0 : run + 1;
    longestUnbeaten = Math.max(longestUnbeaten, run);
  }

  // Ereignisse je Spiel (nur Spiele mit Ergebnis)
  const eventsByMatch = new Map<string, ReviewEvent[]>();
  for (const e of events) {
    if (!gameIds.has(e.match_id) || typeof e.minute !== "number" || !Number.isFinite(e.minute)) continue;
    eventsByMatch.set(e.match_id, [...(eventsByMatch.get(e.match_id) ?? []), e]);
  }

  const resolve = makeResolver(players);
  const scorers = new Map<string, Leader>();
  const assisters = new Map<string, Leader>();
  const phases: PhaseGoals[] = PHASES.map((p) => ({ label: p.label, for: 0, against: 0 }));
  let withMinute = 0;
  let turnaroundBasis = 0;
  let pointsAfterBehind = 0;
  let leadsLost = 0;

  for (const g of results) {
    const list = eventsByMatch.get(g.matchId) ?? [];
    // Mehr Tor-Ereignisse als Tore laut Ergebnis heißt: doppelt erfasst. Dann zählen die frühesten.
    const ourGoals = list.filter((e) => goalFor(e) === "us").sort(byMinute).slice(0, g.us);
    const theirMinutes = theirGoalMinutes(list).slice(0, g.them);

    withMinute += ourGoals.length + theirMinutes.length;
    for (const e of ourGoals) phases[phaseIndex(e.minute)].for += 1;
    for (const minute of theirMinutes) phases[phaseIndex(minute)].against += 1;

    // Torschützen und Vorlagen (Eigentore des Gegners haben keinen eigenen Torschützen)
    const assists: { minute: number; who: { key: string; name: string } }[] = [];
    for (const e of ourGoals) {
      if (e.event_type !== "goal") continue;
      const scorer = resolve(e.player_id, e.player_name);
      bump(scorers, scorer);
      const helper = resolve(e.related_player_id, e.related_player_name);
      if (helper && helper.key !== scorer?.key) assists.push({ minute: e.minute, who: helper });
    }
    for (const e of list) {
      if (e.event_type !== "assist" || e.team !== "home") continue;
      const who = resolve(e.player_id, e.player_name);
      // Dieselbe Vorlage kann am Tor und als eigenes Ereignis stehen: nur einmal zählen.
      if (who && !assists.some((a) => a.who.key === who.key && Math.abs(a.minute - e.minute) <= 1)) {
        assists.push({ minute: e.minute, who });
      }
    }
    for (const a of assists.sort(byMinute).slice(0, g.us)) bump(assisters, a.who);

    // Spielverlauf nur, wenn jedes Tor mit Minute eingetragen ist und die Reihenfolge eindeutig ist.
    const complete = ourGoals.length === g.us && theirMinutes.length === g.them;
    const ourMinutes = ourGoals.map((e) => Math.round(e.minute));
    const ambiguous = ourMinutes.some((m) => theirMinutes.includes(m));
    if (complete && !ambiguous) {
      turnaroundBasis += 1;
      const timeline = [
        ...ourMinutes.map((minute) => ({ minute, side: "us" as const })),
        ...theirMinutes.map((minute) => ({ minute, side: "them" as const })),
      ].sort(byMinute);
      let us = 0;
      let them = 0;
      let trailed = false;
      let led = false;
      for (const goal of timeline) {
        if (goal.side === "us") us += 1;
        else them += 1;
        if (us < them) trailed = true;
        if (us > them) led = true;
      }
      if (trailed && g.result !== "N") pointsAfterBehind += 1;
      if (led && g.result !== "S") leadsLost += 1;
    }
  }

  const totalGoals = goalsFor + goalsAgainst;
  const reliable = totalGoals >= TIMING_MIN_GOALS && withMinute / totalGoals >= TIMING_MIN_SHARE;
  // Eine Viertelstunde sticht nur heraus, wenn sie allein vorn liegt.
  const standout = (value: (p: PhaseGoals) => number): PhaseGoals | null => {
    const top = Math.max(...phases.map(value));
    const leaders = phases.filter((p) => value(p) === top);
    return top > 0 && leaders.length === 1 ? leaders[0] : null;
  };
  const strongest = standout((p) => p.for);
  const weakest = standout((p) => p.against);
  const half = (from: number, to: number) => ({
    for: phases.slice(from, to).reduce((sum, p) => sum + p.for, 0),
    against: phases.slice(from, to).reduce((sum, p) => sum + p.against, 0),
  });
  const halves = { first: half(0, 3), second: half(3, 6) };

  // Einsätze: Startelf oder eingewechselt, je Spiel einmal
  const appearanceKeys = new Set<string>();
  const appearances = new Map<string, Leader>();
  const lineupGames = new Set<string>();
  for (const l of lineups) {
    if (!gameIds.has(l.match_id)) continue;
    lineupGames.add(l.match_id);
    if (!l.player_id || !(l.starting || num(l.subbed_in_min) !== null)) continue;
    const once = `${l.match_id}:${l.player_id}`;
    if (appearanceKeys.has(once)) continue;
    appearanceKeys.add(once);
    bump(appearances, resolve(l.player_id, null));
  }

  // Schätzwerte aus Fotos: nur mit Einwilligung, Laufstrecke ab zwei Spielen, Tempo plausibel
  const consented = new Set(players.filter((p) => p.tracking_consent_status === "granted").map((p) => p.id));
  const kmSum = new Map<string, { sum: number; n: number }>();
  const speed = new Map<string, Leader>();
  for (const s of stats) {
    if (!s.player_id || !consented.has(s.player_id) || !gameIds.has(s.match_id)) continue;
    const km = num(s.distance_km);
    if (km !== null && km > 0 && km < 20) {
      const entry = kmSum.get(s.player_id) ?? { sum: 0, n: 0 };
      entry.sum += km;
      entry.n += 1;
      kmSum.set(s.player_id, entry);
    }
    const kmh = num(s.top_speed_kmh);
    if (kmh !== null && kmh > 0 && kmh < 40) {
      const who = resolve(s.player_id, null);
      if (who && kmh > (speed.get(who.key)?.value ?? 0)) speed.set(who.key, { ...who, value: kmh });
    }
  }
  const kmLeaders = new Map<string, Leader>();
  for (const [id, { sum, n }] of kmSum) {
    const who = resolve(id, null);
    if (who && n >= 2) kmLeaders.set(who.key, { ...who, value: sum / n });
  }
  const oneDecimal = (v: number) => Math.round(v * 10) / 10;
  const estimates = { km: topLeaders(kmLeaders, oneDecimal), speed: topLeaders(speed, Math.round) };

  return {
    games: results.length,
    withoutScore,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    points: wins * 3 + draws,
    cleanSheets: results.filter((g) => g.them === 0).length,
    results,
    bestWin,
    longestUnbeaten,
    goalTiming: totalGoals > 0 ? { phases, withMinute, total: totalGoals, reliable, strongest, weakest, halves } : null,
    turnarounds: turnaroundBasis > 0 ? { basis: turnaroundBasis, pointsAfterBehind, leadsLost } : null,
    scorers: topLeaders(scorers),
    assisters: topLeaders(assisters),
    appearances: lineupGames.size > 0 ? { leaders: topLeaders(appearances), basis: lineupGames.size } : null,
    estimates: estimates.km.length || estimates.speed.length ? estimates : null,
  };
}

// ---------------------------------------------------------------------------
// Teilen (nur Mannschaftszahlen, keine Namen)

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function reviewShareText(review: SeasonReview, season: Season, clubName: string | null | undefined, ongoing: boolean): string {
  const who = clubName?.trim() ? `${clubName.trim()}, ` : "";
  const parts = [
    `${who}Saison ${season.label}${ongoing ? " bisher" : ""}: ${plural(review.games, "Spiel", "Spiele")}, ${plural(review.wins, "Sieg", "Siege")}, ${review.draws} Unentschieden, ${plural(review.losses, "Niederlage", "Niederlagen")}.`,
    `Tore ${review.goalsFor}:${review.goalsAgainst}, ${plural(review.points, "Punkt", "Punkte")}.`,
  ];
  if (review.bestWin) parts.push(`Höchster Sieg: ${review.bestWin.us}:${review.bestWin.them} gegen ${review.bestWin.opponent}.`);
  if (review.longestUnbeaten >= 2) parts.push(`Längste Serie ohne Niederlage: ${plural(review.longestUnbeaten, "Spiel", "Spiele")}.`);
  return parts.join(" ");
}
