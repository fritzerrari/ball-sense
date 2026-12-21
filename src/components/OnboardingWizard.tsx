import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, ArrowRight, ArrowLeft, CheckCircle2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

const VIKTORIA_URL = "https://www.fussball.de/verein/sv-viktoria-aschaffenburg-bayern/-/id/00ES8GNLE000000MVV0AG08LVUPGND5I";

/** Mannschaft mit fussball.de verknüpfen: Adresse einfügen, Mannschaft wählen, fertig. */
export function OnboardingWizard({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user, clubId, clubName } = useAuth();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [clubUrl, setClubUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [teams, setTeams] = useState<any[]>([]);
  const [chosenTeamId, setChosenTeamId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    if (!clubUrl && clubName?.toLowerCase().includes("viktoria") && clubName?.toLowerCase().includes("aschaffenburg")) {
      setClubUrl(VIKTORIA_URL);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const finish = async () => {
    if (chosenTeamId) {
      const { error } = await supabase.from("club_teams").update({ is_default: true }).eq("id", chosenTeamId);
      if (error) { toast.error("Mannschaft konnte nicht gespeichert werden. Bitte erneut versuchen."); return; }
    }
    if (user) {
      await supabase.from("profiles").update({ onboarding_completed_at: new Date().toISOString() }).eq("user_id", user.id);
    }
    await queryClient.invalidateQueries();
    onOpenChange(false);
    toast.success("Mannschaft verknüpft");
  };

  const runImport = async () => {
    if (!clubUrl.trim()) { toast.error("Bitte die Adresse eurer Vereinsseite einfügen"); return; }
    setImporting(true);
    const tid = toast.loading("Mannschaften und Spielplan werden geladen …");
    try {
      const { data, error } = await supabase.functions.invoke("scrape-club-teams", {
        body: { club_url: clubUrl.trim(), club_id: clubId, scope: "all" },
      });
      if (error || !data?.success) throw new Error(error?.message || data?.error || "Fehler");
      toast.success(`${data.teams_imported} Mannschaften · ${data.fixtures_imported} Spiele · ${data.players_imported} Spieler`, { id: tid });
      const { data: t } = await supabase.from("club_teams").select("*").eq("club_id", clubId!).order("name");
      setTeams(t ?? []);
      // auto-pick U19 if present
      const u19 = (t ?? []).find((x: any) => /u-?19|a-jun/i.test(x.age_group || "") || /u-?19|a-jun/i.test(x.name));
      if (u19) setChosenTeamId(u19.id);
      setStep(1);
    } catch (e: any) {
      toast.error(e.message, { id: tid });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !importing && onOpenChange(o)}>
      <DialogContent className="max-w-lg">
        <div className="mb-2 flex gap-1 pr-8" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`h-1 flex-1 rounded-full transition ${i <= step ? "bg-primary" : "bg-muted"}`} />
          ))}
        </div>

        {step === 0 && (
          <div className="py-2">
            <DialogTitle className="font-display text-2xl font-semibold">Mannschaft verknüpfen</DialogTitle>
            <DialogDescription className="mt-2 text-[15px]">
              Öffne die Seite eures Vereins auf{" "}
              <a className="font-medium text-foreground underline underline-offset-4" href="https://www.fussball.de" target="_blank" rel="noreferrer">
                fussball.de
              </a>
              , kopiere die Adresse aus der Adresszeile und füge sie hier ein.
            </DialogDescription>
            <label htmlFor="club-url" className="mt-5 block text-sm font-medium">Adresse der Vereinsseite</label>
            <Input
              id="club-url"
              className="mt-1.5 h-12"
              value={clubUrl}
              onChange={(e) => setClubUrl(e.target.value)}
              placeholder="https://www.fussball.de/verein/..."
              disabled={importing}
              inputMode="url"
            />
            <p className="mt-2 text-sm text-muted-foreground">
              Wir laden alle Mannschaften mit Spielplan und Tabelle. Das dauert ein bis zwei Minuten.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" className="h-12" onClick={() => onOpenChange(false)} disabled={importing}>Später</Button>
              <Button className="h-12 font-semibold" onClick={runImport} disabled={importing || !clubUrl.trim()}>
                {importing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Wird geladen …</> : <>Mannschaften laden <ArrowRight className="ml-2 h-4 w-4" /></>}
              </Button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="py-2">
            <DialogTitle className="font-display text-2xl font-semibold">Welche Mannschaft trainierst du?</DialogTitle>
            <DialogDescription className="mt-2 text-[15px]">
              Sie wird deine Standard-Mannschaft. Neue Spiele füllen sich damit von selbst aus.
            </DialogDescription>
            <div className="mt-4 max-h-72 space-y-2 overflow-auto">
              {teams.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={chosenTeamId === t.id}
                  onClick={() => setChosenTeamId(t.id)}
                  className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-md border p-3 text-left transition ${chosenTeamId === t.id ? "border-primary bg-primary/10" : "border-border hover:bg-muted/50"}`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{t.name}</div>
                    {t.age_group && <Badge variant="outline" className="mt-1 text-xs">{t.age_group}</Badge>}
                  </div>
                  {chosenTeamId === t.id && <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />}
                </button>
              ))}
              {teams.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Unter dieser Adresse haben wir keine Mannschaften gefunden. Prüfe die Adresse und versuche es erneut.
                </p>
              )}
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <Button variant="ghost" className="h-12" onClick={() => setStep(0)}><ArrowLeft className="mr-2 h-4 w-4" /> Zurück</Button>
              <Button className="h-12 font-semibold" onClick={() => setStep(2)} disabled={!chosenTeamId}>
                Weiter <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="py-2 text-center">
            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-primary" aria-hidden="true" />
            <DialogTitle className="font-display text-2xl font-semibold">Alles verknüpft</DialogTitle>
            <DialogDescription className="mt-2 text-[15px]">
              Auf der Startseite stehen jetzt dein nächstes Spiel und die Form deiner Mannschaft.
            </DialogDescription>
            <Button size="lg" className="mt-6 h-12 font-semibold" onClick={finish}>Zur Startseite</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
