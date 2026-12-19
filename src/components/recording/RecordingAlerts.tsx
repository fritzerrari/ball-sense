import { useEffect, useState } from "react";
import { AlertTriangle, BellRing, CheckCircle2, EyeOff, Loader2, RefreshCw, VideoOff, X } from "lucide-react";
import { formatGap, GAP_REASON_TEXT } from "@/lib/recording-watchdog";
import type { WatchdogIssue, WatchdogRecovery } from "@/hooks/use-recording-watchdog";

/**
 * Hinweise über dem Kamerabild. Farben bewusst themenunabhängig (Tinte/Kreide),
 * weil das Kamerabild immer dunkel ist.
 */

interface Props {
  recording: boolean;
  issue: WatchdogIssue | null;
  recovered: WatchdogRecovery | null;
  frozenWarning: boolean;
  needsTap: boolean;
  onRestart: () => void;
  onDismissRecovered: () => void;
  /** Anstupsen vom Trainer (Zeitpunkt), nur Helfer. */
  pingAt?: number | null;
  onDismissPing?: () => void;
  /** Weitere Hinweise oben im Stapel (z. B. Trainer-Übersicht und Kamera-Alarm). */
  extraBanners?: React.ReactNode;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

export default function RecordingAlerts({
  recording, issue, recovered, frozenWarning, needsTap, onRestart, onDismissRecovered, pingAt, onDismissPing, extraBanners,
}: Props) {
  const now = useNow(!!issue || frozenWarning);
  const issueSec = issue ? Math.max(0, Math.round((now - issue.since) / 1000)) : 0;

  return (
    <>
      {/* Kamera aus und Neustart braucht eine Berührung (v. a. iPhone) */}
      {needsTap && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-ink/90 px-6 text-center text-chalk" role="alert">
          <VideoOff className="h-12 w-12 text-red-card" aria-hidden />
          <div className="space-y-1">
            <p className="font-display text-2xl font-semibold">Kamera ist aus</p>
            <p className="max-w-sm text-sm text-chalk/80">
              Das Handy hat die Kamera beendet. Ein Tipp genügt, die Aufnahme läuft danach mit allen bisherigen Bildern weiter.
            </p>
          </div>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex h-14 items-center gap-2 rounded-full bg-chalk px-8 text-base font-semibold text-ink active:scale-[0.98]"
          >
            <RefreshCw className="h-5 w-5" aria-hidden /> Kamera wieder einschalten
          </button>
        </div>
      )}

      {/* Linse verdeckt: Aufnahme pausiert automatisch */}
      {!needsTap && recording && issue?.kind === "covered" && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-ink/80 px-6 text-center text-chalk" role="status" aria-live="polite">
          <EyeOff className="h-10 w-10 text-yellow-card" aria-hidden />
          <p className="font-display text-xl font-semibold">Aufnahme pausiert</p>
          <p className="max-w-sm text-sm text-chalk/80">
            Die Kamera ist verdeckt oder zeigt nicht aufs Feld. Es geht automatisch weiter, sobald das Feld wieder im Bild ist.
          </p>
          <p className="text-xs text-chalk/60 tabular-nums">seit {formatGap(issueSec)}</p>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-3 top-[6.5rem] z-40 flex flex-col items-center gap-2">
        {extraBanners}
        {/* Nach Rückkehr: Aufnahme läuft wieder, Lücke gemessen */}
        {recovered && (
          <div className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border-l-4 border-win bg-ink/95 p-3 text-chalk shadow-lg" role="status" aria-live="assertive">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-win" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Aufnahme läuft wieder</p>
              <p className="text-xs text-chalk/80">
                {formatGap(recovered.seconds)} fehlen ({GAP_REASON_TEXT[recovered.reason]}). Die Lücke steht ehrlich im Bericht.
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissRecovered}
              className="-m-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-chalk/70 hover:text-chalk"
              aria-label="Hinweis schließen"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}

        {/* Eingefroren seit mindestens 60 Sekunden */}
        {!needsTap && frozenWarning && (
          <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border-l-4 border-red-card bg-ink/95 p-3 text-chalk shadow-lg" role="alert">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-card" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Bild eingefroren</p>
              <p className="text-xs text-chalk/80 tabular-nums">Seit {formatGap(issueSec)} kommen keine neuen Bilder.</p>
            </div>
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-chalk px-4 text-sm font-semibold text-ink"
            >
              <RefreshCw className="h-4 w-4" aria-hidden /> Neu starten
            </button>
          </div>
        )}

        {/* Neustart läuft */}
        {!needsTap && issue?.kind === "restarting" && (
          <div className="flex items-center gap-2 rounded-full bg-ink/90 px-4 py-2 text-xs font-medium text-chalk shadow" role="status">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Kamera startet neu …
          </div>
        )}

        {/* Anstupsen vom Trainer */}
        {pingAt && (
          <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border-l-4 border-yellow-card bg-ink/95 p-3 text-chalk shadow-lg" role="alert">
            <BellRing className="h-5 w-5 shrink-0 text-yellow-card" aria-hidden />
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">Der Trainer stupst dich an.</span> Bitte prüfe, ob deine Kamera noch aufs Feld zeigt.
            </p>
            <button
              type="button"
              onClick={onDismissPing}
              className="inline-flex h-11 shrink-0 items-center rounded-full bg-chalk px-4 text-sm font-semibold text-ink"
            >
              Alles gut
            </button>
          </div>
        )}
      </div>
    </>
  );
}
