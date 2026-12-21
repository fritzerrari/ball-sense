/**
 * Spielerkarten nur aus echten Daten.
 *
 * - Nur Spieler mit Einwilligung („granted“), die in diesem Spiel nicht aus dem
 *   Tracking ausgenommen sind. Ohne Einwilligung gibt es keine Einzelbewertung.
 * - Nur Spieler mit Werten aus diesem Spiel: Einsatzminuten oder eingetragene Ereignisse.
 * - Keine Laufwerte an die KI (Strecke, Tempo, Sprints). Die zeigt die App nur als Schätzung.
 * - Keine Namen an die KI: jeder Spieler bekommt ein Kürzel (S1, S2, …), die Antwort
 *   wird über das Kürzel wieder dem Spieler zugeordnet.
 * - Belegminuten nur, wenn der Spieler in dieser Minute (±1) ein eingetragenes Ereignis hat.
 * Seiteneffektfrei, damit die Regeln ohne Server getestet werden können.
 */

type Rel<T> = T | T[] | null | undefined;
const one = <T>(r: Rel<T>): T | null => (Array.isArray(r) ? (r[0] ?? null) : (r ?? null));

export interface PlayerRel {
  name?: string | null;
  position?: string | null;
  number?: number | null;
  tracking_consent_status?: string | null;
}

export interface StatsRow {
  player_id: string | null;
  minutes_played?: number | null;
  passes_completed?: number | null;
  passes_total?: number | null;
  duels_won?: number | null;
  duels_total?: number | null;
  goals?: number | null;
  assists?: number | null;
  players?: Rel<PlayerRel>;
}

export interface LineupRow {
  player_id: string | null;
  player_name?: string | null;
  excluded_from_tracking?: boolean | null;
  players?: Rel<PlayerRel>;
}

export interface EventRow {
  minute?: number | null;
  event_type?: string | null;
  player_id?: string | null;
  player_name?: string | null;
}

export interface RosterEntry {
  /** Kürzel für die KI, z. B. „S1“. */
  key: string;
  player_id: string;
  name: string;
  position: string | null;
  minutes: number | null;
  /** Aus den Spielfotos geschätzt, z. B. „12/18“. */
  passes: string | null;
  duels: string | null;
  goals: number;
  assists: number;
  events: { min: number; type: string }[];
}

export interface CardOut {
  player_id: string;
  player_name: string;
  position: string | null;
  strengths: { text: string; evidence_minute?: number }[];
  development_areas: { text: string; situation?: string }[];
  recommended_drill: string;
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const ratio = (a: unknown, b: unknown) => {
  const won = num(a);
  const total = num(b);
  return won !== null && total !== null && total > 0 ? `${won}/${total}` : null;
};

/** Spieler, für die eine Karte erlaubt ist und Daten vorliegen. `withoutConsent` zählt die übrigen eingesetzten Spieler. */
export function buildRoster(
  stats: StatsRow[] | null | undefined,
  lineup: LineupRow[] | null | undefined,
  events: EventRow[] | null | undefined,
): { roster: RosterEntry[]; withoutConsent: number } {
  const excluded = new Set((lineup ?? []).filter((l) => l.player_id && l.excluded_from_tracking).map((l) => l.player_id as string));

  const candidates = new Map<string, { rel: PlayerRel | null; lineupName: string | null; stats: StatsRow | null }>();
  for (const s of stats ?? []) {
    if (!s.player_id) continue;
    const c = candidates.get(s.player_id) ?? { rel: null, lineupName: null, stats: null };
    c.rel = c.rel ?? one(s.players);
    c.stats = c.stats ?? s;
    candidates.set(s.player_id, c);
  }
  for (const l of lineup ?? []) {
    if (!l.player_id) continue;
    const c = candidates.get(l.player_id) ?? { rel: null, lineupName: null, stats: null };
    c.rel = c.rel ?? one(l.players);
    c.lineupName = c.lineupName ?? l.player_name ?? null;
    candidates.set(l.player_id, c);
  }

  const roster: RosterEntry[] = [];
  let withoutConsent = 0;
  for (const [playerId, c] of candidates) {
    const name = (c.rel?.name ?? c.lineupName ?? "").trim();
    const allowed = c.rel?.tracking_consent_status === "granted" && !excluded.has(playerId);
    if (!allowed) {
      withoutConsent += 1;
      continue;
    }
    const own = (events ?? [])
      .filter((e) => (e.player_id ? e.player_id === playerId : name !== "" && norm(e.player_name) === norm(name)))
      .filter((e) => num(e.minute) !== null && typeof e.event_type === "string")
      .map((e) => ({ min: e.minute as number, type: e.event_type as string }))
      .sort((a, b) => a.min - b.min);
    const minutes = num(c.stats?.minutes_played);
    if (!((minutes ?? 0) > 0) && own.length === 0) continue;
    roster.push({
      key: "",
      player_id: playerId,
      name: name || "Spieler",
      position: c.rel?.position ?? null,
      minutes,
      passes: ratio(c.stats?.passes_completed, c.stats?.passes_total),
      duels: ratio(c.stats?.duels_won, c.stats?.duels_total),
      goals: num(c.stats?.goals) ?? 0,
      assists: num(c.stats?.assists) ?? 0,
      events: own,
    });
  }

  // Meiste Spielzeit zuerst, höchstens acht Karten.
  roster.sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0) || b.events.length - a.events.length);
  const top = roster.slice(0, 8).map((r, i) => ({ ...r, key: `S${i + 1}` }));
  return { roster: top, withoutConsent };
}

