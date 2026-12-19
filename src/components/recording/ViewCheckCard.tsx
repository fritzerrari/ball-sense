import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, ScanSearch, TriangleAlert, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Hauptkamera-Check vor dem Start: Ist das ganze Feld im Bild?
 * Ein Standbild geht an die Funktion `camera-view-check` (Trainer per Login,
 * Helfer per Sitzung). Das Ergebnis blockiert nichts, es hilft beim Aufstellen.
 */

type Verdict = "full_field" | "most_of_field" | "partial" | "no_field";

interface Result {
  verdict: Verdict;
  coverage_pct: number;
  both_goals_visible: boolean;
  advice: string;
}

function captureJpeg(video: HTMLVideoElement | null): string | null {
  if (!video || video.videoWidth === 0) return null;
  try {
    const canvas = document.createElement("canvas");
    const width = 640;
    canvas.width = width;
    canvas.height = Math.round((width * video.videoHeight) / video.videoWidth);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.6).split(",")[1] ?? null;
  } catch {
    return null;
  }
}

function useViewCheck(matchId: string | null, sessionToken: string | null, videoRef: React.RefObject<HTMLVideoElement | null>) {
  const [status, setStatus] = useState<"idle" | "checking" | "done" | "error">("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    if (!matchId) return;
    const image = captureJpeg(videoRef.current);
    if (!image) {
      setStatus("error");
      setError("Noch kein Kamerabild. Einen Moment warten und erneut prüfen.");
      return;
    }
    setStatus("checking");
    setError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      };
      if (!sessionToken) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) headers.Authorization = `Bearer ${session.access_token}`;
      }
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-view-check`, {
        method: "POST",
        headers,
        body: JSON.stringify({ match_id: matchId, image_base64: image, ...(sessionToken ? { session_token: sessionToken } : {}) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.verdict) {
        setStatus("error");
        setError(data?.error ?? "Prüfung gerade nicht möglich.");
        return;
      }
      setResult(data as Result);
      setStatus("done");
    } catch {
      setStatus("error");
      setError("Keine Verbindung. Du kannst trotzdem starten.");
    }
  }, [matchId, sessionToken, videoRef]);

  return { status, result, error, run };
}

const VERDICT_UI: Record<Verdict, { title: (pct: number) => string; tone: "good" | "warn" | "bad" }> = {
  full_field: { title: () => "Ganzes Feld im Bild", tone: "good" },
  most_of_field: { title: (pct) => `Fast das ganze Feld (etwa ${pct}\u00a0%)`, tone: "warn" },
  partial: { title: (pct) => `Nur ein Teil des Feldes (etwa ${pct}\u00a0%)`, tone: "warn" },
  no_field: { title: () => "Kein Spielfeld erkannt", tone: "bad" },
};

export default function ViewCheckCard({
  matchId,
  sessionToken,
  videoRef,
  autoRun = true,
}: {
  matchId: string | null;
  sessionToken: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  autoRun?: boolean;
}) {
  const { status, result, error, run } = useViewCheck(matchId, sessionToken, videoRef);
  const autoRanRef = useRef(false);

  useEffect(() => {
    if (!autoRun || autoRanRef.current) return;
    autoRanRef.current = true;
    // Kurz warten, bis Belichtung und Fokus der Kamera stehen.
    const timer = setTimeout(() => { void run(); }, 2500);
    return () => clearTimeout(timer);
  }, [autoRun, run]);

  const ui = result ? VERDICT_UI[result.verdict] : null;
  const Icon = !ui ? ScanSearch : ui.tone === "good" ? CheckCircle2 : ui.tone === "warn" ? TriangleAlert : XCircle;
  const iconColor = !ui ? "text-chalk/80" : ui.tone === "good" ? "text-win" : ui.tone === "warn" ? "text-yellow-card" : "text-red-card";
  const stripe = !ui ? "border-chalk/30" : ui.tone === "good" ? "border-win" : ui.tone === "warn" ? "border-yellow-card" : "border-red-card";

  return (
    <div className={`w-full max-w-md rounded-xl border-l-4 ${stripe} bg-ink/90 p-3 text-left text-chalk shadow-lg`} role="status" aria-live="polite">
      <div className="flex items-start gap-3">
        {status === "checking"
          ? <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-chalk/80" aria-hidden />
          : <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {status === "checking" ? "Hauptkamera-Check läuft …"
              : status === "done" && ui && result ? ui.title(result.coverage_pct)
              : "Hauptkamera-Check"}
          </p>
          <p className="mt-0.5 text-xs text-chalk/80">
            {status === "done" && result ? result.advice
              : status === "error" ? error
              : status === "checking" ? "Die KI schaut, ob das ganze Feld mit beiden Toren drauf ist."
              : "Prüft mit einem Standbild, ob das ganze Feld drauf ist."}
          </p>
        </div>
        {status !== "checking" && (
          <button
            type="button"
            onClick={() => { void run(); }}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-chalk/40 px-3 text-xs font-semibold text-chalk hover:bg-chalk/10"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            {status === "idle" ? "Prüfen" : "Erneut"}
          </button>
        )}
      </div>
    </div>
  );
}
