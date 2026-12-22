import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { durationFromValidTimestamps } from "../_shared/frame-timing.ts";
import { findInRoster, parseEventInput, type RosterRow, saveMatchEvent } from "../_shared/match-event-rules.ts";
import {
  analysisJobKindForPhase,
  loadLatestLivePartialPreview,
  phaseSnapshotPath,
  updateCanonicalFrameFile,
} from "./frame-storage.ts";
import {
  buildStatusData,
  enqueueCommand,
  helperMatchState,
  helperTimingUpdate,
  isHelperCommand,
  legacyCommand,
  parseCommandQueue,
  serializeCommandQueue,
} from "./session-status.ts";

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

async function validateSession(supabaseAdmin: any, sessionToken: string, matchId: string, touch = true) {
  const tokenHash = await hashToken(sessionToken);
  const { data: session, error } = await supabaseAdmin
    .from("camera_access_sessions")
    .select("id, match_id, club_id, expires_at, transfer_authorized, camera_index")
    .eq("session_token_hash", tokenHash)
    .eq("match_id", matchId)
    .maybeSingle();

  if (error || !session) return null;
  if (new Date(session.expires_at) < new Date()) return null;

  // Der Heartbeat schreibt last_used_at selbst mit dem Status (eine Schreibrunde weniger).
  if (touch) {
    await supabaseAdmin
      .from("camera_access_sessions")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", session.id);
  }

  return session;
}

async function loadRoster(supabaseAdmin: any, matchId: string): Promise<(RosterRow & { starting: boolean })[]> {
  const { data, error } = await supabaseAdmin
    .from("match_lineups")
    .select("id, team, player_id, player_name, shirt_number, starting, players(name, number)")
    .eq("match_id", matchId);
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((l: any) => {
    const p = Array.isArray(l.players) ? l.players[0] : l.players;
    return {
      id: l.id, team: l.team, player_id: l.player_id, starting: !!l.starting,
      player_name: l.player_name ?? p?.name ?? null,
      shirt_number: l.shirt_number ?? p?.number ?? null,
    };
  });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Prüft den eingeloggten Trainer und liefert seinen Verein. */
async function authTrainer(req: Request, supabaseAdmin: any): Promise<{ userId: string; clubId: string | null } | Response> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader) return json({ error: "Authorization required" }, 401);
  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("club_id")
    .eq("user_id", user.id)
    .maybeSingle();
  return { userId: user.id, clubId: profile?.club_id ?? null };
}

