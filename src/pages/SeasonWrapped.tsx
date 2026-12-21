import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Share2 } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { ClubStripe, ResultMark } from "@/components/matchday/primitives";
import { useSeasonReview } from "@/hooks/use-season-review";
import { localDateString } from "@/lib/dates";
import { reviewShareText, type Leader, type PhaseGoals, type ReviewGame, type SeasonReview } from "@/lib/season-review";
import { openWhatsAppShare } from "@/lib/share-whatsapp";
import { cn } from "@/lib/utils";

const longDate = (date: string | null) =>
  date ? new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }) : "";
const shortDate = (date: string | null) =>
  date ? new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" }) : "";
const decimal = (value: number, digits = 1) => value.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const times = (n: number) => (n === 0 ? "nie" : n === 1 ? "einmal" : `${n}-mal`);
/** "16.–30." → "zwischen der 16. und 30. Minute" */
const phaseText = (label: string) => {
  const [from, to] = label.split("–");
  return `zwischen der ${from} und ${to} Minute`;
};

/** Saison-Rückblick (Labs): Zahlen aus Ergebnissen, Tor-Ereignissen und Aufstellungen. */
export default function SeasonWrapped() {
  const { clubId, clubName } = useAuth();
  const [params, setParams] = useSearchParams();
  const { seasons, season, review, isLoading, isError, refetch } = useSeasonReview(clubId, params.get("saison"));
  const today = localDateString();
  const ongoing = !!season && season.to >= today;

  const chooseSeason = (key: string) => {
    const next = new URLSearchParams(params);
    if (key === seasons[0]?.key) next.delete("saison");
    else next.set("saison", key);
    setParams(next, { replace: true });
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-4xl space-y-6 pb-8">
        <Link to="/labs" className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Labs
        </Link>

        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl font-bold leading-none">Saison-Rückblick</h1>
            {season && (
              <p className="mt-2 text-[15px] text-muted-foreground">
                Saison {season.label}, {ongoing ? `Stand ${longDate(today)}` : "abgeschlossen"}
              </p>
            )}
          </div>
          {review && review.games > 0 && season && (
            <Button variant="outline" className="h-11" onClick={() => openWhatsAppShare(reviewShareText(review, season, clubName, ongoing))}>
              <Share2 className="mr-2 h-4 w-4" aria-hidden="true" /> Per WhatsApp teilen
            </Button>
          )}
        </header>

        {seasons.length > 1 && (
          <div role="group" aria-label="Saison wählen" className="flex flex-wrap gap-2">
            {seasons.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={s.key === season?.key}
                onClick={() => chooseSeason(s.key)}
                className={cn(
                  "h-11 rounded-md border px-4 text-sm font-medium tabular-nums",
                  s.key === season?.key ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        {isError ? (
          <div className="rounded-md border border-border bg-card p-4">
            <p className="font-medium">Der Rückblick konnte nicht geladen werden.</p>
            <p className="mt-1 text-[15px] text-muted-foreground">Prüf die Verbindung und versuch es noch einmal.</p>
            <Button variant="outline" className="mt-3 h-11" onClick={refetch}>
              Erneut laden
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Rückblick wird geladen">
            <div className="h-40 animate-pulse rounded-md bg-muted" />
            <div className="h-24 animate-pulse rounded-md bg-muted" />
            <div className="h-48 animate-pulse rounded-md bg-muted" />
          </div>
        ) : !review || review.games === 0 ? (
          <div className="rounded-md border border-dashed border-border p-6">
            <p className="font-display text-xl font-semibold">Noch kein Spiel mit Ergebnis</p>
            <p className="mt-1 max-w-prose text-[15px] text-muted-foreground">
              Sobald ein Spiel abgeschlossen und das Ergebnis eingetragen ist, steht hier eure Saison in Zahlen.
            </p>
            <Button asChild className="mt-4 h-11">
              <Link to="/matches/new">Spiel anlegen</Link>
            </Button>
          </div>
        ) : (
          <ReviewBody review={review} />
        )}
      </div>
    </AppLayout>
  );
}

function ReviewBody({ review }: { review: SeasonReview }) {
  const perGame = review.games > 0 ? review.points / review.games : 0;
  return (
    <>
      <section aria-label="Saison in Zahlen" className="overflow-hidden rounded-md border border-border bg-ink text-chalk">
        <ClubStripe />
        <div className="space-y-5 p-5 md:p-7">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            <BigNumber label={review.games === 1 ? "Spiel" : "Spiele"} value={String(review.games)} />
            <BigNumber label="Siege, Remis, Niederlagen" value={`${review.wins}-${review.draws}-${review.losses}`} />
            <BigNumber label="Tore" value={`${review.goalsFor}:${review.goalsAgainst}`} />
            <BigNumber label={review.points === 1 ? "Punkt" : "Punkte"} value={String(review.points)} />
          </dl>
          <div>
            <p className="text-sm text-chalk/70">Alle Spiele der Reihe nach</p>
            <ol className="mt-2 flex flex-wrap gap-1.5" aria-label="Ergebnisse der Reihe nach">
              {review.results.map((g) => (
                <li key={g.matchId} title={`${shortDate(g.date)}: ${g.us}:${g.them} gegen ${g.opponent}`}>
                  <ResultMark result={g.result} className="h-7 w-7" />
                </li>
              ))}
            </ol>
          </div>
          <p className="text-[15px] text-chalk/80">
            {decimal(perGame)} Punkte pro Spiel, {review.goalsFor - review.goalsAgainst >= 0 ? "+" : ""}
            {review.goalsFor - review.goalsAgainst} Tordifferenz
            {review.withoutScore > 0 && (
              <span className="block text-sm text-chalk/60">
                {review.withoutScore === 1 ? "Ein abgeschlossenes Spiel hat" : `${review.withoutScore} abgeschlossene Spiele haben`} noch kein Ergebnis und
                {review.withoutScore === 1 ? " zählt" : " zählen"} nicht mit.
              </span>
            )}
          </p>
        </div>
      </section>

      <section aria-labelledby="records-heading" className="space-y-3">
        <h2 id="records-heading" className="font-display text-2xl font-bold">Bestwerte</h2>
        <dl className="grid divide-y divide-border overflow-hidden rounded-md border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Record label="Höchster Sieg" value={review.bestWin ? `${review.bestWin.us}:${review.bestWin.them}` : "–"} note={review.bestWin ? winNote(review.bestWin) : "Noch kein Sieg"} />
          <Record
            label="Ohne Niederlage in Folge"
            value={String(review.longestUnbeaten)}
            note={review.longestUnbeaten === 1 ? "Spiel" : "Spiele"}
          />
          <Record label="Ohne Gegentor" value={String(review.cleanSheets)} note={review.cleanSheets === 1 ? "Spiel" : "Spiele"} />
        </dl>
      </section>

      {review.goalTiming && <GoalTiming timing={review.goalTiming} />}

      {review.turnarounds && (
        <section aria-labelledby="turns-heading" className="space-y-3">
          <h2 id="turns-heading" className="font-display text-2xl font-bold">Spielverläufe</h2>
          <dl className="grid divide-y divide-border overflow-hidden rounded-md border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <Record label="Nach Rückstand noch gepunktet" value={times(review.turnarounds.pointsAfterBehind)} />
            <Record label="Führung nicht ins Ziel gebracht" value={times(review.turnarounds.leadsLost)} />
          </dl>
          <p className="text-sm text-muted-foreground">
            Aus {review.turnarounds.basis} {review.turnarounds.basis === 1 ? "Spiel" : "Spielen"}, in denen jedes Tor mit Minute eingetragen ist.
          </p>
        </section>
      )}

      <section aria-labelledby="players-heading" className="space-y-3">
        <h2 id="players-heading" className="font-display text-2xl font-bold">Spieler</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <LeaderList title="Tore" leaders={review.scorers} unit={(v) => (v === 1 ? "Tor" : "Tore")} empty="Noch keine Torschützen eingetragen." />
          <LeaderList title="Vorlagen" leaders={review.assisters} unit={(v) => (v === 1 ? "Vorlage" : "Vorlagen")} empty="Noch keine Vorlagen eingetragen." />
          <LeaderList
            title="Einsätze"
            leaders={review.appearances?.leaders ?? []}
            unit={(v) => (v === 1 ? "Spiel" : "Spiele")}
            empty="Noch keine Aufstellungen eingetragen."
            note={review.appearances ? `Aus ${review.appearances.basis} ${review.appearances.basis === 1 ? "Aufstellung" : "Aufstellungen"}.` : undefined}
          />
        </div>
      </section>

      {review.estimates && (
        <details className="group rounded-md border border-border bg-card">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium">
            Laufwerte, grob geschätzt
            <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="space-y-4 border-t border-border px-4 py-4">
            <p className="max-w-prose text-[15px] text-muted-foreground">
              Aus Einzelbildern im Abstand von 15 bis 60 Sekunden geschätzt. Das ist eine grobe Richtung, kein Messwert, und taugt nicht für
              Vergleiche zwischen Spielern. Nur Spieler mit Einwilligung.
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <LeaderList title="Laufstrecke pro Spiel" leaders={review.estimates.km} unit={() => "km"} prefix="ca." format={(v) => decimal(v)} empty="Zu wenige Spiele mit Werten." />
              <LeaderList title="Höchstes Tempo" leaders={review.estimates.speed} unit={() => "km/h"} prefix="ca." empty="Keine Werte." />
            </div>
          </div>
        </details>
      )}
    </>
  );
}

function winNote(game: ReviewGame) {
  return `gegen ${game.opponent}${game.date ? `, ${longDate(game.date)}` : ""}`;
}

function BigNumber({ label, value }: { label: string; value: string }) {
  return (
    // Zahl oben, Beschriftung darunter; im Quelltext steht die Beschriftung zuerst (dt vor dd).
    <div className="flex flex-col-reverse">
      <dt className="mt-1.5 text-sm text-chalk/70">{label}</dt>
      <dd className="font-display text-5xl font-bold leading-none tabular-nums">{value}</dd>
    </div>
  );
}

function Record({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-display text-3xl font-bold leading-tight tabular-nums">{value}</dd>
      {note && <dd className="text-sm text-muted-foreground">{note}</dd>}
    </div>
  );
}

function GoalTiming({ timing }: { timing: NonNullable<SeasonReview["goalTiming"]> }) {
  const max = Math.max(1, ...timing.phases.map((p) => Math.max(p.for, p.against)));
  return (
    <section aria-labelledby="timing-heading" className="space-y-3">
      <h2 id="timing-heading" className="font-display text-2xl font-bold">Wann die Tore fallen</h2>
      {!timing.reliable ? (
        <p className="rounded-md border border-dashed border-border p-4 text-[15px] text-muted-foreground">
          Erst {timing.withMinute} von {timing.total} Toren haben eine Minute. Tragt Tore und Gegentore beim Spiel im Live-Ticker ein, dann zeigt sich hier,
          in welchen Phasen ihr trefft und wann ihr Gegentore bekommt.
        </p>
      ) : (
        <>
          <div className="space-y-1 text-[15px]">
            <p>{`Vor der Pause ${timing.halves.first.for}:${timing.halves.first.against} Tore, nach der Pause ${timing.halves.second.for}:${timing.halves.second.against}.`}</p>
            {timing.strongest && (
              <p>
                Am häufigsten trefft ihr {phaseText(timing.strongest.label)} ({timing.strongest.for} {timing.strongest.for === 1 ? "Tor" : "Tore"}).
              </p>
            )}
            {timing.weakest && (
              <p>
                Die meisten Gegentore fallen {phaseText(timing.weakest.label)} ({timing.weakest.against}).
              </p>
            )}
          </div>
          <div className="overflow-hidden rounded-md border border-border bg-card">
            <div className="flex gap-4 border-b border-border px-4 py-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-win" /> Eigene Tore
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-red-card" /> Gegentore
              </span>
            </div>
            <ul className="divide-y divide-border">
              {timing.phases.map((p) => (
                <PhaseRow key={p.label} phase={p} max={max} />
              ))}
            </ul>
          </div>
          <p className="text-sm text-muted-foreground">
            Aus {timing.withMinute} von {timing.total} Toren mit eingetragener Minute.
          </p>
        </>
      )}
    </section>
  );
}

function PhaseRow({ phase, max }: { phase: PhaseGoals; max: number }) {
  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3 px-4 py-2.5">
      <span className="text-sm tabular-nums text-muted-foreground">{phase.label.replace("–", " bis ")}</span>
      <div className="space-y-1" role="img" aria-label={`${phase.for} eigene Tore, ${phase.against} Gegentore`}>
        <Bar value={phase.for} max={max} className="bg-win" />
        <Bar value={phase.against} max={max} className="bg-red-card" />
      </div>
    </li>
  );
}

function Bar({ value, max, className }: { value: number; max: number; className: string }) {
  return (
    <div className="flex items-center gap-2" aria-hidden="true">
      <div className="h-2.5 flex-1 overflow-hidden rounded-[2px] bg-muted">
        <div className={cn("h-full rounded-[2px]", className)} style={{ width: `${(value / max) * 100}%` }} />
      </div>
      <span className="w-5 text-right text-sm font-medium tabular-nums">{value}</span>
    </div>
  );
}

function LeaderList({
  title,
  leaders,
  unit,
  empty,
  note,
  prefix,
  format = (v) => String(v),
}: {
  title: string;
  leaders: Leader[];
  unit: (value: number) => string;
  empty: string;
  note?: string;
  prefix?: string;
  format?: (value: number) => string;
}) {
  return (
    <div className="rounded-md border border-border bg-card">
      <h3 className="border-b border-border px-4 py-2.5 font-display text-xl font-semibold">{title}</h3>
      {leaders.length === 0 ? (
        <p className="px-4 py-3 text-[15px] text-muted-foreground">{empty}</p>
      ) : (
        <ol className="divide-y divide-border">
          {leaders.map((l, i) => (
            <li key={l.key} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-5 shrink-0 font-display text-lg font-bold tabular-nums text-muted-foreground">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{l.name}</span>
              <span className="shrink-0 text-[15px] tabular-nums">
                {prefix ? `${prefix} ` : ""}
                <span className="font-semibold">{format(l.value)}</span> {unit(l.value)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {note && <p className="border-t border-border px-4 py-2 text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}
