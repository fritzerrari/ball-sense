import { useId } from "react";

export interface FlowPoint {
  minute: number;
  score: number;
}

export interface GoalMark {
  minute: number;
  ours: boolean;
  label?: string | null;
}

/**
 * Spielverlauf-Leiste: Druckphasen als Fläche (oben = wir, unten = Gegner)
 * und Tore als Punkte auf einer 90-Minuten-Achse.
 */
export function MatchFlowStrip({ momentum, goals, sourceLabel }: { momentum: FlowPoint[]; goals: GoalMark[]; sourceLabel?: string }) {
  const clipId = useId().replace(/:/g, "");
  const points = momentum
    .filter((p) => Number.isFinite(p.minute) && Number.isFinite(p.score))
    .sort((a, b) => a.minute - b.minute);
  if (points.length === 0 && goals.length === 0) return null;

  const end = Math.max(90, ...goals.map((g) => g.minute), ...points.map((p) => p.minute));
  const xPct = (minute: number) => Math.max(0, Math.min(100, (minute / end) * 100));
  const maxAbs = Math.max(1, ...points.map((p) => Math.abs(p.score)));
  const coords = points.map((p) => [xPct(p.minute) * 10, 50 - (p.score / maxAbs) * 42] as const);
  const line = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = coords.length
    ? `M${coords[0][0].toFixed(1)},50 ${coords.map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} L${coords[coords.length - 1][0].toFixed(1)},50 Z`
    : "";

  const ours = goals.filter((g) => g.ours);
  const theirs = goals.filter((g) => !g.ours);
  const describe = (list: GoalMark[]) => list.map((g) => `${g.minute}. Minute${g.label ? ` ${g.label}` : ""}`).join(", ");

  return (
    <figure className="space-y-2">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-display text-lg font-semibold">Spielverlauf</span>
        <span className="text-xs text-muted-foreground">oben wir am Drücker, unten der Gegner</span>
      </figcaption>
      {sourceLabel && points.length > 0 && <p className="-mt-1 text-xs text-muted-foreground">Druckverlauf {sourceLabel}</p>}
      <p className="sr-only">
        {ours.length ? `Unsere Tore: ${describe(ours)}. ` : ""}
        {theirs.length ? `Gegentore: ${describe(theirs)}.` : ""}
      </p>

      <div className="relative h-36" aria-hidden="true">
        {/* Torschützen über bzw. unter der Leiste */}
        {ours.map((g, i) => (
          <span key={`o${i}`} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${xPct(g.minute)}%` }}>
            <span className="text-xs font-semibold tabular-nums text-foreground">{g.minute}'</span>
            <span className="mt-0.5 h-3 w-3 rounded-full bg-foreground" />
          </span>
        ))}
        {theirs.map((g, i) => (
          <span key={`t${i}`} className="absolute bottom-5 flex -translate-x-1/2 flex-col items-center" style={{ left: `${xPct(g.minute)}%` }}>
            <span className="h-3 w-3 rounded-full border-2 border-foreground/70 bg-background" />
            <span className="mt-0.5 text-xs font-semibold tabular-nums text-muted-foreground">{g.minute}'</span>
          </span>
        ))}

        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-x-0 top-8 h-[4.5rem] w-full">
          <defs>
            <clipPath id={`${clipId}-up`}><rect x="0" y="0" width="1000" height="50" /></clipPath>
            <clipPath id={`${clipId}-down`}><rect x="0" y="50" width="1000" height="50" /></clipPath>
          </defs>
          {area && (
            <>
              <path d={area} clipPath={`url(#${clipId}-up)`} className="fill-foreground/30" />
              <path d={area} clipPath={`url(#${clipId}-down)`} className="fill-muted-foreground/25" />
              <path d={line} fill="none" className="stroke-foreground/70" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </>
          )}
          <line x1="0" y1="50" x2="1000" y2="50" className="stroke-foreground/35" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <line x1={xPct(45) * 10} y1="0" x2={xPct(45) * 10} y2="100" className="stroke-foreground/35" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        </svg>

        <div className="absolute inset-x-0 bottom-0 h-4 text-xs tabular-nums text-muted-foreground">
          <span className="absolute left-0">0'</span>
          <span className="absolute -translate-x-1/2" style={{ left: `${xPct(45)}%` }}>Halbzeit</span>
          <span className="absolute right-0">{end}'</span>
        </div>
      </div>
    </figure>
  );
}
