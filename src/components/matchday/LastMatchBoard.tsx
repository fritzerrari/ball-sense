import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useReportSections } from "@/hooks/use-matchday";
import { pickRiskItems } from "@/lib/report-highlights";
import { formatGrade, resultOf } from "@/lib/match-result";
import { CardMarker, ResultMark } from "./primitives";
import { ScoreHero } from "./ScoreHero";

export interface MatchLike {
  id: string;
  date: string;
  kickoff?: string | null;
  status: string;
  away_club_name?: string | null;
  home_score?: number | null;
  away_score?: number | null;
}

function parseJson(content: string | undefined): unknown {
  if (!content) return null;
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/** Letztes Spiel als Ergebnistafel mit den dringendsten Baustellen. */
export function LastMatchBoard({
  match,
  clubName,
  clubLogoUrl,
}: {
  match: MatchLike | null | undefined;
  clubName: string | null;
  clubLogoUrl?: string | null;
}) {
  const { data: sections, isLoading } = useReportSections(match?.id);

  if (!match) {
    return (
      <section aria-labelledby="last-match-heading" className="rounded-md border border-border bg-card p-5 md:p-6">
        <h2 id="last-match-heading" className="text-sm font-medium text-muted-foreground">Letztes Spiel</h2>
        <p className="mt-2 font-display text-2xl font-semibold">Noch kein Spiel ausgewertet</p>
        <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">
          Nimm dein nächstes Spiel mit dem Handy auf. Den Bericht mit Baustellen und Trainingsideen findest du danach hier.
        </p>
      </section>
    );
  }

  const get = (type: string) => sections?.find((s) => s.section_type === type);
  const rating = parseJson(get("match_rating")?.content) as Record<string, unknown> | null;
  const grade = formatGrade(rating?.overall);
  const risks = pickRiskItems(parseJson(get("risk_matrix")?.content), 3);
  const result = resultOf(match.home_score, match.away_score);
  const date = new Date(`${match.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "long" });

  return (
    <section aria-labelledby="last-match-heading" className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="dark stadium-board space-y-4 px-4 pb-4 pt-4 md:px-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="last-match-heading" className="text-sm font-medium text-muted-foreground">Letztes Spiel</h2>
          <span className="text-sm text-muted-foreground">{date}</span>
        </div>
        <ScoreHero compact home={clubName ?? "Wir"} away={match.away_club_name ?? "Gegner"} homeScore={match.home_score} awayScore={match.away_score} logoUrl={clubLogoUrl} />
        {(result || grade) && (
          <div className="flex items-center justify-center gap-3">
            {result && <ResultMark result={result} />}
            {grade && (
              <p className="text-[15px]">
                Gesamtnote <span className="font-display text-xl font-bold tabular-nums">{grade}</span>
                <span className="text-muted-foreground"> von 10</span>
              </p>
            )}
          </div>
        )}
      </div>

      <div className="px-5 pb-2 pt-5 md:px-6">
        <h3 className="font-display text-xl font-semibold">Baustellen</h3>
        {isLoading ? (
          <div className="mt-3 space-y-2">
            <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
          </div>
        ) : risks.length > 0 ? (
          <ul className="mt-2 divide-y divide-border">
            {risks.map((risk) => (
              <li key={risk.title} className="flex gap-3 py-3">
                <CardMarker level={risk.level} className="mt-1" />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold leading-snug text-foreground">{risk.title}</p>
                  {risk.description && <p className="mt-0.5 text-sm text-muted-foreground">{risk.description}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[15px] text-muted-foreground">Für dieses Spiel sind keine Baustellen markiert.</p>
        )}
      </div>

      <Link
        to={`/matches/${match.id}`}
        className="flex min-h-12 items-center justify-between border-t border-border px-5 text-[15px] font-semibold text-foreground hover:bg-raised md:px-6"
      >
        Spielbericht öffnen
        <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      </Link>
    </section>
  );
}
