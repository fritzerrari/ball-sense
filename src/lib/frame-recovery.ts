import { supabase } from "@/integrations/supabase/client";
import type { PendingFrameSession } from "@/lib/frame-persistence";
import { uploadErrorMessage } from "@/lib/camera-upload";

interface RecoveryOptions {
  /** Explicit value for tests or a caller that already knows its auth state. */
  isAuthenticated?: boolean;
  /** Current camera session; the session stored with the frames is the fallback. */
  sessionToken?: string;
}

/** Stable across retries, while staying far away from ordinary live chunk numbers. */
export function recoveryChunkIndex(startedAt: number): number {
  const seconds = Number.isFinite(startedAt) ? Math.floor(Math.max(0, startedAt) / 1000) : 0;
  return 900_000 + (seconds % 1_000_000);
}

async function uploadThroughCameraGateway(
  session: PendingFrameSession,
  sessionToken: string,
  chunkIndex: number,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({
        action: "append-frames",
        session_token: sessionToken,
        match_id: session.matchId,
        frames: session.frames,
        timestamps: session.timestamps,
        chunk_index: chunkIndex,
      }),
    });
  } catch (error) {
    throw new Error(`Kameraverbindung nicht erreichbar: ${uploadErrorMessage(error)}`);
  }

  let result: { success?: unknown; chunk_index?: unknown; frames_in_chunk?: unknown; error?: unknown; detail?: unknown };
  try {
    result = await response.json();
  } catch {
    throw new Error(`Kamera-Sicherung ohne gültige Bestätigung (HTTP ${response.status})`);
  }

  if (!response.ok || result.success !== true) {
    throw new Error(uploadErrorMessage(result) || `Kamera-Sicherung fehlgeschlagen (HTTP ${response.status})`);
  }
  if (Number(result.chunk_index) !== chunkIndex || Number(result.frames_in_chunk) !== session.frames.length) {
    throw new Error("Kamera-Sicherung wurde nicht vollständig bestätigt");
  }
}

/**
 * Uploads an orphaned recording without deleting its local copy. Anonymous helpers
 * must use their validated camera session; direct storage access is auth-only.
 */
export async function uploadPendingFrameSession(
  session: PendingFrameSession,
  options: RecoveryOptions = {},
): Promise<void> {
  const authenticated = options.isAuthenticated
    ?? Boolean((await supabase.auth.getSession()).data.session);
  const chunkIndex = recoveryChunkIndex(session.startedAt);

  if (!authenticated) {
    const sessionToken = options.sessionToken ?? session.sessionToken;
    if (!sessionToken) {
      throw new Error("Kamera-Sitzung fehlt oder ist abgelaufen. Bitte zuerst mit dem Aufnahmecode anmelden; die Bilder bleiben auf diesem Gerät erhalten.");
    }
    await uploadThroughCameraGateway(session, sessionToken, chunkIndex);
    return;
  }

  const camIdx = session.cameraIndex ?? 0;
  const filePath = `${session.matchId}_cam${camIdx}_chunk_${chunkIndex}.json`;
  const body = JSON.stringify({
    frames: session.frames,
    timestamps: session.timestamps,
    camera_index: camIdx,
    captured_at: new Date(session.startedAt).toISOString(),
    recovered: true,
    half_number: session.halfNumber,
  });
  const { error } = await supabase.storage
    .from("match-frames")
    .upload(filePath, new Blob([body], { type: "application/json" }), { upsert: true });
  if (error) throw error;

  // Coverage metadata is useful for trainers, but a failure must not undo a
  // confirmed frame upload or turn it into a misleading retry requirement.
  try {
    await supabase.from("tracking_uploads").insert({
      match_id: session.matchId,
      camera_index: camIdx,
      status: "uploaded",
      upload_mode: "recovery",
      chunks_received: 1,
      frames_count: session.frames.length,
      last_chunk_at: new Date().toISOString(),
    });
  } catch {
    // The frames themselves are already safely stored.
  }
}
