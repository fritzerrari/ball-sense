import { useCallback, useEffect, useRef, useState } from "react";
import {
  classifyHealth,
  GapTracker,
  HEALTH_LIMITS,
  type Gap,
  type GapReason,
  type GapSummary,
  type HealthState,
} from "@/lib/recording-watchdog";

/**
 * Hält die Kamera am Leben und misst Aufnahme-Lücken.
 *
 * - Nach Sperren oder App-Wechsel: Kamera prüfen, bei Bedarf neu starten
 *   (gleiches Video-Element → die laufende Bildaufnahme macht einfach weiter,
 *   es entsteht keine zweite Aufnahme-Strecke).
 * - Kamera vom System beendet (Track „ended“ oder lange stumm): Neustart.
 * - Eingefrorenes Bild: nach 20 s leiser Neustart, ab 60 s lauter Hinweis.
 * - Linse verdeckt (Tasche, Boden, Himmel): Aufnahme gilt als pausiert und läuft
 *   automatisch weiter, sobald wieder ein Bild kommt.
 *
 * „standby“ (bereit, Halbzeit-Pause) hält nur die Kamera am Leben, ohne Lücken.
 */

export type WatchdogMode = "off" | "standby" | "recording";
export type HeartbeatCondition = "ok" | "covered" | "frozen" | "no_video" | "hidden" | "recovering";

export interface WatchdogIssue {
  kind: "camera_lost" | "frozen" | "covered" | "no_video" | "restarting";
  since: number;
}

export interface WatchdogRecovery {
  seconds: number;
  reason: GapReason;
  at: number;
}

interface CaptureLike {
  getHealth(): HealthState;
}

interface Options {
  mode: WatchdogMode;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  getStream: () => MediaStream | null;
  getCapture: () => CaptureLike | null;
  restartCamera: () => Promise<boolean>;
}

const TICK_MS = 3_000;
const MUTED_RESTART_MS = 8_000;
const RESTART_BACKOFF_MS = [0, 3_000, 10_000, 20_000];

function vibrate(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* nicht überall verfügbar */ }
}

