import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useReportSections } from "@/hooks/use-matchday";
import { pickRiskItems } from "@/lib/report-highlights";
import { formatGrade, resultOf } from "@/lib/match-result";
import { CardMarker, ClubCrest, ResultMark } from "./primitives";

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

/** Eine Zeile der Anzeigetafel: Wappen, Name, Torzahl. */
export function ScoreRow({
  name,
  goals,
  logoUrl,
  opponent = false,
}: {
  name: string;
  goals: number | null | undefined;
  logoUrl?: string | null;
  opponent?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <ClubCrest name={name} logoUrl={opponent ? null : logoUrl} size="sm" opponent={opponent} />
      <span className="min-w-0 flex-1 truncate font-display text-xl font-semibold leading-tight text-foreground">{name}</span>
      <span className="flex h-11 w-10 items-center justify-center rounded-[3px] bg-ink font-display text-3xl font-bold tabular-nums text-chalk">
        {typeof goals === "number" ? goals : "–"}
      </span>
    </div>
  );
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
    <section aria-labelledby="last-match-heading" className="rounded-md border border-border bg-card">
      <div className="flex items-baseline justify-between gap-3 px-5 pt-5 md:px-6">
        <h2 id="last-match-heading" className="text-sm font-medium text-muted-foreground">Letztes Spiel</h2>
        <span className="text-sm text-muted-foreground">{date}</span>
      </div>

      <div className="mx-5 mt-3 divide-y divide-border overflow-hidden rounded-md border border-border md:mx-6">
        <ScoreRow name={clubName ?? "Wir"} goals={match.home_score} logoUrl={clubLogoUrl} />
        <ScoreRow name={match.away_club_name ?? "Gegner"} goals={match.away_score} opponent />
      </div>

      <div className="flex items-center gap-3 px-5 pt-3 md:px-6">
        {result && <ResultMark result={result} />}
        {grade && (
          <p className="text-[15px] text-foreground">
            Gesamtnote <span className="font-display text-xl font-bold tabular-nums">{grade}</span>
            <span className="text-muted-foreground"> von 10</span>
          </p>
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
