import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import CameraCodeShare from "@/components/CameraCodeShare";
import { LineupSheet } from "@/components/lineup/LineupSheet";
import { useHomeLineup } from "@/hooks/use-lineup";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { countRoles, selectionFromRows } from "@/lib/lineup";
import { cn } from "@/lib/utils";

function Step({ n, done, title, text, children }: { n: number; done?: boolean; title: string; text: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4 p-4 md:p-5">
      <span
        aria-hidden="true"
        className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-lg font-bold", done ? "bg-win text-background" : "border border-input")}
      >
        {done ? <Check className="h-5 w-5" /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-xl font-semibold leading-tight">{title}{done && <span className="sr-only"> (erledigt)</span>}</h3>
        <p className="mt-1 text-[15px] text-muted-foreground">{text}</p>
        <div className="mt-3">{children}</div>
      </div>
    </li>
  );
}

/** Spieltag in drei Schritten – ersetzt die frühere Prüfliste für Spiele ohne Aufnahme. */
export function MatchdayGuide({ matchId, onAnalyze, analyzing }: { matchId: string; onAnalyze: () => void; analyzing: boolean }) {
  const [lineupOpen, setLineupOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const { data: rows } = useHomeLineup(matchId);
  const counts = countRoles(selectionFromRows(rows ?? [], new Set((rows ?? []).map((r) => r.player_id ?? ""))));
  const hasLineup = counts.start + counts.bench > 0;

  const { data: helpers } = useQuery({
    queryKey: ["matchday-helpers", matchId],
    refetchInterval: 15000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("camera_access_sessions")
        .select("id", { count: "exact", head: true })
        .eq("match_id", matchId)
        .gt("expires_at", new Date().toISOString());
      if (error) throw error;
      return count ?? 0;
    },
  });

  return (
    <section aria-labelledby="matchday-heading" className="overflow-hidden rounded-lg border border-border bg-card">
      <h2 id="matchday-heading" className="px-4 pt-4 font-display text-2xl font-bold md:px-5 md:pt-5">Dein Spieltag in 3 Schritten</h2>
      <ol className="divide-y divide-border">
        <Step n={1} done={hasLineup} title="Wer ist dabei?" text={hasLineup ? `${counts.start} in der Startelf, ${counts.bench} auf der Bank.` : "Damit Tore, Wechsel und Einsatzzeit bei den richtigen Spielern landen."}>
          <Button variant={hasLineup ? "secondary" : "default"} onClick={() => setLineupOpen(true)}>
            {hasLineup ? "Aufstellung ändern" : "Aufstellung wählen"}
          </Button>
        </Step>
        <Step n={2} done={!!helpers} title="Helfer einladen" text={helpers ? `${helpers} ${helpers === 1 ? "Handy ist" : "Handys sind"} verbunden.` : "Freiwillig: Eltern filmen mit oder tippen Tore und Wechsel. Ein Code genügt, ohne Anmeldung."}>
          <Button variant="secondary" onClick={() => setCodeOpen(true)}>Code zeigen</Button>
        </Step>
        <Step n={3} title="Am Platz aufnehmen" text="Handy quer an Zaun oder Stativ, beide Tore im Bild. Dann Start drücken.">
          <Button asChild variant={hasLineup ? "default" : "secondary"}>
            <Link to={`/camera/${matchId}/track`}>Kamera öffnen <ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
          </Button>
        </Step>
      </ol>
      <div className="border-t border-border px-4 py-2 md:px-5">
        <Button variant="link" className="h-11 px-0 text-muted-foreground" onClick={onAnalyze} disabled={analyzing}>
          {analyzing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Schon aufgenommen? Auswertung starten
        </Button>
      </div>

      <LineupSheet matchId={matchId} open={lineupOpen} onOpenChange={setLineupOpen} />
      <Sheet open={codeOpen} onOpenChange={setCodeOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="mb-3 text-left">
            <SheetTitle className="font-display text-3xl">Helfer einladen</SheetTitle>
            <SheetDescription className="sr-only">Kamera-Code für Helfer-Handys</SheetDescription>
          </SheetHeader>
          {codeOpen && <CameraCodeShare matchId={matchId} onDone={() => setCodeOpen(false)} />}
        </SheetContent>
      </Sheet>
    </section>
  );
}
