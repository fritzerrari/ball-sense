import AppLayout from "@/components/AppLayout";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { useState, useEffect, useMemo, useRef, lazy, Suspense, type ReactNode } from "react";
import ErrorBoundary from "@/components/ErrorBoundary";
import { ArrowLeft, Brain, AlertTriangle, Loader2, RefreshCw, Download, MoreHorizontal, Share2, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePdfExport, PdfReportType } from "@/hooks/use-pdf-export";
import PostMatchEventEditor from "@/components/PostMatchEventEditor";
import AISuggestionsPanel from "@/components/AISuggestionsPanel";
import VideoBackfillUpload from "@/components/VideoBackfillUpload";
import PendingFramesRecoveryBanner from "@/components/PendingFramesRecoveryBanner";
import { MatchdayGuide } from "@/components/matchday/MatchdayGuide";
import { LineupSheet } from "@/components/lineup/LineupSheet";
import { ShareResultSheet } from "@/components/ShareResultSheet";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useMatch, useMatchEvents } from "@/hooks/use-matches";
import { useAuth } from "@/components/AuthProvider";
import { SkeletonCard } from "@/components/SkeletonCard";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useModuleAccess } from "@/hooks/use-module-access";
import { useOpponentHistory } from "@/hooks/use-opponent-history";

// Cockpit components
import TacticalGradeMatrix from "@/components/TacticalGradeMatrix";
import RiskRadar from "@/components/RiskRadar";
import PlayerSpotlight from "@/components/PlayerSpotlight";
import PlayerDevelopmentCards from "@/components/PlayerDevelopmentCards";
import DecisionCockpit from "@/components/DecisionCockpit";
import MatchContextBanner from "@/components/MatchContextBanner";
import { LabsToolsSection } from "@/components/report/LabsToolsSection";
import { ReportBlock } from "@/components/report/ReportBlock";
import OpponentDNA from "@/components/OpponentDNA";
import TrainingMicroCycle from "@/components/TrainingMicroCycle";
import { ReportScoreboard } from "@/components/matchday/ReportScoreboard";
import { ReportStory } from "@/components/matchday/ReportStory";
import { MatchNumbersBoard } from "@/components/matchday/MatchNumbersBoard";
import { MatchCoverageCard } from "@/components/matchday/MatchCoverageCard";
import { CardMarker, ConfidenceTag } from "@/components/matchday/primitives";
import { useClubHistory, useMatchNumbers } from "@/hooks/use-match-engine";
import { compareToAverage } from "@/lib/engine/match-engine";
import ChanceQualityPanel from "@/components/ChanceQualityPanel";
import TacticalBlueprintBoard from "@/components/TacticalBlueprintBoard";
import ShapeRecommendationCard from "@/components/ShapeRecommendationCard";
import SetPieceBreakdown from "@/components/SetPieceBreakdown";
import PressReleaseGenerator from "@/components/PressReleaseGenerator";

// Lazy-loaded analysis components
const HighlightGallery = lazy(() => import("@/components/HighlightGallery"));
const TransitionAnalysis = lazy(() => import("@/components/TransitionAnalysis"));
const FormationTimeline = lazy(() => import("@/components/FormationTimeline"));
const OpponentScoutReport = lazy(() => import("@/components/OpponentScoutReport"));
const OpponentHistoryProfile = lazy(() => import("@/components/OpponentHistoryProfile"));
const CameraRemotePanel = lazy(() => import("@/components/CameraRemotePanel"));
const CameraCoverageTimeline = lazy(() => import("@/components/CameraCoverageTimeline"));
const CameraCoverageMap = lazy(() => import("@/components/CameraCoverageMap"));

/** Reiter im Spielbericht: der ganze Text zuerst, dann die Details. */
const REPORT_TABS = [
  { value: "overview", label: "Bericht" },
  { value: "tactics", label: "Taktik" },
  { value: "players", label: "Spieler" },
  { value: "opponent", label: "Gegner" },
  { value: "training", label: "Training" },
  { value: "press", label: "Presse" },
] as const;

const INSIGHT_CATEGORY: Record<string, string> = {
  offense: "Angriff",
  defense: "Abwehr",
  transition: "Umschalten",
  set_piece: "Standards",
  general: "Allgemein",
};

/** Erkenntnisse mit hoher Wirkung zuerst, sonst in der Reihenfolge der KI. */
function sortInsights<T extends { content: string; sort_order: number }>(list: T[]): T[] {
  const impact = (x: T) => {
    const v = parseJson(x.content)?.impact_score;
    return typeof v === "number" ? v : 0;
  };
  return [...list].sort((a, b) => impact(b) - impact(a) || a.sort_order - b.sort_order);
}

