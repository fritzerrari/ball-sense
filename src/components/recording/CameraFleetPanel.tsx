import { BatteryLow, BellRing, Camera, Hand, Heart, Loader2, Maximize2, Play, ShieldCheck, Siren, Smartphone, Users } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { CameraFleetState } from "@/hooks/use-camera-fleet";
import { FLEET_STATE_TEXT, fleetTone } from "@/lib/camera-fleet";
import { roleLabel, type CameraRole } from "@/lib/camera-roles";
import { formatGap } from "@/lib/recording-watchdog";

/**
 * Trainer-Übersicht auf dem Aufnahme-Bildschirm: Alarm (über dem Bild), Knopf
 * (in der Leiste unten, verdeckt nichts) und Liste aller Helfer-Handys mit
 * letztem Bild, letztem Kontakt, Lücken, Akku. Freigeben, Starten, Anstupsen,
 * ohne die Aufnahme zu verlassen.
 */

const ROLE_ICON: Record<CameraRole, typeof Camera> = { overview: Maximize2, scenes: Heart, events: Hand };

const TONE_DOT: Record<ReturnType<typeof fleetTone>, string> = {
  good: "bg-win",
  warn: "bg-yellow-card",
  bad: "bg-red-card",
  idle: "bg-muted-foreground/50",
};

function ago(seconds: number | null): string {
  if (seconds === null) return "noch kein Kontakt";
  if (seconds < 10) return "gerade eben";
  if (seconds < 60) return `vor ${seconds} Sek.`;
  return `vor ${Math.floor(seconds / 60)} Min.`;
}

