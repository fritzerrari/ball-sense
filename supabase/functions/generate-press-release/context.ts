/**
 * Was ein Pressetext enthalten darf. Seiteneffektfrei, damit die Regeln ohne Server getestet werden.
 *
 * - Nur eingetragene Ereignisse (Tore, Vorlagen, Karten, Wechsel) mit Minute und Name.
 *   Keine Notizen: freie Texte können Verletzungen oder andere private Angaben enthalten.
 * - Keine Werte aus den Spielfotos (Laufwerte, Noten, Zweikämpfe): die sind Schätzungen
 *   und gehören nicht in eine Veröffentlichung.
 * - Zitate: eigene Zitate werden wörtlich übernommen. Zitatvorschläge der KI werden als
 *   `suggested: true` gespeichert und von der App getrennt angezeigt, nie mit exportiert.
 */

export type Tone = "neutral" | "enthusiastic" | "analytical";
export type Length = "short" | "medium" | "long";
export type Kind = "pre_match" | "post_match";

export const FINISHED_STATUSES = ["done", "completed", "complete"];

export interface PressQuote {
  author: string;
  text: string;
  suggested: boolean;
}

export function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Eigene Zitate aus der Anfrage: höchstens zwei, mit Text, Länge begrenzt. */
export function givenQuotes(raw: unknown): Array<{ author: string; text: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((q) => ({ author: clip(q?.author, 80) || "Trainer", text: clip(q?.text, 500) }))
    .filter((q) => q.text.length > 5)
    .slice(0, 2);
}

export function storedQuotes(given: Array<{ author: string; text: string }>, suggested: unknown): PressQuote[] {
  if (given.length > 0) return given.map((q) => ({ ...q, suggested: false }));
  if (!Array.isArray(suggested)) return [];
  return suggested
    .map((q) => ({ author: clip(q?.author, 80), text: clip(q?.text, 500) }))
    .filter((q) => q.author && q.text)
    .slice(0, 2)
    .map((q) => ({ ...q, suggested: true }));
}

export interface EventRow {
  minute?: number | null;
  team?: string | null;
  event_type?: string | null;
  player_name?: string | null;
  related_player_name?: string | null;
  verified?: boolean | null;
  notes?: string | null;
}

/** Ereignisse für den Spielbericht, ohne Notizen. */
export function eventsForPress(events: EventRow[] | null | undefined) {
  return (events ?? [])
    .filter((e) => typeof e.minute === "number" && typeof e.event_type === "string")
    .map((e) => ({
      minute: e.minute as number,
      team: e.team ?? null,
      type: e.event_type as string,
      player: e.player_name ?? null,
      related_player: e.related_player_name ?? null,
      verified: e.verified ?? false,
    }));
}
