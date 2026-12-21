import type { Reliability } from "@/lib/engine/match-engine";
import { ReliabilityTag } from "@/components/matchday/MatchNumbersBoard";
import { cn } from "@/lib/utils";
import { normalizeCoverageResult, windowLabel, type CoverageView, type CoverageWindowView } from "@/lib/coverage-view";

/**
 * Ehrliche Datengrundlage der Fotoauswertung: je Viertelstunde, ob das ganze Feld
 * im Bild war, nur ein Ausschnitt einer Eltern-Kamera oder gar nichts.
 * Quelle: Ergebnis „coverage“ der Analyse (analyze-match/coverage.ts).
 */

const STATUS_TEXT: Record<CoverageWindowView["status"], string> = {
  overview: "Ganzes Feld",
  partial: "Nur Ausschnitt",
  patchy: "Lückenhaft",
  none: "Keine Bilder",
};

function StatusSwatch({ status, className }: { status: CoverageWindowView["status"]; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block rounded-[3px] border",
        status === "overview" && "border-foreground bg-foreground",
        status === "partial" && "border-foreground/70 bg-[repeating-linear-gradient(135deg,hsl(var(--foreground)/0.55)_0_3px,transparent_3px_7px)]",
        status === "patchy" && "border-dashed border-foreground/60 bg-foreground/15",
        status === "none" && "border-dashed border-muted-foreground/50 bg-transparent",
        className,
      )}
    />
  );
}

const TACTICS_TO_RELIABILITY: Record<CoverageView["summary"]["tactics"], Reliability> = {
  belastbar: "solide",
  vorläufig: "vorläufig",
  unsicher: "unsicher",
};

const ROLE_TEXT: Record<string, string> = {
  overview: "Hauptkamera",
  scenes: "Eltern-Kamera",
  events: "Ereignis-Helfer",
  unknown: "Helfer-Kamera",
};

export function MatchCoverageCard({ data }: { data: unknown }) {
  const coverage = normalizeCoverageResult(data);
  if (!coverage || coverage.windows.length === 0) return null;
  const { windows, summary, cameras } = coverage;
  const notes = windows.filter((w) => w.status !== "overview");
  const halves = [1, 2, 0].map((half) => windows.filter((w) => w.half === half)).filter((list) => list.length > 0);

  return (
    <section aria-labelledby="coverage-heading" className="space-y-4 rounded-md border border-border bg-card p-5 md:p-6">
      <header className="space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="coverage-heading" className="font-display text-2xl font-semibold">Was die Kameras gesehen haben</h2>
          <ReliabilityTag reliability={TACTICS_TO_RELIABILITY[summary.tactics]} />
        </div>
        <p className="text-sm text-muted-foreground">
          {summary.text}
          {summary.positions_basis === "partial" ? " Positionen und Heatmaps stammen aus Ausschnitten und sind nur grob." : ""}
        </p>
      </header>

      <div className="space-y-3">
        {halves.map((list, index) => (
          <div key={index} className="space-y-1.5">
            {list[0].half !== 0 && <p className="text-xs font-semibold text-muted-foreground">{list[0].half}. Halbzeit</p>}
            <ol className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
              {list.map((w) => (
                <li key={`${w.half}-${w.from_min}`} className="min-w-0">
                  <StatusSwatch status={w.status} className="h-7 w-full" />
                  <span className="mt-1 block truncate text-xs tabular-nums text-muted-foreground">{windowLabel(w)}</span>
                  <span className="sr-only">{STATUS_TEXT[w.status]}. {w.note}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground" aria-label="Legende">
        {(["overview", "partial", "patchy", "none"] as const).map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <StatusSwatch status={status} className="h-3 w-5" />
            {STATUS_TEXT[status]}
          </li>
        ))}
      </ul>

      {notes.length > 0 && (
        <ul className="space-y-1.5 border-t border-border pt-3 text-sm">
          {notes.map((w) => (
            <li key={`note-${w.half}-${w.from_min}`} className="flex gap-2">
              <span className="w-[5.5rem] shrink-0 font-semibold tabular-nums">{windowLabel(w)}</span>
              <span className="text-muted-foreground">{w.note}</span>
            </li>
          ))}
        </ul>
      )}

      {cameras.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {cameras
            .map((cam) => `${cam.label ?? ROLE_TEXT[cam.role] ?? "Kamera"}${cam.label ? ` (${ROLE_TEXT[cam.role] ?? "Kamera"})` : ""}: ${cam.minutes} Min., ${cam.frames} Bilder`)
            .join(" · ")}
        </p>
      )}
    </section>
  );
}
