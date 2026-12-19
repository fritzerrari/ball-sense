import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { normalizeSeasonPayload } from "@/lib/season-payload";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { ResultMark } from "@/components/matchday/primitives";
import type { MatchResult } from "@/lib/match-result";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/*
 * Liga-Ansicht der Saison: Tabelle, Spielplan, nächster Gegner, Torjäger, News.
 * Daten kommen aus der Funktion season-hub (API-Football, fussball.de, OpenLigaDB oder eigene Spiele).
 */

type FixtureRow = {
  fixture_id?: string | number;
  date?: string;
  is_home?: boolean;
  opponent?: string;
  opponent_logo?: string | null;
  our_goals?: number | null;
  their_goals?: number | null;
  result?: "W" | "D" | "L" | null;
  matchday?: number | null;
  ai_briefing?: unknown;
};

type StandingRow = {
  rank?: number | null;
  team_name?: string;
  team_logo?: string | null;
  is_us?: boolean;
  matches?: number;
  won?: number;
  draw?: number;
  lost?: number;
  goals_for?: number;
  goals_against?: number;
  goal_diff?: number;
  points?: number;
  form?: string;
};

type SeasonData = {
  club: { name: string; league?: string | null };
  season?: number;
  source?: string;
  standings: StandingRow[];
  our_rank?: StandingRow | null;
  last_results: FixtureRow[];
  upcoming: FixtureRow[];
  next_match?: (FixtureRow & { ai_briefing?: unknown }) | null;
  top_scorers?: Array<{ name: string; team?: string; goals?: number; assists?: number; photo?: string }>;
  injuries?: Array<{ player: string; type?: string; reason?: string }>;
  club_news?: Array<{ title: string; date?: string | null; summary?: string; url?: string | null }>;
  club_website_url?: string;
  source_url?: string;
  note?: string;
  generated_at?: string;
};


type Section = "next" | "table" | "schedule" | "scorers" | "news";

const SECTIONS: { key: Section; label: string }[] = [
  { key: "next", label: "Nächster Gegner" },
  { key: "table", label: "Tabelle" },
  { key: "schedule", label: "Spielplan" },
  { key: "scorers", label: "Torjäger und Ausfälle" },
  { key: "news", label: "Vereins-News" },
];

const SOURCE_LABEL: Record<string, string> = {
  "api-football": "API-Football",
  "fussball-de": "fussball.de",
  openligadb: "OpenLigaDB",
  "own-history": "eure eigenen Spiele",
};

function toResult(r: FixtureRow["result"]): MatchResult | null {
  return r === "W" ? "S" : r === "D" ? "U" : r === "L" ? "N" : null;
}

function shortDate(date?: string) {
  if (!date) return { day: "–", month: "offen" };
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return { day: "–", month: "offen" };
  return { day: String(d.getDate()), month: d.toLocaleDateString("de-DE", { month: "short" }) };
}

