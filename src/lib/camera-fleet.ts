/**
 * Trainer-Übersicht über alle Helfer-Handys (reine Logik, testbar).
 * Grundlage sind die Zeilen aus `camera_access_sessions` mit `status_data`
 * aus dem Heartbeat.
 */
import { isCameraRole, roleLabel, type CameraRole } from "./camera-roles";

export interface CameraSessionRow {
  id: string;
  camera_index: number | null;
  created_at: string;
  last_used_at: string | null;
  transfer_authorized: boolean;
  status_data: Record<string, unknown> | null;
}

export type FleetState =
  | "recording" | "covered" | "frozen" | "no_video" | "offline" | "waiting_auth" | "ready"
  | "halftime" | "stopped" | "left" | "done" | "events" | "setup";

export interface FleetGaps {
  count: number;
  total_sec: number;
  last?: { reason: string; started_at: number; seconds: number };
}

export interface FleetCamera {
  id: string;
  cameraIndex: number;
  role: CameraRole | null;
  label: string;
  state: FleetState;
  online: boolean;
  lastSeenSec: number | null;
  frames: number;
  synced: number;
  thumbnail: string | null;
  thumbnailAgeSec: number | null;
  gaps: FleetGaps | null;
  battery: number | null;
  authorized: boolean;
  joinedAt: string;
  leftAt: string | null;
  phase: string;
}

/** Ohne Lebenszeichen länger als das gilt ein Handy als weg (Heartbeat alle 15 s). */
export const OFFLINE_AFTER_SEC = 45;

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function secondsSince(iso: unknown, now: number): number | null {
  if (typeof iso !== "string") return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? Math.max(0, Math.round((now - ms) / 1000)) : null;
}

export function deriveFleet(rows: CameraSessionRow[], now: number): FleetCamera[] {
  return rows
    .map((row) => {
      const s = row.status_data ?? {};
      const phase = typeof s.phase === "string" ? s.phase : "setup";
      const role = isCameraRole(s.role) ? s.role : null;
      const lastSeenSec = secondsSince(row.last_used_at, now);
      const online = lastSeenSec !== null && lastSeenSec <= OFFLINE_AFTER_SEC;
      const health = s.health && typeof s.health === "object" ? s.health as { condition?: string } : null;
      const leftAt = typeof s.left_at === "string" ? s.left_at : null;

      let state: FleetState;
      if (phase === "left") state = "left";
      else if (phase === "done") state = "done";
      else if (!online && lastSeenSec !== null) state = "offline";
      else if (phase === "events_only") state = "events";
      else if (phase === "recording") {
        state = health?.condition === "covered" ? "covered"
          : health?.condition === "frozen" ? "frozen"
          : health?.condition === "no_video" || health?.condition === "recovering" ? "no_video"
          : "recording";
      } else if (phase === "halftime_pause") state = "halftime";
      else if (phase === "stopped" || phase === "analyzing") state = "stopped";
      else if (phase === "ready") state = row.transfer_authorized ? "ready" : "waiting_auth";
      else state = row.transfer_authorized ? "setup" : "waiting_auth";

      const gapsRaw = s.gaps && typeof s.gaps === "object" ? s.gaps as FleetGaps : null;
      const gaps = gapsRaw && num(gapsRaw.count) !== null && num(gapsRaw.total_sec) !== null ? gapsRaw : null;
      const label = typeof s.device_label === "string" && s.device_label.trim()
        ? s.device_label.trim()
        : `${roleLabel(role)} ${row.camera_index ?? ""}`.trim();

      return {
        id: row.id,
        cameraIndex: row.camera_index ?? 0,
        role,
        label,
        state,
        online,
        lastSeenSec,
        frames: num(s.frame_count) ?? 0,
        synced: num(s.synced_frames) ?? 0,
        thumbnail: typeof s.thumbnail === "string" ? s.thumbnail : null,
        thumbnailAgeSec: secondsSince(s.thumbnail_at ?? s.updated_at, now),
        gaps,
        battery: num(s.battery),
        authorized: row.transfer_authorized,
        joinedAt: row.created_at,
        leftAt,
        phase,
      } satisfies FleetCamera;
    })
    .sort((a, b) => a.cameraIndex - b.cameraIndex);
}

