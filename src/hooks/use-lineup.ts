import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lineupChanges, type LineupPlayer, type LineupRow, type Selection } from "@/lib/lineup";

const COLUMNS = "id, player_id, player_name, shirt_number, starting";

export function useHomeLineup(matchId: string | undefined) {
  return useQuery({
    queryKey: ["home_lineup", matchId],
    enabled: !!matchId,
    queryFn: async () => {
      const { data, error } = await supabase.from("match_lineups").select(COLUMNS).eq("match_id", matchId!).eq("team", "home");
      if (error) throw error;
      return (data ?? []) as LineupRow[];
    },
  });
}

/** Aufstellung des jüngsten anderen Spiels, das eine hat (für „Wie beim letzten Mal“). */
export function usePreviousLineup(clubId: string | null, matchId: string) {
  return useQuery({
    queryKey: ["previous_lineup", clubId, matchId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data: matches, error } = await supabase
        .from("matches")
        .select("id, date")
        .eq("home_club_id", clubId!)
        .neq("id", matchId)
        .order("date", { ascending: false })
        .limit(10);
      if (error) throw error;
      const ids = (matches ?? []).map((m) => m.id);
      if (!ids.length) return [];
      const { data: rows, error: rowError } = await supabase.from("match_lineups").select(`match_id, ${COLUMNS}`).eq("team", "home").in("match_id", ids);
      if (rowError) throw rowError;
      const list = (rows ?? []) as (LineupRow & { match_id: string })[];
      const latest = ids.find((id) => list.some((r) => r.match_id === id));
      return list.filter((r) => r.match_id === latest);
    },
  });
}

export function useSaveLineup(matchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ selection, players }: { selection: Selection; players: LineupPlayer[] }) => {
      // Stand frisch lesen: ein zweites Gerät kann inzwischen gespeichert haben.
      const { data, error } = await supabase.from("match_lineups").select(COLUMNS).eq("match_id", matchId).eq("team", "home");
      if (error) throw error;
      const changes = lineupChanges(matchId, (data ?? []) as LineupRow[], selection, players);
      // Erst hinzufügen, zuletzt löschen: bricht etwas ab, fehlt niemand.
      if (changes.insert.length) {
        const res = await supabase.from("match_lineups").insert(changes.insert);
        if (res.error) throw res.error;
      }
      for (const [ids, starting] of [[changes.startIds, true], [changes.benchIds, false]] as const) {
        if (!ids.length) continue;
        const res = await supabase.from("match_lineups").update({ starting }).in("id", ids);
        if (res.error) throw res.error;
      }
      if (changes.removeIds.length) {
        const res = await supabase.from("match_lineups").delete().in("id", changes.removeIds);
        if (res.error) throw res.error;
      }
    },
    onSuccess: () => {
      for (const key of ["home_lineup", "previous_lineup", "match_lineups", "season-review-details", "player_season"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}
