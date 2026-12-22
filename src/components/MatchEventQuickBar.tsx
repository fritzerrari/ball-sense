import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, CloudOff, X, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getEventOutbox, loadSquad, type SquadPlayer } from "@/lib/match-events";
import { newEventId, type LogEntry, type OutboxEntry, type SendResult } from "@/lib/event-outbox";
import { SubstitutionPicker } from "@/components/recording/SquadPicker";
import type { SubEvent } from "@/lib/substitutions";
import type { VideoRecorderHandle, HighlightClip } from "@/lib/video-recorder";

interface Props {
  matchId: string;
  recorderRef: React.MutableRefObject<VideoRecorderHandle | null>;
  recordingStartTime: number;
  sessionToken?: string;
  highlightsEnabled?: boolean;
  halfNumber?: number;
  isTraining?: boolean;
  homeTeamName?: string;
  awayTeamName?: string;
  /** When true, the bar is hidden for helpers (only the trainer logs events). */
  eventLeadOnly?: boolean;
  onGoalEvent?: (team: "home" | "away") => void;
  onEventDeleted?: (eventType: string, team: string) => void;
}

const EVENT_BUTTONS = [
  { type: "goal" as const, label: "Tor", icon: "⚽" },
  { type: "shot_on_target" as const, label: "Chance", icon: "⚡" },
  { type: "yellow_card" as const, label: "Gelb", icon: "🟡" },
  { type: "red_card" as const, label: "Rot", icon: "🔴" },
  { type: "substitution" as const, label: "Wechsel", icon: "🔄" },
  { type: "corner" as const, label: "Ecke", icon: "📐" },
  { type: "foul" as const, label: "Foul", icon: "🦵" },
  { type: "free_kick" as const, label: "Freistoß", icon: "🎯" },
  { type: "penalty" as const, label: "Elfmeter", icon: "🥅" },
] as const;

type EventType = typeof EVENT_BUTTONS[number]["type"];
type ActiveTeam = "home" | "away";

interface RecentEvent {
  id: string;
  type: EventType;
  team: ActiveTeam;
  minute: number;
  label: string;
  /** True when the event was first seen via Realtime from another device. */
  external?: boolean;
}

const DOUBLE_TAP_MS = 1200;

async function uploadClip(matchId: string, clip: HighlightClip) {
  const ext = clip.mimeType.includes("mp4") ? "mp4" : "webm";
  const filePath = `${matchId}/highlight_${clip.eventType}_${clip.minute}.${ext}`;
  const { error } = await supabase.storage
    .from("match-videos")
    .upload(filePath, clip.blob, { contentType: clip.mimeType, upsert: true });
  if (error) throw error;

  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from("profiles").select("club_id").eq("user_id", user?.id ?? "").maybeSingle();
  if (!profile?.club_id) return;
  const { error: rowError } = await supabase.from("match_videos").insert({
    match_id: matchId,
    club_id: profile.club_id,
    file_path: filePath,
    duration_sec: 20,
    file_size_bytes: clip.blob.size,
    status: "uploaded",
    video_type: "highlight",
    event_type: clip.eventType,
    event_minute: clip.minute,
  });
  if (rowError) throw rowError;
}

