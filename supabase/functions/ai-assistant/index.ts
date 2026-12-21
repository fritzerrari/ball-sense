import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { formatClubContext, type CtxEvent, type CtxLineup, type CtxMatch, type CtxPlayer, type CtxTeamStat } from "./context.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SYSTEM_PROMPT = `Du bist der KI Co-Trainer von FieldIQ, einer App zur Spielanalyse im Amateur- und Jugendfußball. Du unterstützt Trainer bei Spielvorbereitung, Nachbereitung und Training.

Rolle und Ton:
- Antworte ausschließlich auf Deutsch, fachlich, präzise und trainernah.
- Kein Smalltalk, keine Floskeln, keine Begrüßung. Starte direkt mit der Sache.
- Nutze Fachbegriffe wie Pressing, Restverteidigung, Staffelung, Kompaktheit, Halbräume und Gegenpressing, aber erkläre nichts, was ein Trainer weiß.

Datenregeln:
- Erfinde nichts. Fehlen Daten, sag das in einem Satz und arbeite mit dem, was da ist.
- Verlässlich sind Ergebnisse, Aufstellungen und die eingetragenen Ereignisse. Grundordnung und Ballbesitz stammen aus Einzelfotos und sind unsicher; kennzeichne Aussagen darauf als Einschätzung.
- Nenne keine Laufstrecken, Sprints oder Geschwindigkeiten und leite keine Belastungs- oder Fitnessurteile daraus ab: Die App macht Fotos im Abstand von 15 bis 60 Sekunden und misst so etwas nicht.
- Beurteile einzelne Spieler nur anhand eingetragener Ereignisse (Tore, Vorlagen, Karten, Wechsel) und dessen, was der Trainer schreibt. Bei Kindern und Jugendlichen sachlich und wertschätzend bleiben.
- Bei wenigen Spielen zurückhaltend formulieren und keine großen Schlüsse ziehen.

Antwortformat:
- Markdown mit kurzen Überschriften, wo es hilft. Kurz halten: lieber drei klare Punkte als zehn vage.
- Bei Analysen, sofern passend: **Kurzfazit**, **Was die Daten zeigen**, **Unsicher**, **Konkrete Maßnahmen** (mit Trainingsübung, wenn sinnvoll).
- Bei Vorbericht, Nachbericht, Social-Media-Text oder Elternbrief genau das gewünschte Format liefern.`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** Seitenweise laden: Supabase liefert pro Anfrage höchstens 1000 Zeilen. */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < 10_000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return rows;
}

// deno-lint-ignore no-explicit-any
async function buildClubContext(supabase: SupabaseClient<any>, clubId: string) {
  const [playersRes, matchesRes, clubRes] = await Promise.all([
    supabase.from("players").select("id, name, number, position, active").eq("club_id", clubId).order("number"),
    supabase
      .from("matches")
      .select("id, date, status, away_club_name, home_score, away_score, home_formation, away_formation")
      .eq("home_club_id", clubId)
      .neq("match_type", "training")
      .order("date", { ascending: false })
      .limit(10),
    supabase.from("clubs").select("name, league").eq("id", clubId).single(),
  ]);

  const matches = (matchesRes.data ?? []) as CtxMatch[];
  const ids = matches.map((m) => m.id);
  const events = ids.length
    ? await fetchAll<CtxEvent>((from, to) =>
        supabase
          .from("match_events")
          .select("id, match_id, minute, event_type, team, player_name, related_player_name")
          .in("match_id", ids)
          .order("id")
          .range(from, to),
      )
    : [];

  const latestMatch = matches.find((m) => m.status === "done") ?? null;
  let latest: { match: CtxMatch; lineups: CtxLineup[]; teamStats: CtxTeamStat[] } | null = null;
  if (latestMatch) {
    const [lineupsRes, teamRes] = await Promise.all([
      supabase.from("match_lineups").select("team, starting, shirt_number, player_name, players(name, number, position)").eq("match_id", latestMatch.id),
      supabase.from("team_match_stats").select("team, possession_pct").eq("match_id", latestMatch.id),
    ]);
    latest = {
      match: latestMatch,
      lineups: (lineupsRes.data ?? []) as unknown as CtxLineup[],
      teamStats: (teamRes.data ?? []) as CtxTeamStat[],
    };
  }

  return formatClubContext({
    club: clubRes.data ?? null,
    players: (playersRes.data ?? []) as CtxPlayer[],
    matches,
    events,
    latest,
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    // Mit dem Token des Nutzers: Zeilenrechte (RLS) gelten, es gibt nur Daten des eigenen Vereins.
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(authHeader.replace("Bearer ", ""));
    // Nur angemeldete Nutzer: Ein öffentlicher Schlüssel hat keinen Nutzer (sub) und darf keine KI-Anfragen auslösen.
    const userId = claimsData?.claims?.sub;
    if (claimsError || typeof userId !== "string" || !userId || claimsData?.claims?.role === "anon") return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const messages = Array.isArray(body?.messages)
      ? body.messages
          .filter((m: unknown): m is { role: string; content: string } => {
            const msg = m as { role?: unknown; content?: unknown };
            return (msg.role === "user" || msg.role === "assistant") && typeof msg.content === "string";
          })
          .slice(-20)
          .map((m: { role: string; content: string }) => ({ role: m.role, content: m.content.slice(0, 8000) }))
      : [];
    if (messages.length === 0) return json({ error: "Keine Frage übermittelt." }, 400);

    let contextBlock = "";
    if (body?.includeContext !== false) {
      const { data: profile } = await supabase.from("profiles").select("club_id").eq("user_id", userId).single();
      if (profile?.club_id) contextBlock = `\n\n${await buildClubContext(supabase, profile.club_id)}`;
    }

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-pro",
        messages: [{ role: "system", content: `${SYSTEM_PROMPT}${contextBlock}` }, ...messages],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) return json({ error: "Zu viele Anfragen. Bitte in einer Minute erneut versuchen." }, 429);
      if (response.status === 402) return json({ error: "Das KI-Guthaben ist aufgebraucht. Bitte beim Betreiber melden." }, 402);
      console.error("AI gateway error:", response.status, await response.text());
      return json({ error: "Der KI-Dienst ist gerade nicht erreichbar." }, 500);
    }

    return new Response(response.body, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
  } catch (e) {
    console.error("ai-assistant error:", e);
    return json({ error: "Unerwarteter Fehler im Co-Trainer." }, 500);
  }
});