/** Was die KI sieht: Kürzel statt Namen, keine Laufwerte. */
export function rosterForAi(roster: RosterEntry[]) {
  return roster.map((r) => ({
    spieler: r.key,
    position: r.position,
    einsatzminuten: r.minutes,
    paesse_geschaetzt: r.passes,
    zweikaempfe_geschaetzt: r.duels,
    tore: r.goals,
    vorlagen: r.assists,
    ereignisse: r.events,
  }));
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Antwort der KI prüfen: nur bekannte Kürzel, Belegminuten nur mit Ereignis, leere Karten fallen weg. */
export function cleanCards(raw: unknown, roster: RosterEntry[]): CardOut[] {
  const list = (raw as { players?: unknown })?.players;
  if (!Array.isArray(list)) return [];
  const byKey = new Map(roster.map((r) => [r.key.toLowerCase(), r]));
  const seen = new Set<string>();
  const out: CardOut[] = [];
  for (const item of list) {
    const entry = byKey.get(text((item as { player_key?: unknown })?.player_key).toLowerCase());
    if (!entry || seen.has(entry.player_id)) continue;
    const strengths = (Array.isArray(item.strengths) ? item.strengths : [])
      .map((s: { text?: unknown; evidence_minute?: unknown }) => {
        const t = text(s?.text);
        const m = num(s?.evidence_minute);
        const backed = m !== null && entry.events.some((e) => Math.abs(e.min - m) <= 1);
        return t ? (backed ? { text: t, evidence_minute: m as number } : { text: t }) : null;
      })
      .filter(Boolean)
      .slice(0, 2) as CardOut["strengths"];
    const development_areas = (Array.isArray(item.development_areas) ? item.development_areas : [])
      .map((d: { text?: unknown; situation?: unknown }) => {
        const t = text(d?.text);
        const situation = text(d?.situation);
        return t ? (situation ? { text: t, situation } : { text: t }) : null;
      })
      .filter(Boolean)
      .slice(0, 2) as CardOut["development_areas"];
    if (strengths.length === 0 && development_areas.length === 0) continue;
    seen.add(entry.player_id);
    out.push({
      player_id: entry.player_id,
      player_name: entry.name,
      position: entry.position,
      strengths,
      development_areas,
      recommended_drill: text(item.recommended_drill),
    });
  }
  return out;
}
