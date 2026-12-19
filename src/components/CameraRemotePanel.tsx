import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { BellRing, Camera, CloudUpload, Loader2, Pause, Play, ShieldCheck, ShieldOff, Square, UserCheck, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import WalkieTalkie from "@/components/WalkieTalkie";
import { authorizeCamera, sendCameraCommand, useMatchCameras } from "@/hooks/use-match-cameras";
import { deriveFleet, FLEET_STATE_TEXT, type FleetCamera } from "@/lib/camera-fleet";
import { roleLabel } from "@/lib/camera-roles";
import { formatGap } from "@/lib/recording-watchdog";

/**
 * Kamera-Fernsteuerung im Spielbericht: Helfer-Handys freigeben, starten,
 * Halbzeit, Stopp, Anstupsen. Gleiche Datenbasis wie die Übersicht auf dem
 * Aufnahme-Bildschirm des Trainers (Rolle, Zustand, Lücken, Akku).
 */

function formatJoinTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "—";
  }
}

type Command = "start" | "halftime" | "stop" | "ping";

const COMMAND_TOAST: Record<Command, string> = {
  start: "Start gesendet",
  halftime: "Halbzeit gesendet",
  stop: "Stopp gesendet",
  ping: "Angestupst",
};

export default function CameraRemotePanel({ matchId }: { matchId: string }) {
  const { rows, loaded, reload } = useMatchCameras(matchId);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [trainerDeviceLabel, setTrainerDeviceLabel] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void supabase
      .from("matches")
      .select("processing_progress")
      .eq("id", matchId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const pp = (data?.processing_progress ?? {}) as Record<string, unknown>;
        if (typeof pp.trainer_device_label === "string" && pp.trainer_device_label.trim()) {
          setTrainerDeviceLabel(pp.trainer_device_label.trim());
        }
      });
    return () => { cancelled = true; };
  }, [matchId]);

  const fleet = useMemo(() => deriveFleet(rows, now), [rows, now]);

  const send = async (cam: FleetCamera, command: Command) => {
    setBusy(`${cam.id}:${command}`);
    const result = await sendCameraCommand(cam.id, command);
    setBusy(null);
    if (!result.ok) toast.error(result.error ?? "Befehl fehlgeschlagen");
    else toast.success(COMMAND_TOAST[command]);
  };

  const toggleAuth = async (cam: FleetCamera, authorized: boolean) => {
    setBusy(`${cam.id}:auth`);
    const result = await authorizeCamera(cam.id, authorized);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error ?? "Freigabe fehlgeschlagen");
      return;
    }
    toast.success(authorized ? "Datenübertragung freigegeben" : "Datenübertragung gesperrt");
    void reload();
  };

  if (!loaded || fleet.length === 0) return null;

  return (
    <>
      <WalkieTalkie matchId={matchId} userId="trainer" userName="Trainer" />
      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-primary" aria-hidden />
            <h3 className="text-sm font-semibold">Kameras im Spiel</h3>
            <Badge variant="outline" className="text-xs">{fleet.length + 1} gesamt</Badge>
          </div>

          <div className="space-y-1 rounded-lg border border-primary/40 bg-primary/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-primary" aria-hidden />
                <span className="text-sm font-semibold">Trainer-Handy · Hauptkamera</span>
              </div>
              {trainerDeviceLabel && <span className="max-w-[180px] truncate text-xs text-muted-foreground">{trainerDeviceLabel}</span>}
            </div>
            <p className="text-xs text-muted-foreground">Halbzeit und Stopp auf dem Trainer-Handy gelten automatisch für alle Helfer.</p>
          </div>

          {fleet.map((cam) => {
            const isRecording = cam.state === "recording" || cam.state === "covered" || cam.state === "frozen" || cam.state === "no_video";
            const canStart = (cam.state === "ready" || cam.state === "halftime") && cam.authorized;
            const thumbnailFresh = cam.thumbnail && cam.online;
            return (
              <div key={cam.id} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {cam.online
                      ? <Wifi className="h-4 w-4 text-primary" aria-label="online" />
                      : <WifiOff className="h-4 w-4 text-muted-foreground" aria-label="offline" />}
                    <span className="truncate text-sm font-medium">{cam.label}</span>
                    <Badge variant={isRecording ? "default" : "secondary"} className="text-xs">{FLEET_STATE_TEXT[cam.state]}</Badge>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                    <span>{roleLabel(cam.role, "Rolle offen")}</span>
                    <span>Beigetreten {formatJoinTime(cam.joinedAt)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-2">
                  <div className="flex items-center gap-2">
                    {cam.authorized ? <ShieldCheck className="h-4 w-4 text-primary" aria-hidden /> : <ShieldOff className="h-4 w-4 text-muted-foreground" aria-hidden />}
                    <span className="text-xs font-medium">{cam.authorized ? "Datenübertragung aktiv" : "Datenübertragung gesperrt"}</span>
                  </div>
                  <Switch
                    checked={cam.authorized}
                    disabled={busy === `${cam.id}:auth`}
                    onCheckedChange={(checked) => void toggleAuth(cam, checked)}
                    aria-label={`Datenübertragung für ${cam.label}`}
                  />
                </div>

                {thumbnailFresh && (
                  <div className="overflow-hidden rounded border border-border">
                    <img src={`data:image/jpeg;base64,${cam.thumbnail}`} alt={`Letztes Bild von ${cam.label}`} className="h-auto w-full" />
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><CloudUpload className="h-3.5 w-3.5" aria-hidden /> {cam.synced} von {cam.frames} Bildern gesichert</span>
                    {cam.gaps && cam.gaps.count > 0 && <span>{cam.gaps.count} Lücke{cam.gaps.count === 1 ? "" : "n"} · {formatGap(cam.gaps.total_sec)}</span>}
                  </div>
                  {isRecording && cam.frames > 0 && (
                    <Progress value={(cam.synced / Math.max(cam.frames, 1)) * 100} className="h-1.5" />
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {canStart && (
                    <Button size="sm" className="h-11 gap-1.5 text-xs md:h-9" disabled={busy !== null} onClick={() => void send(cam, "start")}>
                      {busy === `${cam.id}:start` ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
                      {cam.state === "halftime" ? "2. HZ starten" : "Start"}
                    </Button>
                  )}
                  {isRecording && cam.authorized && (
                    <>
                      <Button size="sm" variant="secondary" className="h-11 gap-1.5 text-xs md:h-9" disabled={busy !== null} onClick={() => void send(cam, "halftime")}>
                        {busy === `${cam.id}:halftime` ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Pause className="h-3.5 w-3.5" aria-hidden />}
                        Halbzeit
                      </Button>
                      <Button size="sm" variant="destructive" className="h-11 gap-1.5 text-xs md:h-9" disabled={busy !== null} onClick={() => void send(cam, "stop")}>
                        {busy === `${cam.id}:stop` ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Square className="h-3.5 w-3.5" aria-hidden />}
                        Stopp
                      </Button>
                    </>
                  )}
                  {cam.online && cam.state !== "left" && cam.state !== "done" && (
                    <Button size="sm" variant="outline" className="h-11 gap-1.5 text-xs md:h-9" disabled={busy !== null} onClick={() => void send(cam, "ping")}>
                      {busy === `${cam.id}:ping` ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <BellRing className="h-3.5 w-3.5" aria-hidden />}
                      Anstupsen
                    </Button>
                  )}
                  {!cam.authorized && (cam.state === "waiting_auth" || cam.state === "setup") && (
                    <p className="text-xs italic text-muted-foreground">Erst Datenübertragung freigeben</p>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </>
  );
}