const ZONE_LABEL: Record<string, string> = { left: "links", right: "rechts", center: "Zentrum", centre: "Zentrum", middle: "Zentrum" };

/** Chancen und Gefahrenzonen aus der Fotoauswertung, wenn keine Chancenqualität aus Ereignissen vorliegt. */
function ChancesFallback({
  chances,
  dangerZones,
}: {
  chances?: { home_chances?: number; away_chances?: number; pattern_notes?: string } | null;
  dangerZones?: { home_attack_zones?: string[]; home_vulnerable_zones?: string[] } | null;
}) {
  const attack = (dangerZones?.home_attack_zones ?? []).map((z) => ZONE_LABEL[z] ?? z);
  const vulnerable = (dangerZones?.home_vulnerable_zones ?? []).map((z) => ZONE_LABEL[z] ?? z);
  if (!chances && attack.length === 0 && vulnerable.length === 0) return null;
  return (
    <ReportBlock title={chances ? "Chancen und gefährliche Zonen" : "Gefährliche Zonen"} note="Aus den Spielfotos geschätzt.">
      <dl className="grid divide-y divide-border overflow-hidden rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {chances && (
          <div className="px-4 py-3">
            <dt className="text-sm text-muted-foreground">Torchancen</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">
              {chances.home_chances ?? "–"}:{chances.away_chances ?? "–"}
            </dd>
            {chances.pattern_notes && <dd className="mt-1 text-sm text-muted-foreground">{chances.pattern_notes}</dd>}
          </div>
        )}
        {(attack.length > 0 || vulnerable.length > 0) && (
          <div className="px-4 py-3">
            {attack.length > 0 && (
              <>
                <dt className="text-sm text-muted-foreground">Eure Angriffe kamen über</dt>
                <dd className="text-[15px] font-medium">{attack.join(", ")}</dd>
              </>
            )}
            {vulnerable.length > 0 && (
              <>
                <dt className="mt-2 text-sm text-muted-foreground">Verwundbar</dt>
                <dd className="text-[15px] font-medium">{vulnerable.join(", ")}</dd>
              </>
            )}
          </div>
        )}
      </dl>
    </ReportBlock>
  );
}

interface ReportSection {
  id: string;
  section_type: string;
  title: string;
  content: string;
  confidence: string;
  sort_order: number;
}

interface TrainingRec {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: number;
  linked_pattern: string | null;
}

interface AnalysisResult {
  id: string;
  result_type: string;
  data: any;
  confidence: number;
}

interface AnalysisJob {
  id: string;
  status: string;
  progress: number | null;
  error_message?: string | null;
  created_at?: string;
}

const ACTIVE_JOB_STATUSES = ["queued", "analyzing", "interpreting"] as const;
const TERMINAL_JOB_STATUSES = ["complete", "failed", "cancelled"] as const;

function parseJson(content: string): any {
  try { return JSON.parse(content); } catch { return null; }
}

/** Ein fehlerhaftes Widget soll nur seinen eigenen Bereich ausblenden, nicht den ganzen Bericht. */
function Safe({ label, children }: { label: string; children: ReactNode }) {
  return <ErrorBoundary variant="section" label={label}>{children}</ErrorBoundary>;
}

const FINISHED_MATCH_STATUSES = ["done", "completed", "complete"];
const JOB_POLL_INTERVAL_MS = 3000;

function resolveActiveJob(jobs: AnalysisJob[] | null | undefined): AnalysisJob | null {
  if (!jobs?.length) return null;
  return jobs.find((candidate) => ACTIVE_JOB_STATUSES.includes(candidate.status as typeof ACTIVE_JOB_STATUSES[number])) ?? null;
}

