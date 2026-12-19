import { useEffect, useRef } from "react";

interface RecordingGuardProps {
  isRecording: boolean;
  frameCount: number;
  /** Querformat erzwingen (beim Filmen ja, beim reinen Ereignis-Tippen nein). */
  lockOrientation?: boolean;
}

/**
 * Invisible component that provides recording stability:
 * - Orientation lock (landscape) during recording
 * - Wake lock to prevent screen sleep
 * - Rückfrage beim Schließen der Seite
 */
export default function RecordingGuard({ isRecording, lockOrientation: shouldLockOrientation = true }: RecordingGuardProps) {
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  // Orientation lock
  useEffect(() => {
    if (!isRecording || !shouldLockOrientation) return;
    const lockOrientation = async () => {
      try {
        await (screen.orientation as any)?.lock?.("landscape");
      } catch {
        // Not supported on all browsers — that's OK
      }
    };
    lockOrientation();
    return () => {
      try { (screen.orientation as any)?.unlock?.(); } catch {}
    };
  }, [isRecording, shouldLockOrientation]);

  // Wake lock: browsers release it when the app goes to background. Re-acquire
  // it on return, and invalidate late responses when recording has stopped.
  useEffect(() => {
    if (!isRecording) return;
    let active = true;
    let generation = 0;

    const requestWakeLock = async () => {
      if (!active || document.hidden || wakeLockRef.current || !("wakeLock" in navigator)) return;
      const requestGeneration = ++generation;
      try {
        const sentinel: WakeLockSentinel = await (navigator as any).wakeLock.request("screen");
        if (!active || document.hidden || requestGeneration !== generation) {
          await sentinel.release();
          return;
        }
        wakeLockRef.current = sentinel;
        sentinel.addEventListener("release", () => {
          if (wakeLockRef.current === sentinel) wakeLockRef.current = null;
          if (active && !document.hidden) void requestWakeLock();
        }, { once: true });
      } catch {
        // Unsupported or temporarily denied — recording remains usable.
      }
    };
    const handleWakeLockVisibility = () => {
      if (!document.hidden) void requestWakeLock();
    };

    document.addEventListener("visibilitychange", handleWakeLockVisibility);
    void requestWakeLock();
    return () => {
      active = false;
      generation += 1;
      document.removeEventListener("visibilitychange", handleWakeLockVisibility);
      const sentinel = wakeLockRef.current;
      wakeLockRef.current = null;
      void sentinel?.release();
    };
  }, [isRecording]);

  // Kein Hinweis beim Verlassen der App: Ein Toast im Hintergrund sieht niemand.
  // Nach der Rückkehr meldet der Aufnahme-Wächter, wie lange die Aufnahme fehlte,
  // und startet die Kamera bei Bedarf neu (use-recording-watchdog).

  // Warn on page unload during recording
  useEffect(() => {
    if (!isRecording) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Aufnahme läuft — wirklich verlassen?";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isRecording]);

  return null; // Invisible — only side effects
}

/** Minimum frames required before stop is allowed */
export const MIN_FRAMES_FOR_ANALYSIS = 1;

/** Recommended frames for good analysis (~full half) */
export const RECOMMENDED_FRAMES = 30;

/** Check if we have enough frames — always allowed after 1 frame */
export function canStopRecording(frameCount: number): boolean {
  return frameCount >= MIN_FRAMES_FOR_ANALYSIS;
}
