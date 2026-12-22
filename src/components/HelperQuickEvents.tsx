import { useCallback, useRef, useState } from "react";
import { Check, CloudOff, Trash2 } from "lucide-react";
import VoiceEventButton from "@/components/VoiceEventButton";
import { PlayerFollowUp, SubstitutionPicker } from "@/components/recording/SquadPicker";
import { useEventBoard, type BoardEvent } from "@/hooks/use-event-board";
import type { LogEntry } from "@/lib/event-outbox";

/**
 * Statistik-Platz: Ereignisse tippen, Spieler nachtragen, Meldungen anderer Handys bestätigen.
 *
 * Jeder Tipp gilt sofort und wird im Hintergrund gesendet (lib/event-outbox.ts). Rückfragen
 * nach dem Spieler kommen erst danach und halten den nächsten Tipp nicht auf.
 */

interface Props {
  matchId: string;
  sessionToken: string;
  homeTeamName: string;
  awayTeamName: string;
  isTraining?: boolean;
  /** Spielminute nach dem Anpfiff des Spiels (nicht nach dem Start dieses Handys). */
  getMinute: () => { minute: number; half: 1 | 2 };
}

// Matchday-Farben nur als Streifen; Schrift immer in Vordergrundfarbe (Kontrast).
const BUTTONS = [
  { type: "goal", label: "Tor", icon: "⚽", color: "border-t-win" },
  { type: "shot_on_target", label: "Chance", icon: "⚡", color: "border-t-yellow-card" },
  { type: "penalty", label: "Elfmeter", icon: "🥅", color: "border-t-win" },
  { type: "corner", label: "Ecke", icon: "📐", color: "border-t-muted-foreground" },
  { type: "free_kick", label: "Freistoß", icon: "🎯", color: "border-t-muted-foreground" },
  { type: "foul", label: "Foul", icon: "🦵", color: "border-t-red-card" },
  { type: "yellow_card", label: "Gelb", icon: "🟨", color: "border-t-yellow-card" },
  { type: "red_card", label: "Rot", icon: "🟥", color: "border-t-red-card" },
  { type: "substitution", label: "Wechsel", icon: "🔄", color: "border-t-muted-foreground" },
] as const;

const TRAINING_TYPES = new Set(["goal", "shot_on_target", "corner", "foul"]);
const FOLLOW_UP: Record<string, string> = {
  goal: "Wer hat getroffen?",
  yellow_card: "Wer hat Gelb gesehen?",
  red_card: "Wer hat Rot gesehen?",
};
const OTHER_LABELS: Record<string, string> = {
  own_goal: "Eigentor", yellow_red_card: "Gelb-Rot", offside: "Abseits", save: "Parade", shot: "Schuss",
  handball: "Handspiel", throw_in: "Einwurf", assist: "Vorlage", injury: "Verletzung",
};
const labelOf = (type: string) => BUTTONS.find((b) => b.type === type)?.label ?? OTHER_LABELS[type] ?? type;

const DOUBLE_TAP_MS = 1200;
const VISIBLE_EVENTS = 8;

function describePlayers(e: BoardEvent): string | null {
  if (e.event_type === "substitution") {
    if (!e.player_name && !e.related_player_name) return null;
    return `${e.player_name ?? "?"} raus, ${e.related_player_name ?? "?"} rein`;
  }
  return e.player_name ?? null;
}

