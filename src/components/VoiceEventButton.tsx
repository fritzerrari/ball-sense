// VoiceEventButton — drücken & sprechen, Audio an voice-event-parse, Vorschau zur Bestätigung.
import { useCallback, useRef, useState } from "react";
import type { NewEvent } from "@/hooks/use-event-board";
import { Mic, Square, Loader2, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  matchId: string;
  sessionToken: string;
  /** Spielminute nach der Spieluhr des Trainers. */
  getMinute: () => { minute: number };
  homeTeamName: string;
  awayTeamName: string;
  onConfirm: (event: NewEvent) => void;
}

interface ParsedEvent {
  transcript: string;
  event_type: string;
  team: "home" | "away";
  minute: number;
  player_name?: string;
  related_player_name?: string;
  shirt_number?: number;
  confidence: number;
  notes?: string;
}

export default function VoiceEventButton({
  matchId, sessionToken, getMinute, homeTeamName, awayTeamName, onConfirm,
}: Props) {
  const [recording, setRecording] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [proposal, setProposal] = useState<ParsedEvent | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<number | null>(null);

  /** Finger noch auf dem Knopf? Das Mikrofon öffnet verzögert und darf danach nicht hängen bleiben. */
  const pressedRef = useRef(false);

  const stop = useCallback(() => {
    pressedRef.current = false;
    if (stopTimerRef.current) { clearTimeout(stopTimerRef.current); stopTimerRef.current = null; }
    recRef.current?.state === "recording" && recRef.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (pressedRef.current || recRef.current?.state === "recording") return;
    pressedRef.current = true;
    // Minute beim Drücken, nicht erst nach Sprechen und Erkennen.
    const { minute } = getMinute();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!pressedRef.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size < 800) { toast.warning("Aufnahme zu kurz"); return; }
        setParsing(true);
        try {
          const buf = await blob.arrayBuffer();
          let bin = ""; const bytes = new Uint8Array(buf);
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
          const b64 = btoa(bin);
          const { data, error } = await supabase.functions.invoke("voice-event-parse", {
            // session_token weist Helfer-Handys ohne Login für genau dieses Spiel aus.
            body: { audio_base64: b64, mime_type: mime, match_id: matchId, current_minute: minute, home_team: homeTeamName, away_team: awayTeamName, session_token: sessionToken || undefined },
          });
          if (error) throw error;
          if (data?.event) setProposal(data.event);
          else toast.error("Keine Erkennung");
        } catch (e: unknown) {
          toast.error(e instanceof Error ? e.message : "Sprach-Erkennung fehlgeschlagen");
        } finally { setParsing(false); }
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
      if (navigator.vibrate) navigator.vibrate(20);
      // Auto-stop nach 8s
      stopTimerRef.current = window.setTimeout(() => stop(), 8000);
    } catch (e) {
      pressedRef.current = false;
      toast.error("Mikrofon nicht verfügbar");
      console.error(e);
    }
  }, [matchId, getMinute, homeTeamName, awayTeamName, sessionToken, stop]);

  const confirm = useCallback(() => {
    if (!proposal) return;
    onConfirm({
      eventType: proposal.event_type,
      team: proposal.team,
      minute: proposal.minute,
      playerName: proposal.player_name || null,
      relatedPlayerName: proposal.related_player_name || null,
      shirtNumber: proposal.shirt_number ?? null,
      notes: proposal.notes || null,
    });
    setProposal(null);
  }, [proposal, onConfirm]);

  return (
    <div className="space-y-2">
      <button
        onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onContextMenu={(e) => e.preventDefault()}
        disabled={parsing}
        className={`w-full rounded-xl px-4 py-4 flex items-center justify-center gap-2 font-bold transition-all min-h-[64px] shadow-md select-none touch-none ${
          recording ? "bg-destructive text-destructive-foreground animate-pulse"
          : parsing ? "bg-muted text-muted-foreground"
          : "bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.98]"
        }`}
      >
        {parsing ? <><Loader2 className="h-5 w-5 animate-spin" /> Erkenne…</>
          : recording ? <><Square className="h-5 w-5" /> Loslassen zum Senden</>
          : <><Mic className="h-5 w-5" /> Halten & Sprechen</>}
      </button>
      <p className="text-xs text-center text-muted-foreground">
        z.B. „Tor für uns Minute 23 von Müller" — KI füllt Event automatisch aus
      </p>

      {proposal && (
        <div className={`border rounded-lg p-3 space-y-2 ${
          proposal.confidence < 0.6
            ? "border-amber-500/50 bg-amber-500/5"
            : "border-primary/40 bg-primary/5"
        }`}>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            KI-Vorschlag · Konfidenz {Math.round(proposal.confidence * 100)}%
            {proposal.confidence < 0.6 && <span className="ml-1 text-amber-600 font-semibold">· Bitte prüfen</span>}
          </p>
          <p className="text-xs italic text-muted-foreground">"{proposal.transcript}"</p>
          {proposal.confidence < 0.6 && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Erkennung unsicher — bitte Werte prüfen oder Event manuell tippen.
            </p>
          )}
          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="rounded bg-background px-2 py-0.5 font-mono">{proposal.minute}'</span>
            <span className={`rounded px-2 py-0.5 ${proposal.team === "home" ? "bg-primary/20 text-primary" : "bg-destructive/20 text-destructive"}`}>
              {proposal.team === "home" ? homeTeamName : awayTeamName}
            </span>
            <span className="rounded bg-foreground/10 px-2 py-0.5 font-semibold">{proposal.event_type}</span>
            {proposal.player_name && <span className="rounded bg-background px-2 py-0.5">{proposal.player_name}</span>}
          </div>
          <div className="flex gap-2">
            <button onClick={confirm} className="flex-1 rounded-md bg-primary text-primary-foreground py-2 text-sm font-semibold flex items-center justify-center gap-1">
              <Check className="h-4 w-4" /> Bestätigen
            </button>
            <button onClick={() => setProposal(null)} className="rounded-md bg-muted px-3 py-2 text-sm">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
