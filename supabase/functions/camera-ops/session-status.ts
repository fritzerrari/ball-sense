/**
 * Reine Hilfsfunktionen für Helfer-Sitzungen (ohne Netzwerk, testbar).
 *
 * - Rollen: Was ein Helfer beim Beitritt gewählt hat.
 * - Befehle: Warteschlange Trainer → Helfer. Früher gab es nur einen Platz;
 *   ein späterer „Anstupsen“ überschrieb dabei einen noch nicht abgeholten
 *   „2. Halbzeit“-Befehl.
 * - Status: Was der Helfer per Heartbeat meldet (Rolle, Zustand, Lücken, Akku).
 * - Zeiten: Helfer dürfen Spielzeiten nur setzen, solange sie noch leer sind.
 *   Vorher überschrieb ein später beitretender Helfer den Anpfiff des Trainers.
 */

export type CameraRole = "overview" | "scenes" | "events";
export const CAMERA_ROLES: readonly CameraRole[] = ["overview", "scenes", "events"];

export function normalizeRole(value: unknown): CameraRole | null {
  return typeof value === "string" && (CAMERA_ROLES as readonly string[]).includes(value)
    ? value as CameraRole
    : null;
}

// ── Befehle ─────────────────────────────────────────────────────────────

export type HelperCommand = "start" | "halftime" | "stop" | "ping";
export const HELPER_COMMANDS: readonly HelperCommand[] = ["start", "halftime", "stop", "ping"];
export interface QueuedCommand {
  c: HelperCommand;
  /** Zeitpunkt in ms; dient dem Helfer als eindeutige Kennung (keine Doppel-Ausführung). */
  at: number;
}

const MAX_QUEUE = 8;

export function isHelperCommand(value: unknown): value is HelperCommand {
  return typeof value === "string" && (HELPER_COMMANDS as readonly string[]).includes(value);
}

/**
 * Liest die Spalte `command`. Neue Einträge sind ein JSON-Array, alte ein
 * einzelnes Wort ("start"). Alte Einträge bekommen den Lesezeitpunkt als Kennung.
 */
export function parseCommandQueue(raw: unknown, now: number): QueuedCommand[] {
  if (typeof raw !== "string" || raw.trim() === "") return [];
  const text = raw.trim();
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((entry): entry is QueuedCommand =>
          !!entry && typeof entry === "object" && isHelperCommand((entry as QueuedCommand).c)
          && Number.isFinite((entry as QueuedCommand).at))
        .map((entry) => ({ c: entry.c, at: Math.round(entry.at) }))
        .sort((a, b) => a.at - b.at)
        .slice(-MAX_QUEUE);
    } catch {
      return [];
    }
  }
  return isHelperCommand(text) ? [{ c: text, at: now }] : [];
}

/** Hängt einen Befehl an. Gleiche Befehle direkt hintereinander und alte „Anstupsen“ fallen weg. */
export function enqueueCommand(queue: QueuedCommand[], command: HelperCommand, now: number): QueuedCommand[] {
  const lastAt = queue.length > 0 ? queue[queue.length - 1].at : -Infinity;
  const at = Math.max(Math.round(now), lastAt + 1);
  let next = command === "ping" ? queue.filter((entry) => entry.c !== "ping") : [...queue];
  if (next.length > 0 && next[next.length - 1].c === command) {
    next[next.length - 1] = { c: command, at };
  } else {
    next.push({ c: command, at });
  }
  while (next.length > MAX_QUEUE) {
    const pingIndex = next.findIndex((entry) => entry.c === "ping");
    next = pingIndex >= 0 && pingIndex < next.length - 1
      ? next.filter((_, index) => index !== pingIndex)
      : next.slice(1);
  }
  return next;
}

export function serializeCommandQueue(queue: QueuedCommand[]): string | null {
  return queue.length > 0 ? JSON.stringify(queue) : null;
}

/** Für ältere Helfer-Apps, die nur ein einzelnes Wort verstehen: der jüngste echte Befehl. */
export function legacyCommand(queue: QueuedCommand[]): Exclude<HelperCommand, "ping"> | null {
  for (let index = queue.length - 1; index >= 0; index--) {
    const entry = queue[index];
    if (entry.c !== "ping") return entry.c;
  }
  return null;
}

