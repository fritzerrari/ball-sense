import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { analyzeMatch, type EngineEvent, type HistoryMatch, type MatchNumbers } from "@/lib/engine/match-engine";

export interface ClubHistoryMatch extends HistoryMatch {
  events: EngineEvent[];
}

const EVENT_COLUMNS = "match_id, minute, team, event_type, event_zone, auto_detected, verified, player_name";

/**
 * Die letzten ausgewerteten Spiele des Vereins mit ihren Ereignissen, älteste zuerst.
 * Eine Abfrage für die Spiele, eine für alle Ereignisse.
 */
export function useClubHistory(clubId: string | null, limit = 12) {
  return useQuery({
    queryKey: ["club-history", clubId, limit],
    enabled: !!clubId,
    staleTime: 60_000,
    queryFn: async (): Promise<ClubHistoryMatch[]> => {
      const { data: matches, error } = await supabase
        .from("matches")
        .select("id, date, away_club_name, home_score, away_score, match_type")
        .eq("home_club_id", clubId!)
        .eq("status", "done")
        .order("date", { ascending: false })
        .limit(limit);
      if (error) throw error;
      const games = (matches ?? []).filter((m) => m.match_type !== "training");
      if (games.length === 0) return [];

      // Seitenweise: über viele Spiele kommen schnell mehr als 1000 Ereignisse zusammen.
      const ids = games.map((m) => m.id);
      const events = await fetchAllRows<EngineEvent & { match_id: string }>((from, to) =>
        supabase.from("match_events").select(`id, ${EVENT_COLUMNS}`).in("match_id", ids).order("id").range(from, to),
      );

      const byMatch = new Map<string, EngineEvent[]>();
      for (const e of events) {
        byMatch.set(e.match_id, [...(byMatch.get(e.match_id) ?? []), e]);
      }
      return games
        .map((m) => {
          const matchEvents = byMatch.get(m.id) ?? [];
          return {
            id: m.id,
            date: m.date,
            opponent: m.away_club_name,
            events: matchEvents,
            numbers: analyzeMatch(matchEvents, { us: m.home_score, them: m.away_score }),
          };
        })
        .reverse();
    },
  });
}

/** Zahlen eines Spiels plus die früheren Spiele zum Vergleich. */
export function useMatchNumbers(
  events: EngineEvent[] | undefined,
  score: { us: number | null | undefined; them: number | null | undefined },
): MatchNumbers | null {
  const { us, them } = score;
  return useMemo(() => (events ? analyzeMatch(events, { us, them }) : null), [events, us, them]);
}
