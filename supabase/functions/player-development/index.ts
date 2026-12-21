import { guard, requireMatchAccess } from "../_shared/access.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildRoster, cleanCards, rosterForAi } from "./cards.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const { match_id } = await req.json();
    if (!match_id) {
      return new Response(JSON.stringify({ error: "match_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Zugriff nur für den eigenen Verein (Service-Role umgeht RLS).
    const denied = await guard(() => requireMatchAccess(req, supabase, match_id), corsHeaders);
    if (denied) return denied;

    const [statsRes, eventsRes, lineupRes] = await Promise.all([
      supabase
        .from("player_match_stats")
        .select("player_id, minutes_played, passes_completed, passes_total, duels_won, duels_total, goals, assists, players(name, position, number, tracking_consent_status)")
        .eq("match_id", match_id)
        .eq("team", "home")
        .eq("period", "full"),
      supabase.from("match_events").select("minute, event_type, player_id, player_name").eq("match_id", match_id).eq("team", "home"),
      supabase
        .from("match_lineups")
        .select("player_id, player_name, excluded_from_tracking, players(name, position, number, tracking_consent_status)")
        .eq("match_id", match_id)
        .eq("team", "home"),
    ]);

    // Nur Spieler mit Einwilligung und Daten aus diesem Spiel; die KI bekommt Kürzel statt Namen und keine Laufwerte.
    const { roster, withoutConsent } = buildRoster(statsRes.data ?? [], lineupRes.data ?? [], eventsRes.data ?? []);

    if (!roster.length) {
      return new Response(JSON.stringify({ players: [], without_consent: withoutConsent, reason: withoutConsent > 0 ? "no_consent" : "no_data" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemPrompt = `Du bist Co-Trainer im Amateur- und Jugendfußball. Erstelle für jeden Spieler eine kurze Entwicklungskarte: bis zu 2 Stärken, bis zu 2 Entwicklungsfelder und 1 konkrete Übung.
Regeln:
- Nutze nur die gelieferten Daten. Erfinde nichts.
- Belegminuten (evidence_minute) nur aus den Ereignissen genau dieses Spielers. Ohne passendes Ereignis keine Minute angeben.
- Pässe und Zweikämpfe sind aus Spielfotos geschätzt, formuliere dazu vorsichtig.
- Reichen die Daten für eine Aussage nicht, lass sie weg.
- Keine Noten, keine Vergleiche zwischen Spielern, keine Laufwerte.
- Ton: ermutigend und konkret, passend für Kinder und Jugendliche. Deutsch.`;

    const userPrompt = `SPIELER DIESES SPIELS (Kürzel statt Namen):
${JSON.stringify(rosterForAi(roster), null, 2)}

Liefere für jeden Spieler mit genug Daten eine Karte und verwende sein Kürzel als player_key.`;

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_player_development",
              parameters: {
                type: "object",
                properties: {
                  players: {
                    type: "array",
                    minItems: 1,
                    maxItems: 8,
                    items: {
                      type: "object",
                      properties: {
                        player_key: { type: "string", enum: roster.map((r) => r.key) },
                        strengths: {
                          type: "array",
                          minItems: 1,
                          maxItems: 2,
                          items: {
                            type: "object",
                            properties: {
                              text: { type: "string" },
                              evidence_minute: { type: "integer" },
                            },
                            required: ["text"],
                          },
                        },
                        development_areas: {
                          type: "array",
                          minItems: 1,
                          maxItems: 2,
                          items: {
                            type: "object",
                            properties: {
                              text: { type: "string" },
                              situation: { type: "string" },
                            },
                            required: ["text"],
                          },
                        },
                        recommended_drill: { type: "string" },
                      },
                      required: ["player_key", "strengths", "development_areas", "recommended_drill"],
                    },
                  },
                },
                required: ["players"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_player_development" } },
      }),
    });

    if (!aiResp.ok) {
      if (aiResp.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit, bitte gleich nochmal." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResp.status === 402) {
        return new Response(JSON.stringify({ error: "AI-Guthaben aufgebraucht." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error("AI gateway failed");
    }

    const aiData = await aiResp.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("Kein Tool-Call");
    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify({ players: cleanCards(result, roster), without_consent: withoutConsent }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("player-development error", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