// ── Status ──────────────────────────────────────────────────────────────

const PHASES = new Set([
  "setup", "ready", "waiting_auth", "recording", "halftime_pause", "stopped",
  "analyzing", "done", "left", "events_only",
]);
const HEALTH_CONDITIONS = new Set(["ok", "covered", "frozen", "no_video", "hidden", "recovering"]);
const GAP_REASONS = new Set(["hidden", "camera_lost", "frozen", "covered", "no_video"]);

function finiteNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export interface StatusPayload {
  phase?: unknown;
  frame_count?: unknown;
  thumbnail?: unknown;
  device_label?: unknown;
  role?: unknown;
  health?: unknown;
  gaps?: unknown;
  battery?: unknown;
  last_frame_at?: unknown;
}

const MAX_THUMBNAIL_CHARS = 60_000; // ~45 KB Bild; ein 160×90-Vorschaubild hat 3–8 KB.

/**
 * Baut den neuen `status_data`-Stand. Werte, die der Heartbeat nicht mitschickt
 * (Vorschaubild, Rolle, Gerätename, Lücken), bleiben erhalten.
 */
export function buildStatusData(
  existing: Record<string, unknown> | null | undefined,
  payload: StatusPayload,
  nowIso: string,
): Record<string, unknown> {
  const prev = existing && typeof existing === "object" ? existing : {};
  const phase = typeof payload.phase === "string" && PHASES.has(payload.phase) ? payload.phase : "unknown";
  const frameCount = finiteNumber(payload.frame_count);
  const next: Record<string, unknown> = {
    phase,
    frame_count: frameCount !== null ? clamp(Math.round(frameCount), 0, 100_000) : 0,
    updated_at: nowIso,
    synced_frames: finiteNumber(prev.synced_frames) ?? 0,
  };

  const label = typeof payload.device_label === "string" ? payload.device_label.trim().slice(0, 60) : "";
  if (label) next.device_label = label;
  else if (typeof prev.device_label === "string") next.device_label = prev.device_label;

  const role = normalizeRole(payload.role) ?? normalizeRole(prev.role);
  if (role) next.role = role;

  if (typeof payload.thumbnail === "string" && payload.thumbnail.length > 0
    && payload.thumbnail.length <= MAX_THUMBNAIL_CHARS) {
    next.thumbnail = payload.thumbnail;
    next.thumbnail_at = nowIso;
  } else if (typeof prev.thumbnail === "string") {
    next.thumbnail = prev.thumbnail;
    if (typeof prev.thumbnail_at === "string") next.thumbnail_at = prev.thumbnail_at;
  }

  const health = sanitizeHealth(payload.health);
  if (health) next.health = health;

  const gaps = sanitizeGaps(payload.gaps) ?? sanitizeGaps(prev.gaps);
  if (gaps) next.gaps = gaps;

  const battery = finiteNumber(payload.battery);
  if (battery !== null) next.battery = clamp(Math.round(battery), 0, 100);

  const lastFrameAt = finiteNumber(payload.last_frame_at);
  if (lastFrameAt !== null && lastFrameAt > 0) next.last_frame_at = Math.round(lastFrameAt);
  else if (finiteNumber(prev.last_frame_at) !== null) next.last_frame_at = prev.last_frame_at;

  if (phase === "left") {
    next.left_at = typeof prev.left_at === "string" ? prev.left_at : nowIso;
  } else if (typeof prev.left_at === "string" && (phase === "done" || phase === "unknown")) {
    next.left_at = prev.left_at;
  }

  return next;
}

export function sanitizeHealth(value: unknown): { condition: string; since?: number } | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.condition !== "string" || !HEALTH_CONDITIONS.has(raw.condition)) return null;
  const since = finiteNumber(raw.since);
  return since !== null && since > 0 ? { condition: raw.condition, since: Math.round(since) } : { condition: raw.condition };
}

