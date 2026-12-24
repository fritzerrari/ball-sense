import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { normalizeDeviceId, pickHelperSlot } from "./slots.ts";
import { ATTEMPT_WINDOW_MS, MAX_FAILED_ATTEMPTS, attemptDecision, blockedMessage, clientAddress } from "./attempts.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function generateSessionToken(): string {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const body = await req.json();
    const { action, code, session_token, match_id, device_id } = body;

    if (action === "lookup") {
      // Validate code format
      if (!code || !/^\d{6}$/.test(code)) {
        return new Response(
          JSON.stringify({ error: "Ungültiger Code. Bitte 6 Ziffern eingeben." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Versuchsbegrenzung: gesperrte Anschlüsse dürfen gar nicht erst raten.
      const ipHash = await sha256Hex(`camera-code:${clientAddress(req.headers)}`);
      const { data: failures, error: failuresError } = await supabase
        .from("camera_code_attempts")
        .select("created_at")
        .eq("ip_hash", ipHash)
        .gt("created_at", new Date(Date.now() - ATTEMPT_WINDOW_MS).toISOString())
        .order("created_at", { ascending: false })
        .limit(MAX_FAILED_ATTEMPTS);
      if (failuresError) {
        console.error("Attempt lookup error:", failuresError);
        return new Response(
          JSON.stringify({ error: "Code kann gerade nicht geprüft werden. Bitte gleich noch einmal versuchen." }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const limit = attemptDecision((failures ?? []).map((f) => f.created_at), Date.now());
      if (limit.blocked) {
        return new Response(
          JSON.stringify({ error: blockedMessage(limit.retryAfterSec) }),
          {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(limit.retryAfterSec) },
          }
        );
      }

      const codeHash = await sha256Hex(code);

      // Find active code
      const { data: accessCode, error: codeError } = await supabase
        .from("camera_access_codes")
        .select("id, club_id, label")
        .eq("code_hash", codeHash)
        .eq("active", true)
        .maybeSingle();

      if (codeError) {
        console.error("Code lookup error:", codeError);
        return new Response(
          JSON.stringify({ error: "Code kann gerade nicht geprüft werden. Bitte gleich noch einmal versuchen." }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!accessCode) {
        const { error: attemptError } = await supabase.from("camera_code_attempts").insert({ ip_hash: ipHash });
        if (attemptError) console.error("Attempt insert error:", attemptError);
        // Alte Einträge räumt der nächste Fehlversuch mit auf; es braucht keinen eigenen Zeitplan.
        await supabase
          .from("camera_code_attempts")
          .delete()
          .lt("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
        return new Response(
          JSON.stringify({ error: "Code ungültig oder abgelaufen. Frag deinen Trainer nach einem neuen Code." }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Find the latest match for this club that is in setup or recording status
      const { data: latestMatch } = await supabase
        .from("matches")
        .select("id")
        .eq("home_club_id", accessCode.club_id)
        .in("status", ["setup", "recording", "processing"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!latestMatch) {
        return new Response(
          JSON.stringify({ error: "Kein aktives Spiel gefunden. Der Trainer muss zuerst ein Spiel anlegen." }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Aktive Sitzungen dieses Spiels: Handy wiedererkennen oder freien Platz (1–3) vergeben.
      const deviceId = normalizeDeviceId(device_id);
      const { data: activeSessions } = await supabase
        .from("camera_access_sessions")
        .select("id, code_id, camera_index, status_data, created_at")
        .eq("match_id", latestMatch.id)
        .gt("expires_at", new Date().toISOString());
      const decision = pickHelperSlot(activeSessions ?? [], accessCode.id, deviceId);

      if (decision.kind === "full") {
        return new Response(
          JSON.stringify({ error: "Es filmen schon drei Helfer-Handys mit. Sobald jemand „Ich muss los“ tippt, ist wieder Platz." }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const sessionToken = generateSessionToken();
      const sessionHash = await sha256Hex(sessionToken);
      const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(); // 12h

      let cameraIndex: number;

      if (decision.kind === "reuse") {
        // Dasselbe Handy (oder ältere App mit demselben Code): Sitzung behalten, neuer Token.
        cameraIndex = decision.session.camera_index ?? 1;
        const { error: updateError } = await supabase
          .from("camera_access_sessions")
          .update({
            session_token_hash: sessionHash,
            expires_at: expiresAt,
            last_used_at: new Date().toISOString(),
          })
          .eq("id", decision.session.id);

        if (updateError) {
          console.error("Session update error:", updateError);
          return new Response(
            JSON.stringify({ error: "Session konnte nicht aktualisiert werden." }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      } else {
        cameraIndex = decision.cameraIndex;
        const { error: sessionError } = await supabase
          .from("camera_access_sessions")
          .insert({
            club_id: accessCode.club_id,
            code_id: accessCode.id,
            match_id: latestMatch.id,
            camera_index: cameraIndex,
            session_token_hash: sessionHash,
            expires_at: expiresAt,
            ...(deviceId ? { status_data: { device_id: deviceId, phase: "setup" } } : {}),
          });

        if (sessionError) {
          console.error("Session creation error:", sessionError);
          return new Response(
            JSON.stringify({ error: "Session konnte nicht erstellt werden." }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      // Update last_used_at on the access code
      await supabase
        .from("camera_access_codes")
        .update({ last_used_at: new Date().toISOString() })
        .eq("id", accessCode.id);

      return new Response(
        JSON.stringify({
          matchId: latestMatch.id,
          cameraIndex,
          sessionToken,
          clubId: accessCode.club_id,
          label: accessCode.label,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "validate") {
      // Validate an existing session token
      if (!session_token || !match_id) {
        return new Response(
          JSON.stringify({ error: "Missing session_token or match_id" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const tokenHash = await sha256Hex(session_token);
      const { data: session } = await supabase
        .from("camera_access_sessions")
        .select("id, camera_index, expires_at")
        .eq("session_token_hash", tokenHash)
        .eq("match_id", match_id)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();

      if (!session) {
        return new Response(
          JSON.stringify({ valid: false, error: "Session abgelaufen oder ungültig." }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Update last_used_at
      await supabase
        .from("camera_access_sessions")
        .update({ last_used_at: new Date().toISOString() })
        .eq("id", session.id);

      return new Response(
        JSON.stringify({ valid: true, cameraIndex: session.camera_index }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "release") {
      // Release a camera session (expire it immediately)
      if (!session_token) {
        return new Response(
          JSON.stringify({ error: "Missing session_token" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const tokenHash = await sha256Hex(session_token);
      await supabase
        .from("camera_access_sessions")
        .update({ expires_at: new Date().toISOString() })
        .eq("session_token_hash", tokenHash);

      return new Response(
        JSON.stringify({ released: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Unbekannte Aktion" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("camera-access error:", err);
    return new Response(
      JSON.stringify({ error: "Interner Fehler" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
