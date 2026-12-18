import { supabase } from "@/integrations/supabase/client";

export interface CameraCoverageEntry {
  camera_index: number;
  first_ts: number | null;
  last_ts: number | null;
  frame_count: number;
}

export interface CameraCoverageResult {
  recording_started_at: string | null;
  recording_ended_at: string | null;
  cameras: CameraCoverageEntry[];
}

/**
 * Fetch per-camera coverage spans for a match.
 * Trainer-only: requires an authenticated session whose club owns the match.
 * Returns first/last timestamp + frame count for each `_cam{i}.json` present.
 */
export async function fetchCameraCoverage(matchId: string): Promise<CameraCoverageResult | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  try {
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action: "list-coverage", match_id: matchId }),
      },
    );
    if (!res.ok) return null;
    return normalizeCoverage(await res.json());
  } catch {
    return null;
  }
}

function toFiniteOrNull(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * Prüft die Antwort von camera-ops, bevor sie angezeigt wird.
 * Fehlt etwa die Kameraliste, stürzte vorher der ganze Spielbericht ab.
 */
export function normalizeCoverage(raw: unknown): CameraCoverageResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const cameras = (Array.isArray(r.cameras) ? r.cameras : [])
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({
      camera_index: toFiniteOrNull(c.camera_index) ?? 0,
      first_ts: toFiniteOrNull(c.first_ts),
      last_ts: toFiniteOrNull(c.last_ts),
      frame_count: Math.max(0, toFiniteOrNull(c.frame_count) ?? 0),
    }));
  return {
    recording_started_at: typeof r.recording_started_at === "string" ? r.recording_started_at : null,
    recording_ended_at: typeof r.recording_ended_at === "string" ? r.recording_ended_at : null,
    cameras,
  };
}

const CAMERA_LABELS: Record<number, string> = {
  0: "Trainer",
  1: "Helfer A",
  2: "Helfer B",
  3: "Helfer C",
};

export function cameraLabel(cameraIndex: number): string {
  return CAMERA_LABELS[cameraIndex] ?? `Cam ${cameraIndex}`;
}