export function sanitizeGaps(value: unknown): {
  count: number;
  total_sec: number;
  last?: { reason: string; started_at: number; seconds: number };
} | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const count = finiteNumber(raw.count);
  const total = finiteNumber(raw.total_sec);
  if (count === null || total === null) return null;
  const result: { count: number; total_sec: number; last?: { reason: string; started_at: number; seconds: number } } = {
    count: clamp(Math.round(count), 0, 10_000),
    total_sec: clamp(Math.round(total), 0, 24 * 3600),
  };
  const last = raw.last as Record<string, unknown> | undefined;
  if (last && typeof last === "object" && typeof last.reason === "string" && GAP_REASONS.has(last.reason)) {
    const startedAt = finiteNumber(last.started_at);
    const seconds = finiteNumber(last.seconds);
    if (startedAt !== null && seconds !== null) {
      result.last = { reason: last.reason, started_at: Math.round(startedAt), seconds: clamp(Math.round(seconds), 0, 24 * 3600) };
    }
  }
  return result;
}

// ── Spielzeiten ─────────────────────────────────────────────────────────

export const START_FIELDS = ["recording_started_at", "h1_started_at", "h2_started_at"] as const;
export const END_FIELDS = ["h1_ended_at", "h2_ended_at", "recording_ended_at"] as const;
export type TimingField = typeof START_FIELDS[number] | typeof END_FIELDS[number];

export interface MatchTiming {
  recording_started_at?: string | null;
  h1_started_at?: string | null;
  h2_started_at?: string | null;
  h1_ended_at?: string | null;
  h2_ended_at?: string | null;
  recording_ended_at?: string | null;
  h2_sides_swapped?: boolean | null;
}

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));
}

/**
 * Welche Zeiten ein Helfer schreiben darf: nur leere Felder. Ein Ende nur,
 * wenn der passende Anfang existiert. Der Seitenwechsel nur, wenn genau dieser
 * Helfer die 2. Halbzeit als Erster startet.
 */
export function helperTimingUpdate(current: MatchTiming, requested: Record<string, unknown>): Record<string, unknown> {
  const update: Record<string, unknown> = {};
  for (const field of START_FIELDS) {
    if (isIsoDate(requested[field]) && !current[field]) update[field] = requested[field];
  }
  const startedH1 = !!current.h1_started_at || !!update.h1_started_at;
  const startedH2 = !!current.h2_started_at || !!update.h2_started_at;
  if (isIsoDate(requested.h1_ended_at) && startedH1 && !current.h1_ended_at) update.h1_ended_at = requested.h1_ended_at;
  if (isIsoDate(requested.h2_ended_at) && startedH2 && !current.h2_ended_at) update.h2_ended_at = requested.h2_ended_at;
  if (isIsoDate(requested.recording_ended_at) && !current.recording_ended_at) {
    update.recording_ended_at = requested.recording_ended_at;
  }
  if (typeof requested.h2_sides_swapped === "boolean" && update.h2_started_at) {
    update.h2_sides_swapped = requested.h2_sides_swapped;
  }
  return update;
}

// ── Spielstand für Helfer ───────────────────────────────────────────────

export interface HelperMatchState {
  event_lead_only: boolean;
  h1_started_at: string | null;
  h1_ended_at: string | null;
  h2_started_at: string | null;
  h2_ended_at: string | null;
  recording_ended_at: string | null;
  away_club_name: string | null;
  home_club_name?: string | null;
}

/**
 * Helfer sind nicht eingeloggt und dürfen `matches` nicht lesen (RLS).
 * Deshalb liefert der Heartbeat die Angaben, die sie brauchen.
 */
export function helperMatchState(match: Record<string, unknown> | null | undefined, homeClubName?: string | null): HelperMatchState | null {
  if (!match) return null;
  const pp = (match.processing_progress && typeof match.processing_progress === "object")
    ? match.processing_progress as Record<string, unknown>
    : {};
  const asIso = (value: unknown) => (isIsoDate(value) ? value : null);
  const state: HelperMatchState = {
    event_lead_only: pp.event_lead_only === true,
    h1_started_at: asIso(match.h1_started_at),
    h1_ended_at: asIso(match.h1_ended_at),
    h2_started_at: asIso(match.h2_started_at),
    h2_ended_at: asIso(match.h2_ended_at),
    recording_ended_at: asIso(match.recording_ended_at),
    away_club_name: typeof match.away_club_name === "string" ? match.away_club_name : null,
  };
  if (homeClubName !== undefined) state.home_club_name = homeClubName;
  return state;
}
