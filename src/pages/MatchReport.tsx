import AppLayout from "@/components/AppLayout";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { useState, useEffect, useMemo, useRef, lazy, Suspense, type ReactNode } from "react";
import ErrorBoundary from "@/components/ErrorBoundary";
import {
  ArrowLeft, Brain, Lightbulb, Target, Shield, Zap,
  ClipboardList, AlertTriangle, TrendingUp, Calendar,
  Loader2, RefreshCw, ChevronRight, Swords, Users, Dumbbell,
  Download, Newspaper,
} from "lucide-react";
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
import PreFlightCheckCard from "@/components/PreFlightCheckCard";
import { useMatch, useMatchEvents } from "@/hooks/use-matches";
import { useAuth } from "@/components/AuthProvider";
import { SkeletonCard } from "@/components/SkeletonCard";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useModuleAccess } from "@/hooks/use-module-access";
import { useOpponentHistory } from "@/hooks/use-opponent-history";
import { motion } from "framer-motion";

// Cockpit components
import MomentumTimeline from "@/components/MomentumTimeline";
import TacticalGradeMatrix from "@/components/TacticalGradeMatrix";
import RiskRadar from "@/components/RiskRadar";
import PlayerSpotlight from "@/components/PlayerSpotlight";
import PlayerDevelopmentCards from "@/components/PlayerDevelopmentCards";
import DecisionCockpit from "@/components/DecisionCockpit";
import MatchContextBanner from "@/components/MatchContextBanner";
import WhatIfBoard from "@/components/WhatIfBoard";
import AutoPatternClips from "@/components/AutoPatternClips";
import OpponentDNA from "@/components/OpponentDNA";
import TrainingMicroCycle from "@/components/TrainingMicroCycle";
import { ReportScoreboard } from "@/components/matchday/ReportScoreboard";
import { ReportStory } from "@/components/matchday/ReportStory";
import { MatchNumbersBoard } from "@/components/matchday/MatchNumbersBoard";
import { MatchCoverageCard } from "@/components/matchday/MatchCoverageCard";
import { useClubHistory, useMatchNumbers } from "@/hooks/use-match-engine";
import { compareToAverage } from "@/lib/engine/match-engine";
import ChanceQualityPanel from "@/components/ChanceQualityPanel";
import TacticalBlueprintBoard from "@/components/TacticalBlueprintBoard";
import ShapeRecommendationCard from "@/components/ShapeRecommendationCard";
import SetPieceBreakdown from "@/components/SetPieceBreakdown";
import HighlightReelGenerator from "@/components/HighlightReelGenerator";
import FoulProbabilityPanel from "@/components/FoulProbabilityPanel";
import LiveCoachingPanel from "@/components/LiveCoachingPanel";
import PressReleaseGenerator from "@/components/PressReleaseGenerator";

// Lazy-loaded analysis components
const CoachingCockpit = lazy(() => import("@/components/CoachingCockpit"));
const HighlightGallery = lazy(() => import("@/components/HighlightGallery"));
const TacticalAIChat = lazy(() => import("@/components/TacticalAIChat"));
const HighlightStory = lazy(() => import("@/components/HighlightStory"));
const TransitionAnalysis = lazy(() => import("@/components/TransitionAnalysis"));
const FormationTimeline = lazy(() => import("@/components/FormationTimeline"));
const FatigueIndicator = lazy(() => import("@/components/FatigueIndicator"));
const OpponentScoutReport = lazy(() => import("@/components/OpponentScoutReport"));
const OpponentHistoryProfile = lazy(() => import("@/components/OpponentHistoryProfile"));
const CameraRemotePanel = lazy(() => import("@/components/CameraRemotePanel"));
const CameraCoverageTimeline = lazy(() => import("@/components/CameraCoverageTimeline"));
const CameraCoverageMap = lazy(() => import("@/components/CameraCoverageMap"));

const CATEGORY_ICONS: Record<string, typeof Target> = {
  offense: Target,
  defense: Shield,
  transition: Zap,
  set_piece: TrendingUp,
  general: Lightbulb,
};

