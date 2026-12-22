import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePlayerAllStats } from "@/hooks/use-match-stats";
import { buildPlayerSeason, escapeLike, type SeasonEvent, type SeasonLineup, type SeasonStat } from "@/lib/player-season";

const MATCH_COLUMNS = "id, date, kickoff, status, away_club_name, home_score, away_score, match_type";

/**
 * Saison eines Spielers: Aufstellungen + Ereignisse (per Spieler-ID oder, bei nachträglich
 * eingetragenen Ereignissen, per exaktem Namen im eigenen Team) + vorhandene Statistiken.
 */
export function usePlayerSeason(player: { id: string; name: string } | null | undefined) {
  const playerId = player?.id;
  const playerName = player?.name?.trim() ?? "";
  const { data: stats, isLoading: statsLoading } = usePlayerAllStats(playerId);

  const entries = useQuery({
    queryKey: ["player_season", playerId, playerName],
    enabled: !!playerId,
    queryFn: async () => {
      const id = playerId as string;
      const [lineupsRes, eventsRes, namedRes, subbedInRes] = await Promise.all([
        supabase
          .from("match_lineups")
          .select(`match_id, starting, subbed_in_min, subbed_out_min, matches(${MATCH_COLUMNS})`)
          .eq("player_id", id),
        supabase
          .from("match_events")
          .select(`id, match_id, event_type, minute, player_id, related_player_id, matches(${MATCH_COLUMNS})`)
          .or(`player_id.eq.${id},related_player_id.eq.${id}`),
        playerName
          ? supabase
              .from("match_events")
              .select(`id, match_id, event_type, minute, player_id, related_player_id, matches(${MATCH_COLUMNS})`)
              .is("player_id", null)
              .eq("team", "home")
              .ilike("player_name", escapeLike(playerName))
          : Promise.resolve({ data: [], error: null }),
        playerName
          ? supabase
              .from("match_events")
              .select(`id, match_id, event_type, minute, player_id, related_player_id, matches(${MATCH_COLUMNS})`)
              .is("related_player_id", null)
              .eq("team", "home")
              .eq("event_type", "substitution")
              .ilike("related_player_name", escapeLike(playerName))
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (lineupsRes.error) throw lineupsRes.error;
      if (eventsRes.error) throw eventsRes.error;
      // Namens-Treffer sind Ereignisse dieses Spielers, nur ohne Verknüpfung.
      const named = ((namedRes.data ?? []) as SeasonEvent[]).map((e) => ({ ...e, player_id: id }));
      const subbedIn = ((subbedInRes.data ?? []) as SeasonEvent[]).map((e) => ({ ...e, related_player_id: id }));
      return {
        lineups: (lineupsRes.data ?? []) as unknown as SeasonLineup[],
        events: [...((eventsRes.data ?? []) as unknown as SeasonEvent[]), ...named, ...subbedIn],
      };
    },
  });

  const season = useMemo(() => {
    if (!playerId) return null;
    return buildPlayerSeason({
      playerId,
      lineups: entries.data?.lineups ?? [],
      events: entries.data?.events ?? [],
      stats: (stats ?? []) as unknown as SeasonStat[],
    });
  }, [playerId, entries.data, stats]);

  return { season, isLoading: statsLoading || entries.isLoading, isError: entries.isError };
}
