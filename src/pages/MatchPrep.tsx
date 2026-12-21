import { useEffect, useId, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, Loader2, Printer, Trash2 } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PreparationPlan } from "@/components/matchday/PreparationPlan";
import { toPreparationData } from "@/lib/preparation";
import { printPreparation } from "@/lib/print-preparation";

interface Preparation {
  id: string;
  opponent_name: string;
  preparation_data: unknown;
  created_at: string;
}

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase("de-DE") === b.trim().toLocaleLowerCase("de-DE");
const day = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });

/** Vorbereitung: Matchplan der KI gegen den nächsten Gegner, frühere Pläne zum Nachschlagen. */
export default function MatchPrep() {
  const { clubId, clubName } = useAuth();
  const [searchParams] = useSearchParams();
  const initialOpponent = searchParams.get("opponent") ?? "";
  const [opponentName, setOpponentName] = useState(initialOpponent);
  const [generating, setGenerating] = useState(false);
  const [activePrep, setActivePrep] = useState<Preparation | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const autoOpened = useRef(false);
  const inputId = useId();
  const hintId = useId();

  const { data: pastPreps, refetch, isLoading } = useQuery({
    queryKey: ["match-preparations", clubId],
    queryFn: async () => {
      if (!clubId) return [];
      const { data, error } = await supabase
        .from("match_preparations")
        .select("id, opponent_name, preparation_data, created_at")
        .eq("club_id", clubId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as Preparation[];
    },
    enabled: !!clubId,
  });

  // Gegner für die Vorschläge im Eingabefeld
  const { data: recentOpponents } = useQuery({
    queryKey: ["recent-opponents", clubId],
    queryFn: async () => {
      if (!clubId) return [];
      const { data } = await supabase
        .from("matches")
        .select("away_club_name")
        .eq("home_club_id", clubId)
        .not("away_club_name", "is", null)
        .order("date", { ascending: false })
        .limit(30);
      return [...new Set((data ?? []).map((m: { away_club_name: string | null }) => m.away_club_name).filter(Boolean))] as string[];
    },
    enabled: !!clubId,
  });

  // Kommt man mit einem Gegner (z. B. von der Startseite) und gibt es schon einen Plan, gleich zeigen.
  useEffect(() => {
    if (autoOpened.current || !initialOpponent || !pastPreps) return;
    autoOpened.current = true;
    const existing = pastPreps.find((p) => sameName(p.opponent_name, initialOpponent));
    if (existing) setActivePrep(existing);
  }, [initialOpponent, pastPreps]);

  const generate = async (name: string) => {
    if (!name.trim() || !clubId) return;
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("match-preparation", {
        body: { opponent_name: name.trim(), club_id: clubId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.preparation?.id) throw new Error("Die KI hat keinen Plan geliefert. Bitte erneut versuchen.");
      setActivePrep(data.preparation as Preparation);
      void refetch();
      toast.success("Matchplan erstellt");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Matchplan konnte nicht erstellt werden");
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from("match_preparations").delete().eq("id", deleteId);
    if (error) {
      toast.error("Löschen hat nicht geklappt. Bitte erneut versuchen.");
    } else {
      toast.success("Matchplan gelöscht");
      if (activePrep?.id === deleteId) setActivePrep(null);
      void refetch();
    }
    setDeleteId(null);
  };

  const print = (prep: Preparation) => {
    if (!printPreparation(prep, clubName)) toast.error("Das Druckfenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.");
  };

  return (
    <>
      <AppLayout>
        <div className="mx-auto max-w-3xl space-y-6">
          {activePrep ? (
            <>
              <button
                type="button"
                onClick={() => setActivePrep(null)}
                className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Alle Matchpläne
              </button>
              <header className="space-y-3">
                <div>
                  <h1 className="font-display text-4xl font-bold leading-none">Matchplan gegen {activePrep.opponent_name}</h1>
                  <p className="mt-2 text-[15px] text-muted-foreground">
                    Erstellt am {day(activePrep.created_at)}. Ein Vorschlag der KI: Du entscheidest, was davon passt.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className="h-11" onClick={() => print(activePrep)}>
                    <Printer className="mr-2 h-4 w-4" aria-hidden="true" /> Drucken oder als PDF
                  </Button>
                  <Button variant="ghost" className="h-11" disabled={generating} onClick={() => void generate(activePrep.opponent_name)}>
                    {generating && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                    {generating ? "Wird neu erstellt …" : "Neu erstellen"}
                  </Button>
                </div>
              </header>
              <PreparationPlan data={activePrep.preparation_data} />
            </>
          ) : (
            <>
              <header>
                <h1 className="font-display text-4xl font-bold leading-none">Vorbereitung</h1>
                <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">
                  Die KI schlägt einen Matchplan gegen euren nächsten Gegner vor: aus euren letzten Spielen und früheren Duellen mit diesem Gegner.
                </p>
              </header>

              <form
                className="space-y-3 rounded-md border border-border bg-card p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void generate(opponentName);
                }}
              >
                <div className="space-y-1.5">
                  <label htmlFor={inputId} className="text-sm font-medium">
                    Gegner
                  </label>
                  <input
                    id={inputId}
                    type="text"
                    value={opponentName}
                    onChange={(e) => setOpponentName(e.target.value)}
                    placeholder="z. B. Kickers Offenbach U19"
                    aria-describedby={hintId}
                    autoComplete="off"
                    className="h-12 w-full rounded-md border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    list="opponents-list"
                  />
                  <datalist id="opponents-list">
                    {(recentOpponents ?? []).map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                  <p id={hintId} className="text-sm text-muted-foreground">
                    Das dauert meist weniger als eine Minute.
                  </p>
                </div>
                <Button type="submit" className="h-12 w-full text-base font-semibold sm:w-auto" disabled={generating || !opponentName.trim()}>
                  {generating && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  {generating ? "Matchplan wird erstellt …" : "Matchplan erstellen"}
                </Button>
              </form>

              <section aria-labelledby="past-heading" className="space-y-3">
                <h2 id="past-heading" className="font-display text-2xl font-bold">
                  Frühere Matchpläne
                </h2>
                {isLoading ? (
                  <div className="h-24 animate-pulse rounded-md bg-muted" />
                ) : (pastPreps ?? []).length === 0 ? (
                  <div className="rounded-md border border-dashed border-border p-4 text-[15px] text-muted-foreground">
                    {(recentOpponents ?? []).length === 0 ? (
                      <>
                        Noch keine Spiele angelegt. Der Plan wird besser, je mehr Spiele ausgewertet sind.{" "}
                        <Link to="/matches/new" className="font-medium text-foreground underline underline-offset-4">
                          Spiel anlegen
                        </Link>
                      </>
                    ) : (
                      "Noch kein Matchplan. Gib oben den nächsten Gegner ein."
                    )}
                  </div>
                ) : (
                  <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                    {(pastPreps ?? []).map((p) => {
                      const data = toPreparationData(p.preparation_data);
                      const formation = data && typeof data === "object" ? data.recommended_formation : undefined;
                      return (
                        <li key={p.id} className="flex items-center">
                          <button
                            type="button"
                            onClick={() => setActivePrep(p)}
                            className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left hover:bg-raised"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-display text-xl font-semibold leading-tight">{p.opponent_name}</span>
                              <span className="block text-sm text-muted-foreground">
                                {day(p.created_at)}
                                {formation && (
                                  <>
                                    , Grundordnung <span className="whitespace-nowrap">{formation}</span>
                                  </>
                                )}
                              </span>
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteId(p.id)}
                            aria-label={`Matchplan gegen ${p.opponent_name} löschen`}
                            className="flex h-16 w-12 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </AppLayout>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Matchplan löschen?"
        description="Der Matchplan wird endgültig gelöscht."
        confirmLabel="Löschen"
        onConfirm={handleDelete}
        destructive
      />
    </>
  );
}
