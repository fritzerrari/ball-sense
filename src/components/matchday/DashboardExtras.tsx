import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { resultOf } from "@/lib/match-result";
import type { TrainingRecRow } from "@/hooks/use-matchday";
import { ResultMark } from "./primitives";

interface TeamLike {
  name?: string | null;
  table_position?: number | null;
  points?: number | null;
  goal_difference?: string | number | null;
}

interface FormRow {
  is_home?: boolean | null;
  home_score?: number | null;
  away_score?: number | null;
  match_date?: string | null;
}

/** Saison auf einen Blick: Tabellenplatz, Punkte, Tordifferenz, Form. */
export function SeasonStrip({ team, form }: { team: TeamLike | null | undefined; form: FormRow[] | undefined }) {
  if (!team) return null;
  const results = (form ?? [])
    .map((r) => (r.is_home ? resultOf(r.home_score, r.away_score) : resultOf(r.away_score, r.home_score)))
    .filter((r): r is NonNullable<typeof r> => r !== null);

  return (
    <section aria-labelledby="season-heading" className="rounded-md border border-border bg-card p-5 md:p-6">
      <h2 id="season-heading" className="text-sm font-medium text-muted-foreground">
        Saison {team.name ? `der ${team.name}` : ""}
      </h2>
      <dl className="mt-3 grid grid-cols-3 gap-4">
        <div>
          <dt className="text-sm text-muted-foreground">Tabelle</dt>
          <dd className="font-display text-4xl font-bold leading-none tabular-nums">
            {team.table_position ? `${team.table_position}.` : "–"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Punkte</dt>
          <dd className="font-display text-4xl font-bold leading-none tabular-nums">{team.points ?? "–"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Tordifferenz</dt>
          <dd className="font-display text-4xl font-bold leading-none tabular-nums">{team.goal_difference ?? "–"}</dd>
        </div>
      </dl>
      {results.length > 0 && (
        <div className="mt-5 flex items-center gap-3">
          <span className="text-sm text-muted-foreground">
            Form<span className="sr-only">, ältestes Spiel zuerst</span>
          </span>
          <span className="flex gap-1">
            {results.map((r, i) => (
              <ResultMark key={i} result={r} />
            ))}
          </span>
        </div>
      )}
    </section>
  );
}

/** Die neuesten Trainingsideen aus den Spielberichten. */
export function TrainingFocus({ recs }: { recs: TrainingRecRow[] | undefined }) {
  if (!recs || recs.length === 0) return null;
  return (
    <section aria-labelledby="training-heading" className="rounded-md border border-border bg-card">
      <h2 id="training-heading" className="px-5 pt-5 font-display text-xl font-semibold md:px-6">Fürs Training</h2>
      <ul className="mt-2 divide-y divide-border">
        {recs.map((rec) => (
          <li key={rec.id}>
            <Link
              to={`/matches/${rec.match_id}?tab=training`}
              className="flex min-h-12 items-start gap-3 px-5 py-3 hover:bg-raised md:px-6"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold leading-snug text-foreground">{rec.title}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{rec.description}</p>
              </div>
              <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface ProcessingMatch {
  id: string;
  away_club_name?: string | null;
  processing_progress?: unknown;
}

/** Laufende Auswertung mit Fortschritt. */
export function AnalysisRunningRow({ match }: { match: ProcessingMatch }) {
  const progress = match.processing_progress as { percent?: number } | null | undefined;
  const pct = typeof progress?.percent === "number" ? Math.max(0, Math.min(100, Math.round(progress.percent))) : null;
  return (
    <Link
      to={`/matches/${match.id}/processing`}
      className="block rounded-md border border-border bg-card px-5 py-4 hover:bg-raised md:px-6"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[15px] text-foreground">
          <span className="font-semibold">Auswertung läuft</span>
          <span className="text-muted-foreground"> gegen {match.away_club_name ?? "Gegner"}</span>
        </p>
        {pct !== null && <span className="shrink-0 font-display text-lg font-bold tabular-nums">{pct} %</span>}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined} aria-label="Fortschritt der Auswertung">
        {pct !== null ? (
          <div className="h-full rounded-full bg-foreground transition-[width] duration-500" style={{ width: `${pct}%` }} />
        ) : (
          <div className="h-full w-full rounded-full bg-foreground/40 motion-safe:animate-pulse" />
        )}
      </div>
    </Link>
  );
}