export interface FleetAlarm {
  level: "none" | "warn" | "alarm";
  cameraId: string | null;
  message: string;
  /** Kennung, damit ein Alarm nur einmal vibriert. */
  key: string;
}

const NO_ALARM: FleetAlarm = { level: "none", cameraId: null, message: "", key: "" };

function since(seconds: number | null): string {
  if (seconds === null) return "";
  if (seconds < 60) return `seit ${seconds} Sek.`;
  return `seit ${Math.floor(seconds / 60)} Min.`;
}

/**
 * Alarm für Hauptkameras auf Helfer-Handys, solange der Trainer filmt.
 * Schwere Fälle (Ausfall, eingefroren, verdeckt) vor leichten (noch nicht gestartet).
 */
export function mainCameraAlarm(fleet: FleetCamera[], trainerPhase: string, now: number): FleetAlarm {
  if (trainerPhase !== "recording") return NO_ALARM;
  const mains = fleet.filter((cam) => cam.role === "overview");
  for (const cam of mains) {
    if (cam.state === "offline") {
      return { level: "alarm", cameraId: cam.id, key: `${cam.id}:offline`, message: `Hauptkamera „${cam.label}“ meldet sich nicht mehr (${since(cam.lastSeenSec)}).` };
    }
    if (cam.state === "frozen" || cam.state === "no_video") {
      return { level: "alarm", cameraId: cam.id, key: `${cam.id}:${cam.state}`, message: `Hauptkamera „${cam.label}“ liefert kein brauchbares Bild.` };
    }
    if (cam.state === "covered") {
      return { level: "alarm", cameraId: cam.id, key: `${cam.id}:covered`, message: `Hauptkamera „${cam.label}“ ist verdeckt oder zeigt nicht aufs Feld.` };
    }
  }
  for (const cam of mains) {
    if (cam.state === "left") {
      return { level: "warn", cameraId: cam.id, key: `${cam.id}:left`, message: `Hauptkamera „${cam.label}“ wurde beendet („Ich muss los“).` };
    }
    if (cam.state === "ready" || cam.state === "waiting_auth" || cam.state === "setup") {
      return { level: "warn", cameraId: cam.id, key: `${cam.id}:idle`, message: `Hauptkamera „${cam.label}“ filmt noch nicht.` };
    }
    if (cam.state === "halftime") {
      return { level: "warn", cameraId: cam.id, key: `${cam.id}:halftime`, message: `Hauptkamera „${cam.label}“ hat die 2. Halbzeit noch nicht gestartet.` };
    }
  }
  void now;
  return NO_ALARM;
}

export const FLEET_STATE_TEXT: Record<FleetState, string> = {
  recording: "Filmt",
  covered: "Pausiert, Kamera verdeckt",
  frozen: "Bild eingefroren",
  no_video: "Kamera startet neu",
  offline: "Keine Verbindung",
  waiting_auth: "Wartet auf Freigabe",
  ready: "Bereit, filmt noch nicht",
  halftime: "Halbzeit-Pause",
  stopped: "Gestoppt",
  left: "Gegangen",
  done: "Fertig",
  events: "Tippt Ereignisse",
  setup: "Richtet sich ein",
};

export function fleetTone(state: FleetState): "good" | "warn" | "bad" | "idle" {
  switch (state) {
    case "recording":
    case "events":
      return "good";
    case "covered":
    case "halftime":
    case "ready":
    case "waiting_auth":
    case "setup":
      return "warn";
    case "frozen":
    case "no_video":
    case "offline":
      return "bad";
    default:
      return "idle";
  }
}
