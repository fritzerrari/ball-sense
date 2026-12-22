import { useState, useRef, useCallback, useEffect } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Video, Square, CheckCircle2, Loader2, Camera, ImageIcon, FileText, Eye, Pause, Play, CloudUpload, Wifi, Maximize2, UserCheck, Users, LogOut, Hand, Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { startLiveCapture } from "@/lib/frame-capture";
import { startVideoRecorder, type VideoRecorderHandle } from "@/lib/video-recorder";
import RecordingGuard, { canStopRecording, MIN_FRAMES_FOR_ANALYSIS, RECOMMENDED_FRAMES } from "@/components/RecordingGuard";
import CameraSetupOverlay from "@/components/CameraSetupOverlay";
import StopConfirmDialog from "@/components/StopConfirmDialog";
import SideSwapDialog from "@/components/SideSwapDialog";
import { getEventOutbox } from "@/lib/match-events";
import MatchEventQuickBar from "@/components/MatchEventQuickBar";
import HelperQuickEvents from "@/components/HelperQuickEvents";
import { useModuleAccess } from "@/hooks/use-module-access";
import CameraCodeEntry from "@/components/CameraCodeEntry";
import WalkieTalkie from "@/components/WalkieTalkie";
import { useUltraWideCamera } from "@/hooks/use-ultra-wide-camera";
import BatteryWarning from "@/components/BatteryWarning";
import { useBatteryStatus, batterySeverity } from "@/hooks/use-battery-status";
import { persistFrames, readPendingFrames, clearPendingFrames, isOrphaned } from "@/lib/frame-persistence";
import PendingFramesRecoveryBanner from "@/components/PendingFramesRecoveryBanner";
import RecordingPowerSaver from "@/components/RecordingPowerSaver";
import { recordingCameraConstraints } from "@/lib/recording-power";
import { uploadPendingFrameSession } from "@/lib/frame-recovery";
import {
  DeltaUploadCoordinator,
  clearBackupAfterConfirmedUpload,
  uploadDirectCaptureToStorage,
  uploadErrorMessage,
  type DeltaUploadResult,
} from "@/lib/camera-upload";
import RecordingAlerts from "@/components/recording/RecordingAlerts";
import HelperSetup from "@/components/recording/HelperSetup";
import { LeaveDialog, SecondHalfPrompt } from "@/components/recording/HelperPrompts";
import ViewCheckCard from "@/components/recording/ViewCheckCard";
import { FleetAlarmBanner, FleetChip, FleetSheet } from "@/components/recording/CameraFleetPanel";
import { useCameraFleet } from "@/hooks/use-camera-fleet";
import { useRecordingWatchdog, type WatchdogMode } from "@/hooks/use-recording-watchdog";
import { broadcastCameraCommand } from "@/hooks/use-match-cameras";
import { extractCommands, takeFresh, type QueuedCommand } from "@/lib/helper-commands";
import { clockFromState, matchMinute, type HelperMatchState } from "@/lib/match-clock";
import { isCameraRole, ROLE_COPY, type CameraRole } from "@/lib/camera-roles";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type Phase = "code" | "restoring" | "setup" | "ready" | "recording" | "halftime_pause" | "stopped" | "analyzing" | "done" | "events_only" | "left";
type StoppedCapture = {
  frames: string[];
  timestamps: number[];
  durationSec: number;
  phaseStr: "h1" | "h2" | "full";
  startedAt: number;
};

const SESSION_STORAGE_KEY = "fieldiq_camera_session";
const LOW_POWER_CAMERA = recordingCameraConstraints();

interface StoredSession {
  matchId: string;
  sessionToken: string;
  cameraIndex: number;
  createdAt: string;
  /** Rolle und Name des Helfers, damit nach einem Neuladen alles vorausgefüllt ist. */
  role?: CameraRole;
  deviceLabel?: string;
}

function saveSession(data: StoredSession) {
  try { localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(data)); } catch {}
}

function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    // Expire after 14h client-side
    if (Date.now() - new Date(parsed.createdAt).getTime() > 14 * 60 * 60 * 1000) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch { return null; }
}

function clearSession() {
  try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch {}
}

function updateStoredSession(patch: Partial<StoredSession>) {
  const stored = loadSession();
  if (stored) saveSession({ ...stored, ...patch });
}

function vibrate(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* nicht überall verfügbar */ }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Check if user is authenticated */
function useIsAuthenticated() {
  const [isAuth, setIsAuth] = useState<boolean | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setIsAuth(!!data.session?.user);
    });
  }, []);
  return isAuth;
}

