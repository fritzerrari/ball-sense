import { useCallback, useEffect, useId, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { toast } from "sonner";

type ClubTeam = {
  id: string;
  name: string;
  age_group: string | null;
  league: string | null;
  table_position: number | null;
  points: number | null;
  is_default: boolean;
  last_synced_at: string | null;
};

type Counts = Record<string, { fixtures: number; players: number }>;

/**
 * Mannschaften aus fussball.de übernehmen (Spielplan, Kader, Tabelle). Die Standard-Mannschaft
 * bestimmt, welches nächste Spiel auf der Startseite und beim Anlegen eines Spiels erscheint.
 */
export function ClubTeamsManager() {
  const { clubId } = useAuth();
  const [teams, setTeams] = useState<ClubTeam[]>([]);
  const [counts, setCounts] = useState<Counts>({});
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [clubUrl, setClubUrl] = useState("");
  const [removeTeam, setRemoveTeam] = useState<ClubTeam | null>(null);
  const urlId = useId();
  const hintId = useId();

  const load = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    const { data } = await supabase
      .from("club_teams")
      .select("id, name, age_group, league, table_position, points, is_default, last_synced_at")
      .eq("club_id", clubId)
      .order("is_default", { ascending: false })
      .order("name");
    const list = (data ?? []) as ClubTeam[];
    setTeams(list);
    // Zählen statt Zeilen laden: sonst schneidet die 1000-Zeilen-Grenze bei vielen Mannschaften ab.
    const entries = await Promise.all(
      list.map(async (t) => {
        const [fx, pl] = await Promise.all([
          supabase.from("team_fixtures").select("id", { count: "exact", head: true }).eq("team_id", t.id),
          supabase.from("team_players").select("team_id", { count: "exact", head: true }).eq("team_id", t.id),
        ]);
        return [t.id, { fixtures: fx.count ?? 0, players: pl.count ?? 0 }] as const;
      }),
    );
    setCounts(Object.fromEntries(entries));
    setLoading(false);
  }, [clubId]);

  useEffect(() => {
    void load();
  }, [load]);

  const importTeams = async () => {
    const url = clubUrl.trim();
    if (!/^https?:\/\/(www\.)?fussball\.de\//i.test(url)) {
      toast.error("Bitte die Adresse eurer Vereinsseite auf fussball.de einfügen.");
      return;
    }
    setImporting(true);
    const tid = toast.loading("Import läuft, das kann ein bis zwei Minuten dauern …");
    try {
      const { data, error } = await supabase.functions.invoke("scrape-club-teams", {
        body: { club_url: url, club_id: clubId, scope: "all" },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Der Import hat nicht geklappt.");
      toast.success(`${data.teams_imported} Mannschaften, ${data.fixtures_imported} Spiele und ${data.players_imported} Spieler übernommen`, { id: tid });
      setClubUrl("");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Der Import hat nicht geklappt.", { id: tid });
    } finally {
      setImporting(false);
    }
  };

  const makeDefault = async (team: ClubTeam) => {
    // Die Datenbank setzt die bisherige Standard-Mannschaft selbst zurück (Trigger).
    const { error } = await supabase.from("club_teams").update({ is_default: true }).eq("id", team.id);
    if (error) toast.error("Das hat nicht geklappt. Bitte erneut versuchen.");
    else toast.success(`${team.name} ist jetzt die Standard-Mannschaft`);
    void load();
  };

  const remove = async () => {
    if (!removeTeam) return;
    const { error } = await supabase.from("club_teams").delete().eq("id", removeTeam.id);
    if (error) toast.error("Löschen hat nicht geklappt. Bitte erneut versuchen.");
    else toast.success(`${removeTeam.name} entfernt`);
    setRemoveTeam(null);
    void load();
  };

  return (
    <div className="space-y-4">
      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void importTeams();
        }}
      >
        <label htmlFor={urlId} className="text-sm font-medium">
          Vereinsseite auf fussball.de
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={urlId}
            type="url"
            inputMode="url"
            value={clubUrl}
            onChange={(e) => setClubUrl(e.target.value)}
            placeholder="https://www.fussball.de/verein/…"
            aria-describedby={hintId}
            disabled={importing}
            className="h-12 w-full min-w-0 rounded-md border border-input sm:flex-1 bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="submit" className="h-12" disabled={importing || !clubId || !clubUrl.trim()}>
            {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Mannschaften übernehmen
          </Button>
        </div>
        <p id={hintId} className="text-sm text-muted-foreground">
          Verein auf fussball.de suchen und die Adresse der Vereinsseite hier einfügen. Spielplan, Kader und Tabelle kommen dann automatisch.
        </p>
      </form>

      {loading ? (
        <div className="h-20 animate-pulse rounded-md bg-muted" />
      ) : teams.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-4 text-[15px] text-muted-foreground">Noch keine Mannschaft übernommen.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
          {teams.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="truncate font-display text-xl font-semibold leading-tight">{t.name}</span>
                  {t.is_default && <span className="text-sm font-medium text-muted-foreground">Standard</span>}
                </p>
                <p className="text-sm text-muted-foreground">
                  {[
                    t.league,
                    t.table_position ? `Platz ${t.table_position}${t.points != null ? ` mit ${t.points} Punkten` : ""}` : null,
                    `${counts[t.id]?.fixtures ?? 0} Spiele im Plan`,
                    `${counts[t.id]?.players ?? 0} Spieler`,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              {!t.is_default && (
                <Button variant="ghost" className="h-11 shrink-0" onClick={() => void makeDefault(t)}>
                  Als Standard
                </Button>
              )}
              <button
                type="button"
                onClick={() => setRemoveTeam(t)}
                aria-label={`${t.name} entfernen`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!removeTeam}
        onOpenChange={(open) => !open && setRemoveTeam(null)}
        title={`${removeTeam?.name ?? "Mannschaft"} entfernen?`}
        description="Spielplan, Kader und Tabelle dieser Mannschaft aus fussball.de werden gelöscht. Eure eigenen Spiele und Spieler in FieldIQ bleiben erhalten."
        confirmLabel="Entfernen"
        onConfirm={remove}
        destructive
      />
    </div>
  );
}
