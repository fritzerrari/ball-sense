import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { authorizeCamera, sendCameraCommand, useMatchCameras } from "@/hooks/use-match-cameras";
import { deriveFleet, fleetTone, mainCameraAlarm, type FleetCamera } from "@/lib/camera-fleet";

/**
 * Daten und Aktionen der Trainer-Übersicht (ein Abo für Alarm, Knopf und Liste).
 */
export function useCameraFleet(matchId: string | null, trainerPhase: string) {
  const { rows, reload } = useMatchCameras(matchId, !!matchId);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const lastAlarmKey = useRef("");

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  const fleet = useMemo(() => deriveFleet(rows, now), [rows, now]);
  const alarm = useMemo(() => mainCameraAlarm(fleet, trainerPhase, now), [fleet, trainerPhase, now]);
  const active = fleet.filter((cam) => cam.state === "recording" || cam.state === "events").length;
  const waiting = fleet.filter((cam) => cam.state === "waiting_auth").length;
  const problems = fleet.filter((cam) => fleetTone(cam.state) === "bad").length;

  // Neuer Alarm: einmal vibrieren.
  useEffect(() => {
    if (alarm.level === "alarm" && alarm.key !== lastAlarmKey.current) {
      lastAlarmKey.current = alarm.key;
      try { navigator.vibrate?.([400, 150, 400]); } catch { /* nicht überall verfügbar */ }
    }
    if (alarm.level === "none") lastAlarmKey.current = "";
  }, [alarm]);

  const act = useCallback(async (cam: FleetCamera, kind: "authorize" | "start" | "ping") => {
    setBusy(`${cam.id}:${kind}`);
    const result = kind === "authorize" ? await authorizeCamera(cam.id, true) : await sendCameraCommand(cam.id, kind);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error ?? "Hat nicht geklappt");
      return;
    }
    toast.success(
      kind === "authorize" ? `„${cam.label}“ freigegeben`
        : kind === "start" ? `Start an „${cam.label}“ gesendet`
        : `„${cam.label}“ angestupst`,
    );
    void reload();
  }, [reload]);

  return { fleet, alarm, active, waiting, problems, busy, act };
}

export type CameraFleetState = ReturnType<typeof useCameraFleet>;
