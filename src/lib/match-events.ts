import { supabase } from "@/integrations/supabase/client";
import {
  EventOutbox,
  RejectedError,
  type LogEntry,
  type OutboxEntry,
  type SendResult,
} from "@/lib/event-outbox";
import { findInRoster, saveMatchEvent, type EventInput, type RosterRow } from "../../supabase/functions/_shared/match-event-rules";

/**
 * Speichern von Spielereignissen. Trainer (Login) und Helfer (Kamera-Session) nutzen
 * denselben Ausgangskorb und dieselben Regeln; nur der Transport unterscheidet sich.
 */

export interface SquadPlayer extends RosterRow { starting: boolean }

const SEND_TIMEOUT_MS = 12_000;

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Zeitüberschreitung")), SEND_TIMEOUT_MS);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Ruft camera-ops für ein Helfer-Handy auf. 400 heißt endgültig abgelehnt, alles andere darf wiederholt werden. */
export async function callHelperOps(matchId: string, sessionToken: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await withTimeout(fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
    body: JSON.stringify({ ...body, session_token: sessionToken, match_id: matchId }),
  }));
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const message = typeof data?.error === "string" ? data.error : `Serverfehler ${res.status}`;
  throw res.status === 400 ? new RejectedError(message) : new Error(message);
}

function helperSender(matchId: string, sessionToken: string) {
  return async (entry: OutboxEntry): Promise<SendResult | null> => {
    if (entry.kind !== "log") {
      await callHelperOps(matchId, sessionToken, { action: entry.kind === "delete" ? "delete-event" : "confirm-event", event_id: entry.id });
      return null;
    }
    const data = await callHelperOps(matchId, sessionToken, {
      action: "log-event",
      client_event_id: entry.id,
      age_ms: Math.max(0, Date.now() - entry.occurredAt),
      event_type: entry.eventType,
      team: entry.team,
      minute: entry.minute,
      lineup_id: entry.lineupId ?? undefined,
      related_lineup_id: entry.relatedLineupId ?? undefined,
      shirt_number: entry.shirtNumber ?? undefined,
      player_name: entry.playerName ?? undefined,
      related_player_name: entry.relatedPlayerName ?? undefined,
      notes: entry.notes ?? undefined,
    });
    return { id: typeof data.id === "string" ? data.id : entry.id, deduplicated: !!data.deduplicated };
  };
}

/** Datenbank lehnt den Inhalt oder das Recht ab (Klassen 22, 23, 42): Wiederholen hilft nicht. */
function toSendError(error: unknown): Error {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  const text = message ?? "Speichern fehlgeschlagen";
  return code && /^(22|23|42)/.test(code) ? new RejectedError(text) : new Error(text);
}

function trainerSender(matchId: string) {
  const run = async (entry: OutboxEntry): Promise<SendResult | null> => {
    if (entry.kind === "delete") {
      const { error } = await supabase.from("match_events").delete().eq("id", entry.id).eq("match_id", matchId);
      if (error) throw error;
      return null;
    }
    if (entry.kind === "confirm") {
      const { error } = await supabase.from("match_events").update({ verified: true }).eq("id", entry.id).eq("match_id", matchId);
      if (error) throw error;
      return null;
    }
    return saveMatchEvent(supabase, matchId, await toInput(matchId, entry));
  };
  return async (entry: OutboxEntry) => {
    try {
      return await withTimeout(run(entry));
    } catch (error) {
      throw toSendError(error);
    }
  };
}

async function toInput(matchId: string, entry: LogEntry): Promise<EventInput> {
  const input: EventInput = {
    id: entry.id,
    event_type: entry.eventType,
    team: entry.team,
    minute: entry.minute,
    occurred_at: new Date(entry.occurredAt).toISOString(),
    player_id: null,
    player_name: entry.playerName ?? null,
    related_player_id: null,
    related_player_name: entry.relatedPlayerName ?? null,
    notes: entry.notes ?? null,
  };
  if (!entry.lineupId && !entry.relatedLineupId) return input;
  const squad = await loadSquad(matchId);
  const player = entry.lineupId ? findInRoster(squad, entry.team, { lineupId: entry.lineupId }) : null;
  const related = entry.relatedLineupId ? findInRoster(squad, entry.team, { lineupId: entry.relatedLineupId }) : null;
  return {
    ...input,
    player_id: player?.player_id ?? null,
    player_name: player?.player_name ?? input.player_name,
    related_player_id: related?.player_id ?? null,
    related_player_name: related?.player_name ?? input.related_player_name,
  };
}

/** Aufstellung des Spiels für den eingeloggten Trainer. */
export async function loadSquad(matchId: string): Promise<SquadPlayer[]> {
  const { data, error } = await supabase
    .from("match_lineups")
    .select("id, team, player_id, player_name, shirt_number, starting, players(name, number)")
    .eq("match_id", matchId);
  if (error) throw error;
  type Row = SquadPlayer & { players?: { name: string; number: number | null } | null };
  return ((data ?? []) as unknown as Row[]).map(({ players, ...row }) => ({
    ...row,
    player_name: row.player_name ?? players?.name ?? null,
    shirt_number: row.shirt_number ?? players?.number ?? null,
  }));
}

const outboxes = new Map<string, EventOutbox>();
let listening = false;

function wakeAll() { outboxes.forEach((box) => box.wake()); }

/** Ein Korb je Spiel und Rolle, unabhängig davon, welche Ansicht gerade offen ist. */
export function getEventOutbox(matchId: string, sessionToken?: string | null): EventOutbox {
  const key = `fieldiq_event_outbox:${matchId}:${sessionToken ? "helper" : "trainer"}`;
  const send = sessionToken ? helperSender(matchId, sessionToken) : trainerSender(matchId);
  let box = outboxes.get(key);
  if (box) {
    box.setSender(send);
  } else {
    let storage: Storage | null = null;
    try { storage = window.localStorage; } catch { /* privater Modus */ }
    box = new EventOutbox({ key, send, storage });
    outboxes.set(key, box);
  }
  if (!listening && typeof window !== "undefined") {
    listening = true;
    window.addEventListener("online", wakeAll);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) wakeAll(); });
  }
  return box;
}
