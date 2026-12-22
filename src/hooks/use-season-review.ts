import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { withSubMinutes, type SubEvent } from "@/lib/substitutions";
import {
  buildSeasonReview,
  inSeason,
  seasonsOf,
  type ReviewEvent,
  type ReviewLineup,
  type ReviewMatch,
  type ReviewPlayer,
  type ReviewStat,
  type Season,
} from "@/lib/season-review";

const GOAL_EVENT_TYPES = ["goal", "own_goal", "conceded_goal", "assist"] as const;

/**
 * Saison-Rückblick des Vereins: alle abgeschlossenen Spiele für die Saisonauswahl,
 * dazu für die gewählte Saison Tor-Ereignisse, Aufstellungen, Kader und Foto-Schätzwerte.
 */
export function useSeasonReview(clubId: string | null, seasonKey: string | null) {
  const matchesQuery = useQuery({
    queryKey: ["season-review-matches", clubId],
    enabled: !!clubId,
    staleTime: 60_000,
    queryFn: async () =>
      fetchAllRows<ReviewMatch>((from, to) =>
        supabase
          .from("matches")
          .select("id, date, away_club_name, home_score, away_score, match_type")
          .eq("home_club_id", clubId!)
          .eq("status", "done")
          .order("date", { ascending: false })
          .order("id")
          .range(from, to),
      ),
  });

  const games = useMemo(() => (matchesQuery.data ?? []).filter((m) => m.match_type !== "training"), [matchesQuery.data]);
  const seasons = useMemo(() => seasonsOf(games.map((m) => m.date)), [games]);
  const season: Season | null = seasons.find((s) => s.key === seasonKey) ?? seasons[0] ?? null;
  const seasonGames = useMemo(() => (season ? games.filter((m) => inSeason(m.date, season)) : []), [games, season]);
  const ids = useMemo(() => seasonGames.map((m) => m.id), [seasonGames]);

  const detailsQuery = useQuery({
    queryKey: ["season-review-details", clubId, season?.key, ids],
    enabled: !!clubId && ids.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const [events, lineups, stats, subs, playersRes] = await Promise.all([
        fetchAllRows<ReviewEvent>((from, to) =>
          supabase
            .from("match_events")
            .select("id, match_id, minute, team, event_type, player_id, player_name, related_player_id, related_player_name")
            .in("match_id", ids)
            .in("event_type", [...GOAL_EVENT_TYPES])
            .order("id")
            .range(from, to),
        ),
        fetchAllRows<ReviewLineup & { player_name: string | null }>((from, to) =>
          supabase
            .from("match_lineups")
            .select("id, match_id, player_id, player_name, starting, subbed_in_min")
            .in("match_id", ids)
            .order("id")
            .range(from, to),
        ),
        fetchAllRows<ReviewStat>((from, to) =>
          supabase
            .from("player_match_stats")
            .select("id, match_id, player_id, distance_km, top_speed_kmh")
            .in("match_id", ids)
            .eq("team", "home")
            .order("id")
            .range(from, to),
        ),
        fetchAllRows<SubEvent & { match_id: string }>((from, to) =>
          supabase
            .from("match_events")
            .select("id, match_id, event_type, team, minute, created_at, player_id, player_name, related_player_id, related_player_name")
            .in("match_id", ids)
            .eq("event_type", "substitution")
            .eq("team", "home")
            .order("id")
            .range(from, to),
        ),
        supabase.from("players").select("id, name, tracking_consent_status").eq("club_id", clubId!),
      ]);
      if (playersRes.error) throw playersRes.error;
      const players = (playersRes.data ?? []) as ReviewPlayer[];
      const nameOf = new Map(players.map((p) => [p.id, p.name]));
      // Einwechslungen stehen als Ereignis; ohne sie fehlten Einwechselspieler bei den Einsätzen.
      const withSubs = ids.flatMap((matchId) =>
        withSubMinutes(
          lineups
            .filter((l) => l.match_id === matchId)
            .map((l) => ({ ...l, player_name: l.player_name ?? nameOf.get(l.player_id ?? "") ?? null })),
          subs.filter((s) => s.match_id === matchId),
        ),
      );
      return { events, lineups: withSubs, stats, players };
    },
  });

  const review = useMemo(() => {
    if (!season) return null;
    return buildSeasonReview({
      matches: seasonGames,
      events: detailsQuery.data?.events ?? [],
      lineups: detailsQuery.data?.lineups ?? [],
      players: detailsQuery.data?.players ?? [],
      stats: detailsQuery.data?.stats ?? [],
    });
  }, [season, seasonGames, detailsQuery.data]);

  return {
    seasons,
    season,
    review,
    isLoading: matchesQuery.isLoading || (ids.length > 0 && detailsQuery.isLoading),
    isError: matchesQuery.isError || detailsQuery.isError,
    refetch: () => {
      void matchesQuery.refetch();
      void detailsQuery.refetch();
    },
  };
}