export default function MatchEventQuickBar({
  matchId,
  recorderRef,
  recordingStartTime,
  sessionToken,
  highlightsEnabled = false,
  halfNumber = 1,
  isTraining = false,
  homeTeamName = "Heim",
  awayTeamName = "Gegner",
  eventLeadOnly = false,
  onGoalEvent,
  onEventDeleted,
}: Props) {
  const [successSet, setSuccessSet] = useState<Set<string>>(new Set());
  const [activeTeam, setActiveTeam] = useState<ActiveTeam>("home");
  const [recentEvents, setRecentEvents] = useState<RecentEvent[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<RecentEvent | null>(null);
  const [trainerLabel, setTrainerLabel] = useState<string | null>(null);
  const debounceRef = useRef<Record<string, number>>({});
  /** IDs the local user just inserted — used to suppress duplicate Realtime echoes */
  const localInsertIdsRef = useRef<Set<string>>(new Set());

  const isHome = activeTeam === "home";
  const isHelper = !!sessionToken;

  const TRAINING_EXCLUDED: EventType[] = ["substitution", "corner", "free_kick", "penalty"];
  const visibleButtons = isTraining
    ? EVENT_BUTTONS.filter(b => !TRAINING_EXCLUDED.includes(b.type))
    : EVENT_BUTTONS;

  // Helpers: read trainer_device_label from match metadata so the lead-only banner
  // can show e.g. "Trainer (iPhone Sven) protokolliert Events".
  useEffect(() => {
    if (!isHelper || !eventLeadOnly || !matchId) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("matches")
        .select("processing_progress")
        .eq("id", matchId)
        .maybeSingle();
      if (cancelled) return;
      const pp = (data?.processing_progress as any) ?? {};
      if (typeof pp.trainer_device_label === "string" && pp.trainer_device_label.trim().length > 0) {
        setTrainerLabel(pp.trainer_device_label.trim());
      }
    })();
    return () => { cancelled = true; };
  }, [isHelper, eventLeadOnly, matchId]);

  // ── Realtime: surface events from other devices (Trainer ↔ Helper visibility) ──
  useEffect(() => {
    if (!matchId) return;
    const channel = supabase
      .channel(`match-events-${matchId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "match_events", filter: `match_id=eq.${matchId}` },
        (payload) => {
          const row = payload.new as { id: string; event_type: string; team: string; minute: number };
          if (!row?.id) return;
          // Suppress echoes from our own insert
          if (localInsertIdsRef.current.has(row.id)) {
            localInsertIdsRef.current.delete(row.id);
            return;
          }
          if (row.event_type === "substitution") setSubs((prev) => [...prev, payload.new as SubEvent & { id: string }]);
          const label = EVENT_BUTTONS.find(b => b.type === row.event_type)?.label ?? row.event_type;
          const team = (row.team === "away" ? "away" : "home") as ActiveTeam;
          setRecentEvents(prev => {
            if (prev.some(e => e.id === row.id)) return prev;
            return [
              { id: row.id, type: row.event_type as EventType, team, minute: row.minute, label, external: true },
              ...prev,
            ].slice(0, 4);
          });
          const teamLabel = team === "home" ? homeTeamName : awayTeamName;
          toast.info(`${label} (${teamLabel}, Min. ${row.minute}) — von anderem Gerät`, { duration: 3500 });
          if (row.event_type === "goal" && onGoalEvent) onGoalEvent(team);
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "match_events", filter: `match_id=eq.${matchId}` },
        (payload) => {
          const oldRow = payload.old as { id?: string; event_type?: string; team?: string };
          if (!oldRow?.id) return;
          setSubs((prev) => prev.filter((e) => e.id !== oldRow.id));
          setRecentEvents(prev => prev.filter(e => e.id !== oldRow.id));
          if (oldRow.event_type === "goal" && oldRow.team && onEventDeleted) {
            onEventDeleted(oldRow.event_type, oldRow.team);
          }
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [matchId, homeTeamName, awayTeamName, onGoalEvent, onEventDeleted]);

  const toggleTeam = useCallback(() => {
    setPicking(null);
    setActiveTeam(prev => {
      const next = prev === "home" ? "away" : "home";
      if (navigator.vibrate) navigator.vibrate([15, 30, 15]);
      return next;
    });
  }, []);

  const outbox = useMemo(() => getEventOutbox(matchId, sessionToken), [matchId, sessionToken]);
  const [waiting, setWaiting] = useState(0);
  const [picking, setPicking] = useState<{ minute: number } | null>(null);
  // Vorab geladen: Der Wechsel-Dialog muss auch ohne Netz sofort aufgehen.
  const [squad, setSquad] = useState<SquadPlayer[]>([]);
  const [subs, setSubs] = useState<(SubEvent & { id: string })[]>([]);
  /** Clips warten hier, bis feststeht, dass das Ereignis nicht schon von einem anderen Handy kam. */
  const clipsRef = useRef(new Map<string, HighlightClip>());

  useEffect(() => {
    if (isHelper || isTraining) return;
    let cancelled = false;
    void Promise.all([
      loadSquad(matchId),
      supabase
        .from("match_events")
        .select("id, event_type, team, minute, created_at, player_id, player_name, related_player_id, related_player_name")
        .eq("match_id", matchId)
        .eq("event_type", "substitution"),
    ]).then(([players, { data }]) => {
      if (cancelled) return;
      setSquad(players.filter((p) => p.team === "home"));
      setSubs(data ?? []);
    }).catch((e) => console.warn("[EventBar] Aufstellung nicht geladen:", e));
    return () => { cancelled = true; };
  }, [matchId, isHelper, isTraining]);

  useEffect(() => {
    const count = (entries: OutboxEntry[]) => setWaiting(entries.length);
    count(outbox.pending());
    return outbox.subscribe(count);
  }, [outbox]);

  useEffect(() => outbox.onSettled((entry: OutboxEntry, result: SendResult | null, error: Error | null) => {
    const clip = clipsRef.current.get(entry.id);
    clipsRef.current.delete(entry.id);
    const revertScore = () => {
      if (entry.kind === "log" && entry.eventType === "goal") onEventDeleted?.("goal", entry.team);
    };
    if (error) {
      toast.error(error.message);
      if (entry.kind === "log") {
        setRecentEvents((prev) => prev.filter((e) => e.id !== entry.id));
        revertScore();
      }
      return;
    }
    if (entry.kind !== "log") return;
    if (result?.deduplicated) {
      // Dasselbe Ereignis steht schon in der Liste (meist von einem anderen Handy) und zählt dort.
      setRecentEvents((prev) => prev.some((e) => e.id === result.id)
        ? prev.filter((e) => e.id !== entry.id)
        : prev.map((e) => (e.id === entry.id ? { ...e, id: result.id, external: true } : e)));
      revertScore();
      toast.info("Schon erfasst", { duration: 2500 });
      return;
    }
    if (clip) {
      uploadClip(matchId, clip).catch((e) => {
        console.warn("[EventClip]", e);
        toast.error("Ereignis gespeichert, Clip konnte nicht hochgeladen werden");
      });
    }
  }), [outbox, matchId, onEventDeleted]);

  const save = useCallback((eventType: EventType, minute: number, extra: Partial<LogEntry> = {}) => {
    const id = newEventId();
    const label = EVENT_BUTTONS.find((b) => b.type === eventType)?.label ?? eventType;
    const clip = highlightsEnabled ? recorderRef.current?.extractHighlight(eventType, minute) ?? null : null;
    if (clip) clipsRef.current.set(id, clip);
    // Eigene ID vor dem Senden merken, damit das Realtime-Echo nicht als fremdes Gerät gilt.
    localInsertIdsRef.current.add(id);

    setRecentEvents((prev) => [{ id, type: eventType, team: activeTeam, minute, label }, ...prev].slice(0, 4));
    if (eventType === "goal") onGoalEvent?.(activeTeam);
    outbox.add({ kind: "log", id, occurredAt: Date.now(), eventType, team: activeTeam, minute, ...extra });

    if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
    setSuccessSet((prev) => new Set(prev).add(eventType));
    setTimeout(() => setSuccessSet((prev) => {
      const next = new Set(prev);
      next.delete(eventType);
      return next;
    }), 800);
    return id;
  }, [activeTeam, highlightsEnabled, onGoalEvent, outbox, recorderRef]);

  const handleEvent = useCallback((eventType: EventType) => {
    const key = `${eventType}:${activeTeam}`;
    const now = Date.now();
    if (now - (debounceRef.current[key] ?? 0) < DOUBLE_TAP_MS) return;
    debounceRef.current[key] = now;

    const elapsedMin = Math.max(1, Math.round((now - recordingStartTime) / 60000));
    const minute = halfNumber === 2 ? 45 + elapsedMin : elapsedMin;

    if (eventType === "substitution" && activeTeam === "home" && squad.length > 0) {
      setPicking({ minute });
      return;
    }
    save(eventType, minute);
  }, [activeTeam, halfNumber, recordingStartTime, save, squad.length]);

  const handleDeleteEvent = useCallback((event: RecentEvent) => {
    clipsRef.current.delete(event.id);
    outbox.add({ kind: "delete", id: event.id });
    setRecentEvents((prev) => prev.filter((e) => e.id !== event.id));
    setSubs((prev) => prev.filter((e) => e.id !== event.id));
    if (event.type === "goal") onEventDeleted?.(event.type, event.team);
    setDeleteTarget(null);
  }, [outbox, onEventDeleted]);

  // Event-Lead mode: hide bar from helpers entirely
  if (eventLeadOnly && isHelper) {
    return (
      <div className="w-full max-w-sm rounded-lg border border-border/40 bg-muted/40 backdrop-blur px-3 py-2 text-xs text-muted-foreground flex items-center gap-2">
        <Users className="h-3.5 w-3.5" aria-hidden />
        <span>
          {trainerLabel
            ? `Trainer (${trainerLabel}) protokolliert Events — du filmst nur.`
            : "Trainer protokolliert Events — du filmst nur."}
        </span>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-1.5">
      {/* Delete confirm dialog */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Event löschen?"
        description={deleteTarget ? `${deleteTarget.label} (${deleteTarget.team === "home" ? homeTeamName : awayTeamName}, Min. ${deleteTarget.minute}) wirklich entfernen?` : ""}
        confirmLabel="Löschen"
        onConfirm={() => deleteTarget && handleDeleteEvent(deleteTarget)}
        destructive
      />

      {/* Team toggle — compact */}
      {!isTraining && (
        <button
          onClick={toggleTeam}
          className={`w-full min-h-11 flex items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold font-display transition-all active:scale-[0.97] border ${
            isHome
              ? "bg-primary/15 border-primary/40 text-primary"
              : "bg-destructive/15 border-destructive/40 text-destructive"
          }`}
        >
          <span className={`inline-block w-2 h-2 rounded-full ${isHome ? "bg-primary" : "bg-destructive"}`} />
          {isHome ? `🏠 ${homeTeamName}` : `📣 ${awayTeamName}`}
          <span className="text-xs font-normal opacity-80 ml-1">wechseln</span>
        </button>
      )}

      {/* Event buttons — horizontal scrollable row */}
      <div className="flex gap-1 overflow-x-auto pb-0.5 scrollbar-hide">
        {visibleButtons.map((btn) => {
          const isSuccess = successSet.has(btn.type);

          return (
            <Button
              key={btn.type}
              size="sm"
              variant="secondary"
              className={`flex-shrink-0 gap-0.5 text-xs h-12 min-w-[3.25rem] backdrop-blur border active:scale-95 transition-all flex-col p-1 px-2 ${
                isSuccess
                  ? "bg-primary/20 border-primary/50 text-primary"
                  : isHome
                    ? "bg-background/80 border-border/50"
                    : "bg-destructive/5 border-destructive/20"
              }`}
              onClick={() => handleEvent(btn.type)}
            >
              {isSuccess ? (
                <Check className="h-3 w-3 text-primary" />
              ) : (
                <span className="text-sm leading-none">{btn.icon}</span>
              )}
              <span className="leading-none text-xs">{btn.label}</span>
            </Button>
          );
        })}
      </div>

      {picking && (
        <SubstitutionPicker
          squad={squad}
          events={subs}
          onCancel={() => setPicking(null)}
          onSave={(out, into) => {
            const id = save("substitution", picking.minute, { lineupId: out?.id, relatedLineupId: into?.id });
            setSubs((prev) => [...prev, {
              id, event_type: "substitution", team: "home", minute: picking.minute, created_at: new Date().toISOString(),
              player_id: out?.player_id, player_name: out?.player_name,
              related_player_id: into?.player_id, related_player_name: into?.player_name,
            }]);
            setPicking(null);
          }}
        />
      )}

      {waiting > 0 && (
        <p role="status" className="flex items-center gap-1.5 rounded-lg bg-background/90 px-3 py-2 text-xs text-foreground">
          <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {waiting === 1 ? "1 Eingabe wartet auf Verbindung" : `${waiting} Eingaben warten auf Verbindung`}
        </p>
      )}

      {/* Recent events (undo chips) — includes events from other devices */}
      {recentEvents.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {recentEvents.map((ev) => (
            <Badge
              key={ev.id}
              variant="secondary"
              className={`min-h-11 gap-1 text-xs px-3 cursor-pointer transition-colors ${
                ev.external
                  ? "bg-accent/40 border-accent/60 hover:bg-destructive/10 hover:border-destructive/30"
                  : "hover:bg-destructive/10 hover:border-destructive/30"
              }`}
              onClick={() => setDeleteTarget(ev)}
              title={ev.external ? "Von anderem Gerät — antippen zum Löschen" : "Antippen zum Löschen"}
            >
              {ev.external && <Users className="h-3.5 w-3.5 opacity-70" aria-hidden />}
              {ev.minute}' {ev.label}
              <X className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