/** Format seconds into MM:SS */
function formatTimer(totalSeconds: number, isSecondHalf: boolean): string {
  const offset = isSecondHalf ? 45 * 60 : 0;
  const s = offset + totalSeconds;
  const min = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function HelperBackupStatus({
  confirmed,
  pending,
  error,
  onRetry,
  compact = false,
}: {
  confirmed: number;
  pending: number;
  error: string | null;
  onRetry: () => void;
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-lg border bg-background/90 text-foreground shadow-lg backdrop-blur-md ${
        error ? "border-destructive/60" : pending > 0 ? "border-warning/50" : "border-primary/40"
      } ${compact ? "max-w-[230px] px-2.5 py-1.5" : "w-full max-w-sm px-3 py-2"}`}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium">
        <CloudUpload className={`h-3.5 w-3.5 shrink-0 ${error ? "text-destructive" : "text-primary"}`} />
        <span>{confirmed} bestätigt · {pending} ausstehend</span>
      </div>
      {error && (
        <div className="mt-1 space-y-1">
          <p className="text-xs leading-snug text-destructive">{error}</p>
          <p className="text-xs leading-snug text-muted-foreground">
            Bilder bleiben lokal erhalten. Seite nicht schließen.
          </p>
          <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center text-xs font-semibold text-primary underline">
            Erneut sichern
          </button>
        </div>
      )}
    </div>
  );
}

export default function CameraTrackingPage() {
  const { id: matchIdParam } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [phase, setPhase] = useState<Phase>(matchIdParam ? "setup" : "code");
  const [matchId, setMatchId] = useState<string | null>(matchIdParam ?? null);
  const [matchType, setMatchType] = useState<string>("match");
  const [sessionToken, setSessionToken] = useState(searchParams.get("token") ?? "");
  const [sessionId, setSessionId] = useState<string | null>(null);

  const [progress, setProgress] = useState(0);
  const [frameCount, setFrameCount] = useState(0);
  const [syncedFrames, setSyncedFrames] = useState(0);
  const [halfNumber, setHalfNumber] = useState(1);
  const [transferAuthorized, setTransferAuthorized] = useState(false);
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [showSideSwapDialog, setShowSideSwapDialog] = useState(false);
  const [autoDetectedSwap, setAutoDetectedSwap] = useState<boolean | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const stoppedCaptureRef = useRef<StoppedCapture | null>(null);
  const resumedDurationRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveCaptureRef = useRef<ReturnType<typeof startLiveCapture> | null>(null);
  const videoRecorderRef = useRef<VideoRecorderHandle | null>(null);
  const [recordingStartTime, setRecordingStartTime] = useState(0);
  const [uploading, setUploading] = useState(false);
  const { hasAccess: hasHighlights } = useModuleAccess("video_highlights");
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deltaUploadRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deltaCoordinatorRef = useRef<DeltaUploadCoordinator | null>(null);
  if (!deltaCoordinatorRef.current) deltaCoordinatorRef.current = new DeltaUploadCoordinator(30_000);
  const [deltaFailures, setDeltaFailures] = useState(0);
  const [backupError, setBackupError] = useState<string | null>(null);

  const ultraWide = useUltraWideCamera(videoRef, LOW_POWER_CAMERA);
  const [previewDimmed, setPreviewDimmed] = useState(false);
  const recoveryAttemptedRef = useRef(new Set<string>());

  const [homeTeamName, setHomeTeamName] = useState("Heim");
  const [awayTeamName, setAwayTeamName] = useState("Gegner");
  const [liveHomeGoals, setLiveHomeGoals] = useState(0);
  const [liveAwayGoals, setLiveAwayGoals] = useState(0);
  const [eventLeadOnly, setEventLeadOnly] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState<string>("");

  // ── Helfer-Paket ──
  const [cameraRole, setCameraRole] = useState<CameraRole | null>(null);
  const [matchState, setMatchState] = useState<HelperMatchState | null>(null);
  const [pingAt, setPingAt] = useState<number | null>(null);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const [secondHalfPending, setSecondHalfPending] = useState(false);
  const [leftSummary, setLeftSummary] = useState<{ frames: number; pending: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [showHelperEvents, setShowHelperEvents] = useState(false);
  const [showFleet, setShowFleet] = useState(false);
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const lastCommandAtRef = useRef(0);
  const lastThumbAtRef = useRef(0);
  const heartbeatPhaseRef = useRef<string | null>(null);
  const namesRequestedRef = useRef(false);

  useIsAuthenticated();
  const isHelper = !!sessionToken?.trim();
  const isTraining = matchType === "training";

  // Battery monitoring
  const battery = useBatteryStatus();
  const batteryLevel = battery?.level ?? null;
  const severity = batterySeverity(battery);
  const batteryLevelRef = useRef<number | null>(null);
  batteryLevelRef.current = batteryLevel;
  const lastBatteryToastRef = useRef<{ low: number; critical: number }>({ low: 0, critical: 0 });

  // Pending-frame recovery state (recovered from IndexedDB on mount)
  const [pendingRecovery, setPendingRecovery] = useState<{
    matchId: string;
    frameCount: number;
    cameraIndex: number;
  } | null>(null);
  const [recovering, setRecovering] = useState(false);

  // Fetch match_type and team names when matchId is set
  useEffect(() => {
    if (!matchId) return;
    (async () => {
      const { data: matchData } = await supabase
        .from("matches")
        .select("match_type, away_club_name, home_club_id, processing_progress")
        .eq("id", matchId)
        .maybeSingle();
      if (matchData?.match_type) setMatchType(matchData.match_type);
      if (matchData?.away_club_name) setAwayTeamName(matchData.away_club_name);
      if (matchData?.home_club_id) {
        const { data: club } = await supabase
          .from("clubs")
          .select("name")
          .eq("id", matchData.home_club_id)
          .maybeSingle();
        if (club?.name) setHomeTeamName(club.name);
      }
      // Read event-lead flag (set by trainer at setup)
      const pp = (matchData?.processing_progress as any) ?? null;
      if (pp && typeof pp.event_lead_only === "boolean") {
        setEventLeadOnly(pp.event_lead_only);
      }

      // Load existing goal events to init live score
      const { data: events } = await supabase
        .from("match_events")
        .select("event_type, team")
        .eq("match_id", matchId)
        .eq("event_type", "goal");
      if (events) {
        setLiveHomeGoals(events.filter(e => e.team === "home").length);
        setLiveAwayGoals(events.filter(e => e.team === "away").length);
      }
    })();
  }, [matchId]);

  const handleCodeSuccess = useCallback((data: { matchId: string; cameraIndex: number; sessionToken: string }) => {
    setMatchId(data.matchId);
    setSessionToken(data.sessionToken);
    saveSession({
      matchId: data.matchId,
      sessionToken: data.sessionToken,
      cameraIndex: data.cameraIndex,
      createdAt: new Date().toISOString(),
    });
    setPhase("setup");
  }, []);

  // ── Session recovery on mount (handles page refresh) ──
  useEffect(() => {
    if (matchIdParam) return; // authenticated user with route param — no recovery needed
    const stored = loadSession();
    if (!stored) return;

    setPhase("restoring");
    const restore = () => {
      setMatchId(stored.matchId);
      setSessionToken(stored.sessionToken);
      if (isCameraRole(stored.role)) setCameraRole(stored.role);
      if (stored.deviceLabel) setDeviceLabel(stored.deviceLabel);
      setPhase("setup");
      toast.info("Session wiederhergestellt");
    };
    const CAMERA_ACCESS_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-access`;
    fetch(CAMERA_ACCESS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "validate",
        session_token: stored.sessionToken,
        match_id: stored.matchId,
      }),
    })
      .then(res => res.json())
      .then(data => {
        if (data.valid) {
          restore();
        } else {
          clearSession();
          setPhase("code");
        }
      })
      // Funkloch ist keine Absage: Zugang behalten, der Server prüft ihn ohnehin bei jedem Aufruf.
      .catch(restore);
  }, [matchIdParam]);

  // ── Persist timing to DB ──
  const updateMatchTiming = useCallback(async (fields: Record<string, string | boolean>) => {
    if (!matchId) return;
    if (isHelper && sessionToken) {
      // Route through edge function for anonymous helpers
      try {
        await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            },
            body: JSON.stringify({
              action: "update-timing",
              session_token: sessionToken,
              match_id: matchId,
              timing: fields,
            }),
          },
        );
      } catch { /* non-critical */ }
    } else {
      await supabase.from("matches").update(fields as any).eq("id", matchId);
    }
  }, [matchId, isHelper, sessionToken]);

  // Nicht gesendete Ereignisse (Funkloch, Neuladen) weitersenden, auch wenn die Eingabe zu ist.
  useEffect(() => {
    if (matchId && (!isHelper || sessionToken)) getEventOutbox(matchId, isHelper ? sessionToken : null).wake();
  }, [matchId, isHelper, sessionToken]);

  // ── Live timer ──
  useEffect(() => {
    if (phase === "recording" && recordingStartTime > 0) {
      timerRef.current = setInterval(() => {
        setElapsedSeconds(Math.floor((Date.now() - recordingStartTime) / 1000));
      }, 1000);
      return () => { if (timerRef.current) clearInterval(timerRef.current); };
    } else {
      setElapsedSeconds(0);
    }
  }, [phase, recordingStartTime]);

  // ── Connectivity watcher ──
  useEffect(() => {
    if (phase !== "recording") return;
    const handleOffline = () => {
      toast.warning("Internet unterbrochen — Frames werden gepuffert.");
    };
    const handleOnline = () => {
      toast.success("Verbindung wiederhergestellt — Frames werden synchronisiert.");
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [phase]);

  // ── Battery low/critical toasts (rate-limited to 1× per severity per 5min) ──
  useEffect(() => {
    if (phase !== "recording" || !battery) return;
    const now = Date.now();
    if (severity === "critical" && now - lastBatteryToastRef.current.critical > 5 * 60 * 1000) {
      lastBatteryToastRef.current.critical = now;
      toast.error(`Akku ${battery.level}% — Aufnahme JETZT stoppen!`, {
        description: "Frames werden lokal gesichert und automatisch hochgeladen, sobald du die Seite wieder öffnest.",
        duration: 12000,
      });
      if (navigator.vibrate) navigator.vibrate([100, 100, 100, 100, 100]);
    } else if (severity === "low" && now - lastBatteryToastRef.current.low > 5 * 60 * 1000) {
      lastBatteryToastRef.current.low = now;
      toast.warning(`Akku ${battery.level}% — bald Aufnahme beenden`, { duration: 8000 });
    }
  }, [battery, severity, phase]);

  // ── Persist frames to IndexedDB every 10s during recording (crash-safety) ──
  useEffect(() => {
    if (phase !== "recording" || !matchId) return;
    const interval = setInterval(() => {
      const snapshot = liveCaptureRef.current?.getSnapshot();
      if (!snapshot || snapshot.frames.length === 0) return;
      void persistFrames({
        matchId,
        sessionToken: isHelper ? sessionToken : undefined,
        cameraIndex: 0, // helper cam index resolved server-side; 0 is safe default for trainer
        halfNumber,
        frames: snapshot.frames,
        timestamps: snapshot.timestamps,
        startedAt: recordingStartTime || Date.now(),
      });
    }, 10_000);
    return () => clearInterval(interval);
  }, [phase, matchId, isHelper, sessionToken, halfNumber, recordingStartTime]);

  // ── Recovery: on mount, check IndexedDB for orphaned frames ──
  useEffect(() => {
    if (!matchId || phase === "restoring" || phase === "code") return;
    void (async () => {
      const pending = await readPendingFrames(matchId);
      if (pending && isOrphaned(pending) && pending.frames.length > 0) {
        setPendingRecovery({
          matchId: pending.matchId,
          frameCount: pending.frames.length,
          cameraIndex: pending.cameraIndex,
        });
      }
    })();
  }, [matchId, phase]);

  // Recovery uses the same authenticated storage or validated helper gateway as
  // normal uploads. The IndexedDB copy survives every unconfirmed attempt.
  const recoverPendingFrames = useCallback(async () => {
    if (!matchId) return;
    const pending = await readPendingFrames(matchId);
    if (!pending || pending.frames.length === 0) {
      setPendingRecovery(null);
      return;
    }
    setRecovering(true);
    try {
      await uploadPendingFrameSession(pending, { sessionToken: isHelper ? sessionToken : undefined });
      await clearPendingFrames(matchId);
      setPendingRecovery(null);
      toast.success(`${pending.frames.length} gerettete Frames hochgeladen`);
    } catch (err: any) {
      toast.error(`Wiederherstellung fehlgeschlagen: ${err?.message ?? "unbekannt"}. Bilder bleiben lokal erhalten.`);
    } finally {
      setRecovering(false);
    }
  }, [matchId, isHelper, sessionToken]);

  useEffect(() => {
    if (phase !== "setup" || !pendingRecovery || recovering || !navigator.onLine) return;
    if (recoveryAttemptedRef.current.has(pendingRecovery.matchId)) return;
    recoveryAttemptedRef.current.add(pendingRecovery.matchId);
    void recoverPendingFrames();
  }, [phase, pendingRecovery, recovering, recoverPendingFrames]);

  // Clear persisted frames after successful finalize (called from finalizeStop below)
  const clearPersistedFrames = useCallback(async () => {
    if (matchId) await clearPendingFrames(matchId);
  }, [matchId]);

  // ── Trainer-only: notify when a new helper camera joins mid-match ──
  useEffect(() => {
    if (isHelper || !matchId) return;
    if (phase !== "recording" && phase !== "halftime_pause" && phase !== "ready") return;

    const channel = supabase
      .channel(`new-helper-${matchId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "camera_access_sessions",
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          const cam = (payload.new as { camera_index?: number | null })?.camera_index ?? "?";
          toast.info(`Neue Kamera beigetreten — Cam ${cam} filmt jetzt mit.`, {
            description: "Frames werden zeitsortiert in die Analyse eingemerged.",
          });
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [isHelper, matchId, phase]);


  // ── Capture a small thumbnail for heartbeat ──
  const captureThumbnail = useCallback((): string | null => {
    if (!videoRef.current || videoRef.current.videoWidth === 0) return null;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 90;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(videoRef.current, 0, 0, 160, 90);
      return canvas.toDataURL("image/jpeg", 0.3).split(",")[1];
    } catch {
      return null;
    }
  }, []);

  // Wächter-Getter für den Heartbeat (der Wächter-Hook wird weiter unten angelegt).
  const watchdogRef = useRef<{
    getCondition: () => { condition: string; since: number | null };
    getGapSummary: () => { count: number; total_sec: number; last?: { reason: string; started_at: number; seconds: number } };
    resetGaps: () => void;
  } | null>(null);

  // ── Heartbeat für Helfer: Status melden, Befehle und Spielstand abholen ──
  // Alle 15 Sekunden und sofort bei jedem Phasenwechsel. Vorschaubild höchstens
  // einmal pro Minute (vorher bei jedem neuen Bild zusätzlich ein Heartbeat).
  const sendHeartbeat = useCallback(async (currentPhase: string): Promise<Record<string, unknown> | null> => {
    if (!isHelper || !matchId || !sessionToken) return null;
    const now = Date.now();
    const thumbPhase = currentPhase === "recording" || currentPhase === "ready" || currentPhase === "halftime_pause";
    const wantThumb = thumbPhase && (heartbeatPhaseRef.current !== currentPhase || now - lastThumbAtRef.current >= 60_000);
    const thumbnail = wantThumb ? captureThumbnail() : null;
    if (thumbnail) lastThumbAtRef.current = now;
    heartbeatPhaseRef.current = currentPhase;
    const condition = watchdogRef.current?.getCondition();
    const frameTotal = liveCaptureRef.current?.getFrameCount() ?? stoppedCaptureRef.current?.frames.length ?? 0;
    const lastFrameAt = liveCaptureRef.current?.getLastFrameAt?.() ?? null;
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
            action: "heartbeat",
            session_token: sessionToken,
            match_id: matchId,
            phase: currentPhase,
            frame_count: frameTotal,
            ...(deviceLabel ? { device_label: deviceLabel } : {}),
            ...(cameraRole ? { role: cameraRole } : {}),
            ...(thumbnail ? { thumbnail } : {}),
            ...(condition && currentPhase === "recording"
              ? { health: { condition: condition.condition, ...(condition.since ? { since: condition.since } : {}) } }
              : {}),
            ...(watchdogRef.current ? { gaps: watchdogRef.current.getGapSummary() } : {}),
            ...(batteryLevelRef.current !== null ? { battery: batteryLevelRef.current } : {}),
            ...(lastFrameAt ? { last_frame_at: lastFrameAt } : {}),
            ...(!namesRequestedRef.current ? { want_names: true } : {}),
          }),
        },
      );
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null; // Heartbeat-Fehler sind nicht kritisch, der nächste kommt in 15 s.
    }
  }, [isHelper, matchId, sessionToken, captureThumbnail, deviceLabel, cameraRole]);

  const clearCaptureIntervals = useCallback(() => {
    if (countIntervalRef.current) {
      clearInterval(countIntervalRef.current);
      countIntervalRef.current = null;
    }
    if (deltaUploadRef.current) {
      clearInterval(deltaUploadRef.current);
      deltaUploadRef.current = null;
    }
  }, []);

  // ── Incremental delta upload during recording ──
  const uploadDelta = useCallback(async (): Promise<DeltaUploadResult | null> => {
    if (!matchId || !isHelper || !sessionToken) return null;
    const result = await deltaCoordinatorRef.current!.flush(async (request, signal) => {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          signal,
          body: JSON.stringify({
            action: "append-frames",
            session_token: sessionToken,
            match_id: matchId,
            frames: request.frames,
            timestamps: request.timestamps,
            chunk_index: request.chunkIndex,
            telemetry: request.telemetry,
          }),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error ?? data?.detail ?? `Upload fehlgeschlagen (${res.status})`);
      }
      return data ?? {};
    });

    if (result.status === "confirmed") {
      setSyncedFrames(result.confirmedFrames);
      setDeltaFailures(0);
      setBackupError(null);
    } else if (result.status === "error") {
      setDeltaFailures(result.failures);
      setBackupError(`Sicherung fehlgeschlagen: ${result.error}`);
      if (result.failures === 2 || result.failures % 5 === 0) {
        toast.error("Sicherung wiederholt fehlgeschlagen", {
          description: `${result.pendingFrames} Bilder warten auf Bestätigung und bleiben auf diesem Gerät. Internet prüfen und Seite geöffnet lassen.`,
          duration: 9000,
        });
      }
    }
    return result;
  }, [matchId, isHelper, sessionToken]);

  const startDeltaInterval = useCallback(() => {
    if (!isHelper) return;
    if (deltaUploadRef.current) clearInterval(deltaUploadRef.current);
    deltaUploadRef.current = setInterval(() => { void uploadDelta(); }, 15_000);
  }, [isHelper, uploadDelta]);

  useEffect(() => () => {
    clearCaptureIntervals();
    deltaCoordinatorRef.current?.cancel();
  }, [clearCaptureIntervals]);

  const initCamera = useCallback(async (coverage: import("@/lib/types").FieldCoverage = "full") => {
    try {
      // Persist chosen coverage to match.fields.calibration so analysis + report can react.
      if (matchId && !isHelper && coverage !== "full") {
        try {
          const { data: matchRow } = await supabase
            .from("matches")
            .select("field_id, fields(calibration, width_m, height_m)")
            .eq("id", matchId)
            .maybeSingle();
          const fieldId = (matchRow as any)?.field_id;
          const existingCal = ((matchRow as any)?.fields?.calibration ?? {}) as Record<string, unknown>;
          if (fieldId) {
            await supabase
              .from("fields")
              .update({
                calibration: {
                  ...existingCal,
                  coverage,
                  calibrated_at: new Date().toISOString(),
                },
              } as any)
              .eq("id", fieldId);
          }
        } catch { /* non-critical */ }
      }

      // Ensure camera detection completes before starting stream
      const detectedCams = await ultraWide.detectCameras();
      toast.info(`${detectedCams.length} Kamera(s) erkannt`, { duration: 3000 });

      const stream = await ultraWide.initStream();
      if (stream) {
        streamRef.current = stream;
        setPhase("ready");
      } else {
        // Fallback: try standard getUserMedia
        const fallback = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", ...LOW_POWER_CAMERA },
          audio: false,
        });
        streamRef.current = fallback;
        if (videoRef.current) {
          videoRef.current.srcObject = fallback;
          videoRef.current.play();
        }
        setPhase("ready");
      }

      // After init: hint if neither zoom nor multi-cam available
      setTimeout(() => {
        if (!ultraWide.wideAngleSupported) {
          toast.info("Diese Kamera unterstützt keinen Weitwinkel-Wechsel.", { duration: 4000 });
        }
      }, 1500);
    } catch {
      toast.error("Kamera konnte nicht gestartet werden");
    }
  }, [ultraWide, matchId, isHelper]);

  // ── Kamera neu starten (gleiches Video-Element → die laufende Bildaufnahme macht weiter) ──
  const restartCamera = useCallback(async (): Promise<boolean> => {
    const wasWide = ultraWide.wideAngleActive;
    // Einen Stream, den der Weitwinkel-Hook nicht kennt (Rückfall-Kamera), vorher
    // freigeben: Viele Handys erlauben nur einen Kamera-Stream gleichzeitig.
    const previous = streamRef.current;
    if (previous && previous !== ultraWide.getStream()) previous.getTracks().forEach((track) => track.stop());
    let stream: MediaStream | null = null;
    try {
      stream = await ultraWide.initStream(undefined, { wide: wasWide });
    } catch {
      stream = null;
    }
    if (!stream) {
      try {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", ...LOW_POWER_CAMERA },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => { /* stumm & inline */ });
        }
      } catch {
        return false;
      }
    }
    streamRef.current = stream;
    // Highlight-Puffer des Trainers hängt am alten Stream: neu verbinden.
    if (hasHighlights && !isHelper && phaseRef.current === "recording") {
      try { videoRecorderRef.current?.stop(); } catch { /* egal */ }
      videoRecorderRef.current = startVideoRecorder(stream);
    }
    return true;
  }, [ultraWide, hasHighlights, isHelper]);

  /** Vor dem Start einer Halbzeit: lebt die Kamera noch? Sonst erst neu starten. */
  const ensureCameraLive = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || track.readyState === "ended" || (videoRef.current?.videoWidth ?? 0) === 0) {
      await restartCamera();
    }
  }, [restartCamera]);

  const watchdogMode: WatchdogMode = phase === "recording"
    ? "recording"
    : phase === "ready" || phase === "halftime_pause" || phase === "stopped"
      ? "standby"
      : "off";
  const watchdog = useRecordingWatchdog({
    mode: watchdogMode,
    videoRef,
    getStream: () => streamRef.current,
    getCapture: () => liveCaptureRef.current,
    restartCamera,
  });
  watchdogRef.current = watchdog;

  // Trainer-Übersicht über alle Helfer-Handys (ein Abo für Alarm, Knopf und Liste).
  const fleetState = useCameraFleet(!isHelper ? matchId : null, phase);
  const fleetAlarmKey = fleetState.alarm.level === "alarm" ? fleetState.alarm.key : "";

  const startRecording = useCallback(() => {
    clearCaptureIntervals();
    deltaCoordinatorRef.current?.cancel();
    resumedDurationRef.current = 0;

    if (videoRef.current) {
      setTimeout(() => {
        if (videoRef.current && phase !== "stopped") {
          const capture = startLiveCapture(videoRef.current);
          liveCaptureRef.current = capture;
          deltaCoordinatorRef.current!.beginCapture(capture, { resetChunk: true, initialCursor: 0 });
        }
      }, 300);
    }

    if (hasHighlights && !isHelper && streamRef.current) {
      videoRecorderRef.current = startVideoRecorder(streamRef.current);
    }

    const now = new Date().toISOString();
    setPhase("recording");
    setRecordingStartTime(Date.now());
    setFrameCount(0);
    setSyncedFrames(0);
    setElapsedSeconds(0);
    setDeltaFailures(0);
    setBackupError(null);
    watchdogRef.current?.resetGaps();
    if (navigator.vibrate) navigator.vibrate(50);

    updateMatchTiming({
      recording_started_at: now,
      h1_started_at: now,
    });
    // Trainer startet: bereite Helfer-Handys starten automatisch mit.
    if (!isHelper && matchId) void broadcastCameraCommand(matchId, "start", ["ready"]);

    countIntervalRef.current = setInterval(() => {
      setFrameCount(liveCaptureRef.current?.getFrameCount() ?? 0);
    }, 5000);
    startDeltaInterval();
  }, [hasHighlights, isHelper, updateMatchTiming, clearCaptureIntervals, startDeltaInterval, phase, matchId]);

  const handleSetupComplete = useCallback(async (coverage: import("@/lib/types").FieldCoverage, leadOnly: boolean, label: string) => {
    setEventLeadOnly(leadOnly);
    setDeviceLabel(label);
    // Persist lead-mode flag so helper devices read it
    if (matchId && !isHelper) {
      try {
        const { data: m } = await supabase
          .from("matches")
          .select("processing_progress")
          .eq("id", matchId)
          .maybeSingle();
        const prev = (m?.processing_progress as any) ?? {};
        await supabase
          .from("matches")
          .update({ processing_progress: { ...prev, event_lead_only: leadOnly, trainer_device_label: label } as any })
          .eq("id", matchId);
      } catch { /* non-critical */ }
    }
    await initCamera(coverage);
  }, [initCamera, matchId, isHelper]);

  const handleReadyStart = useCallback(() => {
    startRecording();
  }, [startRecording]);

  // ── Upload frames via edge function (anonymous helper) ──
  const uploadViaEdgeFunction = useCallback(async (
    frames: string[],
    timestamps: number[] | undefined,
    durationSec: number,
    phaseStr: string,
  ) => {
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          action: "upload-frames",
          session_token: sessionToken,
          match_id: matchId,
          frames,
          timestamps,
          duration_sec: durationSec,
          phase: phaseStr,
        }),
      },
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.error ?? data?.detail ?? `Upload fehlgeschlagen (${res.status})`);
    }
    if (data?.success !== true || !data?.job_id) {
      throw new Error("Server hat Upload und Analyseauftrag nicht bestätigt");
    }
    return data;
  }, [sessionToken, matchId]);

  // ── Upload frames directly (authenticated trainer = camera 0) ──
  // Writes into _cam0.json (consistent with helper flow) so multi-camera
  // time-merging in analyze-match works regardless of who uploaded.
  const uploadDirect = useCallback(async (
    frames: string[],
    timestamps: number[] | undefined,
    durationSec: number,
    phaseStr: "h1" | "h2" | "full",
  ) => {
    if (!matchId) throw new Error("Match-ID fehlt");
    const fallbackStartedAt = timestamps?.[0] ?? recordingStartTime ?? Date.now();
    await uploadDirectCaptureToStorage(supabase.storage.from("match-frames"), matchId, {
      frames,
      timestamps,
      durationSec,
      phase: phaseStr,
      cameraIndex: 0,
      fallbackStartedAt,
    });

    const jobKind = phaseStr === "h1" ? "h1_intermediate" : "final";
    const { data: job, error: jobError } = await supabase.from("analysis_jobs").insert({
      match_id: matchId,
      status: "queued",
      progress: 0,
      job_kind: jobKind,
    }).select().single();
    if (jobError) throw jobError;

    const { error: matchError } = await supabase.from("matches").update({ status: "processing" }).eq("id", matchId);
    if (matchError) throw matchError;

    const { error: fnError } = await supabase.functions.invoke("analyze-match", {
      body: {
        match_id: matchId,
        job_id: job.id,
        duration_sec: durationSec,
        phase: phaseStr,
      },
    });
    if (fnError) throw fnError;

    return { job_id: job.id };
  }, [matchId, recordingStartTime]);
  /**
   * Helfer: Aufnahme anhalten und die restlichen Bilder über die laufende
   * Delta-Sicherung schicken, ohne eigenen Analyseauftrag. Vorher startete jedes
   * Helfer-Handy bei Halbzeit und Stopp eine eigene Analyse; deren Aufräumen
   * löschte mitten im Spiel die Bilder und Sitzungen aller anderen Kameras.
   */
  const secureHelperFrames = useCallback(async (): Promise<{ frames: number; pending: number }> => {
    if (!matchId) return { frames: 0, pending: 0 };
    const current = phaseRef.current;
    let snapshot: { frames: string[]; timestamps: number[] } | null = null;
    if (current === "recording" && liveCaptureRef.current) {
      const result = liveCaptureRef.current.stop();
      snapshot = { frames: result.frames, timestamps: result.timestamps };
      clearCaptureIntervals();
    } else if (current === "stopped" && stoppedCaptureRef.current) {
      const stopped = stoppedCaptureRef.current;
      snapshot = { frames: stopped.frames, timestamps: stopped.timestamps };
      // Gestoppte Aufnahme wieder an die Sicherung hängen, ab dem bestätigten Stand.
      deltaCoordinatorRef.current?.beginCapture({
        getFrameCount: () => stopped.frames.length,
        getNewFramesSince: (index) => stopped.frames.slice(index),
        getNewTimestampsSince: (index) => stopped.timestamps.slice(index),
      }, { resetChunk: false, initialCursor: Math.min(syncedFrames, stopped.frames.length) });
    }

    let pending = 0;
    if (snapshot && snapshot.frames.length > 0) {
      // Erst lokal sichern (falls das Netz weg ist), dann hochladen.
      await persistFrames({
        matchId,
        sessionToken: isHelper ? sessionToken : undefined,
        cameraIndex: 0,
        halfNumber,
        frames: snapshot.frames,
        timestamps: snapshot.timestamps,
        startedAt: snapshot.timestamps[0] ?? recordingStartTime ?? Date.now(),
      });
      for (let attempt = 0; attempt < 8; attempt++) {
        const result = await uploadDelta();
        if (!result || result.status === "idle") { pending = 0; break; }
        pending = result.pendingFrames;
        if (result.status === "confirmed" && result.pendingFrames === 0) break;
        if (result.status === "busy") { await sleep(1500); continue; }
        if (result.status === "stale") break;
        if (result.status === "error") {
          if (attempt >= 2) break;
          await sleep(2000);
        }
      }
      if (pending === 0) await clearPersistedFrames();
    }
    deltaCoordinatorRef.current?.cancel();
    stoppedCaptureRef.current = null;
    liveCaptureRef.current = null;
    return { frames: snapshot?.frames.length ?? 0, pending };
  }, [matchId, isHelper, sessionToken, halfNumber, recordingStartTime, syncedFrames, uploadDelta, clearPersistedFrames, clearCaptureIntervals]);

  // ── Halftime: upload first half, pause, keep camera stream alive ──
  const triggerHalftime = useCallback(async () => {
    if (!matchId || !liveCaptureRef.current || uploading) return;
    if (isHelper) {
      // Helfer: Bilder der 1. Halbzeit über die Delta-Sicherung, die Analyse startet der Trainer.
      setUploading(true);
      const result = await secureHelperFrames();
      setUploading(false);
      setPhase("halftime_pause");
      setHalfNumber(2);
      setFrameCount(0);
      setSyncedFrames(0);
      setDeltaFailures(0);
      vibrate([50, 100, 50]);
      if (result.pending > 0) {
        toast.warning(`${result.pending} Bilder warten noch auf Internet`, {
          description: "Sie bleiben auf diesem Handy gesichert und werden nachgeladen.",
        });
      } else {
        toast.success("1. Halbzeit gesichert. Zur 2. Halbzeit meldet sich dein Handy.");
      }
      return;
    }
    // Trainer drückt Halbzeit: alle filmenden Helfer-Handys gehen mit in die Pause.
    void broadcastCameraCommand(matchId, "halftime", ["recording"]);

    const captureResult = liveCaptureRef.current.stop();
    liveCaptureRef.current = null;
    deltaCoordinatorRef.current?.cancel();
    clearCaptureIntervals();

    if (captureResult.frames.length === 0) {
      toast.error("Keine Frames für Halbzeit-Analyse");
      if (videoRef.current) {
        const capture = startLiveCapture(videoRef.current);
        liveCaptureRef.current = capture;
        deltaCoordinatorRef.current!.beginCapture(capture, { initialCursor: 0 });
      }
      countIntervalRef.current = setInterval(() => {
        setFrameCount(liveCaptureRef.current?.getFrameCount() ?? 0);
      }, 5000);
      startDeltaInterval();
      return;
    }

    const stoppedCapture: StoppedCapture = {
      frames: captureResult.frames,
      timestamps: captureResult.timestamps,
      durationSec: resumedDurationRef.current + captureResult.durationSec,
      phaseStr: "h1",
      startedAt: captureResult.timestamps[0] ?? recordingStartTime ?? Date.now(),
    };
    resumedDurationRef.current = 0;
    stoppedCaptureRef.current = stoppedCapture;
    await persistFrames({
      matchId,
      sessionToken: isHelper ? sessionToken : undefined,
      cameraIndex: 0,
      halfNumber: 1,
      frames: stoppedCapture.frames,
      timestamps: stoppedCapture.timestamps,
      startedAt: stoppedCapture.startedAt,
    });
    updateMatchTiming({ h1_ended_at: new Date().toISOString() });

    setUploading(true);
    setBackupError(null);
    try {
      await clearBackupAfterConfirmedUpload(async () => {
        if (isHelper) {
          return uploadViaEdgeFunction(stoppedCapture.frames, stoppedCapture.timestamps, stoppedCapture.durationSec, "h1");
        }
        return uploadDirect(stoppedCapture.frames, stoppedCapture.timestamps, stoppedCapture.durationSec, "h1");
      }, clearPersistedFrames);

      stoppedCaptureRef.current = null;
      setPhase("halftime_pause");
      setHalfNumber(2);
      setFrameCount(0);
      setSyncedFrames(0);
      setDeltaFailures(0);
      if (navigator.vibrate) navigator.vibrate([50, 100, 50]);
      toast.success("1. Halbzeit sicher hochgeladen — Analyseauftrag erstellt");
    } catch (err: unknown) {
      const message = uploadErrorMessage(err);
      setBackupError(`Halbzeit-Sicherung fehlgeschlagen: ${message}`);
      setPhase("stopped");
      toast.error("Halbzeit-Upload fehlgeschlagen", {
        description: "Alle H1-Bilder bleiben erhalten. Du kannst den Upload direkt wiederholen.",
      });
    } finally {
      setUploading(false);
    }
  }, [matchId, isHelper, uploadViaEdgeFunction, uploadDirect, uploading, updateMatchTiming, clearCaptureIntervals, startDeltaInterval, recordingStartTime, sessionToken, clearPersistedFrames, secureHelperFrames]);

  // ── Auto-detect side swap by comparing average player x-positions ──
  // Heuristic: query latest frame_positions before pause; if home avg-x is now in opposite half, suggest swap.
  const detectSideSwap = useCallback(async (): Promise<boolean | null> => {
    if (!matchId) return null;
    try {
      const { data: results } = await supabase
        .from("analysis_results")
        .select("data")
        .eq("match_id", matchId)
        .eq("result_type", "frame_positions")
        .order("created_at", { ascending: false })
        .limit(1);
      const frames = (results?.[0]?.data as any)?.frames;
      if (!Array.isArray(frames) || frames.length === 0) return null;
      // Take the LAST analyzed frame (closest to halftime)
      const lastFrame = frames[frames.length - 1];
      const players = lastFrame?.players ?? [];
      const homePlayers = players.filter((p: any) => p.team === "home");
      if (homePlayers.length < 3) return null;
      const homeAvgX = homePlayers.reduce((sum: number, p: any) => sum + (p.x ?? 50), 0) / homePlayers.length;
      // Convention: home defends left half (x<50) in H1. If avg-x > 60 in H1's last frame → already on right → swap likely true for H2
      // Standard football: teams swap, so if H1 had home on left (avg<50), H2 expects home on right.
      // We can't measure H2 yet, so fall back to standard rule (swap=true) unless evidence of H1 home-on-right.
      // Return null = unknown — let UI default to "swap = true"
      return homeAvgX < 50 ? true : false;
    } catch {
      return null;
    }
  }, [matchId]);

  // ── Open the side-swap confirmation dialog before actually starting H2 ──
  const requestStartSecondHalf = useCallback(async () => {
    const detected = await detectSideSwap();
    setAutoDetectedSwap(detected);
    setShowSideSwapDialog(true);
  }, [detectSideSwap]);

  // ── Start second half (called after side-swap dialog confirms) ──
  const startSecondHalf = useCallback(async (sidesSwapped: boolean | null) => {
    setSecondHalfPending(false);
    // Nach der Pause ist die Kamera oft schon vom System beendet worden.
    await ensureCameraLive();
    clearCaptureIntervals();
    deltaCoordinatorRef.current?.cancel();
    resumedDurationRef.current = 0;
    if (videoRef.current) {
      const capture = startLiveCapture(videoRef.current);
      liveCaptureRef.current = capture;
      deltaCoordinatorRef.current!.beginCapture(capture, { resetChunk: false, initialCursor: 0 });
    }

    if (hasHighlights && !isHelper && streamRef.current) {
      videoRecorderRef.current = startVideoRecorder(streamRef.current);
    }

    const now = new Date().toISOString();
    setPhase("recording");
    setRecordingStartTime(Date.now());
    setFrameCount(0);
    setSyncedFrames(0);
    setElapsedSeconds(0);
    setDeltaFailures(0);
    setBackupError(null);
    if (navigator.vibrate) navigator.vibrate(50);

    if (isHelper) {
      // Ein Aufruf: Der Server übernimmt Anpfiff und Seitenwechsel nur, wenn noch niemand die 2. Halbzeit gestartet hat.
      updateMatchTiming({ h2_started_at: now, ...(sidesSwapped !== null ? { h2_sides_swapped: sidesSwapped } : {}) });
    } else {
      updateMatchTiming({ h2_started_at: now });
      if (matchId && sidesSwapped !== null) {
        const { error } = await supabase.from("matches").update({ h2_sides_swapped: sidesSwapped } as any).eq("id", matchId);
        if (error) toast.warning("Seitenwechsel konnte nicht gespeichert werden", { description: error.message });
      }
      // Helfer-Handys in der Pause bekommen die Aufforderung zur 2. Halbzeit.
      if (matchId) void broadcastCameraCommand(matchId, "start", ["halftime_pause", "ready"]);
    }

    toast.success(
      sidesSwapped === null ? "2. Halbzeit läuft — du filmst wieder"
        : sidesSwapped ? "2. Halbzeit gestartet — Seiten getauscht ↔" : "2. Halbzeit gestartet — gleiche Seiten",
    );

    countIntervalRef.current = setInterval(() => {
      setFrameCount(liveCaptureRef.current?.getFrameCount() ?? 0);
    }, 5000);
    startDeltaInterval();
  }, [hasHighlights, isHelper, updateMatchTiming, matchId, clearCaptureIntervals, startDeltaInterval, ensureCameraLive]);

  const requestStop = useCallback(() => {
    if (!canStopRecording(frameCount)) {
      toast.warning("Noch keine Frames erfasst");
      return;
    }
    setShowStopConfirm(true);
  }, [frameCount]);

  // Pause capture but keep camera stream alive for possible resume
  const confirmStop = useCallback(async () => {
    if (!matchId) return;
    setShowStopConfirm(false);

    const captureResult = liveCaptureRef.current?.stop();
    liveCaptureRef.current = null;
    deltaCoordinatorRef.current?.cancel();
    clearCaptureIntervals();
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    if (timerRef.current) clearInterval(timerRef.current);

    if (!captureResult || captureResult.frames.length === 0) {
      toast.error("Keine Frames aufgenommen");
      setPhase("setup");
      return;
    }

    const stoppedCapture: StoppedCapture = {
      frames: captureResult.frames,
      timestamps: captureResult.timestamps,
      durationSec: resumedDurationRef.current + captureResult.durationSec,
      phaseStr: halfNumber === 2 ? "h2" : "full",
      startedAt: captureResult.timestamps[0] ?? recordingStartTime ?? Date.now(),
    };
    resumedDurationRef.current = 0;
    stoppedCaptureRef.current = stoppedCapture;
    await persistFrames({
      matchId,
      sessionToken: isHelper ? sessionToken : undefined,
      cameraIndex: 0,
      halfNumber,
      frames: stoppedCapture.frames,
      timestamps: stoppedCapture.timestamps,
      startedAt: stoppedCapture.startedAt,
    });
    setBackupError(null);
    setPhase("stopped");
    if (navigator.vibrate) navigator.vibrate([30, 60, 30]);
  }, [matchId, halfNumber, recordingStartTime, isHelper, sessionToken, clearCaptureIntervals]);

  // Resume recording after accidental stop — re-start capture with existing stream
  const resumeRecording = useCallback(() => {
    const stoppedCapture = stoppedCaptureRef.current;
    if (!stoppedCapture || !videoRef.current) return;
    clearCaptureIntervals();

    const capture = startLiveCapture(videoRef.current, stoppedCapture.frames, stoppedCapture.timestamps);
    liveCaptureRef.current = capture;
    const confirmedFrames = Math.min(syncedFrames, stoppedCapture.frames.length);
    deltaCoordinatorRef.current!.beginCapture(capture, {
      resetChunk: false,
      initialCursor: confirmedFrames,
    });
    resumedDurationRef.current = stoppedCapture.durationSec;

    if (hasHighlights && !isHelper && streamRef.current) {
      videoRecorderRef.current = startVideoRecorder(streamRef.current);
    }

    stoppedCaptureRef.current = null;
    setPhase("recording");
    setRecordingStartTime(Date.now());
    setFrameCount(stoppedCapture.frames.length);
    setSyncedFrames(confirmedFrames);
    setElapsedSeconds(0);
    setDeltaFailures(0);
    setBackupError(null);
    if (navigator.vibrate) navigator.vibrate(50);

    countIntervalRef.current = setInterval(() => {
      setFrameCount(liveCaptureRef.current?.getFrameCount() ?? 0);
    }, 5000);
    startDeltaInterval();

    toast.success("Aufnahme fortgesetzt — bereits bestätigte Bilder werden nicht doppelt hochgeladen");
  }, [hasHighlights, isHelper, startDeltaInterval, clearCaptureIntervals, syncedFrames]);

  // Finalize: destroy stream, upload, start analysis
  const finalizeStop = useCallback(async () => {
    if (!matchId || !stoppedCaptureRef.current) return;

    const captureResult = stoppedCaptureRef.current;
    const phaseStr = captureResult.phaseStr;
    const now = new Date().toISOString();
    // Trainer beendet das Spiel: Helfer-Handys sichern ihre Bilder und beenden die Aufnahme.
    if (!isHelper && phaseStr !== "h1") {
      void broadcastCameraCommand(matchId, "stop", ["recording", "halftime_pause", "stopped", "ready"]);
    }
    const timingFields: Record<string, string> = { recording_ended_at: now };
    if (phaseStr === "h2") timingFields.h2_ended_at = now;
    else timingFields.h1_ended_at = now;
    updateMatchTiming(timingFields);

    setPhase("analyzing");
    setProgress(20);
    setBackupError(null);

    try {
      setProgress(40);
      await clearBackupAfterConfirmedUpload(async () => {
        if (isHelper) {
          return uploadViaEdgeFunction(captureResult.frames, captureResult.timestamps, captureResult.durationSec, phaseStr);
        }
        return uploadDirect(captureResult.frames, captureResult.timestamps, captureResult.durationSec, phaseStr);
      }, clearPersistedFrames);

      stoppedCaptureRef.current = null;
      setProgress(100);
      if (navigator.vibrate) navigator.vibrate([50, 100, 50]);

      if (phaseStr === "h1") {
        setPhase("halftime_pause");
        setHalfNumber(2);
        setFrameCount(0);
        setSyncedFrames(0);
        setDeltaFailures(0);
        toast.success("1. Halbzeit sicher hochgeladen — Analyseauftrag erstellt");
        return;
      }

      videoRecorderRef.current?.stop();
      videoRecorderRef.current = null;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      setPhase("done");
      clearSession();
      if (isHelper) void sendHeartbeat("done");
      toast.success("Aufnahme sicher hochgeladen — Analyseauftrag bestätigt");
    } catch (err: unknown) {
      const message = uploadErrorMessage(err);
      setBackupError(`Abschluss-Upload fehlgeschlagen: ${message}`);
      setProgress(0);
      setPhase("stopped");
      toast.error("Aufnahme konnte nicht vollständig gesichert werden", {
        description: "Die gestoppten Daten bleiben erhalten. Bitte Verbindung prüfen und erneut versuchen.",
        duration: 9000,
      });
    }
  }, [matchId, isHelper, uploadViaEdgeFunction, uploadDirect, updateMatchTiming, clearPersistedFrames, sendHeartbeat]);

  // ── Helfer: Einrichtung abgeschlossen (Rolle, Name) ──
  const handleHelperSetup = useCallback(async (role: CameraRole, label: string) => {
    setCameraRole(role);
    setDeviceLabel(label);
    updateStoredSession({ role, deviceLabel: label });
    if (role === "events") {
      // Der Statistik-Platz filmt nicht: keine Kamera, nur Tippen.
      setPhase("events_only");
      return;
    }
    await initCamera("full");
  }, [initCamera]);

  /**
   * Stopp vom Trainer: ohne Rückfrage sichern und beenden (Eltern sollen nichts
   * bestätigen müssen). Kein eigener Analyseauftrag: Die Analyse des Trainers
   * führt alle Kameras zusammen.
   */
  const remoteStop = useCallback(async () => {
    const current = phaseRef.current;
    if (current !== "recording" && current !== "stopped") return;
    setLeaving(true);
    const result = await secureHelperFrames();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setLeaving(false);
    setPhase("done");
    await sendHeartbeat("done");
    if (result.pending === 0) clearSession();
    else toast.warning(`${result.pending} Bilder warten noch auf Internet`, { description: "Seite später erneut öffnen, dann werden sie nachgeladen." });
  }, [secureHelperFrames, sendHeartbeat]);

  /** Stopp während Pause oder vor dem Start: nichts mehr hochzuladen. */
  const finishWithoutUpload = useCallback(() => {
    clearCaptureIntervals();
    deltaCoordinatorRef.current?.cancel();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setSecondHalfPending(false);
    setPhase("done");
    clearSession();
    void sendHeartbeat("done");
  }, [clearCaptureIntervals, sendHeartbeat]);

  /** „Weiterfilmen“ in der Aufforderung zur 2. Halbzeit. */
  const continueSecondHalf = useCallback(() => {
    setSecondHalfPending(false);
    // Läuft die 2. Halbzeit laut Server schon, entscheidet der Trainer den Seitenwechsel.
    if (matchState?.h2_started_at) void startSecondHalf(null);
    else void requestStartSecondHalf();
  }, [matchState?.h2_started_at, startSecondHalf, requestStartSecondHalf]);

  /** „Ich muss los“: Bilder sichern, Trainer informieren, Kamera aus. */
  const leaveMatch = useCallback(async () => {
    if (!matchId) return;
    setShowLeaveDialog(false);
    setSecondHalfPending(false);
    setLeaving(true);
    const result = await secureHelperFrames();
    await sendHeartbeat("left");
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setLeftSummary(result);
    setLeaving(false);
    setPhase("left");
    if (result.pending === 0) clearSession();
  }, [matchId, secureHelperFrames, sendHeartbeat]);

  // Befehle des Trainers nacheinander ausführen (jede Kennung genau einmal).
  const runCommands = useCallback(async (commands: QueuedCommand[]) => {
    for (const command of commands) {
      const current = phaseRef.current;
      if (command.c === "ping") {
        setPingAt(Date.now());
        vibrate([200, 100, 200, 100, 200]);
      } else if (command.c === "halftime" && current === "recording") {
        await triggerHalftime();
      } else if (command.c === "start") {
        if (current === "ready" && transferAuthorized) startRecording();
        else if (current === "halftime_pause") setSecondHalfPending(true);
      } else if (command.c === "stop") {
        if (current === "recording" || current === "stopped") await remoteStop();
        else if (current === "halftime_pause" || current === "ready" || current === "events_only") finishWithoutUpload();
      }
    }
  }, [triggerHalftime, startRecording, transferAuthorized, remoteStop, finishWithoutUpload]);

  const applyHeartbeat = useCallback((data: Record<string, unknown> | null) => {
    if (!data) return;
    if (typeof data.transfer_authorized === "boolean") setTransferAuthorized(data.transfer_authorized);
    const state = data.match_state as HelperMatchState | null | undefined;
    if (state && typeof state === "object") {
      setMatchState(state);
      if (typeof state.event_lead_only === "boolean") setEventLeadOnly(state.event_lead_only);
      if (state.away_club_name) setAwayTeamName(state.away_club_name);
      if ("home_club_name" in state) {
        namesRequestedRef.current = true;
        if (state.home_club_name) setHomeTeamName(state.home_club_name);
      }
    }
    const { fresh, lastSeenAt } = takeFresh(extractCommands(data), lastCommandAtRef.current);
    lastCommandAtRef.current = lastSeenAt;
    if (fresh.length > 0) void runCommandsRef.current(fresh);
  }, []);

  const sendHeartbeatRef = useRef(sendHeartbeat);
  sendHeartbeatRef.current = sendHeartbeat;
  const applyHeartbeatRef = useRef(applyHeartbeat);
  applyHeartbeatRef.current = applyHeartbeat;
  const runCommandsRef = useRef(runCommands);
  runCommandsRef.current = runCommands;

  // ── Heartbeat-Takt: sofort bei Phasenwechsel, dann alle 15 Sekunden ──
  useEffect(() => {
    const active = isHelper && (phase === "ready" || phase === "recording" || phase === "halftime_pause"
      || phase === "stopped" || phase === "events_only");
    if (!active) return;
    let cancelled = false;
    const beat = async () => {
      const data = await sendHeartbeatRef.current(phaseRef.current);
      if (!cancelled) applyHeartbeatRef.current(data);
    };
    void beat();
    const interval = setInterval(() => { void beat(); }, 15_000);
    heartbeatRef.current = interval;
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isHelper, phase]);

  // Rückfall, falls der Befehl verloren ging: Läuft laut Server die 2. Halbzeit, Aufforderung zeigen.
  useEffect(() => {
    if (!isHelper || phase !== "halftime_pause") return;
    if (matchState?.h2_started_at && Number.isFinite(Date.parse(matchState.h2_started_at))) setSecondHalfPending(true);
  }, [isHelper, phase, matchState?.h2_started_at]);

  // Anstupsen nach 20 Sekunden ausblenden.
  useEffect(() => {
    if (!pingAt) return;
    const timer = setTimeout(() => setPingAt(null), 20_000);
    return () => clearTimeout(timer);
  }, [pingAt]);

  // Spielminute für Helfer nach dem Anpfiff des Spiels, nicht nach dem eigenen Start.
  const helperClock = isHelper ? clockFromState(matchState) : null;
  const getHelperMinute = useCallback(
    () => matchMinute(Date.now(), helperClock, { startMs: recordingStartTime, half: halfNumber }),
    [helperClock?.h1StartMs, helperClock?.h2StartMs, recordingStartTime, halfNumber], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Code entry or restoring phase
  if (phase === "code" || phase === "restoring") {
    return phase === "restoring" ? (
      <div className="min-h-[100dvh] bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Session wird wiederhergestellt…</p>
        </div>
      </div>
    ) : (
      <div className="min-h-[100dvh] bg-background">
        <div className="mx-auto max-w-md px-4 pt-4">
          <PendingFramesRecoveryBanner className="mb-4" autoRecover />
        </div>
        <CameraCodeEntry onSuccess={handleCodeSuccess} />
      </div>
    );
  }

  const progressPct = Math.min(100, Math.round((frameCount / RECOMMENDED_FRAMES) * 100));
  const timerDisplay = formatTimer(elapsedSeconds, halfNumber === 2);
  const stoppedFrameCount = stoppedCaptureRef.current?.frames.length ?? frameCount;
  const backupFrameCount = phase === "stopped" || phase === "analyzing" ? stoppedFrameCount : frameCount;
  const pendingBackupFrames = Math.max(0, backupFrameCount - syncedFrames);

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col">
      {matchId && (phase === "ready" || phase === "recording" || phase === "halftime_pause") && (
        <WalkieTalkie
          matchId={matchId}
          userId={isHelper ? (sessionId ?? `helper-${sessionToken.slice(0, 8)}`) : "trainer"}
          userName={isHelper ? (deviceLabel || "Helfer-Kamera") : (deviceLabel || "Trainer")}
        />
      )}
      <RecordingGuard
        isRecording={phase === "recording" || phase === "events_only"}
        lockOrientation={phase === "recording"}
        frameCount={frameCount}
      />
      {!isHelper && matchId && (
        <FleetSheet
          state={fleetState}
          open={showFleet}
          onOpenChange={setShowFleet}
          trainerPhase={phase}
          own={{
            label: deviceLabel,
            frames: frameCount,
            gapCount: watchdog.gapSummary.count,
            gapSeconds: watchdog.gapSummary.total_sec,
          }}
        />
      )}
      <LeaveDialog
        open={showLeaveDialog}
        onOpenChange={setShowLeaveDialog}
        onConfirm={() => { void leaveMatch(); }}
        pendingFrames={Math.max(0, (liveCaptureRef.current?.getFrameCount() ?? stoppedCaptureRef.current?.frames.length ?? 0) - syncedFrames)}
      />
      <RecordingPowerSaver
        active={phase === "recording"}
        confirmed={syncedFrames}
        pending={pendingBackupFrames}
        error={backupError}
        onDimChange={setPreviewDimmed}
        autoDim={!isHelper || cameraRole !== "scenes"}
        wakeKey={[
          pingAt ?? "",
          watchdog.frozenWarning ? "frozen" : "",
          watchdog.needsTap ? "tap" : "",
          watchdog.recovered?.at ?? "",
          fleetAlarmKey,
        ].join("|").replace(/^\|+$/, "")}
      />
      <StopConfirmDialog
        open={showStopConfirm}
        onOpenChange={setShowStopConfirm}
        onConfirm={confirmStop}
        frameCount={frameCount}
      />
      <SideSwapDialog
        open={showSideSwapDialog}
        onOpenChange={setShowSideSwapDialog}
        autoDetected={autoDetectedSwap}
        homeTeamName={homeTeamName}
        awayTeamName={awayTeamName}
        onConfirm={(swapped) => startSecondHalf(swapped)}
      />

      <div className={`relative flex-1 bg-black ${phase === "events_only" ? "min-h-36" : ""}`}>
        <video ref={videoRef} className={`absolute inset-0 w-full h-full object-cover ${previewDimmed ? "opacity-0" : ""}`} playsInline muted autoPlay />

        {/* Persistent role/device badge — visible in all live phases so trainer & helpers always know who is who */}
        {(phase === "ready" || phase === "halftime_pause" || phase === "stopped") && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
            <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 backdrop-blur-md border text-xs font-semibold shadow-lg ${
              isHelper
                ? "bg-accent/80 border-accent-foreground/20 text-accent-foreground"
                : "bg-primary/85 border-primary-foreground/20 text-primary-foreground"
            }`}>
              {isHelper
                ? (cameraRole === "scenes" ? <Heart className="h-3.5 w-3.5" aria-hidden /> : <Users className="h-3.5 w-3.5" aria-hidden />)
                : <UserCheck className="h-3.5 w-3.5" aria-hidden />}
              <span>
                {isHelper ? (cameraRole ? ROLE_COPY[cameraRole].short : "Helfer-Kamera") : "Trainer · Hauptkamera"}
              </span>
              {deviceLabel && (
                <>
                  <span className="opacity-60">·</span>
                  <span className="font-normal opacity-90 max-w-[140px] truncate">{deviceLabel}</span>
                </>
              )}
            </div>
          </div>
        )}

        {phase === "setup" && (
          <>
            {pendingRecovery && (
              <div className="absolute top-4 left-4 right-4 z-[60] rounded-lg border border-warning/50 bg-background/95 backdrop-blur p-3 space-y-2">
                <p className="text-sm font-semibold text-warning">
                  🛟 {pendingRecovery.frameCount} ungesicherte Frames gefunden
                </p>
                <p className="text-xs text-warning/80">
                  Eine vorherige Aufnahme wurde unterbrochen (Crash / Akku leer). Frames jetzt nachladen?
                </p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={recoverPendingFrames} disabled={recovering} className="flex-1">
                    {recovering ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <CloudUpload className="h-3 w-3 mr-1" />}
                    Hochladen
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => { void clearPersistedFrames(); setPendingRecovery(null); }}>
                    Verwerfen
                  </Button>
                </div>
              </div>
            )}
            <BatteryWarning variant="panel" className="absolute bottom-24 left-4 right-4 z-30" />
            {isHelper ? (
              <HelperSetup
                initialRole={cameraRole}
                eventLeadOnly={eventLeadOnly}
                onStart={(role, label) => { void handleHelperSetup(role, label); }}
              />
            ) : (
              <CameraSetupOverlay
                onDismiss={() => initCamera("full")}
                onStart={handleSetupComplete}
                showEventLeadToggle={!isHelper}
                isTrainer={!isHelper}
              />
            )}
          </>
        )}

        {phase === "ready" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white/90 gap-3 px-6 pt-16 pb-4 overflow-y-auto bg-gradient-to-b from-black/60 via-black/40 to-black/60">
            <Camera className="h-12 w-12 md:h-16 md:w-16" aria-hidden />
            <p className="text-base md:text-lg font-medium text-center">Kamera bereit</p>
            <p className="text-xs md:text-sm text-white/75 text-center">
              <ImageIcon className="inline h-3.5 w-3.5 mr-1" aria-hidden />
              Die App macht automatisch Standbilder, bei viel Bewegung öfter.
            </p>
            {/* Landscape orientation hint */}
            <div className="flex items-center gap-2 bg-white/10 rounded-full px-4 py-2 border border-white/20">
              <span className="text-lg" aria-hidden>📱↔️</span>
              <span className="text-xs text-white/80">Querformat empfohlen</span>
            </div>
            {/* Hauptkamera-Check: ist das ganze Feld drauf? (Trainer-Handy oder Helfer mit Rolle „Ganzes Feld“) */}
            {(!isHelper || cameraRole === "overview") && (
              <ViewCheckCard matchId={matchId} sessionToken={isHelper ? sessionToken : null} videoRef={videoRef} />
            )}
            {/* Wide-angle toggle — uses zoom-API or device cycling */}
            <button
              onClick={async () => {
                const ok = await ultraWide.toggleWideAngle();
                if (ok) {
                  streamRef.current = ultraWide.getStream();
                  toast.success(ultraWide.currentCameraLabel());
                } else {
                  toast.info("Weitwinkel auf diesem Gerät nicht verfügbar");
                }
              }}
              disabled={ultraWide.switching || !ultraWide.wideAngleSupported}
              className={`flex min-h-11 items-center gap-2 rounded-full px-4 border transition-colors ${
                ultraWide.wideAngleSupported
                  ? "bg-white/10 hover:bg-white/20 border-white/20"
                  : "bg-white/5 border-white/10 opacity-50"
              }`}
            >
              <Maximize2 className="h-4 w-4 text-white/70" />
              <span className="text-xs text-white/70 font-medium">
                {ultraWide.wideAngleSupported
                  ? `${ultraWide.currentCameraLabel()} — tippen zum Wechseln`
                  : "Kein Weitwinkel verfügbar"}
              </span>
            </button>
            {isHelper && !transferAuthorized && (
              <div className="flex items-center gap-1.5 bg-destructive/20 rounded-full px-4 py-2 border border-destructive/30">
                <Loader2 className="h-3.5 w-3.5 text-destructive animate-spin" />
                <span className="text-xs text-destructive font-medium">Warte auf Freigabe vom Trainer…</span>
              </div>
            )}
            {isHelper && transferAuthorized && (
              <div className="flex items-center gap-1.5 bg-primary/20 rounded-full px-3 py-1">
                <Wifi className="h-3 w-3 text-primary" />
                <span className="text-xs text-primary">Live-Verbindung aktiv — Freigabe erteilt</span>
              </div>
            )}
          </div>
        )}

        {phase === "recording" && (
          <>
            {/* Recording indicator with pulsing ring and live timer */}
            <div className="absolute top-4 left-4 flex items-center gap-2">
              <div className="flex items-center gap-2 bg-destructive/90 rounded-full px-3 py-2 shadow-lg shadow-destructive/20">
                <div className="relative">
                  <div className="h-3 w-3 rounded-full bg-white animate-pulse" />
                  <div className="absolute inset-0 h-3 w-3 rounded-full bg-white/30 animate-ping" />
                </div>
                <span className="text-xs text-white font-semibold">
                  {halfNumber === 2 ? "2. HZ" : "REC"}
                </span>
                <span className="text-xs text-white/80 font-mono">{timerDisplay}</span>
              </div>
              {/* Live score badge */}
              {!isTraining && (
                <div className="bg-black/70 rounded-full px-3 py-2 flex items-center gap-1.5 shadow-lg">
                  <span className="text-xs text-white font-bold">{homeTeamName.slice(0, 8)}</span>
                  <span className="text-sm text-white font-mono font-bold">{liveHomeGoals}</span>
                  <span className="text-xs text-white/60">:</span>
                  <span className="text-sm text-white font-mono font-bold">{liveAwayGoals}</span>
                  <span className="text-xs text-white font-bold">{awayTeamName.slice(0, 8)}</span>
                </div>
              )}
            </div>

            {/* Frame counter + ultra-wide toggle + sync status */}
            <div className="absolute top-4 right-4 flex flex-col items-end gap-1">
              {ultraWide.wideAngleSupported && (
                <button
                  onClick={async () => {
                    const ok = await ultraWide.toggleWideAngle();
                    if (ok) {
                      streamRef.current = ultraWide.getStream();
                      toast.success(ultraWide.currentCameraLabel());
                    }
                  }}
                  disabled={ultraWide.switching}
                  className="bg-black/70 hover:bg-black/80 rounded-full px-3 min-h-11 flex items-center gap-1.5 transition-colors"
                  aria-label={`Objektiv wechseln, aktuell ${ultraWide.currentCameraLabel()}`}
                >
                  <Maximize2 className="h-3 w-3 text-white" />
                  <span className="text-xs text-white font-bold font-mono">
                    {ultraWide.currentCameraLabel()}
                  </span>
                </button>
              )}
              <div className="bg-black/60 rounded-full px-3 py-1.5">
                <span className="text-xs text-white font-medium">{frameCount} {frameCount === 1 ? "Bild" : "Bilder"}</span>
              </div>
              <BatteryWarning variant="pill" />
              {/* Sicherungsstand nur bei Rückstand oder Fehler (sonst Platz fürs Bild) */}
              {isHelper && (backupError || pendingBackupFrames >= 10) && (
                <HelperBackupStatus
                  confirmed={syncedFrames}
                  pending={pendingBackupFrames}
                  error={backupError}
                  onRetry={() => { void uploadDelta(); }}
                  compact
                />
              )}
            </div>

            {/* Frame progress bar */}
            <div className="absolute top-14 left-4 right-4">
              <div className="h-1 bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-1000"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: progressPct < 66 ? "rgb(245, 158, 11)" : "rgb(34, 197, 94)",
                  }}
                />
              </div>
            </div>

            {/* Event quick bar — bottom center on mobile for thumb access (Helfer nutzen die große Karte unten) */}
            {matchId && !isHelper && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 md:left-auto md:right-4 md:translate-x-0">
                <MatchEventQuickBar
                  matchId={matchId}
                  recorderRef={videoRecorderRef}
                  recordingStartTime={recordingStartTime}
                  sessionToken={isHelper ? sessionToken : undefined}
                  highlightsEnabled={hasHighlights && !isHelper}
                  halfNumber={halfNumber}
                  isTraining={isTraining}
                  homeTeamName={homeTeamName}
                  awayTeamName={awayTeamName}
                  eventLeadOnly={eventLeadOnly}
                  onGoalEvent={(team) => {
                    if (team === "home") setLiveHomeGoals(p => p + 1);
                    else setLiveAwayGoals(p => p + 1);
                  }}
                  onEventDeleted={(type, team) => {
                    if (type === "goal") {
                      if (team === "home") setLiveHomeGoals(p => Math.max(0, p - 1));
                      else setLiveAwayGoals(p => Math.max(0, p - 1));
                    }
                  }}
                />
              </div>
            )}
          </>
        )}

        {phase === "halftime_pause" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 gap-4">
            <CheckCircle2 className="h-12 w-12 text-win" aria-hidden />
            <p className="text-lg font-semibold text-white">Halbzeit-Pause</p>
            {isHelper ? (
              <p className="text-sm text-white/85 text-center px-8 max-w-md">
                Deine Bilder der 1. Halbzeit sind gesichert. Lass die Seite offen: Zur 2. Halbzeit vibriert dein Handy und zeigt einen großen Knopf.
              </p>
            ) : (
              <>
                <p className="text-sm text-white/85 text-center px-8">
                  1. Halbzeit wurde bestätigt hochgeladen.<br />
                  Der Analyseauftrag wurde erstellt.
                </p>
                <Link to={`/matches/${matchId}/report`} className="flex min-h-11 items-center gap-2 bg-white/90 rounded-full px-4">
                  <Eye className="h-4 w-4 text-ink" aria-hidden />
                  <span className="text-sm text-ink font-medium">Ergebnisse ansehen</span>
                </Link>
              </>
            )}
          </div>
        )}

        {phase === "stopped" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 gap-4 px-6">
            <Pause className="h-14 w-14 text-amber-400" />
            <p className="text-lg font-semibold text-white">Aufnahme pausiert</p>
            <p className="text-sm text-white/60 text-center">
              {stoppedCaptureRef.current?.phaseStr === "h1"
                ? `${stoppedFrameCount} H1-Bilder sind lokal gesichert. Halbzeit-Upload wiederholen oder Aufnahme fortsetzen.`
                : `${stoppedFrameCount} Frames aufgenommen. Fortsetzen oder sicher hochladen?`}
            </p>
            {backupError && !isHelper && (
              <p className="max-w-md text-center text-sm text-destructive">{backupError}</p>
            )}
            {isHelper && (
              <HelperBackupStatus
                confirmed={syncedFrames}
                pending={pendingBackupFrames}
                error={backupError}
                onRetry={() => setShowLeaveDialog(true)}
              />
            )}
            {isHelper && deltaFailures > 1 && (
              <p className="text-xs text-warning">{deltaFailures} Sicherungsversuche fehlgeschlagen — erneuter Versuch bleibt möglich.</p>
            )}
          </div>
        )}

        {phase === "done" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/90 gap-4 px-6 text-center">
            <CheckCircle2 className="h-16 w-16 text-primary" aria-hidden />
            <p className="text-lg font-semibold">{isHelper ? "Danke fürs Filmen!" : "Upload bestätigt"}</p>
            <p className="text-sm text-muted-foreground">
              {isHelper ? "Deine Bilder sind gesichert und fließen in die Spielanalyse ein." : "Der Analyseauftrag wurde erfolgreich erstellt."}
            </p>
          </div>
        )}

        {/* Statistik-Platz: keine Kamera, nur Tippen mit Spieluhr vom Trainer */}
        {phase === "events_only" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-background px-6 text-center">
            {!matchState?.h1_started_at && <Hand className="h-10 w-10 text-primary" aria-hidden />}
            <p className="font-display text-2xl font-semibold">Statistik-Platz</p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {!matchState?.h1_started_at
                ? "Wartet auf Anpfiff. Die Spieluhr startet mit der Aufnahme des Trainers."
                : matchState.recording_ended_at || matchState.h2_ended_at
                  ? "Spiel beendet. Danke!"
                  : matchState.h1_ended_at && !matchState.h2_started_at
                    ? "Halbzeit-Pause"
                    : `Spielminute ${getHelperMinute().minute}'`}
            </p>
            {!transferAuthorized && (
              <p className="flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Warte auf Freigabe vom Trainer …
              </p>
            )}
            {eventLeadOnly && (
              <p className="max-w-sm text-sm text-muted-foreground">Der Trainer tippt heute selbst. Du kannst die Seite schließen oder als Kamera helfen.</p>
            )}
          </div>
        )}

        {/* Helfer ist gegangen („Ich muss los“) */}
        {phase === "left" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-background px-6 text-center">
            <CheckCircle2 className="h-14 w-14 text-primary" aria-hidden />
            <p className="font-display text-2xl font-semibold">Danke fürs Helfen!</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {leftSummary && leftSummary.frames > 0
                ? `${leftSummary.frames} ${leftSummary.frames === 1 ? "Bild von dir fließt" : "Bilder von dir fließen"} in die Analyse ein. Der Trainer sieht, dass du gegangen bist.`
                : "Der Trainer sieht, dass du gegangen bist."}
            </p>
            {leftSummary && leftSummary.pending > 0 && (
              <p className="max-w-sm rounded-lg border border-warning/50 p-3 text-sm">
                {leftSummary.pending} Bilder warten noch auf Internet. Sie sind auf diesem Handy gesichert und werden beim nächsten Öffnen dieser Seite automatisch nachgeladen.
              </p>
            )}
            <button
              type="button"
              onClick={() => { setLeftSummary(null); setPhase("setup"); }}
              className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm font-semibold"
            >
              Doch weiter helfen
            </button>
          </div>
        )}

        {/* „Ich muss los“ läuft: Bilder werden gesichert */}
        {leaving && (
          <div className="absolute inset-0 z-[55] flex flex-col items-center justify-center gap-3 bg-ink/90 px-6 text-center text-chalk" role="status">
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
            <p className="text-sm">Deine Bilder werden gesichert …</p>
          </div>
        )}

        {/* Aufforderung zur 2. Halbzeit für Helfer-Handys */}
        <SecondHalfPrompt
          open={isHelper && phase === "halftime_pause" && secondHalfPending && !leaving}
          onContinue={continueSecondHalf}
          onLeave={() => setShowLeaveDialog(true)}
        />

        {/* Aufnahme-Wächter: Kamera neu gestartet, verdeckt, eingefroren; Trainer-Übersicht */}
        {(phase === "ready" || phase === "recording" || phase === "halftime_pause" || phase === "stopped") && (
          <RecordingAlerts
            recording={phase === "recording"}
            issue={watchdog.issue}
            recovered={watchdog.recovered}
            frozenWarning={watchdog.frozenWarning}
            needsTap={watchdog.needsTap}
            onRestart={() => { void watchdog.manualRestart(); }}
            onDismissRecovered={watchdog.dismissRecovered}
            pingAt={isHelper ? pingAt : null}
            onDismissPing={() => setPingAt(null)}
            extraBanners={!isHelper && matchId ? (
              <FleetAlarmBanner state={fleetState} onOpen={() => setShowFleet(true)} />
            ) : null}
          />
        )}
      </div>

      {/* Helper-only big quick-event card — always visible during recording / halftime */}
      {/* Statistik-Platz: große Karte direkt sichtbar (kein Kamerabild) */}
      {isHelper && matchId && !eventLeadOnly && phase === "events_only" && transferAuthorized && !!matchState?.h1_started_at && (
        <HelperQuickEvents
          matchId={matchId}
          sessionToken={sessionToken}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
          isTraining={isTraining}
          getMinute={getHelperMinute}
        />
      )}

      {/* Filmende Helfer: Ereignisse in einem Blatt, damit das Kamerabild groß bleibt (Querformat) */}
      {isHelper && matchId && !eventLeadOnly && phase === "recording" && (
        <Sheet open={showHelperEvents} onOpenChange={setShowHelperEvents}>
          <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-0 pt-8">
            <SheetHeader className="sr-only">
              <SheetTitle>Ereignis tippen</SheetTitle>
              <SheetDescription>Ereignis mit der aktuellen Spielminute speichern.</SheetDescription>
            </SheetHeader>
            <HelperQuickEvents
              matchId={matchId}
              sessionToken={sessionToken}
              homeTeamName={homeTeamName}
              awayTeamName={awayTeamName}
              isTraining={isTraining}
              getMinute={getHelperMinute}
            />
          </SheetContent>
        </Sheet>
      )}

      <div className="safe-area-pad border-t border-border bg-background p-3 space-y-1.5">
        {phase === "ready" && (
          <div className="flex gap-1.5">
            {!isHelper && <FleetChip state={fleetState} trainerRecording={false} onOpen={() => setShowFleet(true)} />}
            <Button
              onClick={() => { if (navigator.vibrate) navigator.vibrate(50); handleReadyStart(); }}
              size="lg"
              className="flex-1 gap-2 h-12 text-base active:scale-[0.97] transition-transform"
              disabled={isHelper && !transferAuthorized}
            >
              <Video className="h-5 w-5" />
              {isHelper && !transferAuthorized ? "Warte auf Freigabe…" : "Aufnahme starten"}
            </Button>
          </div>
        )}
        {phase === "recording" && (
          <div className="flex gap-1.5">
            {!isHelper && <FleetChip state={fleetState} trainerRecording onOpen={() => setShowFleet(true)} />}
            {isHelper && !eventLeadOnly && (
              <Button
                onClick={() => setShowHelperEvents(true)}
                variant="secondary"
                className="flex-1 gap-1.5 h-12 text-sm"
              >
                <Hand className="h-4 w-4" aria-hidden />
                Ereignis
              </Button>
            )}
            {/* Halftime button — hidden for training sessions */}
            {!isTraining && (
              <Button
                onClick={triggerHalftime}
                disabled={uploading || frameCount < 1}
                variant="secondary"
                className="flex-1 gap-1.5 h-12 text-sm border border-primary/30 bg-primary/10 hover:bg-primary/20"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Pause className="h-4 w-4 text-primary" />
                )}
                Halbzeit
              </Button>
            )}

            {isHelper ? (
              /* Helfer beenden über „Ich muss los“: Bilder sichern, kein eigener Analyseauftrag */
              <Button
                onClick={() => setShowLeaveDialog(true)}
                variant="outline"
                className="flex-1 gap-1.5 h-12 text-sm"
              >
                <LogOut className="h-4 w-4" aria-hidden />
                Ich muss los
              </Button>
            ) : (
              <Button
                onClick={requestStop}
                variant="destructive"
                className="flex-1 gap-1.5 h-12 text-sm"
                disabled={!canStopRecording(frameCount)}
              >
                <Square className="h-4 w-4" aria-hidden />
                {frameCount < RECOMMENDED_FRAMES
                  ? `Stopp (${frameCount})`
                  : "Stopp & Analyse"}
              </Button>
            )}
          </div>
        )}

        {phase === "stopped" && (
          <div className="space-y-2">
            <Button
              onClick={resumeRecording}
              size="lg"
              className="w-full gap-2 h-14 text-base"
            >
              <Play className="h-5 w-5" /> Aufnahme fortsetzen
            </Button>
            {isHelper ? (
              /* Helfer starten keine eigene Analyse (deren Aufräumen würde die Bilder aller Kameras löschen). */
              <Button onClick={() => setShowLeaveDialog(true)} size="lg" variant="outline" className="w-full gap-2 h-12 text-sm">
                <LogOut className="h-4 w-4" aria-hidden /> Ich muss los
              </Button>
            ) : (
              <Button
                onClick={finalizeStop}
                size="lg"
                variant="destructive"
                className="w-full gap-2 h-12 text-base"
              >
                <Square className="h-4 w-4" />
                {stoppedCaptureRef.current?.phaseStr === "h1"
                  ? "Halbzeit-Upload erneut versuchen"
                  : backupError
                    ? "Sicherung & Analyse erneut versuchen"
                    : "Endgültig stoppen & Analyse starten"}
              </Button>
            )}
          </div>
        )}
        {phase === "halftime_pause" && (
          <div className="space-y-2">
            <div className="flex gap-1.5">
              {!isHelper && <FleetChip state={fleetState} trainerRecording={false} onOpen={() => setShowFleet(true)} />}
              <Button
                onClick={isHelper ? continueSecondHalf : requestStartSecondHalf}
                size="lg"
                className="flex-1 gap-2 h-14 text-base"
              >
                <Play className="h-5 w-5" /> {isHelper ? "Weiterfilmen (2. Halbzeit)" : "2. Halbzeit starten"}
              </Button>
            </div>
            {isHelper ? (
              <Button onClick={() => setShowLeaveDialog(true)} size="lg" variant="outline" className="w-full gap-2 h-12 text-sm">
                <LogOut className="h-4 w-4" aria-hidden /> Ich muss los
              </Button>
            ) : (
              <Link to={`/matches/${matchId}/processing`}>
                <Button size="lg" variant="outline" className="w-full gap-2 h-12 text-sm">
                  <FileText className="h-4 w-4" /> Zur Analyse (1. HZ)
                </Button>
              </Link>
            )}
          </div>
        )}

        {phase === "events_only" && (
          <Button onClick={() => setShowLeaveDialog(true)} size="lg" variant="outline" className="w-full gap-2 h-12 text-sm">
            <LogOut className="h-4 w-4" aria-hidden /> Ich muss los
          </Button>
        )}

        {phase === "analyzing" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 justify-center">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-sm font-medium">Aufnahme wird gesichert und Analyseauftrag erstellt…</span>
            </div>
            <Progress value={progress} />
            {isHelper && (
              <HelperBackupStatus
                confirmed={syncedFrames}
                pending={pendingBackupFrames}
                error={backupError}
                onRetry={() => { void finalizeStop(); }}
              />
            )}
          </div>
        )}
        {phase === "done" && (
          <div className="space-y-2">
            <Link to={`/matches/${matchId}/processing`}>
              <Button size="lg" className="w-full gap-2 h-14 text-base">
                <FileText className="h-5 w-5" /> Zur Analyse
              </Button>
            </Link>
            <Button onClick={() => { setFrameCount(0); setSyncedFrames(0); setHalfNumber(1); setPhase("setup"); }} size="lg" variant="outline" className="w-full gap-2 h-12 text-sm">
              <Video className="h-4 w-4" /> Weitere Aufnahme
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
