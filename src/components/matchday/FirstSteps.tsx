import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { firstSteps, firstStepsComplete, type FirstStepId } from "@/lib/first-steps";

const STORAGE_KEY = "first_steps_dismissed_v1";

/** Kompakte Einstiegsliste mit echtem Stand; verschwindet, sobald alles erledigt ist. */
export function FirstSteps({
  hasTeam,
  matchStatuses,
  reportHref,
  onConnectTeam,
}: {
  hasTeam: boolean;
  matchStatuses: string[];
  reportHref: string;
  onConnectTeam: () => void;
}) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const steps = firstSteps({ hasTeam, matchStatuses });
  if (dismissed || firstStepsComplete(steps)) return null;

  const doneCount = steps.filter((s) => s.done).length;
  const hrefs: Record<Exclude<FirstStepId, "team">, string> = {
    match: "/matches/new",
    record: "/matches",
    report: reportHref,
  };
  const labels: Record<FirstStepId, string> = {
    team: "Verknüpfen",
    match: "Spiel anlegen",
    record: "Zu den Spielen",
    report: "Bericht öffnen",
  };

  const dismiss = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ohne Speicher bleibt die Liste bis zum nächsten Laden ausgeblendet */
    }
    setDismissed(true);
  };

  return (
    <section aria-labelledby="first-steps-heading" className="rounded-md border border-border bg-card">
      <div className="flex items-start justify-between gap-3 px-5 pt-5 md:px-6">
        <div>
          <h2 id="first-steps-heading" className="font-display text-2xl font-semibold leading-tight">So startest du</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {doneCount} von {steps.length} erledigt
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Erste Schritte ausblenden"
          className="-mr-2 -mt-1 flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div
        role="progressbar"
        aria-label="Fortschritt der ersten Schritte"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
        className="mx-5 mt-3 flex gap-1 md:mx-6"
      >
        {steps.map((s) => (
          <span key={s.id} className={`h-1 flex-1 rounded-full ${s.done ? "bg-primary" : "bg-muted"}`} />
        ))}
      </div>

      <ol className="mt-2 divide-y divide-border px-5 pb-2 md:px-6">
        {steps.map((s, i) => (
          <li key={s.id} className="flex items-start gap-3 py-3.5">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold tabular-nums ${
                s.done
                  ? "bg-primary text-primary-foreground"
                  : s.next
                    ? "border-2 border-primary text-foreground"
                    : "border border-border text-muted-foreground"
              }`}
            >
              {s.done ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-[15px] font-medium leading-snug ${s.done ? "text-muted-foreground line-through" : "text-foreground"}`}>
                {s.title}
                {s.done && <span className="sr-only"> (erledigt)</span>}
              </p>
              {s.next && (
                <>
                  <p className="mt-1 text-sm text-muted-foreground">{s.hint}</p>
                  {s.id === "team" ? (
                    <Button type="button" className="mt-3 h-11 font-semibold" onClick={onConnectTeam}>
                      {labels.team}
                      <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                    </Button>
                  ) : (
                    <Button asChild className="mt-3 h-11 font-semibold">
                      <Link to={hrefs[s.id]}>
                        {labels[s.id]}
                        <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>

      <div className="border-t border-border px-5 py-3 md:px-6">
        <Link to="/guide" className="text-sm font-medium text-foreground underline-offset-4 hover:underline">
          Ganze Anleitung lesen
        </Link>
      </div>
    </section>
  );
}
