import { cn } from "@/lib/utils";
import { ClubCrest } from "./primitives";

function Side({ name, logoUrl, opponent }: { name: string; logoUrl?: string | null; opponent?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <ClubCrest name={name} logoUrl={opponent ? null : logoUrl} size="lg" opponent={opponent} />
      <span className="line-clamp-3 w-full hyphens-auto break-words font-display text-base font-semibold leading-tight md:text-xl">{name}</span>
    </div>
  );
}

function Digit({ value, compact }: { value: number | null | undefined; compact?: boolean }) {
  return (
    <span className={cn("flex items-center justify-center rounded-lg bg-black/45 font-display font-bold tabular-nums ring-1 ring-inset ring-white/10", compact ? "h-16 w-11 text-5xl" : "h-20 w-12 text-6xl md:h-28 md:w-20 md:text-8xl")}>
      {typeof value === "number" ? value : "–"}
    </span>
  );
}

/** Ergebnis wie auf der Stadionanzeige: Wappen links und rechts, Ziffern in der Mitte. */
export function ScoreHero({
  home,
  away,
  homeScore,
  awayScore,
  logoUrl,
  compact,
}: {
  compact?: boolean;
  home: string;
  away: string;
  homeScore: number | null | undefined;
  awayScore: number | null | undefined;
  logoUrl?: string | null;
}) {
  const label = typeof homeScore === "number" && typeof awayScore === "number" ? `${home} ${homeScore}, ${away} ${awayScore}` : `${home} gegen ${away}, Ergebnis offen`;
  return (
    <div role="group" aria-label={label} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 md:gap-6">
      <Side name={home} logoUrl={logoUrl} />
      <div aria-hidden="true" className="flex gap-1.5">
        <Digit value={homeScore} compact={compact} />
        <Digit value={awayScore} compact={compact} />
      </div>
      <Side name={away} opponent />
    </div>
  );
}