function FixtureList({ fixtures, showResult, empty }: { fixtures: FixtureRow[]; showResult?: boolean; empty: string }) {
  if (fixtures.length === 0) return <p className="py-4 text-[15px] text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
      {fixtures.map((f, i) => {
        const date = shortDate(f.date);
        const result = toResult(f.result);
        return (
          <li key={`${f.fixture_id ?? i}`} className="flex min-h-16 items-center gap-4 px-4 py-3">
            <span className="flex w-10 shrink-0 flex-col items-center leading-none">
              <span className="font-display text-2xl font-bold tabular-nums">{date.day}</span>
              <span className="mt-1 text-xs text-muted-foreground">{date.month}</span>
            </span>
            {f.opponent_logo && <img src={f.opponent_logo} alt="" className="h-7 w-7 shrink-0 object-contain" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-xl font-semibold leading-tight">{f.opponent ?? "Gegner offen"}</span>
              <span className="block text-sm text-muted-foreground">
                {f.is_home ? "Zu Hause" : "Auswärts"}
                {f.matchday ? `, ${f.matchday}. Spieltag` : ""}
              </span>
            </span>
            {showResult && f.our_goals != null && f.their_goals != null && (
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="font-display text-xl font-bold tabular-nums" aria-label={`Ergebnis ${f.our_goals} zu ${f.their_goals}`}>
                  {f.our_goals}:{f.their_goals}
                </span>
                {result && <ResultMark result={result} />}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function StandingsTable({ standings, source, sourceUrl }: { standings: StandingRow[]; source?: string; sourceUrl?: string }) {
  if (standings.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border p-6">
        <p className="font-display text-xl font-semibold">Keine Tabelle verfügbar</p>
        <p className="mt-1 text-[15px] text-muted-foreground">
          {source === "fussball-de"
            ? "fussball.de zeigt Tabellen in einem Widget, das sich nicht auslesen lässt. Die letzten Ergebnisse kommen trotzdem."
            : "Hinterlege in den Einstellungen deine Liga oder verbinde eine Datenquelle."}
        </p>
        {sourceUrl && (
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline underline-offset-4">
            Liga auf fussball.de ansehen <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-md border border-border bg-card">
      <table className="w-full min-w-[32rem] text-[15px]">
        <caption className="sr-only">Tabelle der Liga</caption>
        <thead className="border-b border-border text-sm text-muted-foreground">
          <tr>
            <th scope="col" className="w-10 px-3 py-2.5 text-right font-medium">Pl.</th>
            <th scope="col" className="px-3 py-2.5 text-left font-medium">Mannschaft</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium" title="Spiele">Sp.</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium" title="Siege, Unentschieden, Niederlagen">S-U-N</th>
            <th scope="col" className="px-2 py-2.5 text-right font-medium">Tore</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Pkt.</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {standings.map((row, i) => (
            <tr key={`${row.team_name}-${i}`} className={cn(row.is_us && "bg-raised font-semibold")} aria-current={row.is_us ? "true" : undefined}>
              <td className="relative px-3 py-2.5 text-right tabular-nums">
                {row.is_us && <span aria-hidden="true" className="absolute inset-y-1 left-0 w-[3px] rounded-full bg-club" />}
                {row.rank}
              </td>
              <td className="px-3 py-2.5">
                <span className="flex items-center gap-2">
                  {row.team_logo && <img src={row.team_logo} alt="" className="h-5 w-5 object-contain" />}
                  <span className="truncate">{row.team_name}</span>
                  {row.is_us && <span className="sr-only">(ihr)</span>}
                </span>
              </td>
              <td className="px-2 py-2.5 text-right tabular-nums">{row.matches}</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{row.won}-{row.draw}-{row.lost}</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{row.goals_for}:{row.goals_against}</td>
              <td className="px-3 py-2.5 text-right font-display text-lg font-bold tabular-nums">{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type BriefingItem = { title?: string; description?: string; severity?: string; player_name?: string; recommendation?: string; reasoning?: string };
type BriefingData = {
  recommended_formation?: string;
  set_piece_plan?: string;
  confidence_note?: string;
  opponent_warnings?: BriefingItem[];
  own_risk_factors?: BriefingItem[];
  lineup_suggestions?: BriefingItem[];
};

function BriefingView({ briefing }: { briefing: unknown }) {
  const raw = briefing as { preparation?: { preparation_data?: unknown }; preparation_data?: unknown } | string | null;
  const data = (typeof raw === "object" && raw ? raw.preparation?.preparation_data ?? raw.preparation_data ?? raw : raw) as BriefingData | string | null;
  if (!data) return null;
  if (typeof data === "string") return <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{data}</p>;

  const list = (items: BriefingItem[] | undefined, title: string, marker?: (item: BriefingItem) => "red" | "yellow" | null) =>
    Array.isArray(items) && items.length > 0 ? (
      <div className="space-y-2">
        <h4 className="font-display text-lg font-semibold">{title}</h4>
        <ul className="divide-y divide-border border-y border-border">
          {items.map((item, i) => {
            const level = marker?.(item) ?? null;
            return (
              <li key={i} className="flex gap-3 py-3">
                {level && <span aria-hidden="true" className={cn("mt-1 inline-block h-4 w-3 shrink-0 -rotate-6 rounded-[2px]", level === "red" ? "bg-red-card" : "bg-yellow-card")} />}
                <span>
                  <span className="block font-medium">
                    {item.title ?? item.player_name}
                    {item.recommendation && <span className="font-normal text-muted-foreground">, {item.recommendation === "start" ? "Startelf" : item.recommendation === "bench" ? "Bank" : item.recommendation}</span>}
                  </span>
                  <span className="mt-0.5 block text-[15px] text-muted-foreground">{item.description ?? item.reasoning}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    ) : null;

  return (
    <div className="space-y-5">
      {(data.recommended_formation || data.set_piece_plan) && (
        <div className="space-y-2">
          {data.recommended_formation && (
            <p className="text-[15px]">
              Vorschlag für die Grundordnung: <span className="font-display text-xl font-bold">{data.recommended_formation}</span>
            </p>
          )}
          {data.set_piece_plan && <p className="text-[15px] leading-relaxed">{data.set_piece_plan}</p>}
        </div>
      )}
      {list(data.opponent_warnings, "Darauf achten", (w) => (w.severity === "high" ? "red" : w.severity === "medium" ? "yellow" : null))}
      {list(data.own_risk_factors, "Eigene Risiken")}
      {list(data.lineup_suggestions, "Aufstellung")}
      {data.confidence_note && <p className="text-sm text-muted-foreground">{data.confidence_note}</p>}
    </div>
  );
}

export function LeagueView() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [section, setSection] = useState<Section | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["season-hub", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("season-hub", { body: {} });
      if (error) throw error;
      return data as { cached: boolean; data?: SeasonData; source?: string; fetched_at?: string };
    },
    enabled: !!user,
    staleTime: 60 * 60 * 1000,
  });

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const { data, error } = await supabase.functions.invoke("season-hub", { body: { force: true } });
      if (error) throw error;
      qc.setQueryData(["season-hub", user?.id], data);
      toast.success("Liga-Daten aktualisiert");
    } catch (e) {
      toast.error("Aktualisieren hat nicht geklappt", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setRefreshing(false);
    }
  }

  // Unvollständige Antworten absichern (fehlende Listen führten früher zu einem Absturz).
  const payload = normalizeSeasonPayload<SeasonData>(data);
  const source = data?.source ?? payload?.source;
  const fetchedAt = data?.fetched_at ?? payload?.generated_at;

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-24 animate-pulse rounded-md bg-muted" />
        <div className="h-64 animate-pulse rounded-md bg-muted" />
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="rounded-md border border-dashed border-border p-6">
        <p className="font-display text-xl font-semibold">Liga-Daten nicht verfügbar</p>
        <p className="mt-1 text-[15px] text-muted-foreground">{error instanceof Error ? error.message : "Bitte später erneut versuchen."}</p>
        <Button variant="outline" className="mt-4 h-11" onClick={handleRefresh} disabled={refreshing}>
          {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />}
          Erneut laden
        </Button>
      </div>
    );
  }

  const rank = payload.our_rank;
  const active: Section = section ?? (payload.next_match ? "next" : "schedule");
  const formChars = (rank?.form || payload.last_results.map((r) => r.result ?? "").join("")).split("").slice(-10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Quelle: {SOURCE_LABEL[source ?? ""] ?? "unbekannt"}
          {fetchedAt ? `, Stand ${new Date(fetchedAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}` : ""}
        </p>
        <Button variant="outline" className="h-11" onClick={handleRefresh} disabled={refreshing}>
          <RefreshCw className={cn("mr-2 h-4 w-4", refreshing && "animate-spin")} aria-hidden="true" /> Aktualisieren
        </Button>
      </div>

      {payload.note && (
        <aside className="flex items-start gap-3 rounded-md border border-border bg-raised p-4">
          <span aria-hidden="true" className="mt-0.5 inline-block h-5 w-3.5 shrink-0 -rotate-6 rounded-[2px] bg-yellow-card" />
          <p className="text-[15px]">{payload.note}. Für Tabelle und Spielplan hinterlege in den Einstellungen eure Liga.</p>
        </aside>
      )}

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-4">
        {[
          { label: "Tabellenplatz", value: rank?.rank ? `${rank.rank}.` : "–", sub: rank?.points != null ? `${rank.points} Punkte` : null },
          { label: "Siege, Remis, Niederlagen", value: `${rank?.won ?? 0}-${rank?.draw ?? 0}-${rank?.lost ?? 0}`, sub: `${rank?.matches ?? 0} Spiele` },
          { label: "Tore", value: `${rank?.goals_for ?? 0}:${rank?.goals_against ?? 0}`, sub: rank?.goal_diff != null ? `Differenz ${rank.goal_diff > 0 ? "+" : ""}${rank.goal_diff}` : null },
          { label: "Form", value: null, sub: null },
        ].map((tile) => (
          <div key={tile.label} className="flex flex-col-reverse justify-end gap-1 bg-card p-4">
            <dt className="text-sm text-muted-foreground">
              {tile.label}
              {tile.sub && <span className="block text-xs">{tile.sub}</span>}
            </dt>
            <dd className="font-display text-3xl font-bold leading-none tabular-nums">
              {tile.value ?? (
                formChars.length > 0 ? (
                  <span className="flex flex-wrap gap-1">
                    {formChars.slice(-5).map((c, i) => {
                      const r = toResult(c as FixtureRow["result"]);
                      return r ? <ResultMark key={i} result={r} /> : null;
                    })}
                  </span>
                ) : (
                  "–"
                )
              )}
            </dd>
          </div>
        ))}
      </dl>

      <div role="group" aria-label="Bereich der Liga-Ansicht" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={active === s.key}
            onClick={() => setSection(s.key)}
            className={cn(
              "h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors",
              active === s.key ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {active === "next" && (
        payload.next_match ? (
          <section aria-labelledby="league-next" className="space-y-5 rounded-md border border-border bg-card p-5">
            <div className="flex items-center gap-4">
              {payload.next_match.opponent_logo && <img src={payload.next_match.opponent_logo} alt="" className="h-14 w-14 shrink-0 object-contain" />}
              <div className="min-w-0">
                <h3 id="league-next" className="font-display text-3xl font-bold leading-tight">{payload.next_match.opponent ?? "Gegner offen"}</h3>
                <p className="mt-1 text-[15px] text-muted-foreground">
                  {payload.next_match.date ? new Date(payload.next_match.date).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" }) : "Termin offen"},{" "}
                  {payload.next_match.is_home ? "zu Hause" : "auswärts"}
                </p>
              </div>
            </div>
            {payload.next_match.ai_briefing ? (
              <div className="border-t border-border pt-5">
                <BriefingView briefing={payload.next_match.ai_briefing} />
              </div>
            ) : null}
          </section>
        ) : (
          <FixtureList fixtures={payload.last_results.slice(0, 5)} showResult empty="Kein nächstes Spiel terminiert." />
        )
      )}

      {active === "table" && <StandingsTable standings={payload.standings} source={payload.source} sourceUrl={payload.source_url} />}

      {active === "schedule" && (
        <div className="space-y-5">
          <section className="space-y-2" aria-labelledby="league-upcoming">
            <h3 id="league-upcoming" className="font-display text-xl font-semibold">Kommende Spiele</h3>
            <FixtureList fixtures={payload.upcoming} empty="Keine kommenden Spiele." />
          </section>
          <section className="space-y-2" aria-labelledby="league-results">
            <h3 id="league-results" className="font-display text-xl font-semibold">Letzte Ergebnisse</h3>
            <FixtureList fixtures={payload.last_results} showResult empty="Noch keine Ergebnisse." />
          </section>
        </div>
      )}

      {active === "scorers" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="space-y-2" aria-labelledby="league-scorers">
            <h3 id="league-scorers" className="font-display text-xl font-semibold">Torjäger der Liga</h3>
            {(payload.top_scorers ?? []).length === 0 ? (
              <p className="py-4 text-[15px] text-muted-foreground">Keine Daten verfügbar.</p>
            ) : (
              <ol className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                {payload.top_scorers!.slice(0, 10).map((s, i) => (
                  <li key={`${s.name}-${i}`} className="flex min-h-14 items-center gap-3 px-4 py-2">
                    <span className="w-6 text-right font-display text-lg font-bold tabular-nums text-muted-foreground">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{s.name}</span>
                      {s.team && <span className="block truncate text-sm text-muted-foreground">{s.team}</span>}
                    </span>
                    <span className="font-display text-xl font-bold tabular-nums">{s.goals ?? 0}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="space-y-2" aria-labelledby="league-injuries">
            <h3 id="league-injuries" className="font-display text-xl font-semibold">Eigene Ausfälle</h3>
            {(payload.injuries ?? []).length === 0 ? (
              <p className="py-4 text-[15px] text-muted-foreground">Keine bekannten Ausfälle.</p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                {payload.injuries!.map((inj, i) => (
                  <li key={`${inj.player}-${i}`} className="px-4 py-3">
                    <span className="block font-medium">{inj.player}</span>
                    <span className="block text-sm text-muted-foreground">{inj.reason ?? inj.type}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {active === "news" && (
        <section className="space-y-2" aria-labelledby="league-news">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="league-news" className="font-display text-xl font-semibold">Vereins-News</h3>
            {payload.club_website_url && (
              <a href={payload.club_website_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4">
                Zur Vereinsseite <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
          </div>
          {(payload.club_news ?? []).length === 0 ? (
            <p className="py-4 text-[15px] text-muted-foreground">Keine News gefunden. Die Adresse der Vereinsseite lässt sich im Admin-Bereich hinterlegen.</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
              {payload.club_news!.map((n, i) => (
                <li key={`${n.title}-${i}`} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-medium">{n.title}</span>
                    {n.date && <span className="shrink-0 text-sm text-muted-foreground">{new Date(n.date).toLocaleDateString("de-DE")}</span>}
                  </div>
                  {n.summary && <p className="mt-1 text-[15px] text-muted-foreground">{n.summary}</p>}
                  {n.url && (
                    <a href={n.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4">
                      Weiterlesen <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
