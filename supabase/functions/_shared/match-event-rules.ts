// Regeln für das Speichern von Spielereignissen – genau einmal, für beide Wege:
// Helfer-Handy (Edge Function camera-ops) und Trainer-Handy (Frontend, src/lib/match-events.ts).
//
// Ohne Importe und ohne Seiteneffekte, damit Deno und Vite dieselbe Datei nutzen können.

/** Alle Werte des Datenbank-Enums match_event_type, die ein Mensch am Spielfeldrand eintragen kann. */
export const LOGGABLE_EVENT_TYPES = [
  "goal", "own_goal", "conceded_goal", "assist", "shot", "shot_on_target", "blocked_shot", "save",
  "corner", "free_kick", "penalty", "throw_in", "set_piece", "kickoff", "offside", "handball",
  "foul", "yellow_card", "yellow_red_card", "red_card", "substitution", "injury", "drink_break",
  "counter_attack", "clearance", "bad_pass", "lost_duel", "won_duel", "dribble", "cross", "header",
  "tackle", "interception", "ball_recovery",
] as const;

const LOGGABLE = new Set<string>(LOGGABLE_EVENT_TYPES);
/** Ältere App-Stände und die Spracherkennung kennen Namen, die es in der Datenbank nicht gibt. */
const ALIASES: Record<string, string> = { shot_off_target: "shot" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export interface EventInput {
  /** Vom Handy vergeben: Wiederholungen nach einem Funkloch erzeugen so nie eine zweite Zeile. */
  id: string;
  event_type: string;
  team: "home" | "away";
  minute: number;
  /** Zeitpunkt des Tippens (ISO), nicht der Ankunft auf dem Server. */
  occurred_at: string;
  player_id: string | null;
  player_name: string | null;
  related_player_id: string | null;
  related_player_name: string | null;
  notes: string | null;
}

export type PlayerFields = Pick<EventInput, "player_id" | "player_name" | "related_player_id" | "related_player_name">;

export interface StoredEvent extends PlayerFields {
  id: string;
  match_id: string;
  created_at: string;
  notes?: string | null;
}

export interface RosterRow {
  id: string;
  team: string;
  player_id: string | null;
  player_name: string | null;
  shirt_number: number | null;
}

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, max);
  return trimmed || null;
};

/** Prüft eine Helfer-Eingabe. Gibt bei unbrauchbaren Daten eine verständliche Meldung zurück. */
export function parseEventInput(
  payload: Record<string, unknown>,
  now: number,
  newId: () => string,
): { value: EventInput } | { error: string } {
  const rawType = typeof payload.event_type === "string" ? payload.event_type : "";
  const event_type = ALIASES[rawType] ?? rawType;
  if (!LOGGABLE.has(event_type)) return { error: "Unbekanntes Ereignis" };

  const minute = payload.minute === null || payload.minute === "" ? NaN : Number(payload.minute);
  if (!Number.isFinite(minute) || minute < 0 || minute > 200) return { error: "Ungültige Spielminute" };

  const team = payload.team ?? "home";
  if (team !== "home" && team !== "away") return { error: "Ungültiges Team" };

  if (payload.client_event_id !== undefined && !(typeof payload.client_event_id === "string" && UUID_RE.test(payload.client_event_id))) {
    return { error: "Ungültige Ereignis-Kennung" };
  }

  // Alter statt Uhrzeit: Eine falsch gestellte Handy-Uhr verschiebt das Ereignis dann nicht.
  const age = Number(payload.age_ms ?? 0);
  const safeAge = Number.isFinite(age) ? Math.min(Math.max(age, 0), MAX_AGE_MS) : 0;

  return {
    value: {
      id: typeof payload.client_event_id === "string" ? payload.client_event_id.toLowerCase() : newId(),
      event_type,
      team,
      minute: Math.round(minute),
      occurred_at: new Date(now - safeAge).toISOString(),
      player_id: null,
      player_name: text(payload.player_name, 80),
      related_player_id: null,
      related_player_name: text(payload.related_player_name, 80),
      notes: text(payload.notes, 300),
    },
  };
}

