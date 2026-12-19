import { useState, useCallback, useRef, useEffect } from "react";
import { Loader2, Check, Trash2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import VoiceEventButton from "@/components/VoiceEventButton";

/**
 * Large, always-visible event card for helper cameras.
 * Lives below the video frame on the camera tracking page so the helper
 * can tap big buttons without fighting with the video overlay.
 *
 * Always-visible buttons: Tor, Chance, Ecke, Foul (the four most common
 * events). Team toggle at the top so the helper can switch sides.
 *
 * All inserts go through the camera-ops edge function and are server-side
 * deduplicated against trainer events within an 8s window.
 */

interface Props {
  matchId: string;
  sessionToken: string;
  recordingStartTime: number;
  halfNumber: number;
  homeTeamName: string;
  awayTeamName: string;
  isTraining?: boolean;
  /** Spielminute nach dem Anpfiff des Spiels (nicht nach dem Start dieses Handys). */
  getMinute?: () => { minute: number; half: 1 | 2 };
}

// Matchday-Farben nur als Streifen; Schrift immer in Vordergrundfarbe (Kontrast).
const EVENTS = [
  { type: "goal", label: "Tor", icon: "⚽", color: "border-t-win" },
  { type: "shot_on_target", label: "Chance", icon: "⚡", color: "border-t-yellow-card" },
  { type: "corner", label: "Ecke", icon: "📐", color: "border-t-muted-foreground" },
  { type: "foul", label: "Foul", icon: "🦵", color: "border-t-red-card" },
] as const;

interface Recent {
  id: string;
  type: string;
  team: "home" | "away";
  minute: number;
  label: string;
}

export default function HelperQuickEvents({
  matchId,
  sessionToken,
  recordingStartTime,
  halfNumber,
  homeTeamName,
  awayTeamName,
  isTraining = false,
  getMinute,
}: Props) {
  const [team, setTeam] = useState<"home" | "away">("home");
  const [saving, setSaving] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [recent, setRecent] = useState<Recent[]>([]);
  const localIds = useRef<Set<string>>(new Set());

  // ── Realtime sync so the helper sees what the trainer logged too ──
  useEffect(() => {
    const channel = supabase
      .channel(`helper-events-${matchId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "match_events", filter: `match_id=eq.${matchId}` },
        (payload) => {
          const row = payload.new as { id: string; event_type: string; team: string; minute: number };
          if (!row?.id || localIds.current.has(row.id)) {
            localIds.current.delete(row.id);
            return;
          }
          const label = EVENTS.find(e => e.type === row.event_type)?.label ?? row.event_type;
          const evTeam: "home" | "away" = row.team === "away" ? "away" : "home";
          setRecent(prev => [
            { id: row.id, type: row.event_type, team: evTeam, minute: row.minute, label },
            ...prev.filter(e => e.id !== row.id),
          ].slice(0, 5));
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "match_events", filter: `match_id=eq.${matchId}` },
        (payload) => {
          const oldRow = payload.old as { id?: string };
          if (oldRow?.id) setRecent(prev => prev.filter(e => e.id !== oldRow.id));
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [matchId]);

  const logEvent = useCallback(async (eventType: string, eventLabel: string) => {
    if (saving) return;
    setSaving(eventType);
    if (navigator.vibrate) navigator.vibrate(40);

    const elapsedMin = Math.max(1, Math.round((Date.now() - recordingStartTime) / 60000));
    const minute = getMinute ? getMinute().minute : halfNumber === 2 ? 45 + elapsedMin : elapsedMin;

    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            action: "log-event",
            session_token: sessionToken,
            match_id: matchId,
            event_type: eventType,
            minute,
            team,
          }),
        },
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Speichern fehlgeschlagen");
      }

      const data = await res.json();
      const id = data?.id as string | undefined;
      const dedup = !!data?.deduplicated;
      if (id) localIds.current.add(id);

      setSuccess(eventType);
      setTimeout(() => setSuccess(null), 800);

      const teamLabel = team === "home" ? homeTeamName : awayTeamName;
      if (dedup) {
        toast.info(`${eventLabel} (${teamLabel}) — bereits erfasst`, { duration: 2000 });
      } else {
        toast.success(`${eventLabel} (${teamLabel}, Min. ${minute}) ✓`);
        if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
      }

      if (id) {
        setRecent(prev => [
          { id, type: eventType, team, minute, label: eventLabel },
          ...prev.filter(e => e.id !== id),
        ].slice(0, 5));
      }
    } catch (err: any) {
      toast.error(err.message ?? "Fehler beim Speichern");
    } finally {
      setSaving(null);
    }
  }, [saving, recordingStartTime, halfNumber, matchId, sessionToken, team, homeTeamName, awayTeamName, getMinute]);

  const deleteEvent = useCallback(async (ev: Recent) => {
    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            action: "delete-event",
            session_token: sessionToken,
            match_id: matchId,
            event_id: ev.id,
          }),
        },
      );
      if (!res.ok) throw new Error("Löschen fehlgeschlagen");
      setRecent(prev => prev.filter(e => e.id !== ev.id));
      toast.success(`${ev.label} (Min. ${ev.minute}) gelöscht`);
    } catch (err: any) {
      toast.error(err.message ?? "Löschen fehlgeschlagen");
    }
  }, [matchId, sessionToken]);

  return (
    <div className="bg-card border-t border-border p-3 space-y-3">
      {/* Header + team toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="h-4 w-4 text-primary shrink-0" aria-hidden />
          <span className="text-sm font-semibold truncate">Ereignisse tippen</span>
        </div>
        {!isTraining && (
          <button
            onClick={() => {
              setTeam(t => t === "home" ? "away" : "home");
              if (navigator.vibrate) navigator.vibrate([15, 30, 15]);
            }}
            className={`flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-bold border transition-colors active:scale-95 ${
              team === "home"
                ? "bg-primary/15 border-primary/40 text-primary"
                : "bg-destructive/15 border-destructive/40 text-destructive"
            }`}
          >
            <span className={`inline-block w-2 h-2 rounded-full ${team === "home" ? "bg-primary" : "bg-destructive"}`} />
            <span className="truncate max-w-[120px]">
              {team === "home" ? homeTeamName : awayTeamName}
            </span>
            <span className="text-xs font-normal opacity-80">wechseln</span>
          </button>
        )}
      </div>

      {/* Voice-Event */}
      {!isTraining && (
        <VoiceEventButton
          matchId={matchId}
          sessionToken={sessionToken}
          recordingStartTime={recordingStartTime}
          halfNumber={halfNumber}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
        />
      )}

      {/* Big buttons grid — 2x2 on mobile, 4x1 on tablet+ */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {EVENTS.map(ev => {
          const isSaving = saving === ev.type;
          const isSuccess = success === ev.type;
          return (
            <button
              key={ev.type}
              onClick={() => logEvent(ev.type, ev.label)}
              disabled={!!saving}
              className={`${ev.color} rounded-xl border border-border border-t-4 bg-card text-foreground px-3 py-3 flex flex-col items-center justify-center gap-1 font-semibold transition-transform active:scale-[0.96] disabled:opacity-50 shadow-sm min-h-[72px] hover:bg-accent/40`}
            >
              {isSaving ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : isSuccess ? (
                <Check className="h-6 w-6" />
              ) : (
                <span className="text-2xl leading-none">{ev.icon}</span>
              )}
              <span className="text-sm leading-none">{ev.label}</span>
            </button>
          );
        })}
      </div>

      {/* Recent events */}
      {recent.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground font-semibold">Zuletzt erfasst (antippen zum Löschen)</p>
          <div className="flex flex-wrap gap-1.5">
            {recent.map(ev => (
              <button
                key={ev.id}
                onClick={() => deleteEvent(ev)}
                className="flex min-h-11 items-center gap-1 rounded-full bg-muted hover:bg-destructive/20 border border-border px-3 text-xs transition-colors group"
                title="Antippen zum Löschen"
              >
                <span className="font-mono font-bold">{ev.minute}'</span>
                <span>{ev.label}</span>
                <span className={`text-xs px-1 rounded ${ev.team === "home" ? "bg-primary/20 text-primary" : "bg-destructive/20 text-destructive"}`}>
                  {ev.team === "home" ? homeTeamName.slice(0, 3) : awayTeamName.slice(0, 3)}
                </span>
                <Trash2 className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100 group-hover:text-destructive" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