export function useRecordingWatchdog({ mode, videoRef, getStream, getCapture, restartCamera }: Options) {
  const [issue, setIssue] = useState<WatchdogIssue | null>(null);
  const [recovered, setRecovered] = useState<WatchdogRecovery | null>(null);
  const [frozenWarning, setFrozenWarning] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [gapSummary, setGapSummary] = useState<GapSummary>({ count: 0, total_sec: 0 });

  const trackerRef = useRef(new GapTracker());
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const optsRef = useRef({ videoRef, getStream, getCapture, restartCamera });
  optsRef.current = { videoRef, getStream, getCapture, restartCamera };

  const restartingRef = useRef(false);
  const attemptsRef = useRef(0);
  const lastAttemptRef = useRef(0);
  const frozenEpisodeRef = useRef<number | null>(null);
  const mutedSinceRef = useRef<number | null>(null);
  const attachedTrackRef = useRef<MediaStreamTrack | null>(null);
  const issueRef = useRef<WatchdogIssue | null>(null);
  const conditionRef = useRef<{ condition: HeartbeatCondition; since: number | null }>({ condition: "ok", since: null });

  const updateIssue = useCallback((next: WatchdogIssue | null) => {
    const prev = issueRef.current;
    if (prev?.kind === next?.kind && prev?.since === next?.since) return;
    issueRef.current = next;
    setIssue(next);
  }, []);

  const refreshSummary = useCallback(() => {
    const next = trackerRef.current.summary(Date.now());
    setGapSummary((prev) => (prev.count === next.count && prev.total_sec === next.total_sec && prev.last?.started_at === next.last?.started_at ? prev : next));
  }, []);

  /** Lücke schließen; ab 5 Sekunden Banner und Vibration. */
  const closeGap = useCallback((at: number) => {
    const gap: Gap | null = trackerRef.current.end(at);
    refreshSummary();
    if (gap && modeRef.current === "recording") {
      setRecovered({ seconds: gap.seconds, reason: gap.reason, at });
      vibrate([200, 100, 200]);
    }
  }, [refreshSummary]);

  const trackIsDead = useCallback(() => {
    const track = optsRef.current.getStream()?.getVideoTracks()[0];
    const video = optsRef.current.videoRef.current;
    if (!track || track.readyState === "ended") return true;
    if (video && video.videoWidth === 0 && video.readyState < 2) return true;
    return false;
  }, []);

  const attemptRestart = useCallback(async (reason: WatchdogIssue["kind"], force = false): Promise<boolean> => {
    if (restartingRef.current) return false;
    const now = Date.now();
    const wait = RESTART_BACKOFF_MS[Math.min(attemptsRef.current, RESTART_BACKOFF_MS.length - 1)];
    if (!force && now - lastAttemptRef.current < wait) return false;
    restartingRef.current = true;
    lastAttemptRef.current = now;
    updateIssue({ kind: "restarting", since: issueRef.current?.since ?? now });
    conditionRef.current = { condition: "recovering", since: now };
    let ok = false;
    try {
      ok = await optsRef.current.restartCamera();
    } catch {
      ok = false;
    }
    restartingRef.current = false;
    if (ok) {
      attemptsRef.current = 0;
      mutedSinceRef.current = null;
      setNeedsTap(false);
      updateIssue(null);
      conditionRef.current = { condition: "ok", since: null };
      if (modeRef.current === "recording") closeGap(Date.now());
    } else {
      attemptsRef.current += 1;
      // Zwei Fehlversuche: iOS will oft eine Berührung, bevor die Kamera wieder darf.
      if (attemptsRef.current >= 2) setNeedsTap(true);
      updateIssue({ kind: reason === "restarting" ? "camera_lost" : reason, since: issueRef.current?.since ?? now });
      conditionRef.current = { condition: "no_video", since: now };
    }
    return ok;
  }, [closeGap, updateIssue]);

  // Sichtbarkeit: Lücke beginnt beim Verlassen, Prüfung beim Zurückkommen.
  useEffect(() => {
    if (mode === "off") return;
    const onVisibility = () => {
      const now = Date.now();
      if (document.hidden) {
        if (modeRef.current === "recording") {
          trackerRef.current.begin("hidden", now);
          refreshSummary();
        }
        conditionRef.current = { condition: "hidden", since: now };
        return;
      }
      conditionRef.current = { condition: "ok", since: null };
      const video = optsRef.current.videoRef.current;
      if (trackIsDead()) {
        void attemptRestart("camera_lost", true);
      } else {
        void video?.play().catch(() => { /* stumm & inline: sollte klappen */ });
        if (modeRef.current === "recording") closeGap(now);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [mode, attemptRestart, closeGap, refreshSummary, trackIsDead]);

  // Regelmäßige Prüfung (nur sichtbar; im Hintergrund drosselt der Browser ohnehin).
  useEffect(() => {
    if (mode === "off") {
      updateIssue(null);
      setFrozenWarning(false);
      return;
    }

    const onEnded = () => {
      const now = Date.now();
      if (modeRef.current === "recording") {
        trackerRef.current.begin("camera_lost", now);
        refreshSummary();
      }
      if (!document.hidden) void attemptRestart("camera_lost", true);
      else updateIssue({ kind: "camera_lost", since: now });
    };
    const onMute = () => { mutedSinceRef.current = Date.now(); };
    const onUnmute = () => { mutedSinceRef.current = null; };

    const attach = () => {
      const track = optsRef.current.getStream()?.getVideoTracks()[0] ?? null;
      if (track === attachedTrackRef.current) return;
      const old = attachedTrackRef.current;
      old?.removeEventListener("ended", onEnded);
      old?.removeEventListener("mute", onMute);
      old?.removeEventListener("unmute", onUnmute);
      attachedTrackRef.current = track;
      mutedSinceRef.current = track?.muted ? Date.now() : null;
      track?.addEventListener("ended", onEnded);
      track?.addEventListener("mute", onMute);
      track?.addEventListener("unmute", onUnmute);
    };

    const tick = () => {
      attach();
      if (document.hidden || restartingRef.current) return;
      const now = Date.now();

      if (trackIsDead()) {
        if (modeRef.current === "recording") trackerRef.current.begin("camera_lost", issueRef.current?.since ?? now);
        void attemptRestart("camera_lost");
        return;
      }
      if (mutedSinceRef.current !== null && now - mutedSinceRef.current >= MUTED_RESTART_MS) {
        if (modeRef.current === "recording") trackerRef.current.begin("camera_lost", mutedSinceRef.current);
        void attemptRestart("camera_lost");
        return;
      }

      if (modeRef.current !== "recording") {
        if (issueRef.current && issueRef.current.kind !== "restarting") updateIssue(null);
        conditionRef.current = { condition: "ok", since: null };
        return;
      }

      const capture = optsRef.current.getCapture();
      if (!capture) return;
      const health = classifyHealth(capture.getHealth(), now);

      if (health.condition === "covered") {
        trackerRef.current.begin("covered", health.since ?? now);
        updateIssue({ kind: "covered", since: health.since ?? now });
        conditionRef.current = { condition: "covered", since: health.since };
        frozenEpisodeRef.current = null;
        setFrozenWarning(false);
      } else if (health.condition === "frozen") {
        const since = health.since ?? now;
        trackerRef.current.begin("frozen", since);
        updateIssue({ kind: "frozen", since });
        conditionRef.current = { condition: "frozen", since };
        if (frozenEpisodeRef.current !== since) {
          frozenEpisodeRef.current = since;
          void attemptRestart("frozen", true);
        } else {
          void attemptRestart("frozen");
        }
        if (now - since >= HEALTH_LIMITS.frozenWarnMs) {
          setFrozenWarning((prev) => {
            if (!prev) vibrate([400, 150, 400, 150, 400]);
            return true;
          });
        }
      } else if (health.condition === "no_video") {
        trackerRef.current.begin("no_video", health.since ?? now);
        updateIssue({ kind: "no_video", since: health.since ?? now });
        void attemptRestart("no_video");
      } else if (health.condition === "ok") {
        frozenEpisodeRef.current = null;
        setFrozenWarning(false);
        if (issueRef.current && issueRef.current.kind !== "restarting") updateIssue(null);
        conditionRef.current = { condition: "ok", since: null };
        if (trackerRef.current.current && trackerRef.current.current.reason !== "hidden") closeGap(now);
      }
      refreshSummary();
    };

    attach();
    const interval = setInterval(tick, TICK_MS);
    return () => {
      clearInterval(interval);
      const old = attachedTrackRef.current;
      old?.removeEventListener("ended", onEnded);
      old?.removeEventListener("mute", onMute);
      old?.removeEventListener("unmute", onUnmute);
      attachedTrackRef.current = null;
    };
  }, [mode, attemptRestart, closeGap, refreshSummary, trackIsDead, updateIssue]);

  // Bei Aufnahme-Ende offene Lücke schließen, sonst zählt die Pause mit.
  useEffect(() => {
    if (mode !== "recording") {
      trackerRef.current.end(Date.now());
      refreshSummary();
    }
  }, [mode, refreshSummary]);

  // Erholungs-Banner nach 10 Sekunden ausblenden.
  useEffect(() => {
    if (!recovered) return;
    const timer = setTimeout(() => setRecovered(null), 10_000);
    return () => clearTimeout(timer);
  }, [recovered]);

  const manualRestart = useCallback(async () => {
    attemptsRef.current = 0;
    await attemptRestart(issueRef.current?.kind ?? "camera_lost", true);
  }, [attemptRestart]);

  const resetGaps = useCallback(() => {
    trackerRef.current.reset();
    refreshSummary();
  }, [refreshSummary]);

  /** Für den Heartbeat: aktueller Zustand des Handys. */
  const getCondition = useCallback(() => conditionRef.current, []);
  const getGapSummary = useCallback(() => trackerRef.current.summary(Date.now()), []);
  const getGaps = useCallback(() => trackerRef.current.list(), []);

  return {
    issue,
    recovered,
    frozenWarning,
    needsTap,
    gapSummary,
    manualRestart,
    dismissRecovered: () => setRecovered(null),
    resetGaps,
    getCondition,
    getGapSummary,
    getGaps,
  };
}
