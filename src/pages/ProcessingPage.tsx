import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Check, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const STAGES = [
  { key: "queued", title: "Bilder sind angekommen", text: "Die Fotos aller Handys liegen auf dem Server." },
  { key: "analyzing", title: "Fotos werden ausgewertet", text: "Spielfeld, Mannschaften, Grundordnung und Zonen." },
  { key: "interpreting", title: "Bericht wird geschrieben", text: "Stärken, Baustellen und Vorschläge fürs Training." },
  { key: "complete", title: "Bericht ist fertig", text: "Ergebnis, Spielverlauf und Trainingsvorschläge." },
] as const;

type JobStatus = "queued" | "analyzing" | "interpreting" | "complete" | "failed" | "cancelled";

const ACTIVE_JOB_STATUSES: JobStatus[] = ["queued", "analyzing", "interpreting"];
const TERMINAL_JOB_STATUSES: JobStatus[] = ["complete", "failed", "cancelled"];

export default function ProcessingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<JobStatus>("queued");
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [jobStartedAt, setJobStartedAt] = useState<number | null>(null);
  const [showSlowBanner, setShowSlowBanner] = useState(false);
  const [frameDiagnostics, setFrameDiagnostics] = useState<{
    total: number; cameras: number; recordingMin: number | null;
  } | null>(null);

  // Poll-only: no client-side triggering of generate-insights (server handles it)
  useEffect(() => {
    if (!id) return;
    const interval = setInterval(async () => {
      const { data } = await supabase
        .from("analysis_jobs")
        .select("id, status, progress, error_message, job_kind, created_at, started_at")
        .eq("match_id", id)
        .eq("job_kind", "final")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data) {
        const nextStatus = data.status as JobStatus;
        setStatus(nextStatus);
        setProgress(data.progress ?? 0);
        setErrorMessage(data.error_message ?? null);
        const startTs = data.started_at ?? data.created_at;
        if (startTs) setJobStartedAt(new Date(startTs).getTime());
        if (TERMINAL_JOB_STATUSES.includes(nextStatus)) clearInterval(interval);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [id]);

  // Slow-banner: show after 5min if progress still <10%
  useEffect(() => {
    if (!jobStartedAt || status === "complete" || status === "failed") {
      setShowSlowBanner(false);
      return;
    }
    const check = () => {
      const elapsedMin = (Date.now() - jobStartedAt) / 60000;
      setShowSlowBanner(elapsedMin > 5 && progress < 10);
    };
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, [jobStartedAt, progress, status]);

  // Load frame diagnostics when analysis fails so the user gets a meaningful explanation
  useEffect(() => {
    if (status !== "failed" || !id) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ action: "list-coverage", match_id: id }),
          },
        );
        if (!res.ok) return;
        const cov = await res.json();
        if (cancelled) return;
        const cams = Array.isArray(cov?.cameras) ? cov.cameras : [];
        const total = cams.reduce((s: number, c: { frame_count?: number }) => s + (c.frame_count ?? 0), 0);
        let recordingMin: number | null = null;
        if (cov?.recording_started_at && cov?.recording_ended_at) {
          const ms = new Date(cov.recording_ended_at).getTime() - new Date(cov.recording_started_at).getTime();
          if (ms > 0) recordingMin = Math.round(ms / 60000);
        }
        setFrameDiagnostics({ total, cameras: cams.length, recordingMin });
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [status, id]);

  const handleRetry = async () => {
    if (!id) return;
    setRetrying(true);
    try {
      // Check if there's already an active final job
      const { data: activeJob } = await supabase
        .from("analysis_jobs")
        .select("id, status")
        .eq("match_id", id)
        .eq("job_kind", "final")
        .in("status", ACTIVE_JOB_STATUSES)
        .maybeSingle();

      if (activeJob) {
        toast.info("Die Auswertung läuft schon.");
        setStatus(activeJob.status as JobStatus);
        setRetrying(false);
        return;
      }

      // Create new job
      const { data: newJob, error: jobError } = await supabase.from("analysis_jobs").insert({
        match_id: id,
        status: "queued",
        progress: 0,
        job_kind: "final",
      }).select().single();
      if (jobError) throw jobError;

      await supabase.from("matches").update({ status: "processing" }).eq("id", id);

      // Trigger analyze-match WITHOUT frames — edge function loads from storage
      const { error: fnError } = await supabase.functions.invoke("analyze-match", {
        body: { match_id: id, job_id: newJob.id },
      });
      if (fnError) console.error("retry analyze-match error:", fnError);

      setStatus("queued");
      setProgress(0);
      setErrorMessage(null);
      toast.info("Auswertung startet neu.");
    } catch {
      toast.error("Neustart hat nicht geklappt. Bitte gleich noch einmal versuchen.");
    } finally {
      setRetrying(false);
    }
  };

  const isComplete = status === "complete";
  const isFailed = status === "failed" || status === "cancelled";
  // Wartet der Auftrag noch, sind die Bilder trotzdem schon da: Schritt 1 ist dann erledigt.
  const currentStageIndex = isComplete ? STAGES.length : status === "interpreting" ? 2 : 1;
  const heading = isComplete ? "Bericht ist fertig" : isFailed ? "Auswertung hat nicht geklappt" : "Auswertung läuft";

  const diagnosis = (() => {
    if (!frameDiagnostics) return null;
    const { total, cameras, recordingMin } = frameDiagnostics;
    if (total === 0) return "Es sind keine Bilder angekommen. Vermutlich hatte das Handy keine Verbindung, oder die Aufnahme wurde nicht gestartet.";
    if (total < 15) return `Nur ${total} Bilder angekommen. Für eine Auswertung braucht es mindestens 15 pro Halbzeit.`;
    if (cameras === 0) return "Kein Handy hat während des Spiels aufgenommen.";
    if (recordingMin != null && recordingMin < 5) return `Die Aufnahme war mit ${recordingMin} Minuten zu kurz.`;
    return "Die Bilder sind da. Meist war die KI kurz nicht erreichbar, ein Neustart hilft dann.";
  })();

  return (
    <AppLayout>
      <div className="mx-auto max-w-xl space-y-6 py-4">
        <header>
          <h1 className="font-display text-4xl font-bold leading-none">{heading}</h1>
          <p className="mt-3 text-[15px] text-muted-foreground" aria-live="polite">
            {isComplete
              ? "Ergebnis, Spielverlauf, Stärken, Baustellen und Vorschläge fürs Training stehen bereit."
              : isFailed
                ? errorMessage || "Beim Auswerten ist etwas schiefgegangen."
                : "Du kannst die Seite schließen. Der Bericht erscheint unter Spiele, sobald er fertig ist."}
          </p>
        </header>

        {!isFailed && (
          <ol className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
            {STAGES.map((stage, i) => {
              const done = i < currentStageIndex;
              const active = i === currentStageIndex && !isComplete;
              return (
                <li key={stage.key} aria-current={active ? "step" : undefined} className="flex items-start gap-4 px-4 py-4">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-base font-bold ${
                      done ? "bg-foreground text-background" : active ? "border-2 border-foreground text-foreground" : "border border-border text-muted-foreground"
                    }`}
                  >
                    {done ? <Check className="h-4 w-4" /> : active ? <Loader2 className="h-4 w-4 animate-spin" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={`block font-display text-xl font-semibold leading-tight ${done || active ? "text-foreground" : "text-muted-foreground"}`}>
                      {stage.title}
                      <span className="sr-only">{done ? ", erledigt" : active ? ", läuft" : ", noch offen"}</span>
                    </span>
                    <span className="mt-0.5 block text-[15px] text-muted-foreground">{stage.text}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {!isComplete && !isFailed && (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-sm text-muted-foreground">
              <span>Fortschritt</span>
              <span className="tabular-nums">{Math.round(progress)} %</span>
            </div>
            <Progress value={progress} aria-label="Fortschritt der Auswertung" />
          </div>
        )}

        {showSlowBanner && !isFailed && (
          <aside className="flex items-start gap-3 rounded-md border border-border bg-raised p-4">
            <span aria-hidden="true" className="mt-0.5 inline-block h-5 w-3.5 shrink-0 -rotate-6 rounded-[2px] bg-yellow-card" />
            <p className="text-[15px]">
              Das dauert länger als üblich. Tut sich 30 Minuten lang nichts, bricht das System ab, und du kannst die Auswertung hier neu starten.
            </p>
          </aside>
        )}

        {isFailed && (
          <div className="space-y-4">
            {frameDiagnostics && (
              <section aria-labelledby="diagnose-title" className="rounded-md border border-border bg-card">
                <h2 id="diagnose-title" className="border-b border-border px-4 py-3 font-display text-xl font-semibold">Was angekommen ist</h2>
                <dl className="grid grid-cols-3 divide-x divide-border">
                  <div className="px-4 py-3">
                    <dt className="text-sm text-muted-foreground">Bilder</dt>
                    <dd className="font-display text-2xl font-bold tabular-nums">{frameDiagnostics.total}</dd>
                  </div>
                  <div className="px-4 py-3">
                    <dt className="text-sm text-muted-foreground">Handys</dt>
                    <dd className="font-display text-2xl font-bold tabular-nums">{frameDiagnostics.cameras}</dd>
                  </div>
                  <div className="px-4 py-3">
                    <dt className="text-sm text-muted-foreground">Aufnahme</dt>
                    <dd className="font-display text-2xl font-bold tabular-nums">{frameDiagnostics.recordingMin != null ? `${frameDiagnostics.recordingMin} Min` : "–"}</dd>
                  </div>
                </dl>
                {diagnosis && <p className="border-t border-border px-4 py-3 text-[15px] text-muted-foreground">{diagnosis}</p>}
              </section>
            )}
            <Button onClick={handleRetry} disabled={retrying} className="h-12 w-full text-base">
              {retrying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />}
              Auswertung neu starten
            </Button>
            <Button onClick={() => navigate(`/matches/${id}`)} variant="outline" className="h-12 w-full text-base">
              Zum Spiel
            </Button>
          </div>
        )}

        {isComplete && (
          <Button onClick={() => navigate(`/matches/${id}`)} className="h-12 w-full text-base">
            Bericht ansehen
          </Button>
        )}
      </div>
    </AppLayout>
  );
}
