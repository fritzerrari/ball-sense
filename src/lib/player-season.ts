/**
 * Saison eines Spielers aus dem, was wirklich eingetragen wurde:
 * Aufstellungen (wer war im Kader) und Spielereignisse (Tore, Vorlagen, Karten).
 * Werte aus den Spielfotos (Laufstrecke, Tempo) stehen getrennt als Schätzung,
 * weil Einzelbilder im Abstand von 15–60 s keine echten Laufwege messen.
 */
import { resultOf, type MatchResult } from "@/lib/match-result";

export interface SeasonMatchInfo {
  id: string;
  date: string | null;
  kickoff?: string | null;
  status?: string | null;
  away_club_name?: string | null;
  home_score?: number | null;
  away_score?: number | null;
  match_type?: string | null;
}

export interface SeasonLineup {
  match_id: string;
  starting?: boolean | null;
  subbed_in_min?: number | null;
  subbed_out_min?: number | null;
  matches?: SeasonMatchInfo | null;
}

export interface SeasonEvent {
  id: string;
  match_id: string;
  event_type: string;
  minute?: number | null;
  player_id?: string | null;
  related_player_id?: string | null;
  matches?: SeasonMatchInfo | null;
}

export interface SeasonStat {
  match_id: string;
  goals?: number | null;
  assists?: number | null;
  yellow_cards?: number | null;
  red_cards?: number | null;
  pass_accuracy?: number | null;
  duels_won?: number | null;
  duels_total?: number | null;
  rating?: number | null;
  distance_km?: number | null;
  top_speed_kmh?: number | null;
  sprint_count?: number | null;
  heatmap_grid?: unknown;
  raw_metrics?: unknown;
  matches?: SeasonMatchInfo | null;
}

export interface SeasonMatchRow {
  matchId: string;
  date: string | null;
  opponent: string;
  homeScore: number | null;
  awayScore: number | null;
  result: MatchResult | null;
  /** "start" = Startelf, "sub" = eingewechselt, "squad" = im Kader, null = ohne Aufstellung */
  role: "start" | "sub" | "squad" | null;
  subbedInMin: number | null;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
}

export interface PlayerSeason {
  appearances: number;
  starts: number;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  matches: SeasonMatchRow[];
  /** Nur gefüllt, wenn eine Quelle (z. B. Import) solche Werte geliefert hat. */
  measured: { passAccuracy: number | null; duelRate: number | null; rating: number | null };
  /** Aus Spielfotos geschätzt – nur mit Hinweis zeigen. */
  estimates: { matches: number; avgKm: number | null; topSpeedKmh: number | null; sprints: number | null } | null;
  heatmap: { grids: number[][][]; photos: number } | null;
}

const GOAL = new Set(["goal"]);
const ASSIST = new Set(["assist"]);
const YELLOW = new Set(["yellow_card"]);
const RED = new Set(["red_card", "yellow_red_card"]);

function happened(match: SeasonMatchInfo | null | undefined, now: Date): boolean {
  if (!match) return false;
  if (match.match_type === "training") return false;
  if (match.status === "done") return true;
  if (!match.date) return false;
  const kickoff = new Date(`${match.date}T${(match.kickoff ?? "12:00").slice(0, 5)}:00`);
  return Number.isFinite(kickoff.getTime()) && kickoff.getTime() < now.getTime();
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return null;
  return present.reduce((a, b) => a + b, 0) / present.length;
}

function isGrid(value: unknown): value is number[][] {
  return Array.isArray(value) && value.length > 0 && value.every((row) => Array.isArray(row));
}

