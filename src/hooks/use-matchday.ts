import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { localDateString } from "@/lib/dates";

/** Standard-Mannschaft des Vereins (Tabelle, Punkte, fussball.de-Verknüpfung). */
export function useDefaultTeam(clubId: string | null) {
  return useQuery({
    queryKey: ["matchday-default-team", clubId],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("club_teams")
        .select("*")
        .eq("club_id", clubId!)
        .eq("is_default", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Nächster Termin ab heute (lokales Datum). */
export function useNextFixture(teamId: string | null | undefined) {
  return useQuery({
    queryKey: ["matchday-next-fixture", teamId],
    enabled: !!teamId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("team_fixtures")
        .select("*")
        .eq("team_id", teamId!)
        .gte("match_date", localDateString())
        .order("match_date", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Letzte fünf Ergebnisse, älteste zuerst (für die Formkurve S/U/N). */
export function useRecentForm(teamId: string | null | undefined) {
  return useQuery({
    queryKey: ["matchday-recent-form", teamId],
    enabled: !!teamId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("team_fixtures")
        .select("home_team_name,away_team_name,home_score,away_score,is_home,match_date")
        .eq("team_id", teamId!)
        .not("home_score", "is", null)
        .order("match_date", { ascending: false })
        .limit(5);
      if (error) throw error;
      return [...(data ?? [])].reverse();
    },
  });
}

export interface ReportSectionRow {
  id: string;
  section_type: string;
  title: string;
  content: string;
  confidence: string | null;
  sort_order: number | null;
}

/** Berichtsabschnitte eines Spiels (Zusammenfassung, Note, Risiken, Erkenntnisse …). */
export function useReportSections(matchId: string | null | undefined) {
  return useQuery({
    queryKey: ["matchday-report-sections", matchId],
    enabled: !!matchId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("report_sections")
        .select("id, section_type, title, content, confidence, sort_order")
        .eq("match_id", matchId!)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as ReportSectionRow[];
    },
  });
}

export interface TrainingRecRow {
  id: string;
  title: string;
  description: string;
  category: string | null;
  priority: number | null;
  match_id: string;
}

export function useLatestTrainingRecs(clubId: string | null, limit = 3) {
  return useQuery({
    queryKey: ["matchday-training-recs", clubId, limit],
    enabled: !!clubId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("training_recommendations")
        .select("id, title, description, category, priority, match_id")
        .eq("club_id", clubId!)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as TrainingRecRow[];
    },
  });
}