export default function MatchReport() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { clubId, clubName, clubLogoUrl } = useAuth();
  const { data: match, isLoading } = useMatch(id);
  const { data: matchEvents } = useMatchEvents(id);
  // Auswertungs-Engine: Zahlen aus erfassten Ereignissen + Vergleich mit früheren Spielen
  const numbers = useMatchNumbers(matchEvents, { us: match?.home_score, them: match?.away_score });
  const { data: clubHistory } = useClubHistory(clubId);
  const comparisons = useMemo(() => {
    if (!numbers || !match) return [];
    const previous = (clubHistory ?? []).filter((h) => h.id !== match.id && h.date <= match.date).map((h) => h.numbers);
    return compareToAverage(numbers, previous);
  }, [numbers, clubHistory, match]);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<"share" | "lineup" | "more" | null>(null);
  const { hasAccess: hasHighlights } = useModuleAccess("video_highlights");
  const { data: opponentProfile } = useOpponentHistory(match?.away_club_name);
  const { exportPdf, exporting } = usePdfExport();

  const [sections, setSections] = useState<ReportSection[]>([]);
  const [training, setTraining] = useState<TrainingRec[]>([]);
  const [analysisResults, setAnalysisResults] = useState<AnalysisResult[]>([]);
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [, setLoadingReport] = useState(true);
  const [reprocessing, setReprocessing] = useState(false);
  const VALID_TABS = ["overview", "tactics", "players", "opponent", "training", "press"] as const;
  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get("tab");
    // Alte Links auf "cockpit" landen bei Taktik, dort steht der Abgleich mit dem Plan.
    if (t === "cockpit") return "tactics";
    return t && (VALID_TABS as readonly string[]).includes(t) ? t : "overview";
  });

  // Aus den Story-Karten: Reiter wählen und dorthin scrollen.
  const openTab = (tab: string) => {
    setActiveTab(tab);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }));
  };

  const handleJumpToTab = (tab: string, extra?: Record<string, string>) => {
    setActiveTab(tab);
    if (extra) {
      const next = new URLSearchParams(searchParams);
      next.set("tab", tab);
      Object.entries(extra).forEach(([k, v]) => next.set(k, v));
      setSearchParams(next, { replace: true });
    }
  };

  // Sync tab → URL so the user can share/refresh deep-linked sections
  useEffect(() => {
    const current = searchParams.get("tab");
    if (current === activeTab) return;
    if (activeTab === "overview" && !current) return;
    const next = new URLSearchParams(searchParams);
    if (activeTab === "overview") next.delete("tab"); else next.set("tab", activeTab);
    setSearchParams(next, { replace: true });
  }, [activeTab, searchParams, setSearchParams]);

  // Wird erhöht, sobald eine neue Analyse startet; startet das Abfragen des Job-Status neu.
  const [pollGeneration, setPollGeneration] = useState(0);
  const sawActiveJobRef = useRef(false);

  const loadReportData = async (): Promise<AnalysisJob | null> => {
    if (!id) return null;
    setLoadingReport(true);
    try {
      const [sectionsRes, trainingRes, resultsRes, jobsRes] = await Promise.all([
        supabase.from("report_sections").select("*").eq("match_id", id).order("sort_order"),
        supabase.from("training_recommendations").select("*").eq("match_id", id).order("priority"),
        supabase.from("analysis_results").select("*").eq("match_id", id),
        supabase.from("analysis_jobs").select("id, status, progress, error_message, created_at").eq("match_id", id).order("created_at", { ascending: false }).limit(5),
      ]);
      const firstError = sectionsRes.error ?? trainingRes.error ?? resultsRes.error ?? jobsRes.error;
      if (firstError) {
        toast.error("Bericht konnte nicht vollständig geladen werden. Bitte später erneut versuchen.");
      }
      setSections(sectionsRes.data ?? []);
      setTraining(trainingRes.data ?? []);
      setAnalysisResults(resultsRes.data ?? []);
      const active = resolveActiveJob(jobsRes.data ?? []);
      setJob(active);
      return active;
    } finally {
      setLoadingReport(false);
    }
  };

  // Lädt den Bericht und fragt den Job-Status ab, solange eine Analyse läuft.
  // Ist sie fertig, wird der Bericht automatisch neu geladen.
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      const { data } = await supabase
        .from("analysis_jobs")
        .select("id, status, progress, error_message, created_at")
        .eq("match_id", id)
        .order("created_at", { ascending: false })
        .limit(5);
      if (cancelled) return;
      const activeJob = resolveActiveJob(data ?? []);
      setJob(activeJob);
      if (activeJob) {
        sawActiveJobRef.current = true;
        timer = setTimeout(poll, JOB_POLL_INTERVAL_MS);
      } else if (sawActiveJobRef.current) {
        sawActiveJobRef.current = false;
        const failed = (data ?? [])[0];
        if (failed?.status === "failed") {
          toast.error(failed.error_message ? `Analyse fehlgeschlagen: ${failed.error_message}` : "Analyse fehlgeschlagen.");
        } else {
          toast.success("Analyse fertig – der Bericht ist aktualisiert.");
        }
        void loadReportData();
      }
    };

    void loadReportData().then((active) => {
      if (cancelled) return;
      if (active) {
        sawActiveJobRef.current = true;
        timer = setTimeout(poll, JOB_POLL_INTERVAL_MS);
      }
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // loadReportData liest nur id; ein neuer Lauf startet über pollGeneration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, pollGeneration]);

  const handleReprocess = async () => {
    if (!id) return;
    setReprocessing(true);
    const previousStatus = match?.status;
    try {
      // Nach der Auswertung werden die Spielfotos gelöscht. Ohne Fotos gar nicht erst umschalten,
      // sonst hängt ein fertiges Spiel auf „Auswertung läuft“.
      const { data: files, error: listError } = await supabase.storage.from("match-frames").list("", { search: id, limit: 1 });
      if (!listError && files && files.length === 0) {
        toast.info("Zu diesem Spiel liegen keine Fotos vor. Nach einer Auswertung werden sie gelöscht; unter „Mehr“ kannst du ein Video nachladen.", { duration: 8000 });
        return;
      }
      const { data: newJob, error } = await supabase.from("analysis_jobs").insert({
        match_id: id, status: "queued", progress: 0,
      }).select().single();
      if (error) throw error;
      const { error: matchError } = await supabase.from("matches").update({ status: "processing" }).eq("id", id);
      if (matchError) throw matchError;

      setJob({ id: newJob.id, status: "queued", progress: 0 });
      toast.success("Analyse gestartet. Das dauert einige Minuten – der Bericht aktualisiert sich von selbst.");

      // Nicht auf die komplette KI-Auswertung warten: der Status kommt über das Abfragen.
      void supabase.functions
        .invoke("analyze-match", { body: { match_id: id, job_id: newJob.id } })
        .then(async ({ error: fnError }) => {
          if (!fnError) return;
          const status = (fnError as { context?: { status?: number } }).context?.status;
          // 4xx: Anfrage wurde abgelehnt, die Analyse läuft also gar nicht erst.
          if (typeof status === "number" && status < 500) {
            await supabase.from("analysis_jobs")
              .update({ status: "failed", error_message: fnError.message })
              .eq("id", newJob.id);
            if (previousStatus) await supabase.from("matches").update({ status: previousStatus }).eq("id", id);
          }
          console.warn("[MatchReport] analyze-match:", fnError);
        });
      setPollGeneration((g) => g + 1);
    } catch (err: any) {
      toast.error(err?.message ?? "Analyse konnte nicht gestartet werden.");
    } finally {
      setReprocessing(false);
    }
  };

  if (isLoading) return <AppLayout><div className="mx-auto max-w-5xl"><SkeletonCard count={3} /></div></AppLayout>;
  if (!match) return <AppLayout><div className="mx-auto max-w-5xl py-20 text-center text-muted-foreground">Spiel nicht gefunden</div></AppLayout>;

  // Extract sections by type
  const getSection = (type: string) => sections.find(s => s.section_type === type);
  const summary = getSection("summary");
  const insights = sections.filter(s => s.section_type === "insight");
  const coaching = getSection("coaching");
  const matchRating = parseJson(getSection("match_rating")?.content ?? "null");
  const tacticalGrades = parseJson(getSection("tactical_grades")?.content ?? "null");
  const momentumData = parseJson(getSection("momentum")?.content ?? "null");
  const riskMatrix = parseJson(getSection("risk_matrix")?.content ?? "null");
  const playerSpotlight = parseJson(getSection("player_spotlight")?.content ?? "null");
  const opponentDna = parseJson(getSection("opponent_dna")?.content ?? "null");
  const nextMatchActions = parseJson(getSection("next_match_actions")?.content ?? "null");
  const trainingMicroCycle = parseJson(getSection("training_micro_cycle")?.content ?? "null");
  const opponentScouting = getSection("opponent_scouting");
  const chanceQuality = parseJson(getSection("chance_quality")?.content ?? "null");
  const tacticalBlueprint = parseJson(getSection("tactical_blueprint")?.content ?? "null");
  const shapeRecommendation = parseJson(getSection("shape_recommendation")?.content ?? "null");
  const setPieceBreakdown = parseJson(getSection("set_piece_breakdown")?.content ?? "null");

  // Analysis results
  const dangerZones = analysisResults.find(r => r.result_type === "danger_zones");
  const chances = analysisResults.find(r => r.result_type === "chances");
  const framePositions = analysisResults.find(r => r.result_type === "frame_positions");
  // Ehrliche Abdeckung je Viertelstunde (Helfer-Paket); ältere Analysen haben sie nicht.
  const coverageResult = analysisResults.find(r => r.result_type === "coverage");
  const transitions = analysisResults.find(r => r.result_type === "transitions");
  const formationTimeline = analysisResults.find(r => r.result_type === "formation_timeline");

  const isProcessing = !!job?.status && !TERMINAL_JOB_STATUSES.includes(job.status as typeof TERMINAL_JOB_STATUSES[number]);
  const hasReport = sections.length > 0;
  const showGuide = !hasReport && !isProcessing && match.status === "setup";

  const cameraTools = (
    <>
        {/* Camera Remote */}
        {id && <Safe label="Kamera-Fernsteuerung"><Suspense fallback={null}><CameraRemotePanel matchId={id} /></Suspense></Safe>}

        {/* Camera Coverage Timeline (only renders when 2+ cameras contributed) */}
        {id && !coverageResult && <Safe label="Kamera-Zeitleiste"><Suspense fallback={null}><CameraCoverageTimeline matchId={id} /></Suspense></Safe>}

        {/* Camera Coverage Map: visual pitch with detection heatmap, blind zones & camera FOV rectangles */}
        {id && (
          <Safe label="Kamera-Abdeckung">
            <Suspense fallback={null}>
              <CameraCoverageMap
                matchId={id}
                framePositions={(framePositions?.data as any)?.frames ?? null}
              />
            </Suspense>
          </Safe>
        )}

    </>
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-5">
        <PendingFramesRecoveryBanner />
        {/* Kopf: Gegner als Titel, darunter nur die häufigsten Handgriffe */}
        <div className="flex items-start gap-2">
          <Link to="/matches" aria-label="Zurück zu den Spielen" className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-muted">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0 pt-1">
            <h1 className="font-display text-3xl font-bold leading-none">
              {match.match_type === "training" ? "Training" : match.away_club_name ? `Gegen ${match.away_club_name}` : "Spiel"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {new Date(`${match.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}
              {match.kickoff ? `, ${String(match.kickoff).slice(0, 5)} Uhr` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {typeof match.home_score === "number" && typeof match.away_score === "number" && (
            <Button size="sm" className="gap-2" onClick={() => setPanel("share")}>
              <Share2 className="h-4 w-4" aria-hidden="true" /> Teilen
            </Button>
          )}
          <Button variant="secondary" size="sm" className="gap-2" onClick={() => setPanel("lineup")}>
            <UsersRound className="h-4 w-4" aria-hidden="true" /> Aufstellung
          </Button>
          <Button variant="secondary" size="sm" className="gap-2" onClick={() => setPanel("more")}>
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" /> Mehr
          </Button>
          {(() => {
            const cov = (match as any)?.fields?.calibration?.coverage as string | undefined;
            if (!cov || cov === "full") return null;
            const label = cov === "left_half" ? "Linke Hälfte" : cov === "right_half" ? "Rechte Hälfte" : "Teilfeld";
            return (
              <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning gap-1">
                <AlertTriangle className="h-3 w-3" />
                Nur {label} im Bild
              </Badge>
            );
          })()}
        </div>

        <LineupSheet matchId={match.id} open={panel === "lineup"} onOpenChange={(o) => setPanel(o ? "lineup" : null)} />
        {typeof match.home_score === "number" && typeof match.away_score === "number" && (
          <ShareResultSheet
            open={panel === "share"}
            onOpenChange={(o) => setPanel(o ? "share" : null)}
            opponent={match.away_club_name || "Gegner"}
            homeScore={match.home_score}
            awayScore={match.away_score}
            date={match.date}
            events={matchEvents ?? []}
          />
        )}
        <Sheet open={panel === "more"} onOpenChange={(o) => setPanel(o ? "more" : null)}>
          <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-sm">
            <SheetHeader className="mb-4 text-left">
              <SheetTitle className="font-display text-3xl">Mehr zum Spiel</SheetTitle>
              <SheetDescription>Ereignisse nachtragen, Video nachladen, Bericht speichern.</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col items-stretch gap-2">
          {id && <PostMatchEventEditor matchId={id} onEventsChanged={loadReportData} />}
          {id && <VideoBackfillUpload matchId={id} onComplete={loadReportData} />}
          {hasReport && id && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5" disabled={exporting}>
                  {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  Bericht als PDF
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-56 p-2" align="end">
                <div className="space-y-1">
                  {[
                    { type: "full_report" as PdfReportType, label: "Kompletter Report" },
                    { type: "training_plan" as PdfReportType, label: "Trainingsplan" },
                    { type: "match_prep" as PdfReportType, label: "Gegner-Briefing" },
                    { type: "halftime_tactics" as PdfReportType, label: "Halbzeit-Taktik" },
                  ].map(({ type, label }) => (
                    <button
                      key={type}
                      onClick={() => exportPdf(id, type, { clubName: clubName ?? undefined })}
                      className="w-full text-left text-sm px-3 py-2 rounded-md hover:bg-muted transition-colors"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          )}
          <Button variant="outline" size="sm" onClick={handleReprocess} disabled={reprocessing || !!isProcessing} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? "animate-spin" : ""}`} />
            Fotos neu auswerten
          </Button>
            </div>
          </SheetContent>
        </Sheet>

        {!hasReport && cameraTools}

        {/* AI Suggestions: Scenes & Goal candidates from Phase 3 */}
        {id && <Safe label="KI-Vorschläge"><AISuggestionsPanel matchId={id} onEventsChanged={loadReportData} /></Safe>}

        {/* Processing state */}
        {isProcessing && (
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="flex items-center gap-4 py-5">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <div>
                <p className="font-medium">Analyse läuft… ({job?.progress ?? 0}%)</p>
                <p className="text-sm text-muted-foreground">
                  {job?.status === "analyzing" && "Spielstruktur wird analysiert"}
                  {job?.status === "interpreting" && "Coaching-Insights werden generiert"}
                  {job?.status === "queued" && "In der Warteschlange"}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {showGuide && <MatchdayGuide matchId={match.id} onAnalyze={handleReprocess} analyzing={reprocessing} />}

        {/* No report yet */}
        {!hasReport && !isProcessing && !showGuide && (
          <Card>
            <CardContent className="py-12 text-center space-y-4">
              <Brain className="h-12 w-12 text-muted-foreground/30 mx-auto" />
              <div>
                <h2 className="font-semibold font-display text-lg">Noch kein Bericht</h2>
                <p className="text-sm text-muted-foreground mt-1">Lade unter „Mehr“ ein Video nach oder starte die Auswertung.</p>
              </div>
              <Button onClick={handleReprocess} disabled={reprocessing} className="gap-2">
                <Brain className="h-4 w-4" /> Auswertung starten
              </Button>
            </CardContent>
          </Card>
        )}

        {/* ═══════════ COCKPIT REPORT ═══════════ */}
        {hasReport && (
          <>
            {/* ERGEBNISTAFEL + BERICHT IN KÜRZE (Matchday-Design) */}
            <Safe label="Ergebnistafel">
              <ReportScoreboard
                clubName={clubName}
                clubLogoUrl={clubLogoUrl}
                opponent={match.away_club_name || null}
                homeScore={match.home_score}
                awayScore={match.away_score}
                date={match.date}
                kickoff={match.kickoff}
                rating={matchRating && typeof matchRating === "object" ? matchRating : null}
                momentum={numbers && numbers.momentum.length > 0 ? numbers.momentum : Array.isArray(momentumData) ? momentumData : []}
                momentumSource={
                  numbers && numbers.momentum.length > 0
                    ? `aus ${numbers.evidence.n} erfassten Ereignissen`
                    : "als KI-Schätzung aus dem Video"
                }
                goals={(matchEvents ?? [])
                  .filter((e) => e.event_type === "goal" || e.event_type === "conceded_goal")
                  .map((e) => ({
                    minute: e.minute,
                    ours: e.event_type === "goal" && e.team !== "away",
                    label: e.player_name ?? null,
                  }))}
              />
            </Safe>

            <Safe label="Bericht in Kürze">
              <ReportStory
                summary={summary ? { content: summary.content, confidence: summary.confidence ?? null } : null}
                insights={insights}
                riskMatrix={riskMatrix}
                riskConfidence={getSection("risk_matrix")?.confidence ?? null}
                nextMatchActions={nextMatchActions}
                training={training}
                onOpenTab={openTab}
              />
            </Safe>

            {cameraTools}

            {numbers && (
              <Safe label="Spiel in Zahlen">
                <MatchNumbersBoard numbers={numbers} comparisons={comparisons} />
              </Safe>
            )}

            {coverageResult && (
              <Safe label="Kamera-Abdeckung je Viertelstunde">
                <MatchCoverageCard data={coverageResult.data} />
              </Safe>
            )}

            {/* REITER: der ganze Bericht und die Details, logisch gruppiert */}
            <div ref={tabsRef} className="scroll-mt-20 pt-2">
              <h2 className="font-display text-2xl font-semibold">Alle Details</h2>
            </div>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
              <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                <TabsList className="inline-flex h-auto w-max gap-1 rounded-md border border-border bg-card p-1">
                  {REPORT_TABS.map((t) => (
                    <TabsTrigger
                      key={t.value}
                      value={t.value}
                      className="h-11 rounded-[4px] px-4 text-sm font-medium text-muted-foreground data-[state=active]:bg-foreground data-[state=active]:text-background data-[state=active]:shadow-none"
                    >
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>

              {/* ═══ BERICHT: der vollständige Text der KI ═══ */}
              <TabsContent value="overview" className="space-y-6">
                <Safe label="Bericht">
                  {summary && (
                    <ReportBlock title="Zusammenfassung" confidence={summary.confidence}>
                      <p className="whitespace-pre-line text-[15px] leading-relaxed">{summary.content}</p>
                    </ReportBlock>
                  )}

                  {insights.length > 0 && (
                    <ReportBlock title="Alle Erkenntnisse" note={`${insights.length} ${insights.length === 1 ? "Erkenntnis" : "Erkenntnisse"} der KI, die wichtigsten zuerst.`}>
                      <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                        {sortInsights(insights).map((ins) => {
                          const parsed = parseJson(ins.content);
                          const description = typeof parsed?.description === "string" ? parsed.description : ins.content;
                          const category = typeof parsed?.category === "string" ? INSIGHT_CATEGORY[parsed.category] : null;
                          return (
                            <li key={ins.id} className="px-4 py-3">
                              {category && <p className="text-sm text-muted-foreground">{category}</p>}
                              <p className="font-display text-xl font-semibold leading-tight">{ins.title}</p>
                              <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{description}</p>
                              <ConfidenceTag confidence={ins.confidence} className="mt-2" />
                            </li>
                          );
                        })}
                      </ul>
                    </ReportBlock>
                  )}

                  {riskMatrix && <RiskRadar risks={riskMatrix} />}

                  {coaching && (
                    <ReportBlock title="Schlussfolgerungen für den Trainer" confidence={coaching.confidence}>
                      <p className="whitespace-pre-line text-[15px] leading-relaxed">{coaching.content}</p>
                    </ReportBlock>
                  )}

                  {!summary && insights.length === 0 && !coaching && (
                    <p className="rounded-md border border-dashed border-border p-4 text-[15px] text-muted-foreground">Für dieses Spiel gibt es noch keinen schriftlichen Bericht.</p>
                  )}
                </Safe>
              </TabsContent>

              {/* ═══ TAKTIK: Plan, Spielbild, Chancen, Standards, nächste Grundordnung ═══ */}
              <TabsContent value="tactics" className="space-y-6">
                <Safe label="Taktik">
                  {id && <DecisionCockpit matchId={id} onJumpToTab={handleJumpToTab} />}

                  {tacticalBlueprint && Array.isArray(tacticalBlueprint) && <TacticalBlueprintBoard blocks={tacticalBlueprint} />}

                  {chanceQuality ? (
                    <ChanceQualityPanel data={chanceQuality} homeName={clubName ?? "Wir"} awayName={match.away_club_name ?? "Gegner"} />
                  ) : (
                    (chances || dangerZones) && <ChancesFallback chances={chances?.data} dangerZones={dangerZones?.data} />
                  )}
                  {chanceQuality && dangerZones && <ChancesFallback dangerZones={dangerZones.data} />}

                  {setPieceBreakdown && (
                    <SetPieceBreakdown data={setPieceBreakdown} homeName={clubName ?? "Wir"} awayName={match.away_club_name ?? "Gegner"} />
                  )}

                  {shapeRecommendation && <ShapeRecommendationCard data={shapeRecommendation} />}

                  {formationTimeline?.data?.length > 0 && (
                    <Suspense fallback={<SkeletonCard count={1} />}>
                      <FormationTimeline data={formationTimeline.data} />
                    </Suspense>
                  )}
                  {transitions?.data?.length > 0 && (
                    <Suspense fallback={<SkeletonCard count={1} />}>
                      <TransitionAnalysis data={transitions.data} intervalSec={framePositions?.data?.interval_sec ?? 30} />
                    </Suspense>
                  )}

                  {hasHighlights && id && (
                    <Suspense fallback={<SkeletonCard count={1} />}>
                      <HighlightGallery matchId={id} />
                    </Suspense>
                  )}

                  {id && <MatchContextBanner matchId={id} />}

                  {tacticalGrades && (
                    <details className="group rounded-md border border-border bg-card">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium">
                        Noten je Spielbereich
                        <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90">›</span>
                      </summary>
                      <div className="border-t border-border p-4">
                        <TacticalGradeMatrix grades={tacticalGrades} />
                      </div>
                    </details>
                  )}
                </Safe>
              </TabsContent>

              {/* ═══ SPIELER ═══ */}
              <TabsContent value="players" className="space-y-6">
                <Safe label="Spieler">
                  {id && <PlayerDevelopmentCards matchId={id} />}
                  {(playerSpotlight?.mvp || playerSpotlight?.concern) && <PlayerSpotlight mvp={playerSpotlight.mvp} concern={playerSpotlight.concern} />}
                </Safe>
              </TabsContent>

              {/* ═══ GEGNER ═══ */}
              <TabsContent value="opponent" className="space-y-6">
                <Safe label="Gegner">
                  {opponentDna && <OpponentDNA dna={opponentDna} actions={nextMatchActions ?? undefined} />}
                  {opponentScouting &&
                    (() => {
                      const scoutData = parseJson(opponentScouting.content);
                      return scoutData ? (
                        <Suspense fallback={<SkeletonCard count={1} />}>
                          <OpponentScoutReport data={scoutData} />
                        </Suspense>
                      ) : null;
                    })()}
                  {opponentProfile && opponentProfile.matchCount >= 1 && (
                    <Suspense fallback={<SkeletonCard count={1} />}>
                      <OpponentHistoryProfile profile={opponentProfile} />
                    </Suspense>
                  )}
                  {!opponentDna && !opponentScouting && !opponentProfile && (
                    <p className="rounded-md border border-dashed border-border p-4 text-[15px] text-muted-foreground">Zu diesem Gegner gibt es noch keine Auswertung.</p>
                  )}
                </Safe>
              </TabsContent>

              {/* ═══ TRAINING ═══ */}
              <TabsContent value="training" className="space-y-6">
                <Safe label="Training">
                  {trainingMicroCycle && <TrainingMicroCycle sessions={trainingMicroCycle} />}
                  {training.length > 0 && !trainingMicroCycle && (
                    <ReportBlock title="Vorschläge fürs Training" note="Aus den Baustellen dieses Spiels abgeleitet.">
                      <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                        {training.map((rec) => (
                          <li key={rec.id} className="flex gap-3 px-4 py-3">
                            {rec.priority === 1 ? <CardMarker level="yellow" className="mt-1" /> : <span aria-hidden="true" className="w-3 shrink-0" />}
                            <div className="min-w-0">
                              <p className="font-display text-xl font-semibold leading-tight">
                                {rec.title}
                                {rec.priority === 1 && <span className="ml-2 font-sans text-sm font-medium text-muted-foreground">zuerst</span>}
                              </p>
                              <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{rec.description}</p>
                              {rec.linked_pattern && <p className="mt-1 text-sm text-muted-foreground">Grund: {rec.linked_pattern}</p>}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </ReportBlock>
                  )}
                  {!trainingMicroCycle && training.length === 0 && (
                    <p className="rounded-md border border-dashed border-border p-4 text-[15px] text-muted-foreground">Für dieses Spiel gibt es noch keine Trainingsvorschläge.</p>
                  )}
                </Safe>
              </TabsContent>

              {/* ═══ PRESSE: Vor- und Nachbericht ═══ */}
              <TabsContent value="press" className="space-y-6">
                <Safe label="Presse">
                  {id && (
                    <PressReleaseGenerator
                      matchId={id}
                      finished={FINISHED_MATCH_STATUSES.includes(match?.status ?? "")}
                      homeTeam={clubName ?? undefined}
                      awayTeam={match?.away_club_name ?? undefined}
                    />
                  )}
                </Safe>
              </TabsContent>
            </Tabs>

            {/* Labs: KI-Werkzeuge in Erprobung, eingeklappt und erst beim Öffnen geladen. */}
            {id && <LabsToolsSection matchId={id} finished={FINISHED_MATCH_STATUSES.includes(match?.status ?? "")} />}

            {/* Confidence disclaimer */}
            <div className="border-t border-border pt-4">
              <p className="max-w-prose text-sm text-muted-foreground">
                Diese Analyse beruht auf euren Einträgen und der KI-Auswertung von Spielfotos. Sie ist eine Hilfe fürs Coaching, kein exakter Messwert. Vertraue auch deinem eigenen Blick als Trainer.
              </p>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
