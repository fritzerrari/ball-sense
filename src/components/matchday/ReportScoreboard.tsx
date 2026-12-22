import { formatGrade, resultOf } from "@/lib/match-result";
import { ClubStripe, ResultMark } from "./primitives";
import { ScoreHero } from "./ScoreHero";
import { MatchFlowStrip, type FlowPoint, type GoalMark } from "./MatchFlowStrip";

const PART_GRADES: { key: string; label: string }[] = [
  { key: "offense", label: "Angriff" },
  { key: "defense", label: "Abwehr" },
  { key: "transitions", label: "Umschalten" },
  { key: "discipline", label: "Disziplin" },
];

/** Ergebnistafel oben im Spielbericht: Ergebnis, Note, Teilnoten, Spielverlauf. */
export function ReportScoreboard({
  clubName,
  clubLogoUrl,
  opponent,
  homeScore,
  awayScore,
  date,
  kickoff,
  rating,
  momentum,
  momentumSource,
  goals,
}: {
  clubName: string | null;
  clubLogoUrl?: string | null;
  opponent: string | null;
  homeScore: number | null | undefined;
  awayScore: number | null | undefined;
  date: string;
  kickoff?: string | null;
  rating: Record<string, unknown> | null;
  momentum: FlowPoint[];
  momentumSource?: string;
  goals: GoalMark[];
}) {
  const result = resultOf(homeScore, awayScore);
  const grade = formatGrade(rating?.overall);
  const parts = PART_GRADES.map((p) => ({ ...p, value: formatGrade(rating?.[p.key]) })).filter((p) => p.value);
  const day = new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <section aria-label="Ergebnis" className="dark stadium-board relative overflow-hidden rounded-2xl border border-border">
      <ClubStripe />
      <div className="relative space-y-6 p-5 md:p-8">
        <p className="text-center text-sm text-muted-foreground">
          {day}
          {kickoff ? <span className="ml-3 tabular-nums">Anstoß {String(kickoff).slice(0, 5)} Uhr</span> : null}
        </p>

        <ScoreHero home={clubName ?? "Wir"} away={opponent ?? "Gegner"} homeScore={homeScore} awayScore={awayScore} logoUrl={clubLogoUrl} />

        {(result || grade) && (
          <div className="flex items-center justify-center gap-3">
            {result && <ResultMark result={result} />}
            {grade && (
              <p className="text-[15px]">
                Gesamtnote <span className="font-display text-2xl font-bold tabular-nums">{grade}</span>
                <span className="text-muted-foreground"> von 10</span>
              </p>
            )}
          </div>
        )}

        {parts.length > 0 && (
          <dl className="grid grid-flow-col auto-cols-fr divide-x divide-border border-y border-border py-3">
            {parts.map((p) => (
              <div key={p.key} className="text-center">
                <dt className="text-xs text-muted-foreground">{p.label}</dt>
                <dd className="font-display text-2xl font-bold tabular-nums lg:text-3xl">{p.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <MatchFlowStrip momentum={momentum} goals={goals} sourceLabel={momentumSource} />
      </div>
    </section>
  );
}
