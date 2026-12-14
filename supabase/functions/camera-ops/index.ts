import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { durationFromValidTimestamps } from "../_shared/frame-timing.ts";
import {
  analysisJobKindForPhase,
  loadLatestLivePartialPreview,
  phaseSnapshotPath,
  updateCanonicalFrameFile,
} from "./frame-storage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function hashToken(token: string): Promise<string> {
  const enc = new TextEncoder().encode(token);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function getAdminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

async function validateSession(supabaseAdmin: any, sessionToken: string, matchId: string) {
  const tokenHash = await hashToken(sessionToken);
  const { data: session, error } = await supabaseAdmin
    .from("camera_access_sessions")
    .select("id, match_id, club_id, expires_at, transfer_authorized, camera_index")
    .eq("session_token_hash", tokenHash)
    .eq("match_id", matchId)
    .maybeSingle();

  if (error || !session) return null;
  if (new Date(session.expires_at) < new Date()) return null;

  await supabaseAdmin
    .from("camera_access_sessions")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", session.id);

  return session;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action, session_token, match_id, ...payload } = body;

    const supabaseAdmin = getAdminClient();

    // ── ACTION: send-command (trainer → helper, requires auth) ──
    if (action === "send-command") {
      const authHeader = req.headers.get("authorization");
      if (!authHeader) {
        return new Response(JSON.stringify({ error: "Authorization required" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const userClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user } } = await userClient.auth.getUser();
      if (!user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { session_id, command } = payload;
      if (!session_id || !command) {
        return new Response(JSON.stringify({ error: "session_id and command required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("club_id")
        .eq("user_id", user.id)
        .maybeSingle();

      const { data: session } = await supabaseAdmin
        .from("camera_access_sessions")
        .select("id, club_id")
        .eq("id", session_id)
        .maybeSingle();

      if (!session || !profile || session.club_id !== profile.club_id) {
        return new Response(JSON.stringify({ error: "Access denied" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin
        .from("camera_access_sessions")
        .update({ command })
        .eq("id", session_id);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ── ACTION: authorize-transfer ──
    if (action === "authorize-transfer") {
      const authHeader = req.headers.get("authorization");
      if (!authHeader) {
        return new Response(JSON.stringify({ error: "Authorization required" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const userClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user } } = await userClient.auth.getUser();
      if (!user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { session_id, authorized } = payload;
      if (!session_id) {
        return new Response(JSON.stringify({ error: "session_id required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("club_id")
        .eq("user_id", user.id)
        .maybeSingle();

      const { data: session } = await supabaseAdmin
        .from("camera_access_sessions")
        .select("id, club_id")
        .eq("id", session_id)
        .maybeSingle();

      if (!session || !profile || session.club_id !== profile.club_id) {
        return new Response(JSON.stringify({ error: "Access denied" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await supabaseAdmin
        .from("camera_access_sessions")
        .update({
          transfer_authorized: authorized !== false,
          transfer_authorized_at: authorized !== false ? new Date().toISOString() : null,
        })
        .eq("id", session_id);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ── ACTION: list-coverage (trainer-only, returns per-camera time spans) ──
    if (action === "list-coverage") {
      const authHeader = req.headers.get("authorization");
      if (!authHeader) {
        return new Response(JSON.stringify({ error: "Authorization required" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const userClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user } } = await userClient.auth.getUser();
      if (!user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!match_id) {
        return new Response(JSON.stringify({ error: "match_id required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify trainer's club owns this match
      const { data: profile } = await supabaseAdmin
        .from("profiles").select("club_id").eq("user_id", user.id).maybeSingle();
      const { data: match } = await supabaseAdmin
        .from("matches")
        .select("home_club_id, recording_started_at, recording_ended_at")
        .eq("id", match_id)
        .maybeSingle();
      if (!profile || !match || match.home_club_id !== profile.club_id) {
        return new Response(JSON.stringify({ error: "Access denied" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Scan _cam{0..3}.json and extract first/last/count of timestamps.
      const cameras: { camera_index: number; first_ts: number | null; last_ts: number | null; frame_count: number }[] = [];
      for (let cam = 0; cam < 4; cam++) {
        const { data: camFile } = await supabaseAdmin.storage
          .from("match-frames")
          .download(`${match_id}_cam${cam}.json`);
        if (!camFile) continue;
        try {
          const parsed = JSON.parse(await camFile.text());
          const ts: number[] = Array.isArray(parsed?.timestamps) ? parsed.timestamps : [];
          const frames: unknown[] = Array.isArray(parsed?.frames) ? parsed.frames : [];
          if (ts.length > 0) {
            // Loop-based min/max — Math.min(...ts) overflows the call stack for large arrays.
            let minTs = ts[0];
            let maxTs = ts[0];
            for (let i = 1; i < ts.length; i++) {
              const v = ts[i];
              if (typeof v !== "number") continue;
              if (v < minTs) minTs = v;
              if (v > maxTs) maxTs = v;
            }
            cameras.push({
              camera_index: cam,
              first_ts: minTs,
              last_ts: maxTs,
              frame_count: frames.length,
            });
          } else if (frames.length > 0) {
            cameras.push({
              camera_index: cam,
              first_ts: null,
              last_ts: null,
              frame_count: frames.length,
            });
          }
        } catch {
          // ignore broken file
        }
      }

      return new Response(
        JSON.stringify({
          recording_started_at: match.recording_started_at,
          recording_ended_at: match.recording_ended_at,
          cameras,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // All other actions require session_token + match_id
    if (!session_token || !match_id) {
      return new Response(JSON.stringify({ error: "session_token and match_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const session = await validateSession(supabaseAdmin, session_token, match_id);
    if (!session) {
      return new Response(JSON.stringify({ error: "Invalid or expired session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── ACTION: update-timing ──
    if (action === "update-timing") {
      const { timing } = payload;
      if (!timing || typeof timing !== "object") {
        return new Response(JSON.stringify({ error: "timing object required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Only allow known timing fields (timestamps + the side-swap boolean for halftime)
      const allowed = ["h1_started_at", "h1_ended_at", "h2_started_at", "h2_ended_at", "recording_started_at", "recording_ended_at"];
      const safe: Record<string, unknown> = {};
      for (const key of allowed) {
        if (timing[key]) safe[key] = timing[key];
      }
      // Boolean: h2_sides_swapped — accept explicit booleans only
      if (typeof timing.h2_sides_swapped === "boolean") {
        safe.h2_sides_swapped = timing.h2_sides_swapped;
      }

      if (Object.keys(safe).length > 0) {
        await supabaseAdmin.from("matches").update(safe).eq("id", match_id);
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ── ACTION: heartbeat ──
    if (action === "heartbeat") {
      const { phase, frame_count, thumbnail, device_label } = payload;
      const statusUpdate: any = {
        phase: phase ?? "unknown",
        frame_count: frame_count ?? 0,
        updated_at: new Date().toISOString(),
      };
      if (thumbnail) statusUpdate.thumbnail = thumbnail;
      if (typeof device_label === "string" && device_label.trim().length > 0) {
        statusUpdate.device_label = device_label.trim().slice(0, 60);
      }

      const { data: currentSession } = await supabaseAdmin
        .from("camera_access_sessions")
        .select("status_data")
        .eq("id", session.id)
        .maybeSingle();
      
      const existingStatusData = (currentSession?.status_data as any) ?? {};
      statusUpdate.synced_frames = existingStatusData.synced_frames ?? 0;
      // Preserve device_label across heartbeats that don't send one
      if (!statusUpdate.device_label && existingStatusData.device_label) {
        statusUpdate.device_label = existingStatusData.device_label;
      }

      await supabaseAdmin
        .from("camera_access_sessions")
        .update({
          last_used_at: new Date().toISOString(),
          status_data: statusUpdate,
        })
        .eq("id", session.id);

      const { data: current } = await supabaseAdmin
        .from("camera_access_sessions")
        .select("command, transfer_authorized")
        .eq("id", session.id)
        .maybeSingle();

      const pendingCommand = current?.command ?? null;
      const transferAuthorized = current?.transfer_authorized ?? false;

      if (pendingCommand) {
        await supabaseAdmin
          .from("camera_access_sessions")
          .update({ command: null })
          .eq("id", session.id);
      }

      return new Response(
        JSON.stringify({ success: true, command: pendingCommand, transfer_authorized: transferAuthorized }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ── ACTION: upload-frames ──
    if (action === "upload-frames") {
      const { frames, timestamps, duration_sec, phase } = payload;

      if (!frames || !Array.isArray(frames) || frames.length === 0) {
        return new Response(JSON.stringify({ error: "No frames provided" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const normalizedPhase = typeof phase === "string" ? phase : "full";
      if (!["h1", "h2", "full"].includes(normalizedPhase)) {
        return new Response(JSON.stringify({ error: "Ungültige Aufnahmephase" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const normalizedDuration = Number(duration_sec ?? 0);
      if (!Number.isFinite(normalizedDuration) || normalizedDuration < 0) {
        return new Response(JSON.stringify({ error: "Ungültige Aufnahmedauer" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const tsArr = timestamps === undefined ? undefined : timestamps;
      if (tsArr !== undefined && (!Array.isArray(tsArr) || tsArr.length !== frames.length
        || tsArr.some((timestamp) => !Number.isFinite(timestamp) || timestamp < 0))) {
        return new Response(JSON.stringify({ error: "Ungültige Frame-Zeitstempel" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const camIdx = session.camera_index ?? 0;
      const snapshotPath = phaseSnapshotPath(match_id, camIdx, normalizedPhase);
      // Full darf den kanonischen Pfad niemals vor dem Lesen als Snapshot beschreiben.
      if (snapshotPath) {
        const framesJson = JSON.stringify({
          frames,
          timestamps: tsArr,
          duration_sec: normalizedDuration,
          phase: normalizedPhase,
          camera_index: camIdx,
          captured_at: new Date(tsArr?.[0] ?? Date.now()).toISOString(),
        });
        console.log(`Uploading ${frames.length} frames to phase snapshot ${snapshotPath}`);
        const { error: uploadError } = await supabaseAdmin.storage
          .from("match-frames")
          .upload(snapshotPath, new Blob([framesJson], { type: "application/json" }), { upsert: true });
        if (uploadError) {
          return new Response(JSON.stringify({ error: "Frame upload failed", detail: uploadError.message }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      await updateCanonicalFrameFile(
        supabaseAdmin,
        match_id,
        frames,
        tsArr,
        session.camera_index,
        normalizedDuration,
      );

      const { data: job, error: jobError } = await supabaseAdmin
        .from("analysis_jobs")
        .insert({
          match_id,
          status: "queued",
          progress: 0,
          job_kind: analysisJobKindForPhase(normalizedPhase),
        })
        .select()
        .single();

      if (jobError) {
        return new Response(JSON.stringify({ error: "Job creation failed", detail: jobError.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error: matchStatusError } = await supabaseAdmin
        .from("matches")
        .update({ status: "processing" })
        .eq("id", match_id);
      if (matchStatusError) throw new Error(`Match-Status konnte nicht gespeichert werden: ${matchStatusError.message}`);

      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      fetch(`${supabaseUrl}/functions/v1/analyze-match`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({
          match_id,
          job_id: job.id,
          duration_sec: normalizedDuration,
          phase: normalizedPhase,
        }),
      }).catch((err) => console.error("analyze-match invoke error:", err));

      return new Response(
        JSON.stringify({ success: true, job_id: job.id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ── ACTION: log-event (with 8s server-side dedup across all devices) ──
    if (action === "log-event") {
      const { event_type, minute, team } = payload;

      if (!event_type || minute == null) {
        return new Response(JSON.stringify({ error: "event_type and minute required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const teamSafe = team ?? "home";
      const DEDUP_WINDOW_SEC = 8;
      const sinceIso = new Date(Date.now() - DEDUP_WINDOW_SEC * 1000).toISOString();

      // Look for an existing event of same (match, type, team) within the dedup window.
      const { data: existing } = await supabaseAdmin
        .from("match_events")
        .select("id")
        .eq("match_id", match_id)
        .eq("event_type", event_type)
        .eq("team", teamSafe)
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existing?.id) {
        return new Response(
          JSON.stringify({ success: true, id: existing.id, deduplicated: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const { data: inserted, error: eventError } = await supabaseAdmin
        .from("match_events")
        .insert({
          match_id,
          event_type,
          minute,
          team: teamSafe,
        })
        .select("id")
        .single();

      if (eventError) {
        console.error("Event insert error:", eventError);
        return new Response(JSON.stringify({ error: "Event logging failed" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({ success: true, id: inserted?.id, deduplicated: false }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ── ACTION: delete-event (helper-driven undo via session token) ──
    if (action === "delete-event") {
      const { event_id } = payload;
      if (!event_id) {
        return new Response(JSON.stringify({ error: "event_id required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error: delError } = await supabaseAdmin
        .from("match_events")
        .delete()
        .eq("id", event_id)
        .eq("match_id", match_id);

      if (delError) {
        console.error("Event delete error:", delError);
        return new Response(JSON.stringify({ error: "Event delete failed" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ── ACTION: append-frames ──
    if (action === "append-frames") {
      const { frames, timestamps, chunk_index } = payload;

      if (!frames || !Array.isArray(frames) || frames.length === 0) {
        return new Response(JSON.stringify({ error: "No frames provided" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const normalizedChunk = Number(chunk_index ?? 0);
      if (!Number.isInteger(normalizedChunk) || normalizedChunk < 0) {
        return new Response(JSON.stringify({ error: "Ungültiger Chunk-Index" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const tsArr = timestamps === undefined ? undefined : timestamps;
      if (tsArr !== undefined && (!Array.isArray(tsArr) || tsArr.length !== frames.length
        || tsArr.some((timestamp) => !Number.isFinite(timestamp) || timestamp < 0))) {
        return new Response(JSON.stringify({ error: "Ungültige Frame-Zeitstempel" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const camIdx = session.camera_index ?? 0;
      const filePath = `${match_id}_cam${camIdx}_chunk_${normalizedChunk}.json`;
      const framesJson = JSON.stringify({
        frames,
        timestamps: tsArr,
        chunk_index: normalizedChunk,
        camera_index: camIdx,
        captured_at: new Date(tsArr?.[0] ?? Date.now()).toISOString(),
      });

      console.log(`Appending ${frames.length} frames as chunk ${normalizedChunk} cam${camIdx}`);
      const { error: uploadError } = await supabaseAdmin.storage
        .from("match-frames")
        .upload(filePath, new Blob([framesJson], { type: "application/json" }), { upsert: true });
      if (uploadError) {
        return new Response(JSON.stringify({ error: "Chunk upload failed", detail: uploadError.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const chunkDuration = durationFromValidTimestamps(tsArr ?? [], frames.length);
      await updateCanonicalFrameFile(
        supabaseAdmin,
        match_id,
        frames,
        tsArr,
        session.camera_index,
        chunkDuration,
      );

      const { data: currentSession, error: sessionReadError } = await supabaseAdmin
        .from("camera_access_sessions")
        .select("status_data")
        .eq("id", session.id)
        .maybeSingle();
      if (sessionReadError) throw new Error(`Kamera-Status konnte nicht gelesen werden: ${sessionReadError.message}`);

      const currentStatusData = (currentSession?.status_data as any) ?? {};
      const previousSynced = currentStatusData.synced_frames ?? 0;
      const newSyncedTotal = previousSynced + frames.length;
      const { error: sessionWriteError } = await supabaseAdmin
        .from("camera_access_sessions")
        .update({
          status_data: { ...currentStatusData, synced_frames: newSyncedTotal },
        })
        .eq("id", session.id);
      if (sessionWriteError) throw new Error(`Kamera-Status konnte nicht gespeichert werden: ${sessionWriteError.message}`);

      if (newSyncedTotal >= 5 && normalizedChunk % 3 === 2) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        // Nur die Live-Vorschau ist auf sechs neue Chunks begrenzt. Der kanonische
        // Abschluss-Upload oben enthält weiterhin alle Frames seit Anpfiff.
        const preview = await loadLatestLivePartialPreview(
          supabaseAdmin,
          match_id,
          camIdx,
          normalizedChunk,
          6,
          3,
        );

        if (preview && preview.frames.length >= 5) {
          console.log(
            `Triggering live partial with ${preview.frames.length} frames from chunks ${preview.chunkIndices[0]}..${preview.chunkIndices.at(-1)}, ${preview.durationSec}s`,
          );
          const { data: job, error: liveJobError } = await supabaseAdmin
            .from("analysis_jobs")
            .insert({ match_id, status: "queued", progress: 0, job_kind: "live_partial" })
            .select()
            .single();
          if (liveJobError) throw new Error(`Live-Analysejob konnte nicht erstellt werden: ${liveJobError.message}`);

          fetch(`${supabaseUrl}/functions/v1/analyze-match`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceKey}`,
            },
            body: JSON.stringify({
              match_id,
              job_id: job.id,
              frames: preview.frames,
              duration_sec: preview.durationSec,
              phase: "live_partial",
            }),
          }).catch((err) => console.error("live partial analyze error:", err));
        }
      }

      return new Response(
        JSON.stringify({ success: true, chunk_index: normalizedChunk, frames_in_chunk: frames.length, synced_total: newSyncedTotal }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("camera-ops error:", err);
    return new Response(JSON.stringify({ error: "Internal server error", detail: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
