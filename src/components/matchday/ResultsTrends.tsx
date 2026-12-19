import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ClubHistoryMatch } from "@/hooks/use-match-engine";
import { findPatterns } from "@/lib/engine/match-engine";
import { resultOf } from "@/lib/match-result";
import { CardMarker, ResultMark } from "./primitives";
import { ReliabilityTag } from "./MatchNumbersBoard";

const de = (value: number, digits = 1) =>
  value.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });

const AXIS = { fontSize: 12, fill: "hsl(var(--muted-foreground))" };
const TOOLTIP = {
  contentStyle: { fontSize: 13, background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 6 },
  labelStyle: { color: "hsl(var(--foreground))" },
  itemStyle: { color: "hsl(var(--foreground))" },
};

/** Entwicklung aus echten Ergebnissen und Ereignissen – ohne KI-Schätzung. */
export function ResultsTrends({ history }: { history: ClubHistoryMatch[] }) {
  const games = history.filter((h) => h.numbers.score);
  const patterns = findPatterns(history.map((h) => ({ events: h.events, numbers: h.numbers })));

  if (games.length < 2) {
    return (
      <section aria-labelledby="results-heading" className="rounded-md border border-dashed border-border p-5 md:p-6">
        <h2 id="results-heading" className="font-display text-2xl font-semibold">Ergebnisse</h2>
        <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">
          Ab zwei ausgewerteten Spielen mit Ergebnis seht ihr hier, wie sich Punkte, Tore und Chancen entwickeln.
        </p>
      </section>
    );
  }

  const results = games.map((g) => resultOf(g.numbers.score!.us, g.numbers.score!.them)!);
  const wins = results.filter((r) => r === "S").length;
  const draws = results.filter((r) => r === "U").length;
  const losses = results.filter((r) => r === "N").length;
  const points = wins * 3 + draws;
  const goalsFor = games.reduce((s, g) => s + g.numbers.score!.us, 0);
  const goalsAgainst = games.reduce((s, g) => s + g.numbers.score!.them, 0);
  const withShots = games.filter((g) => g.numbers.shots.us.shots + g.numbers.shots.them.shots > 0);

  const chartData = games.map((g) => ({
    label: new Date(`${g.date}T12:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }),
    gegner: g.opponent ?? "Gegner",
    Tore: g.numbers.score!.us,
    Gegentore: g.numbers.score!.them,
    "xG wir": g.numbers.shots.us.shots > 0 ? g.numbers.shots.us.xg : null,
    "xG Gegner": g.numbers.shots.them.shots > 0 ? g.numbers.shots.them.xg : null,
  }));

  return (
    <section aria-labelledby="results-heading" className="space-y-5">
      <div className="rounded-md border border-border bg-card p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="results-heading" className="font-display text-2xl font-semibold">Ergebnisse</h2>
          <span className="text-sm text-muted-foreground">letzte {games.length} Spiele mit Ergebnis</span>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <dt className="text-sm text-muted-foreground">Punkte je Spiel</dt>
            <dd className="font-display text-4xl font-bold leading-none tabular-nums">{de(points / games.length, 2)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Bilanz</dt>
            <dd className="font-display text-4xl font-bold leading-none tabular-nums">
              {wins}-{draws}-{losses}
            </dd>
            <dd className="mt-1 text-xs text-muted-foreground">Siege, Remis, Niederlagen</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Tore je Spiel</dt>
            <dd className="font-display text-4xl font-bold leading-none tabular-nums">{de(goalsFor / games.length)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Gegentore je Spiel</dt>
            <dd className="font-display text-4xl font-bold leading-none tabular-nums">{de(goalsAgainst / games.length)}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap items-center gap-1" aria-label="Ergebnisse, ältestes zuerst">
          {results.map((r, i) => (
            <ResultMark key={i} result={r} />
          ))}
        </div>

        <h3 className="mt-6 font-display text-lg font-semibold">Tore und Gegentore je Spiel</h3>
        <div className="mt-2 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barGap={2} margin={{ left: -20, right: 4, top: 4 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
              <Tooltip {...TOOLTIP} cursor={{ fill: "hsl(var(--muted))" }} labelFormatter={(l, p) => `${l} gegen ${p?.[0]?.payload?.gegner ?? ""}`} />
              <Legend wrapperStyle={{ fontSize: 13 }} />
              <Bar dataKey="Tore" fill="hsl(var(--foreground))" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Gegentore" fill="hsl(var(--red-card))" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {withShots.length >= 3 && (
          <>
            <h3 className="mt-6 font-display text-lg font-semibold">Chancenqualität je Spiel (xG, Schätzung)</h3>
            <p className="text-sm text-muted-foreground">aus erfassten Abschlüssen, nur Spiele mit Ereignissen</p>
            <div className="mt-2 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ left: -20, right: 4, top: 4 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} />
                  <Tooltip {...TOOLTIP} formatter={(v: number) => de(v)} />
                  <Legend wrapperStyle={{ fontSize: 13 }} />
                  <Line type="linear" dataKey="xG wir" connectNulls stroke="hsl(var(--foreground))" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="linear" dataKey="xG Gegner" connectNulls stroke="hsl(var(--muted-foreground))" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      <div className="rounded-md border border-border bg-card p-5 md:p-6">
        <h2 className="font-display text-2xl font-semibold">Muster über eure Spiele</h2>
        {patterns.length === 0 ? (
          <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">
            Noch keine wiederkehrenden Muster. Sie erscheinen, sobald mindestens drei Spiele mit erfassten Ereignissen vorliegen und
            sich etwas wirklich wiederholt.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {patterns.map((p) => (
              <li key={p.id} className="flex gap-3 py-3">
                {p.level === "info" ? (
                  <span className="mt-1.5 h-2 w-3 shrink-0 rounded-full bg-win" aria-hidden="true" />
                ) : (
                  <CardMarker level={p.level} className="mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold leading-snug">{p.text}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{p.evidence}</p>
                  <ReliabilityTag reliability={p.reliability} className="mt-1" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
