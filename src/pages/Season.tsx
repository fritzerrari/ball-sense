import { useSearchParams } from "react-router-dom";
import AppLayout from "@/components/AppLayout";
import { TrendsView } from "@/components/season/TrendsView";
import { LeagueView } from "@/components/season/LeagueView";
import { cn } from "@/lib/utils";

type View = "eigene" | "liga";

/** Saison: eigene Spiele (Ergebnisse, Muster) und Liga (Tabelle, Spielplan) auf einer Seite. */
export default function Season() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("ansicht") === "liga" ? "liga" : "eigene";

  const setView = (next: View) => {
    const updated = new URLSearchParams(params);
    if (next === "liga") updated.set("ansicht", "liga");
    else updated.delete("ansicht");
    setParams(updated, { replace: true });
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <h1 className="font-display text-4xl font-bold leading-none">Saison</h1>
          <p className="mt-2 text-[15px] text-muted-foreground">Eure Ergebnisse und Muster, dazu Tabelle und Spielplan der Liga.</p>
        </header>

        <div role="group" aria-label="Ansicht" className="grid max-w-sm grid-cols-2 overflow-hidden rounded-md border border-border bg-card">
          {([
            ["eigene", "Eigene Spiele"],
            ["liga", "Liga"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={cn("h-11 text-sm font-medium transition-colors", view === key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
            >
              {label}
            </button>
          ))}
        </div>

        {view === "eigene" ? <TrendsView /> : <LeagueView />}
      </div>
    </AppLayout>
  );
}