export function buildPlayerSeason({
  playerId,
  lineups,
  events,
  stats,
  now = new Date(),
}: {
  playerId: string;
  lineups: SeasonLineup[];
  events: SeasonEvent[];
  stats: SeasonStat[];
  now?: Date;
}): PlayerSeason {
  const info = new Map<string, SeasonMatchInfo>();
  for (const row of [...lineups, ...events, ...stats]) {
    if (row.matches?.id && !info.has(row.match_id)) info.set(row.match_id, row.matches);
  }

  const rows = new Map<string, SeasonMatchRow>();
  const rowFor = (matchId: string): SeasonMatchRow | null => {
    const match = info.get(matchId);
    if (!happened(match, now)) return null;
    let row = rows.get(matchId);
    if (!row) {
      row = {
        matchId,
        date: match?.date ?? null,
        opponent: match?.away_club_name?.trim() || "Gegner offen",
        homeScore: num(match?.home_score),
        awayScore: num(match?.away_score),
        result: resultOf(match?.home_score, match?.away_score),
        role: null,
        subbedInMin: null,
        goals: 0,
        assists: 0,
        yellow: 0,
        red: 0,
      };
      rows.set(matchId, row);
    }
    return row;
  };

  for (const l of lineups) {
    const row = rowFor(l.match_id);
    if (!row) continue;
    const subIn = num(l.subbed_in_min);
    row.role = l.starting ? "start" : subIn !== null ? "sub" : "squad";
    row.subbedInMin = subIn;
  }

  const seenEvents = new Set<string>();
  for (const e of events) {
    if (seenEvents.has(e.id)) continue;
    seenEvents.add(e.id);
    const row = rowFor(e.match_id);
    if (!row) continue;
    // Per Name gefundene Ereignisse bekommen im Hook die Spieler-ID; Ereignisse nur mit
    // related_player_id (z. B. Vorlage zu einem Tor ohne Torschützen) zählen nicht als eigenes Tor.
    const own = e.player_id === playerId;
    if (own && GOAL.has(e.event_type)) row.goals += 1;
    if (own && ASSIST.has(e.event_type)) row.assists += 1;
    if (own && YELLOW.has(e.event_type)) row.yellow += 1;
    if (own && RED.has(e.event_type)) row.red += 1;
    // Eingewechselt laut Wechsel-Ereignis (erste Einwechslung zählt, Startelf bleibt Startelf).
    if (e.event_type === "substitution" && e.related_player_id === playerId && row.role !== "start") {
      const minute = num(e.minute);
      row.role = "sub";
      if (minute !== null) row.subbedInMin = row.subbedInMin === null ? minute : Math.min(row.subbedInMin, minute);
    }
    // Vorlage am Tor-Ereignis hinterlegt (Torschütze ist dann jemand anderes).
    if (GOAL.has(e.event_type) && e.related_player_id === playerId && e.player_id !== playerId) row.assists += 1;
  }

  // Importierte Werte (z. B. aus einer Liga-Schnittstelle) nur ergänzen, nie doppelt zählen.
  for (const s of stats) {
    const row = rowFor(s.match_id);
    if (!row) continue;
    row.goals = Math.max(row.goals, num(s.goals) ?? 0);
    row.assists = Math.max(row.assists, num(s.assists) ?? 0);
    row.yellow = Math.max(row.yellow, num(s.yellow_cards) ?? 0);
    row.red = Math.max(row.red, num(s.red_cards) ?? 0);
  }

  const matches = [...rows.values()].sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
  const played = matches.filter((m) => m.role !== null || m.goals + m.assists + m.yellow + m.red > 0);

  const playedStats = stats.filter((s) => happened(info.get(s.match_id), now));
  const duelRates = playedStats.map((s) => {
    const total = num(s.duels_total);
    return total && total > 0 ? ((num(s.duels_won) ?? 0) / total) * 100 : null;
  });
  const measured = {
    passAccuracy: average(playedStats.map((s) => num(s.pass_accuracy))),
    duelRate: average(duelRates),
    rating: average(playedStats.map((s) => num(s.rating))),
  };

  const estimateRows = playedStats.filter((s) => num(s.distance_km) !== null || num(s.top_speed_kmh) !== null || num(s.sprint_count) !== null);
  const estimates = estimateRows.length
    ? {
        matches: estimateRows.length,
        avgKm: average(estimateRows.map((s) => num(s.distance_km))),
        topSpeedKmh: estimateRows.reduce<number | null>((max, s) => {
          const v = num(s.top_speed_kmh);
          return v === null ? max : max === null ? v : Math.max(max, v);
        }, null),
        sprints: estimateRows.reduce<number | null>((sum, s) => {
          const v = num(s.sprint_count);
          return v === null ? sum : (sum ?? 0) + v;
        }, null),
      }
    : null;

  const grids = playedStats.map((s) => s.heatmap_grid).filter(isGrid);
  const photos = playedStats.reduce((sum, s) => {
    const raw = s.raw_metrics as { sample_count?: unknown } | null | undefined;
    return sum + (num(raw?.sample_count) ?? 0);
  }, 0);

  return {
    appearances: played.filter((m) => m.role !== null).length,
    starts: played.filter((m) => m.role === "start").length,
    goals: played.reduce((n, m) => n + m.goals, 0),
    assists: played.reduce((n, m) => n + m.assists, 0),
    yellow: played.reduce((n, m) => n + m.yellow, 0),
    red: played.reduce((n, m) => n + m.red, 0),
    matches: played,
    measured,
    estimates,
    heatmap: grids.length ? { grids, photos } : null,
  };
}

/** Für die Namenssuche in PostgREST: % und _ sind Platzhalter und müssen maskiert werden. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
