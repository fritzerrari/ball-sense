import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { guard, requireMatchAccessOrHelper } from "../_shared/access.ts";
import { extractUsage, logAiUsage } from "../_shared/ai-usage-logger.ts";
import { normalizeViewCheck, validateImageBase64 } from "./view-check.ts";

/**
 * Hauptkamera-Check vor dem Anpfiff: Ein Standbild geht an die KI, zurück kommt
 * „ganzes Feld / fast alles / nur Teil / kein Feld“ plus ein kurzer Tipp.
 * Zugriff: eingeloggter Trainer des Vereins ODER gültige Helfer-Sitzung des Spiels.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MODEL = "google/gemini-2.5-flash";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Der Logger erwartet nur `from().insert()`; die neueren Client-Typen sind dafür zu streng.
  const logClient = supabase as unknown as Parameters<typeof logAiUsage>[0]["supabase"];

  try {
    const body = await req.json().catch(() => ({}));
    const { match_id, session_token, image_base64 } = body as Record<string, unknown>;

    const denied = await guard(
      () => requireMatchAccessOrHelper(req, supabase, match_id, session_token),
      corsHeaders,
    );
    if (denied) return denied;

    const image = validateImageBase64(image_base64);
    if (!image) return json({ error: "Bild fehlt oder ist zu groß" }, 400);

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) return json({ error: "KI nicht eingerichtet" }, 500);

    const t0 = Date.now();
    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content:
              "Du prüfst das Kamerabild einer Fußball-Aufnahme vor dem Anpfiff. Schätze nüchtern, wie viel vom Spielfeld zu sehen ist. Erfinde nichts: Wenn kein Spielfeld zu sehen ist, sag das.",
          },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:image/jpeg;base64,${image}` } },
              {
                type: "text",
                text:
                  "Wie viel Prozent des gesamten Spielfelds sind sichtbar? Sind beide Tore zu sehen? Gib einen kurzen, konkreten Tipp auf Deutsch (max. 120 Zeichen, Du-Form), wie die Kamera besser steht, z. B. höher, weiter weg, Querformat, Weitwinkel, weniger schräg.",
              },
            ],
          },
        ],
        tools: [{
          type: "function",
          function: {
            name: "submit_view_check",
            description: "Ergebnis des Kamera-Checks",
            parameters: {
              type: "object",
              properties: {
                field_visible: { type: "boolean", description: "Ist überhaupt ein Fußballfeld zu sehen?" },
                field_visible_pct: { type: "number", description: "Sichtbarer Anteil des gesamten Spielfelds in Prozent (0-100)" },
                both_goals_visible: { type: "boolean", description: "Sind beide Tore (oder beide Torräume) im Bild?" },
                verdict: { type: "string", enum: ["full_field", "most_of_field", "partial", "no_field"] },
                advice: { type: "string", description: "Kurzer Tipp auf Deutsch, Du-Form, max. 120 Zeichen" },
              },
              required: ["field_visible", "field_visible_pct", "both_goals_visible", "verdict", "advice"],
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "submit_view_check" } },
      }),
    });

    if (!aiResponse.ok) {
      const status = aiResponse.status === 429 ? "rate_limit" : aiResponse.status === 402 ? "out_of_credits" : "error";
      await logAiUsage({ supabase: logClient, function_name: "camera-view-check", model: MODEL, match_id: match_id as string, duration_ms: Date.now() - t0, status, error_message: `HTTP ${aiResponse.status}` });
      if (aiResponse.status === 429) return json({ error: "Zu viele Prüfungen. Bitte kurz warten." }, 429);
      if (aiResponse.status === 402) return json({ error: "KI-Kontingent aufgebraucht." }, 402);
      return json({ error: "Prüfung gerade nicht möglich" }, 502);
    }

    const aiJson = await aiResponse.json();
    const args = aiJson?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    let parsed: unknown = null;
    try {
      parsed = typeof args === "string" ? JSON.parse(args) : args;
    } catch {
      parsed = null;
    }
    await logAiUsage({ supabase: logClient, function_name: "camera-view-check", model: MODEL, match_id: match_id as string, duration_ms: Date.now() - t0, status: "ok", ...extractUsage(aiJson) });

    if (!parsed) return json({ error: "Prüfung lieferte kein Ergebnis" }, 502);
    return json({ success: true, ...normalizeViewCheck(parsed) });
  } catch (err) {
    console.error("camera-view-check error:", err);
    return json({ error: "Prüfung fehlgeschlagen" }, 500);
  }
});
