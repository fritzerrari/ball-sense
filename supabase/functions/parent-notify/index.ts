// Sends parent push notifications via Web Push (VAPID/aes128gcm) when a match is finalized.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendWebPush } from "../_shared/web-push.ts";
import { isUuid } from "../_shared/access.ts";
import { isInternalCall } from "./internal-auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Nur der Datenbank-Auslöser darf diese Funktion aufrufen: Er schickt einen
    // Prüfschlüssel mit, der ausschließlich serverseitig lesbar ist.
    const { data: secretRow, error: secretError } = await supabase
      .from("internal_secrets")
      .select("value")
      .eq("name", "parent_notify")
      .maybeSingle();
    if (secretError) throw secretError;
    if (!isInternalCall(req.headers.get("x-internal-secret"), secretRow?.value)) {
      return new Response(JSON.stringify({ error: "Anmeldung erforderlich" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { match_id } = await req.json().catch(() => ({}));
    if (!isUuid(match_id)) return new Response(JSON.stringify({ error: "match_id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    // Vorher wurden die nicht existierenden Spalten "opponent" und "match_date" abgefragt;
    // dadurch lieferte die Abfrage nie ein Spiel und es ging nie eine Benachrichtigung raus.
    const { data: rawMatch, error: matchError } = await supabase
      .from("matches")
      .select("id, away_club_name, home_score, away_score, date, home_club_id, status")
      .eq("id", match_id)
      .maybeSingle();
    if (matchError) throw matchError;
    if (!rawMatch) return new Response(JSON.stringify({ error: "match not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (!["done", "completed"].includes(rawMatch.status)) {
      return new Response(JSON.stringify({ sent: 0, reason: "not_finished" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const match = { ...rawMatch, opponent: rawMatch.away_club_name ?? "Gegner" };

    const { data: lineup } = await supabase
      .from("match_lineups")
      .select("player_id")
      .eq("match_id", match_id);
    const playerIds = (lineup ?? []).map(l => l.player_id).filter(Boolean);
    if (playerIds.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: "no_lineup" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: events } = await supabase
      .from("match_events")
      .select("player_id, event_type")
      .eq("match_id", match_id)
      .in("player_id", playerIds);
    const goalsByPlayer = new Map<string, number>();
    (events ?? []).forEach(e => {
      if (e.event_type === "goal" && e.player_id) {
        goalsByPlayer.set(e.player_id, (goalsByPlayer.get(e.player_id) ?? 0) + 1);
      }
    });

    const { data: subs } = await supabase
      .from("parent_subscriptions")
      .select("*")
      .in("player_id", playerIds)
      .eq("active", true);
    if (!subs || subs.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: "no_subs" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: players } = await supabase
      .from("players")
      .select("id, name")
      .in("id", playerIds);
    const playerName = new Map((players ?? []).map(p => [p.id, p.name]));

    const score = `${match.home_score ?? 0}:${match.away_score ?? 0}`;
    let sent = 0, failed = 0;
    const logs: any[] = [];
    const expiredIds: string[] = [];

    for (const sub of subs) {
      // Skip if this sub already got a notification for this match
      const { count: dup } = await supabase
        .from("parent_notifications")
        .select("id", { count: "exact", head: true })
        .eq("subscription_id", sub.id)
        .eq("match_id", match_id)
        .eq("delivery_status", "sent");
      if ((dup ?? 0) > 0) continue;

      const name = playerName.get(sub.player_id) ?? "Spieler";
      const goals = goalsByPlayer.get(sub.player_id) ?? 0;
      const title = goals > 0 ? `⚽ ${name} – ${goals} Tor${goals > 1 ? "e" : ""}!` : `⚽ ${name} – Spielende`;
      const body = goals > 0
        ? `Endstand vs ${match.opponent}: ${score}. ${goals} Tor${goals > 1 ? "e" : ""} erzielt!`
        : `Endstand vs ${match.opponent}: ${score}. Bericht in der App.`;

      let status: "sent" | "failed" | "expired" | "pending" = "pending";
      let error: string | null = null;

      if (sub.push_endpoint && sub.push_p256dh && sub.push_auth) {
        try {
          const res = await sendWebPush(
            { endpoint: sub.push_endpoint, p256dh: sub.push_p256dh, auth: sub.push_auth },
            { title, body, url: `/matches/${match_id}`, tag: `match-${match_id}-${sub.player_id}` },
          );
          if (res.ok) { status = "sent"; sent++; }
          else if (res.expired) { status = "expired"; expiredIds.push(sub.id); }
          else { status = "failed"; error = `${res.status}: ${res.error?.slice(0, 200) ?? ""}`; failed++; }
        } catch (e: any) {
          status = "failed"; error = e?.message?.slice(0, 200) ?? "push_error"; failed++;
        }
      }

      logs.push({
        subscription_id: sub.id, player_id: sub.player_id, match_id,
        title, body, delivery_status: status, error,
      });
    }

    if (logs.length > 0) {
      // Idempotent: ignore duplicates from unique index (subscription_id, match_id, title)
      await supabase.from("parent_notifications").upsert(logs, {
        onConflict: "subscription_id,match_id,title",
        ignoreDuplicates: true,
      });
    }
    if (expiredIds.length > 0) {
      await supabase.from("parent_subscriptions").update({ active: false }).in("id", expiredIds);
    }

    return new Response(JSON.stringify({ sent, failed, expired: expiredIds.length, total_subs: subs.length }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e: any) {
    console.error("parent-notify error", e);
    return new Response(JSON.stringify({ error: e?.message ?? "error" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