/** Hängt einen Befehl an die Warteschlange einer Sitzung (liest den aktuellen Stand frisch). */
async function queueCommandForSession(supabaseAdmin: any, sessionId: string, command: string): Promise<void> {
  if (!isHelperCommand(command)) return;
  const { data: row } = await supabaseAdmin
    .from("camera_access_sessions")
    .select("command")
    .eq("id", sessionId)
    .maybeSingle();
  const queue = enqueueCommand(parseCommandQueue(row?.command ?? null, Date.now()), command, Date.now());
  await supabaseAdmin
    .from("camera_access_sessions")
    .update({ command: serializeCommandQueue(queue) })
    .eq("id", sessionId);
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
      const trainer = await authTrainer(req, supabaseAdmin);
      if (trainer instanceof Response) return trainer;

      const { session_id, command } = payload;
      if (!session_id || !command) return json({ error: "session_id and command required" }, 400);
      if (!isHelperCommand(command)) return json({ error: "Unbekannter Befehl" }, 400);

      const { data: session } = await supabaseAdmin
        .from("camera_access_sessions")
        .select("id, club_id")
        .eq("id", session_id)
        .maybeSingle();

      if (!session || !trainer.clubId || session.club_id !== trainer.clubId) {
        return json({ error: "Access denied" }, 403);
      }

      await queueCommandForSession(supabaseAdmin, session.id, command);
      return json({ success: true });
    }

    // ── ACTION: broadcast-command (Trainer → alle Helfer eines Spiels) ──
    // Halbzeit, 2. Halbzeit und Stopp erreichen so jedes Helfer-Handy, ohne dass
    // der Trainer die Aufnahme verlassen muss.
    if (action === "broadcast-command") {
      const trainer = await authTrainer(req, supabaseAdmin);
      if (trainer instanceof Response) return trainer;
      const { command, phases } = payload;
      if (!match_id) return json({ error: "match_id required" }, 400);
      if (!isHelperCommand(command)) return json({ error: "Unbekannter Befehl" }, 400);

      const { data: match } = await supabaseAdmin
        .from("matches")
        .select("home_club_id")
        .eq("id", match_id)
        .maybeSingle();
      if (!match || !trainer.clubId || match.home_club_id !== trainer.clubId) {
        return json({ error: "Access denied" }, 403);
      }

      const { data: sessions } = await supabaseAdmin
        .from("camera_access_sessions")
        .select("id, status_data")
        .eq("match_id", match_id)
        .gt("expires_at", new Date().toISOString());

      const phaseFilter = Array.isArray(phases) ? phases.filter((p: unknown) => typeof p === "string") : null;
      let sent = 0;
      for (const row of sessions ?? []) {
        const phase = (row.status_data as any)?.phase;
        if (phase === "left") continue;
        if (phaseFilter && phaseFilter.length > 0 && !phaseFilter.includes(phase)) continue;
        await queueCommandForSession(supabaseAdmin, row.id, command);
        sent++;
      }
      return json({ success: true, sent });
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

    const session = await validateSession(supabaseAdmin, session_token, match_id, action !== "heartbeat" && action !== "event-board");
    if (!session) {
      return new Response(JSON.stringify({ error: "Invalid or expired session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── ACTION: update-timing ──
    if (action === "update-timing") {
      const { timing } = payload;
      if (!timing || typeof timing !== "object") return json({ error: "timing object required" }, 400);

      // Helfer füllen nur leere Zeitfelder. Vorher setzte ein Helfer, der in der
      // 20. Minute beitrat, den Anpfiff des ganzen Spiels auf seine Startzeit.
      const { data: current } = await supabaseAdmin
        .from("matches")
        .select("recording_started_at, h1_started_at, h1_ended_at, h2_started_at, h2_ended_at, recording_ended_at, h2_sides_swapped")
        .eq("id", match_id)
        .maybeSingle();
      const safe = helperTimingUpdate(current ?? {}, timing as Record<string, unknown>);

      if (Object.keys(safe).length > 0) {
        await supabaseAdmin.from("matches").update(safe).eq("id", match_id);
      }

      return json({ success: true, applied: Object.keys(safe) });
    }

    // ── ACTION: heartbeat ──
    // Bilder und Ereignisse erst nach Freigabe durch den Trainer annehmen.
    // Vorher war die Freigabe nur ein Knopf in der Helfer-App.
    const NEEDS_AUTHORIZATION = new Set(["upload-frames", "append-frames", "log-event", "delete-event", "event-board", "confirm-event"]);
    if (NEEDS_AUTHORIZATION.has(action) && !session.transfer_authorized) {
      return json({ error: "Der Trainer hat dieses Handy noch nicht freigegeben." }, 403);
    }

    if (action === "heartbeat") {
      const now = new Date();
      const nowIso = now.toISOString();
      const { data: current } = await supabaseAdmin
        .from("camera_access_sessions")
        .select("status_data, command, transfer_authorized")
        .eq("id", session.id)
        .maybeSingle();

      const statusData = buildStatusData((current?.status_data as Record<string, unknown>) ?? {}, payload, nowIso);
      await supabaseAdmin
        .from("camera_access_sessions")
        .update({ last_used_at: nowIso, status_data: statusData })
        .eq("id", session.id);

      // Warteschlange abholen und nur leeren, wenn sie sich seit dem Lesen nicht
      // verändert hat (sonst ginge ein gerade gesendeter Befehl verloren).
      const rawCommand = current?.command ?? null;
      const commands = parseCommandQueue(rawCommand, now.getTime());
      if (rawCommand) {
        await supabaseAdmin
          .from("camera_access_sessions")
          .update({ command: null })
          .eq("id", session.id)
          .eq("command", rawCommand);
      }

      const { data: match } = await supabaseAdmin
        .from("matches")
        .select("processing_progress, h1_started_at, h1_ended_at, h2_started_at, h2_ended_at, recording_ended_at, away_club_name, home_club_id")
        .eq("id", match_id)
        .maybeSingle();
      let homeName: string | null | undefined = undefined;
      if (payload.want_names === true && match?.home_club_id) {
        const { data: club } = await supabaseAdmin.from("clubs").select("name").eq("id", match.home_club_id).maybeSingle();
        homeName = club?.name ?? null;
      }

      return json({
        success: true,
        // Ältere Helfer-Apps verstehen nur ein einzelnes Wort.
        command: legacyCommand(commands),
        commands,
        transfer_authorized: current?.transfer_authorized ?? false,
        camera_index: session.camera_index ?? null,
        match_state: helperMatchState(match, homeName),
        server_time: now.getTime(),
      });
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

      // Solange der Trainer das Spiel nicht beendet hat, löst ein Helfer-Upload
      // keine Abschluss-Analyse aus: Deren Aufräumen löscht alle Bilder und
      // Sitzungen des Spiels (auch die der anderen Kameras).
      const { data: matchRow } = await supabaseAdmin
        .from("matches")
        .select("recording_ended_at")
        .eq("id", match_id)
        .maybeSingle();
      const jobKind = matchRow?.recording_ended_at ? analysisJobKindForPhase(normalizedPhase) : "h1_intermediate";

      const { data: job, error: jobError } = await supabaseAdmin
        .from("analysis_jobs")
        .insert({
          match_id,
          status: "queued",
          progress: 0,
          job_kind: jobKind,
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

    // ── ACTION: log-event (genau einmal; Regeln in _shared/match-event-rules.ts) ──
    if (action === "log-event") {
      const parsed = parseEventInput(payload, Date.now(), () => crypto.randomUUID());
      if ("error" in parsed) return json({ error: parsed.error }, 400);
      const input = parsed.value;

      // Spieler serverseitig aus der Aufstellung auflösen: Das Handy schickt nur Auswahl oder gesprochenen Namen.
      const wantsPlayer = payload.lineup_id || payload.related_lineup_id || payload.shirt_number != null
        || input.player_name || input.related_player_name;
      if (wantsPlayer) {
        const roster = await loadRoster(supabaseAdmin, match_id);
        const player = findInRoster(roster, input.team, {
          lineupId: payload.lineup_id, number: payload.shirt_number, name: input.player_name,
        });
        const related = findInRoster(roster, input.team, {
          lineupId: payload.related_lineup_id, name: input.related_player_name,
        });
        if (player) {
          input.player_id = player.player_id;
          input.player_name = player.player_name ?? input.player_name;
        }
        if (related) {
          input.related_player_id = related.player_id;
          input.related_player_name = related.player_name ?? input.related_player_name;
        }
      }

      try {
        return json({ success: true, ...await saveMatchEvent(supabaseAdmin, match_id, input) });
      } catch (eventError) {
        console.error("Event insert error:", eventError);
        return json({ error: "Ereignis konnte nicht gespeichert werden" }, 500);
      }
    }

    // ── ACTION: event-board (Statistik-Platz: alle Ereignisse, auf Wunsch die eigene Aufstellung) ──
    // Helfer haben kein Login; Realtime liefert ihnen wegen der Leserechte keine Ereignisse.
    if (action === "event-board") {
      const [eventsRes, roster] = await Promise.all([
        supabaseAdmin
          .from("match_events")
          .select("id, event_type, team, minute, player_id, player_name, related_player_id, related_player_name, auto_detected, verified, created_at")
          .eq("match_id", match_id)
          .order("created_at", { ascending: false })
          .limit(200),
        payload.want_roster === true ? loadRoster(supabaseAdmin, match_id) : Promise.resolve(null),
      ]);
      if (eventsRes.error) {
        console.error("Event board error:", eventsRes.error);
        return json({ error: "Ereignisse konnten nicht geladen werden" }, 500);
      }
      return json({
        success: true,
        events: eventsRes.data ?? [],
        ...(roster ? { roster: roster.filter((r) => r.team === "home") } : {}),
      });
    }

    // ── ACTION: confirm-event (zweites Augenpaar bestätigt eine Meldung) ──
    if (action === "confirm-event") {
      if (!payload.event_id) return json({ error: "event_id required" }, 400);
      const { error: confirmError } = await supabaseAdmin
        .from("match_events")
        .update({ verified: true })
        .eq("id", payload.event_id)
        .eq("match_id", match_id);
      if (confirmError) {
        console.error("Event confirm error:", confirmError);
        return json({ error: "Bestätigen fehlgeschlagen" }, 500);
      }
      return json({ success: true });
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