export default function HelperQuickEvents({
  matchId, sessionToken, homeTeamName, awayTeamName, isTraining = false, getMinute,
}: Props) {
  const { events, squad, waiting, log, amend, remove, confirm } = useEventBoard(matchId, sessionToken);
  const [team, setTeam] = useState<"home" | "away">("home");
  const [flash, setFlash] = useState<string | null>(null);
  const [picking, setPicking] = useState<{ minute: number } | null>(null);
  const [followUp, setFollowUp] = useState<LogEntry | null>(null);
  const [armedDelete, setArmedDelete] = useState<string | null>(null);
  const lastTapRef = useRef<Record<string, number>>({});

  const acknowledge = useCallback((type: string) => {
    if (navigator.vibrate) navigator.vibrate(40);
    setFlash(type);
    setTimeout(() => setFlash((current) => (current === type ? null : current)), 700);
  }, []);

  const tap = (type: string) => {
    const key = `${type}:${team}`;
    if (Date.now() - (lastTapRef.current[key] ?? 0) < DOUBLE_TAP_MS) return;
    lastTapRef.current[key] = Date.now();

    const { minute } = getMinute();
    if (type === "substitution" && team === "home" && squad.length > 0) {
      setFollowUp(null);
      setPicking({ minute });
      return;
    }
    const entry = log({ eventType: type, team, minute });
    acknowledge(type);
    setPicking(null);
    setFollowUp(FOLLOW_UP[type] && team === "home" && squad.length > 0 ? entry : null);
  };

  const removeEvent = (e: BoardEvent) => {
    if (armedDelete !== e.id) {
      setArmedDelete(e.id);
      setTimeout(() => setArmedDelete((current) => (current === e.id ? null : current)), 3000);
      return;
    }
    setArmedDelete(null);
    // Ein Nachtrag zu einem gelöschten Ereignis würde es neu anlegen.
    if (followUp?.eventType === e.event_type) setFollowUp(null);
    remove(e.id);
  };

  const buttons = isTraining ? BUTTONS.filter((b) => TRAINING_TYPES.has(b.type)) : BUTTONS;

  return (
    <div className="space-y-3 border-t border-border bg-card p-3">
      {!isTraining && (
        <div role="radiogroup" aria-label="Mannschaft" className="grid grid-cols-2 gap-1.5">
          {(["home", "away"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={team === t}
              onClick={() => { setTeam(t); setPicking(null); }}
              className={`min-h-12 min-w-0 truncate rounded-lg border px-3 text-sm font-semibold ${
                team === t ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground"
              }`}
            >
              {t === "home" ? homeTeamName : awayTeamName}
            </button>
          ))}
        </div>
      )}

      <div className={`grid gap-2 ${isTraining ? "grid-cols-2" : "grid-cols-3"}`}>
        {buttons.map((b) => (
          <button
            key={b.type}
            type="button"
            onClick={() => tap(b.type)}
            className={`${b.color} flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-xl border border-t-4 border-border bg-card px-2 py-2 font-semibold text-foreground shadow-sm transition-transform active:scale-[0.96]`}
          >
            {flash === b.type
              ? <Check className="h-6 w-6 text-primary" aria-hidden />
              : <span className="text-2xl leading-none" aria-hidden>{b.icon}</span>}
            <span className="text-sm leading-none">{b.label}</span>
          </button>
        ))}
      </div>

      {picking && (
        <SubstitutionPicker
          squad={squad}
          events={events}
          onCancel={() => setPicking(null)}
          onSave={(out, into) => {
            log({ eventType: "substitution", team: "home", minute: picking.minute, lineupId: out?.id, relatedLineupId: into?.id });
            acknowledge("substitution");
            setPicking(null);
          }}
        />
      )}
      {followUp && (
        <PlayerFollowUp
          question={FOLLOW_UP[followUp.eventType]}
          squad={squad}
          events={events}
          onDismiss={() => setFollowUp(null)}
          onPick={(p) => { amend(followUp, { lineupId: p.id }); acknowledge(followUp.eventType); setFollowUp(null); }}
        />
      )}

      {!isTraining && (
        <VoiceEventButton
          matchId={matchId}
          sessionToken={sessionToken}
          getMinute={getMinute}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
          onConfirm={(event) => { log(event); acknowledge(event.eventType); }}
        />
      )}

      {waiting > 0 && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <CloudOff className="h-4 w-4 shrink-0" aria-hidden />
          {waiting === 1 ? "1 Eingabe wartet auf Verbindung." : `${waiting} Eingaben warten auf Verbindung.`} Du kannst weiter tippen.
        </p>
      )}

      {events.length > 0 && (
        <ul aria-label="Erfasste Ereignisse" className="divide-y divide-border border-y border-border">
          {events.slice(0, VISIBLE_EVENTS).map((e) => {
            const players = describePlayers(e);
            return (
              <li key={e.id} className="flex min-h-12 items-center gap-2 py-1 text-sm">
                <span className="w-9 shrink-0 font-display text-lg font-semibold tabular-nums">{e.minute}'</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{labelOf(e.event_type)} · {e.team === "home" ? homeTeamName : awayTeamName}</span>
                  {players && <span className="block truncate text-muted-foreground">{players}</span>}
                </span>
                {e.waiting && <CloudOff className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="wartet auf Verbindung" />}
                {!e.mine && !e.verified && (
                  <button type="button" onClick={() => confirm(e.id)} aria-label={`${labelOf(e.event_type)} in Minute ${e.minute} bestätigen`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-primary/50 text-primary">
                    <Check className="h-5 w-5" aria-hidden />
                  </button>
                )}
                {!e.mine && e.verified && <span className="shrink-0 text-xs text-muted-foreground">bestätigt</span>}
                <button type="button" onClick={() => removeEvent(e)}
                  aria-label={armedDelete === e.id ? "Löschen bestätigen" : `${labelOf(e.event_type)} in Minute ${e.minute} löschen`}
                  className={`flex h-11 shrink-0 items-center justify-center rounded-lg ${armedDelete === e.id ? "bg-destructive px-3 font-semibold text-destructive-foreground" : "w-11 text-muted-foreground"}`}>
                  {armedDelete === e.id ? "Löschen" : <Trash2 className="h-4 w-4" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
