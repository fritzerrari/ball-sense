import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { newEventId, type LogEntry, type OutboxEntry } from "@/lib/event-outbox";
import { callHelperOps, getEventOutbox, type SquadPlayer } from "@/lib/match-events";

const POLL_MS = 12_000;

export interface BoardEvent {
  id: string;
  event_type: string;
  team: "home" | "away";
  minute: number;
  player_id?: string | null;
  player_name?: string | null;
  related_player_id?: string | null;
  related_player_name?: string | null;
  auto_detected?: boolean;
  verified?: boolean;
  created_at: string;
  /** Wartet noch auf Netz. */
  waiting?: boolean;
  /** Auf diesem Handy getippt. */
  mine?: boolean;
}

export type NewEvent = Omit<LogEntry, "kind" | "id" | "occurredAt">;

const asBoardEvent = (entry: LogEntry, squad: SquadPlayer[], waiting: boolean): BoardEvent => {
  const player = squad.find((p) => p.id === entry.lineupId);
  const related = squad.find((p) => p.id === entry.relatedLineupId);
  return {
    id: entry.id,
    event_type: entry.eventType,
    team: entry.team,
    minute: entry.minute,
    player_id: player?.player_id ?? null,
    player_name: player?.player_name ?? entry.playerName ?? null,
    related_player_id: related?.player_id ?? null,
    related_player_name: related?.player_name ?? entry.relatedPlayerName ?? null,
    created_at: new Date(entry.occurredAt).toISOString(),
    waiting,
    mine: true,
  };
};

/**
 * Ereignisliste für Helfer-Handys: eigene Eingaben sofort, Eingaben anderer Geräte per
 * kurzer Abfrage (Realtime ist für Handys ohne Login durch die Leserechte gesperrt).
 */
export function useEventBoard(matchId: string, sessionToken: string) {
  const outbox = useMemo(() => getEventOutbox(matchId, sessionToken), [matchId, sessionToken]);
  const [pending, setPending] = useState<OutboxEntry[]>(() => outbox.pending());
  const [remote, setRemote] = useState<BoardEvent[]>([]);
  const [squad, setSquad] = useState<SquadPlayer[]>([]);
  /** Bestätigt gesendet, aber noch nicht in der abgefragten Liste. */
  const [sent, setSent] = useState<LogEntry[]>([]);
  const mineRef = useRef(new Set<string>());
  const hasSquadRef = useRef(false);
  const requestRef = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++requestRef.current;
    try {
      const data = await callHelperOps(matchId, sessionToken, { action: "event-board", want_roster: !hasSquadRef.current });
      if (request !== requestRef.current) return; // überholt von einer neueren Abfrage
      if (Array.isArray(data.roster)) {
        hasSquadRef.current = data.roster.length > 0;
        setSquad(data.roster as SquadPlayer[]);
      }
      if (Array.isArray(data.events)) {
        setRemote(data.events as BoardEvent[]);
        setSent([]);
      }
    } catch { /* Anzeige bleibt stehen; der Ausgangskorb meldet eigene Fehler. */ }
  }, [matchId, sessionToken]);

  useEffect(() => {
    setPending(outbox.pending());
    const offChange = outbox.subscribe(setPending);
    const offSettled = outbox.onSettled((entry, result, error) => {
      if (error) toast.error(error.message);
      else if (entry.kind === "log") {
        if (result && !result.deduplicated) mineRef.current.add(result.id);
        setSent((prev) => [...prev.filter((e) => e.id !== entry.id && e.id !== result?.id), { ...entry, id: result?.id ?? entry.id }]);
      }
      void refresh();
    });
    outbox.wake();
    return () => { offChange(); offSettled(); };
  }, [outbox, refresh]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const events = useMemo(() => {
    const waitingLogs = pending.filter((e): e is LogEntry => e.kind === "log");
    const deleted = new Set(pending.filter((e) => e.kind === "delete").map((e) => e.id));
    const confirmed = new Set(pending.filter((e) => e.kind === "confirm").map((e) => e.id));
    const byId = new Map<string, BoardEvent>();
    for (const e of remote) byId.set(e.id, { ...e, mine: mineRef.current.has(e.id), verified: e.verified || confirmed.has(e.id) });
    for (const e of sent) if (!byId.has(e.id)) byId.set(e.id, asBoardEvent(e, squad, false));
    for (const e of waitingLogs) byId.set(e.id, asBoardEvent(e, squad, true));
    return [...byId.values()]
      .filter((e) => !deleted.has(e.id))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [remote, sent, pending, squad]);

  const log = useCallback((event: NewEvent): LogEntry => {
    const entry: LogEntry = { ...event, kind: "log", id: newEventId(), occurredAt: Date.now() };
    outbox.add(entry);
    return entry;
  }, [outbox]);
  /** Trägt Angaben (z. B. den Torschützen) zu einer eigenen Eingabe nach. */
  const amend = useCallback((entry: LogEntry, extra: Partial<NewEvent>) => outbox.add({ ...entry, ...extra }), [outbox]);
  const remove = useCallback((id: string) => {
    setSent((prev) => prev.filter((e) => e.id !== id));
    setRemote((prev) => prev.filter((e) => e.id !== id));
    outbox.add({ kind: "delete", id });
  }, [outbox]);
  const confirm = useCallback((id: string) => {
    setRemote((prev) => prev.map((e) => (e.id === id ? { ...e, verified: true } : e)));
    outbox.add({ kind: "confirm", id });
  }, [outbox]);

  return { events, squad, waiting: pending.length, log, amend, remove, confirm };
}
