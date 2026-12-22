/**
 * Ausgangskorb für Spielereignisse: Tippen ist sofort erledigt, gesendet wird im Hintergrund.
 *
 * - Jede Eingabe bekommt beim Tippen eine feste ID und Uhrzeit. Kommt sie nach einem
 *   Funkloch mehrfach an, bleibt es auf dem Server ein Ereignis (match-event-rules.ts).
 * - Der Korb liegt in localStorage und übersteht Neuladen und App-Wechsel.
 * - Gesendet wird streng der Reihe nach, damit ein Löschen nie sein Ereignis überholt.
 */

export interface LogEntry {
  kind: "log";
  id: string;
  occurredAt: number;
  eventType: string;
  team: "home" | "away";
  minute: number;
  lineupId?: string | null;
  relatedLineupId?: string | null;
  shirtNumber?: number | null;
  playerName?: string | null;
  relatedPlayerName?: string | null;
  notes?: string | null;
}
export interface DeleteEntry { kind: "delete"; id: string }
export interface ConfirmEntry { kind: "confirm"; id: string }
export type OutboxEntry = LogEntry | DeleteEntry | ConfirmEntry;

export interface SendResult { id: string; deduplicated: boolean }

/** Der Server hat endgültig abgelehnt (z. B. ungültige Eingabe): nicht erneut versuchen. */
export class RejectedError extends Error {}

export type OutboxStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface Options {
  key: string;
  send: (entry: OutboxEntry) => Promise<SendResult | null>;
  storage?: OutboxStorage | null;
  /** Wartezeiten zwischen Fehlversuchen; der letzte Wert wiederholt sich. */
  backoffMs?: number[];
}

const BACKOFF = [2_000, 5_000, 15_000, 30_000];

export class EventOutbox {
  private entries: OutboxEntry[];
  private listeners = new Set<(entries: OutboxEntry[]) => void>();
  private settled = new Set<(entry: OutboxEntry, result: SendResult | null, error: Error | null) => void>();
  private running = false;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private send: Options["send"];

  constructor(private readonly options: Options) {
    this.send = options.send;
    this.entries = this.read();
  }

  /** Nach einer neuen Anmeldung mit frischem Zugang weitersenden. */
  setSender(send: Options["send"]) { this.send = send; }

  pending(): OutboxEntry[] { return this.entries; }

  subscribe(listener: (entries: OutboxEntry[]) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  onSettled(listener: (entry: OutboxEntry, result: SendResult | null, error: Error | null) => void): () => void {
    this.settled.add(listener);
    return () => { this.settled.delete(listener); };
  }

  add(entry: OutboxEntry) {
    let next = this.entries;
    if (entry.kind === "log") {
      // Nachtrag (z. B. Torschütze) ersetzt die noch wartende Fassung. Der erste Eintrag
      // kann gerade unterwegs sein und bleibt deshalb stehen.
      next = next.filter((e, i) => !(e.kind === "log" && e.id === entry.id && !(i === 0 && this.running)));
    }
    if (entry.kind === "delete") {
      // Noch nicht Gesendetes gar nicht erst senden. Das Löschen geht trotzdem raus,
      // weil eine frühere Fassung ohne Antwort angekommen sein kann.
      next = next.filter((e, i) => e.id !== entry.id || (i === 0 && this.running));
    }
    this.commit([...next, entry]);
    this.wake();
  }

  /** Sofort versuchen (Netz wieder da, App im Vordergrund). */
  wake() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    void this.flush();
  }

  async flush(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.entries.length > 0) {
        const entry = this.entries[0];
        let result: SendResult | null = null;
        let rejected: Error | null = null;
        try {
          result = await this.send(entry);
        } catch (error) {
          if (!(error instanceof RejectedError)) {
            this.schedule();
            return;
          }
          rejected = error;
        }
        this.failures = 0;
        this.commit(this.entries.filter((e) => e !== entry));
        this.settled.forEach((listener) => listener(entry, result, rejected));
      }
    } finally {
      this.running = false;
    }
  }

  private schedule() {
    const steps = this.options.backoffMs ?? BACKOFF;
    const wait = steps[Math.min(this.failures, steps.length - 1)];
    this.failures += 1;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, wait);
  }

  private commit(entries: OutboxEntry[]) {
    this.entries = entries;
    try {
      if (entries.length === 0) this.options.storage?.removeItem(this.options.key);
      else this.options.storage?.setItem(this.options.key, JSON.stringify(entries));
    } catch { /* Speicher voll oder gesperrt: Der Korb lebt dann nur im Arbeitsspeicher. */ }
    this.listeners.forEach((listener) => listener(entries));
  }

  private read(): OutboxEntry[] {
    try {
      const parsed = JSON.parse(this.options.storage?.getItem(this.options.key) ?? "[]");
      return Array.isArray(parsed)
        ? parsed.filter((e) => e && typeof e.id === "string" && ["log", "delete", "confirm"].includes(e.kind))
        : [];
    } catch {
      return [];
    }
  }
}

/** UUID auch auf älteren Handys: Die Datenbank akzeptiert als Ereignis-ID nur dieses Format. */
export function newEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
