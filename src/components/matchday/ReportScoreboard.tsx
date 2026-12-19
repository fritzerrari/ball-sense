import { formatGrade, resultOf } from "@/lib/match-result";
import { ClubStripe, ResultMark } from "./primitives";
import { ScoreRow } from "./LastMatchBoard";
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
    <section aria-label="Ergebnis" className="relative overflow-hidden rounded-md border border-border bg-card">
      <ClubStripe />
      <div className="relative space-y-5 p-5 md:p-7">
        <p className="text-sm text-muted-foreground">
          {day}
          {kickoff ? <span className="ml-3 tabular-nums">Anstoß {String(kickoff).slice(0, 5)} Uhr</span> : null}
        </p>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
          <div className="space-y-3">
            <div className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
              <ScoreRow name={clubName ?? "Wir"} goals={homeScore} logoUrl={clubLogoUrl} />
              <ScoreRow name={opponent ?? "Gegner"} goals={awayScore} opponent />
            </div>
            {(result || grade) && (
              <div className="flex items-center gap-3">
                {result && <ResultMark result={result} />}
                {grade && (
                  <p className="text-[15px]">
                    Gesamtnote <span className="font-display text-2xl font-bold tabular-nums">{grade}</span>
                    <span className="text-muted-foreground"> von 10</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {parts.length > 0 && (
            <dl className="grid grid-cols-4 gap-2 rounded-md border border-border p-3 lg:p-4">
              {parts.map((p) => (
                <div key={p.key} className="text-center">
                  <dt className="text-xs text-muted-foreground">{p.label}</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums lg:text-3xl">{p.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <MatchFlowStrip momentum={momentum} goals={goals} sourceLabel={momentumSource} />
      </div>
    </section>
  );
}