const CONFIDENCE_STYLES: Record<string, { bg: string; text: string; label: string; reason: string }> = {
  high: { bg: "bg-emerald-500/10", text: "text-success", label: "Belastbar", reason: "Hohe Datendichte und konsistente Muster erkannt" },
  medium: { bg: "bg-amber-500/10", text: "text-warning", label: "Eingeschränkt", reason: "Teilweise Datenlücken, Muster plausibel aber nicht eindeutig" },
  estimated: { bg: "bg-orange-500/10", text: "text-warning", label: "Geschätzt", reason: "Wenig Datenpunkte, KI-Hochrechnung auf Basis verfügbarer Frames" },
};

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
  const { hasAccess: hasHighlights } = useModuleAccess("video_highlights");
  const { data: opponentProfile } = useOpponentHistory(match?.away_club_name);
  const { exportPdf, exporting } = usePdfExport();

  const [sections, setSections] = useState<ReportSection[]>([]);
  const [training, setTraining] = useState<TrainingRec[]>([]);
  const [analysisResults, setAnalysisResults] = useState<AnalysisResult[]>([]);
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [loadingReport, setLoadingReport] = useState(true);
  const [reprocessing, setReprocessing] = useState(false);
  const VALID_TABS = ["cockpit", "overview", "tactics", "players", "opponent", "training", "press"] as const;
  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get("tab");
    return t && (VALID_TABS as readonly string[]).includes(t) ? t : "cockpit";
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
    if (activeTab === "cockpit" && !current) return;
    const next = new URLSearchParams(searchParams);
    if (activeTab === "cockpit") next.delete("tab"); else next.set("tab", activeTab);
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
    try {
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
  const pressingData = analysisResults.find(r => r.result_type === "pressing_data");
  const transitions = analysisResults.find(r => r.result_type === "transitions");
  const passDirections = analysisResults.find(r => r.result_type === "pass_directions");
  const formationTimeline = analysisResults.find(r => r.result_type === "formation_timeline");
  const teamSizeDetected = analysisResults.find(r => r.result_type === "team_size_detected")?.data;

  const isProcessing = !!job?.status && !TERMINAL_JOB_STATUSES.includes(job.status as typeof TERMINAL_JOB_STATUSES[number]);
  const hasReport = sections.length > 0;

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-5">
        <PendingFramesRecoveryBanner />
        {/* Kopf: Titel und Werkzeuge (mobil seitlich wischbar statt umbrechend) */}
        <div className="flex items-center gap-2">
          <Link to="/matches" aria-label="Zurück zu den Spielen" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-md transition-colors hover:bg-muted">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="font-display text-3xl font-bold leading-none">Spielbericht</h1>
        </div>
        <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          {(() => {
            const cov = (match as any)?.fields?.calibration?.coverage as string | undefined;
            if (!cov || cov === "full") return null;
            const label = cov === "left_half" ? "Linke Hälfte" : cov === "right_half" ? "Rechte Hälfte" : "Teilfeld";
            return (
              <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning gap-1">
                <AlertTriangle className="h-3 w-3" />
                Halbfeld-Analyse · {label}
              </Badge>
            );
          })()}
          {id && <PostMatchEventEditor matchId={id} onEventsChanged={loadReportData} />}
          {id && <VideoBackfillUpload matchId={id} onComplete={loadReportData} />}
          {hasReport && id && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5" disabled={exporting}>
                  {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  PDF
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
            Neu analysieren
          </Button>
        </div>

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

        {/* Pre-Match Readiness Check (only when match is in setup phase) */}
        {!hasReport && !isProcessing && match?.status === "setup" && id && (
          <PreFlightCheckCard
            matchId={id}
            homeClubId={match.home_club_id ?? null}
            fieldId={match.field_id ?? null}
            awayClubName={match.away_club_name ?? null}
          />
        )}

        {/* No report yet */}
        {!hasReport && !isProcessing && (
          <Card>
            <CardContent className="py-12 text-center space-y-4">
              <Brain className="h-12 w-12 text-muted-foreground/30 mx-auto" />
              <div>
                <h2 className="font-semibold font-display text-lg">Noch kein Report</h2>
                <p className="text-sm text-muted-foreground mt-1">Lade ein Video hoch oder starte eine neue Analyse.</p>
              </div>
              <Button onClick={handleReprocess} disabled={reprocessing} className="gap-2">
                <Brain className="h-4 w-4" /> Analyse starten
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

            {/* TAB NAVIGATION */}
            <div ref={tabsRef} className="scroll-mt-20 pt-2">
              <h2 className="mb-3 font-display text-2xl font-semibold">Alle Details</h2>
            </div>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <TabsList className="w-full grid grid-cols-3 sm:grid-cols-7 h-auto sm:h-11">
                <TabsTrigger value="cockpit" className="gap-1.5 text-xs sm:text-sm">
                  <Brain className="h-3.5 w-3.5 hidden sm:block" />
                  Cockpit
                </TabsTrigger>
                <TabsTrigger value="overview" className="gap-1.5 text-xs sm:text-sm">
                  <Lightbulb className="h-3.5 w-3.5 hidden sm:block" />
                  Übersicht
                </TabsTrigger>
                <TabsTrigger value="tactics" className="gap-1.5 text-xs sm:text-sm">
                  <Swords className="h-3.5 w-3.5 hidden sm:block" />
                  Taktik
                </TabsTrigger>
                <TabsTrigger value="players" className="gap-1.5 text-xs sm:text-sm">
                  <Users className="h-3.5 w-3.5 hidden sm:block" />
                  Spieler
                </TabsTrigger>
                <TabsTrigger value="opponent" className="gap-1.5 text-xs sm:text-sm">
                  <Shield className="h-3.5 w-3.5 hidden sm:block" />
                  Gegner
                </TabsTrigger>
                <TabsTrigger value="training" className="gap-1.5 text-xs sm:text-sm">
                  <Dumbbell className="h-3.5 w-3.5 hidden sm:block" />
                  Training
                </TabsTrigger>
                <TabsTrigger value="press" className="gap-1.5 text-xs sm:text-sm">
                  <Newspaper className="h-3.5 w-3.5 hidden sm:block" />
                  Presse
                </TabsTrigger>
              </TabsList>

              {/* ═══ COCKPIT TAB — Decision-First ═══ */}
              <TabsContent value="cockpit" className="space-y-4">
                {id && <Safe label="Spielkontext"><MatchContextBanner matchId={id} /></Safe>}
                {id && <Safe label="Entscheidungs-Cockpit"><DecisionCockpit matchId={id} onJumpToTab={handleJumpToTab} /></Safe>}
                {id && <Safe label="Coaching-Tipps"><LiveCoachingPanel matchId={id} currentMinute={90} half={2} /></Safe>}
                {id && <Safe label="Muster-Clips"><AutoPatternClips matchId={id} /></Safe>}
                {id && <Safe label="Was-wäre-wenn"><WhatIfBoard matchId={id} /></Safe>}
                {id && <Safe label="Highlight-Reel"><HighlightReelGenerator matchId={id} /></Safe>}
                {id && <Safe label="Foul-Analyse"><FoulProbabilityPanel matchId={id} /></Safe>}
              </TabsContent>


              {/* ═══ OVERVIEW TAB ═══ */}
              <TabsContent value="overview" className="space-y-4">
                <Safe label="Übersicht">
                {/* Analysis Quality */}
                {(() => {
                  const totalSections = sections.length;
                  const highConf = sections.filter(s => s.confidence === "high").length;
                  const qualityPct = totalSections > 0 ? Math.round((highConf / totalSections) * 100) : 0;
                  const qualityLabel = qualityPct >= 80 ? "Sehr gut" : qualityPct >= 60 ? "Gut" : qualityPct >= 40 ? "Ausreichend" : "Eingeschränkt";
                  const qualityColor = qualityPct >= 80 ? "text-success" : qualityPct >= 60 ? "text-primary" : qualityPct >= 40 ? "text-warning" : "text-warning";
                  return (
                    <div className="flex items-center justify-between rounded-xl border border-border/50 bg-card/80 backdrop-blur-sm px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-primary" />
                        <span className="text-xs font-medium text-muted-foreground">Analyse-Qualität</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-sm font-bold font-display ${qualityColor}`}>{qualityPct}% {qualityLabel}</span>
                        <span className="text-xs text-muted-foreground">{highConf}/{totalSections} belastbar</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Executive Summary */}
                {summary && (
                  <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                    <Card className="relative overflow-hidden border-border/50 bg-card/80 backdrop-blur-sm">
                      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary to-primary/50" />
                      <CardContent className="pt-6">
                        <div className="flex items-center gap-2 mb-3">
                          <Brain className="h-5 w-5 text-primary" />
                          <h2 className="font-semibold font-display text-lg">Zusammenfassung</h2>
                        </div>
                        <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">{summary.content}</p>
                      </CardContent>
                    </Card>
                  </motion.div>
                )}

                {/* Tactical Grades — nur als Fallback wenn kein Blueprint vorhanden */}
                {tacticalGrades && !tacticalBlueprint && <TacticalGradeMatrix grades={tacticalGrades} />}

                {/* Momentum Timeline */}
                {momentumData && <MomentumTimeline data={momentumData} />}

                {/* Key Insights */}
                {insights.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="h-5 w-5 text-primary" />
                      <h2 className="font-semibold font-display">Coaching-Insights</h2>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {insights.map((ins, idx) => {
                        const parsed = parseJson(ins.content);
                        const description = parsed?.description ?? ins.content;
                        const impactScore = parsed?.impact_score;
                        const category = parsed?.category;
                        const Icon = CATEGORY_ICONS[category] ?? Lightbulb;
                        const conf = CONFIDENCE_STYLES[ins.confidence] ?? CONFIDENCE_STYLES.medium;
                        return (
                          <motion.div
                            key={ins.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.1 + idx * 0.05 }}
                          >
                            <Card className="relative overflow-hidden border-border/50 bg-card/80 backdrop-blur-sm h-full">
                              <CardContent className="pt-5">
                                <div className="flex items-start gap-3">
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                                    <Icon className="h-4 w-4 text-primary" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <h3 className="font-medium text-sm flex-1">{ins.title}</h3>
                                      {typeof impactScore === "number" && (
                                        <span className={`text-xs font-bold font-display ${
                                          impactScore >= 8 ? "text-success" : impactScore >= 5 ? "text-warning" : "text-muted-foreground"
                                        }`}>
                                          {impactScore}/10
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>
                                    <Badge variant="outline" className={`mt-2 text-xs ${conf.bg} ${conf.text} border-0 cursor-help`} title={conf.reason}>
                                      {conf.label}
                                    </Badge>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Risk Matrix */}
                {riskMatrix && <RiskRadar risks={riskMatrix} />}

                {/* Chance Quality (Event-basiert, ersetzt alte Chancen-Box wenn vorhanden) */}
                {chanceQuality ? (
                  <ChanceQualityPanel
                    data={chanceQuality}
                    homeName={clubName ?? "Heim"}
                    awayName={match.away_club_name ?? "Gast"}
                  />
                ) : (
                  /* Fallback: Danger Zones + altes Chancen-Layout */
                  (dangerZones || chances) && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {dangerZones && (
                        <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
                          <CardContent className="pt-5">
                            <div className="flex items-center gap-2 mb-3">
                              <AlertTriangle className="h-4 w-4 text-warning" />
                              <h3 className="font-medium text-sm">Gefährdungszonen</h3>
                            </div>
                            <div className="space-y-2">
                              <div>
                                <p className="text-xs uppercase tracking-widest text-muted-foreground">Eigene Angriffe</p>
                                <div className="flex gap-1.5 mt-1">
                                  {(dangerZones.data?.home_attack_zones ?? []).map((z: string) => (
                                    <Badge key={z} variant="secondary" className="capitalize">{z === "left" ? "Links" : z === "right" ? "Rechts" : "Zentrum"}</Badge>
                                  ))}
                                </div>
                              </div>
                              {dangerZones.data?.home_vulnerable_zones?.length > 0 && (
                                <div>
                                  <p className="text-xs uppercase tracking-widest text-muted-foreground mt-2">Verwundbar</p>
                                  <div className="flex gap-1.5 mt-1">
                                    {dangerZones.data.home_vulnerable_zones.map((z: string) => (
                                      <Badge key={z} variant="outline" className="text-warning border-amber-500/30">{z}</Badge>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      )}
                      {chances && (
                        <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
                          <CardContent className="pt-5">
                            <div className="flex items-center gap-2 mb-3">
                              <Target className="h-4 w-4 text-primary" />
                              <h3 className="font-medium text-sm">Chancen & Abschlüsse</h3>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="rounded-lg bg-muted/30 p-2.5 text-center">
                                <p className="text-2xl font-bold font-display">{chances.data?.home_chances ?? "?"}</p>
                                <p className="text-xs text-muted-foreground uppercase">Heim</p>
                              </div>
                              <div className="rounded-lg bg-muted/30 p-2.5 text-center">
                                <p className="text-2xl font-bold font-display">{chances.data?.away_chances ?? "?"}</p>
                                <p className="text-xs text-muted-foreground uppercase">Gast</p>
                              </div>
                            </div>
                            {chances.data?.pattern_notes && (
                              <p className="text-xs text-muted-foreground mt-3">{chances.data.pattern_notes}</p>
                            )}
                          </CardContent>
                        </Card>
                      )}
                    </div>
                  )
                )}

                {/* Danger Zones zusätzlich, wenn ChanceQuality vorhanden ist */}
                {chanceQuality && dangerZones && (
                  <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
                    <CardContent className="pt-5">
                      <div className="flex items-center gap-2 mb-3">
                        <AlertTriangle className="h-4 w-4 text-warning" />
                        <h3 className="font-medium text-sm">Gefährdungszonen</h3>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <p className="text-xs uppercase tracking-widest text-muted-foreground">Eigene Angriffe</p>
                          <div className="flex gap-1.5 mt-1 flex-wrap">
                            {(dangerZones.data?.home_attack_zones ?? []).map((z: string) => (
                              <Badge key={z} variant="secondary" className="capitalize">{z === "left" ? "Links" : z === "right" ? "Rechts" : "Zentrum"}</Badge>
                            ))}
                          </div>
                        </div>
                        {dangerZones.data?.home_vulnerable_zones?.length > 0 && (
                          <div>
                            <p className="text-xs uppercase tracking-widest text-muted-foreground">Verwundbar</p>
                            <div className="flex gap-1.5 mt-1 flex-wrap">
                              {dangerZones.data.home_vulnerable_zones.map((z: string) => (
                                <Badge key={z} variant="outline" className="text-warning border-amber-500/30">{z}</Badge>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Coaching Conclusions */}
                {coaching && (
                  <Card className="border-border/50 bg-card/80 backdrop-blur-sm">
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-2 mb-3">
                        <ClipboardList className="h-5 w-5 text-primary" />
                        <h2 className="font-semibold font-display">Coaching-Schlussfolgerungen</h2>
                      </div>
                      <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">{coaching.content}</p>
                    </CardContent>
                  </Card>
                )}
                </Safe>
              </TabsContent>

              {/* ═══ TACTICS TAB — neu konzipiert ═══ */}
              <TabsContent value="tactics" className="space-y-4">
                <Safe label="Taktik">
                {/* 1. Tactical Blueprint — die wichtigste Erkenntnis zuerst */}
                {tacticalBlueprint && Array.isArray(tacticalBlueprint) && (
                  <TacticalBlueprintBoard blocks={tacticalBlueprint} />
                )}

                {/* 2. Shape Recommendation für nächstes Match */}
                {shapeRecommendation && <ShapeRecommendationCard data={shapeRecommendation} />}

                {/* 3. Set Pieces */}
                {setPieceBreakdown && (
                  <SetPieceBreakdown
                    data={setPieceBreakdown}
                    homeName={clubName ?? "Heim"}
                    awayName={match.away_club_name ?? "Gast"}
                  />
                )}

                {/* 4. Tactical Grades (Schulnoten als sekundäre Sicht, klein) */}
                {tacticalGrades && (
                  <details className="group">
                    <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 px-1 py-2">
                      <ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" />
                      Klassische Bewertungs-Matrix anzeigen
                    </summary>
                    <div className="mt-2">
                      <TacticalGradeMatrix grades={tacticalGrades} />
                    </div>
                  </details>
                )}

                {/* 5. KI-Gamechanger + Visualisierungen */}
                <div className="flex items-center gap-2 pt-2">
                  <div className="h-px flex-1 bg-border/50" />
                  <span className="text-xs uppercase tracking-widest text-muted-foreground">KI-Gamechanger</span>
                  <div className="h-px flex-1 bg-border/50" />
                </div>

                {id && (
                  <Suspense fallback={<SkeletonCard count={1} />}>
                    <CoachingCockpit
                      matchId={id}
                      defaultMoment={FINISHED_MATCH_STATUSES.includes(match?.status ?? "") ? "fulltime" : "halftime"}
                    />
                  </Suspense>
                )}

                {id && (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <Suspense fallback={<SkeletonCard count={1} />}>
                      <TacticalAIChat matchId={id} />
                    </Suspense>
                    <Suspense fallback={<SkeletonCard count={1} />}>
                      <HighlightStory matchId={id} />
                    </Suspense>
                  </div>
                )}

                {(hasHighlights || transitions?.data?.length > 0 || formationTimeline?.data?.length > 0) && (
                  <>
                    <div className="flex items-center gap-2 pt-2">
                      <div className="h-px flex-1 bg-border/50" />
                      <span className="text-xs uppercase tracking-widest text-muted-foreground">Visuelle Analysen</span>
                      <div className="h-px flex-1 bg-border/50" />
                    </div>
                    {hasHighlights && id && (
                      <Suspense fallback={<SkeletonCard count={1} />}>
                        <HighlightGallery matchId={id} />
                      </Suspense>
                    )}
                    {transitions?.data?.length > 0 && (
                      <Suspense fallback={<SkeletonCard count={1} />}>
                        <TransitionAnalysis data={transitions.data} intervalSec={framePositions?.data?.interval_sec ?? 30} />
                      </Suspense>
                    )}
                    {formationTimeline?.data?.length > 0 && (
                      <Suspense fallback={<SkeletonCard count={1} />}>
                        <FormationTimeline data={formationTimeline.data} />
                      </Suspense>
                    )}
                  </>
                )}

                {!tacticalBlueprint && !shapeRecommendation && !setPieceBreakdown && !tacticalGrades && !framePositions && !transitions && !formationTimeline && (
                  <div className="py-12 text-center text-muted-foreground text-sm">
                    Keine taktischen Daten verfügbar. Starte eine neue Analyse.
                  </div>
                )}
                </Safe>
              </TabsContent>

              {/* ═══ PLAYERS TAB ═══ */}
              <TabsContent value="players" className="space-y-4">
                <Safe label="Spieler">
                {/* AI Player Development Cards (neu, datenbasiert pro Spieler) */}
                {id && <PlayerDevelopmentCards matchId={id} />}

                {/* Player Spotlight (MVP/Sorgenspieler) — bleibt als Schnell-Übersicht */}
                {playerSpotlight?.mvp && playerSpotlight?.concern && (
                  <PlayerSpotlight mvp={playerSpotlight.mvp} concern={playerSpotlight.concern} />
                )}

                {/* Fatigue */}
                {framePositions?.data?.frames?.length >= 4 && (
                  <Suspense fallback={<SkeletonCard count={1} />}>
                    <FatigueIndicator frames={framePositions.data.frames} intervalSec={framePositions.data.interval_sec ?? 30} />
                  </Suspense>
                )}
                </Safe>
              </TabsContent>

              {/* ═══ OPPONENT TAB ═══ */}
              <TabsContent value="opponent" className="space-y-4">
                <Safe label="Gegner">
                {/* Opponent DNA */}
                {opponentDna && (
                  <OpponentDNA dna={opponentDna} actions={nextMatchActions ?? undefined} />
                )}

                {/* Opponent Scouting */}
                {opponentScouting && (() => {
                  try {
                    const scoutData = JSON.parse(opponentScouting.content);
                    return (
                      <Suspense fallback={<SkeletonCard count={1} />}>
                        <OpponentScoutReport data={scoutData} />
                      </Suspense>
                    );
                  } catch { return null; }
                })()}

                {/* Opponent History */}
                {opponentProfile && opponentProfile.matchCount >= 1 && (
                  <Suspense fallback={<SkeletonCard count={1} />}>
                    <OpponentHistoryProfile profile={opponentProfile} />
                  </Suspense>
                )}

                {!opponentDna && !opponentScouting && !opponentProfile && (
                  <div className="py-12 text-center text-muted-foreground text-sm">
                    Keine Gegner-Daten verfügbar.
                  </div>
                )}
                </Safe>
              </TabsContent>

              {/* ═══ TRAINING TAB ═══ */}
              <TabsContent value="training" className="space-y-4">
                <Safe label="Training">
                {/* Training Micro-Cycle */}
                {trainingMicroCycle && <TrainingMicroCycle sessions={trainingMicroCycle} />}

                {/* Legacy Training Recommendations */}
                {training.length > 0 && !trainingMicroCycle && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Zap className="h-5 w-5 text-primary" />
                      <h2 className="font-semibold font-display">Trainingsempfehlungen</h2>
                    </div>
                    {training.map((rec) => {
                      const Icon = CATEGORY_ICONS[rec.category] ?? Zap;
                      return (
                        <Card key={rec.id} className="border-border/50 bg-card/80 backdrop-blur-sm">
                          <CardContent className="pt-5">
                            <div className="flex items-start gap-3">
                              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${rec.priority === 1 ? "bg-primary/15" : "bg-muted"}`}>
                                <Icon className={`h-4 w-4 ${rec.priority === 1 ? "text-primary" : "text-muted-foreground"}`} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <h3 className="font-medium text-sm">{rec.title}</h3>
                                  {rec.priority === 1 && (
                                    <Badge className="bg-primary/10 text-primary border-0 text-xs">Priorität</Badge>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{rec.description}</p>
                                {rec.linked_pattern && (
                                  <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                                    <ChevronRight className="h-3 w-3" />
                                    Basiert auf: {rec.linked_pattern}
                                  </p>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}

                {!trainingMicroCycle && training.length === 0 && (
                  <div className="py-12 text-center text-muted-foreground text-sm">
                    Keine Trainingsempfehlungen verfügbar.
                  </div>
                )}
                </Safe>
              </TabsContent>

              {/* ═══ PRESS TAB — Vor- & Nachbericht ═══ */}
              <TabsContent value="press" className="space-y-4">
                <Safe label="Presse">
                {id && (
                  <PressReleaseGenerator
                    matchId={id}
                    matchStatus={match?.status ?? "setup"}
                    homeTeam={(match as any)?.home_club?.name}
                    awayTeam={match?.away_club_name ?? undefined}
                  />
                )}
                </Safe>
              </TabsContent>
            </Tabs>

            {/* Confidence disclaimer */}
            <div className="rounded-xl border border-border/50 bg-muted/20 p-4 text-center">
              <p className="text-xs text-muted-foreground">
                Diese Analyse basiert auf KI-gestützter Video-Auswertung. Alle Erkenntnisse sind als Coaching-Hilfe gedacht,
                nicht als exakte Messwerte. Vertraue deiner Erfahrung als Trainer.
              </p>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