/** Alarm über dem Kamerabild, wenn eine Hauptkamera eines Helfers ausfällt. */
export function FleetAlarmBanner({ state, onOpen }: { state: CameraFleetState; onOpen: () => void }) {
  const { alarm } = state;
  if (alarm.level === "none") return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border-l-4 bg-ink/95 p-3 text-left text-chalk shadow-lg ${alarm.level === "alarm" ? "border-red-card" : "border-yellow-card"}`}
      role={alarm.level === "alarm" ? "alert" : "status"}
    >
      {alarm.level === "alarm"
        ? <Siren className="h-5 w-5 shrink-0 text-red-card" aria-hidden />
        : <BellRing className="h-5 w-5 shrink-0 text-yellow-card" aria-hidden />}
      <span className="min-w-0 flex-1 text-sm">{alarm.message}</span>
      <span className="shrink-0 text-xs font-semibold underline underline-offset-4">Ansehen</span>
    </button>
  );
}

/** Kompakter Knopf für die Leiste unten. */
export function FleetChip({ state, trainerRecording, onOpen }: { state: CameraFleetState; trainerRecording: boolean; onOpen: () => void }) {
  const { fleet, active, waiting, problems, alarm } = state;
  if (fleet.length === 0) return null;
  const tone = problems > 0 || alarm.level === "alarm" ? "bad" : waiting > 0 || alarm.level === "warn" ? "warn" : "good";
  const total = fleet.length + 1;
  const running = active + (trainerRecording ? 1 : 0);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex h-12 shrink-0 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground"
      aria-label={`Kameras: ${running} von ${total} aktiv${waiting ? `, ${waiting} wartet auf Freigabe` : ""}. Übersicht öffnen`}
    >
      <span className={`h-2.5 w-2.5 rounded-full ${TONE_DOT[tone]}`} aria-hidden />
      <Users className="h-4 w-4" aria-hidden />
      <span className="tabular-nums">{running}/{total}</span>
      {waiting > 0 && <span className="rounded-full bg-yellow-card px-1.5 text-xs text-ink">{waiting} wartet</span>}
    </button>
  );
}

interface OwnStatus {
  label: string;
  frames: number;
  gapCount: number;
  gapSeconds: number;
}

/** Liste aller Kameras mit Aktionen. */
export function FleetSheet({
  state,
  open,
  onOpenChange,
  trainerPhase,
  own,
}: {
  state: CameraFleetState;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trainerPhase: string;
  own: OwnStatus;
}) {
  const { fleet, busy, act } = state;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto rounded-t-2xl">
        <SheetHeader className="text-left">
          <SheetTitle className="font-display text-2xl">Kameras im Spiel</SheetTitle>
          <SheetDescription>Live-Stand der Handys. Aktualisiert sich von selbst.</SheetDescription>
        </SheetHeader>

        <ul className="mt-4 space-y-3">
          <li className="rounded-xl border border-border bg-card p-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Smartphone className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{own.label || "Dein Handy"} · Hauptkamera</p>
                <p className="text-xs text-muted-foreground">
                  {trainerPhase === "recording" ? "Filmt" : trainerPhase === "halftime_pause" ? "Halbzeit-Pause" : "Bereit"}
                  {` · ${own.frames} ${own.frames === 1 ? "Bild" : "Bilder"}`}
                  {own.gapCount > 0 ? ` · ${own.gapCount} Lücke${own.gapCount === 1 ? "" : "n"}, ${formatGap(own.gapSeconds)}` : ""}
                </p>
              </div>
            </div>
          </li>

          {fleet.map((cam) => {
            const tone = fleetTone(cam.state);
            const RoleIcon = cam.role ? ROLE_ICON[cam.role] : Camera;
            const canPing = cam.online && cam.state !== "left" && cam.state !== "done";
            return (
              <li key={cam.id} className="rounded-xl border border-border bg-card p-3">
                <div className="flex gap-3">
                  <div className="relative h-[54px] w-24 shrink-0 overflow-hidden rounded-md bg-muted">
                    {cam.thumbnail ? (
                      <img src={`data:image/jpeg;base64,${cam.thumbnail}`} alt={`Letztes Bild von ${cam.label}`} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <RoleIcon className="h-5 w-5" aria-hidden />
                      </span>
                    )}
                    {cam.thumbnail && cam.thumbnailAgeSec !== null && cam.thumbnailAgeSec > 90 && (
                      <span className="absolute inset-x-0 bottom-0 bg-ink/80 px-1 text-center text-xs text-chalk">alt</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[tone]}`} aria-hidden />
                      <p className="truncate text-sm font-semibold">{cam.label}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {roleLabel(cam.role, "Rolle offen")} · {FLEET_STATE_TEXT[cam.state]}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {ago(cam.lastSeenSec)} · {cam.synced} {cam.synced === 1 ? "Bild" : "Bilder"} gesichert
                      {cam.gaps && cam.gaps.count > 0 ? ` · ${cam.gaps.count} Lücke${cam.gaps.count === 1 ? "" : "n"} (${formatGap(cam.gaps.total_sec)})` : ""}
                    </p>
                    {cam.battery !== null && cam.battery <= 20 && (
                      <p className="flex items-center gap-1 text-xs font-medium text-destructive">
                        <BatteryLow className="h-3.5 w-3.5" aria-hidden /> Akku {cam.battery} %
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {cam.state === "waiting_auth" && (
                    <button
                      type="button"
                      onClick={() => void act(cam, "authorize")}
                      disabled={busy !== null}
                      className="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                    >
                      {busy === `${cam.id}:authorize` ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ShieldCheck className="h-4 w-4" aria-hidden />}
                      Freigeben
                    </button>
                  )}
                  {(cam.state === "ready" || cam.state === "halftime") && cam.authorized && (
                    <button
                      type="button"
                      onClick={() => void act(cam, "start")}
                      disabled={busy !== null}
                      className="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                    >
                      {busy === `${cam.id}:start` ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                      {cam.state === "halftime" ? "2. Halbzeit starten" : "Start"}
                    </button>
                  )}
                  {canPing && (
                    <button
                      type="button"
                      onClick={() => void act(cam, "ping")}
                      disabled={busy !== null}
                      className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-semibold disabled:opacity-60"
                    >
                      {busy === `${cam.id}:ping` ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <BellRing className="h-4 w-4" aria-hidden />}
                      Anstupsen
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {fleet.length === 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            Noch keine Helfer dabei. Den 6-stelligen Kamera-Code für Eltern-Handys findest du unter Einstellungen.
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}