const norm = (value: string | null | undefined) =>
  (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Findet den Spieler in der Aufstellung: Zeilen-ID vor Trikotnummer vor Name.
 * Ein Nachname zählt nur, wenn er im Team eindeutig ist – lieber kein Treffer als der falsche.
 */
export function findInRoster(
  roster: RosterRow[],
  team: "home" | "away",
  who: { lineupId?: unknown; number?: unknown; name?: string | null },
): RosterRow | null {
  const own = roster.filter((r) => r.team === team);
  if (typeof who.lineupId === "string") return own.find((r) => r.id === who.lineupId) ?? null;

  const name = norm(who.name);
  const byName = name
    ? own.filter((r) => norm(r.player_name) === name)
    : [];
  const byLastName = name && byName.length === 0
    ? own.filter((r) => norm(r.player_name).split(" ").pop() === name)
    : [];
  const named = byName.length ? byName : byLastName;
  if (named.length === 1) return named[0];

  // Nummer nur, wenn kein Name genannt wurde oder sie einen von mehreren Namensvettern bestimmt.
  if (typeof who.number === "number") {
    const pool = name ? named : own;
    const byNumber = pool.filter((r) => r.shirt_number === who.number);
    if (byNumber.length === 1) return byNumber[0];
  }
  return null;
}

/**
 * Wie weit zwei Meldungen auseinanderliegen dürfen, um als dasselbe Ereignis zu gelten.
 * Tore, Elfmeter und Platzverweise tippen mehrere Leute oft erst nach dem Jubel;
 * zwei echte kurz hintereinander gibt es praktisch nicht. Ecken und Fouls folgen schneller.
 */
export function dedupWindowMs(eventType: string): number {
  return ["goal", "own_goal", "penalty", "red_card", "yellow_red_card"].includes(eventType) ? 25_000 : 8_000;
}

function samePerson(aId: string | null, aName: string | null, bId: string | null, bName: string | null): boolean | null {
  if (aId && bId) return aId === bId;
  if (aName && bName) return norm(aName) === norm(bName);
  return null; // mindestens eine Seite ohne Angabe
}

/**
 * Nächstliegende Meldung desselben Ereignisses. Bei Karten, Fouls und Wechseln sind verschiedene
 * Spieler verschiedene Ereignisse. Bei einem Tor sind zwei Namen dagegen nur Uneinigkeit über den
 * Schützen – sonst stünde es nach einem Tor 2:0.
 */
export function pickDuplicate(candidates: StoredEvent[], input: EventInput): StoredEvent | null {
  const at = Date.parse(input.occurred_at);
  const windowMs = dedupWindowMs(input.event_type);
  const onePerMoment = ["goal", "own_goal", "penalty"].includes(input.event_type);
  const gap = (c: StoredEvent) => Math.abs(Date.parse(c.created_at) - at);
  return candidates
    .filter((c) => gap(c) <= windowMs)
    .filter((c) => onePerMoment || samePerson(c.player_id, c.player_name, input.player_id, input.player_name) !== false)
    .filter((c) => onePerMoment || samePerson(c.related_player_id, c.related_player_name, input.related_player_id, input.related_player_name) !== false)
    .sort((a, b) => gap(a) - gap(b))[0] ?? null;
}

/**
 * Welche Spielerangaben die gespeicherte Zeile noch bekommen soll.
 * Dieselbe Eingabe (gleiche ID) darf korrigieren, eine fremde nur Lücken füllen.
 */
export function playerPatch(stored: StoredEvent, input: EventInput, overwrite: boolean): Partial<PlayerFields> {
  const patch: Partial<PlayerFields> = {};
  if (input.player_name && (overwrite || !stored.player_name) && (input.player_name !== stored.player_name || input.player_id !== stored.player_id)) {
    patch.player_id = input.player_id;
    patch.player_name = input.player_name;
  }
  if (input.related_player_name && (overwrite || !stored.related_player_name)
    && (input.related_player_name !== stored.related_player_name || input.related_player_id !== stored.related_player_id)) {
    patch.related_player_id = input.related_player_id;
    patch.related_player_name = input.related_player_name;
  }
  return patch;
}

/** Nur was gebraucht wird; Trainer- und Server-Client sind verschieden typisiert. */
// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from(table: string): any };

const COLUMNS = "id, match_id, created_at, player_id, player_name, related_player_id, related_player_name, notes";

/**
 * Speichert ein Ereignis genau einmal. Wirft bei Datenbankfehlern, damit der Aufrufer
 * es behalten und erneut senden kann.
 */
export async function saveMatchEvent(db: Db, matchId: string, input: EventInput): Promise<{ id: string; deduplicated: boolean }> {
  const enrich = async (stored: StoredEvent, overwrite: boolean) => {
    const patch = playerPatch(stored, input, overwrite);
    if (Object.keys(patch).length === 0) return;
    const { error } = await db.from("match_events").update(patch).eq("id", stored.id).eq("match_id", matchId);
    if (error) throw error;
  };

  const own = await db.from("match_events").select(COLUMNS).eq("id", input.id).eq("match_id", matchId).maybeSingle();
  if (own.error) throw own.error;
  if (own.data) {
    await enrich(own.data as StoredEvent, true);
    return { id: input.id, deduplicated: false };
  }

  const at = Date.parse(input.occurred_at);
  const windowMs = dedupWindowMs(input.event_type);
  const near = await db
    .from("match_events")
    .select(COLUMNS)
    .eq("match_id", matchId)
    .eq("event_type", input.event_type)
    .eq("team", input.team)
    .gte("created_at", new Date(at - windowMs).toISOString())
    .lte("created_at", new Date(at + windowMs).toISOString());
  if (near.error) throw near.error;
  const duplicate = pickDuplicate((near.data ?? []) as StoredEvent[], input);
  if (duplicate) {
    await enrich(duplicate, false);
    return { id: duplicate.id, deduplicated: true };
  }

  const { occurred_at, ...row } = input;
  const { error } = await db.from("match_events").insert({ ...row, match_id: matchId, created_at: occurred_at });
  // 23505: dieselbe Eingabe kam parallel schon an.
  if (error && error.code !== "23505") throw error;
  return { id: input.id, deduplicated: false };
}
