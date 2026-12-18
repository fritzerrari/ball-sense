import AppLayout from "@/components/AppLayout";
import { Link } from "react-router-dom";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MoreVertical, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useMatches, useDeleteMatch } from "@/hooks/use-matches";
import { useAuth } from "@/components/AuthProvider";
import { SkeletonTable } from "@/components/SkeletonCard";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { supabase } from "@/integrations/supabase/client";
import { formatGrade, resultOf } from "@/lib/match-result";
import { ResultMark } from "@/components/matchday/primitives";
import { cn } from "@/lib/utils";

type Filter = "all" | "done" | "active" | "planned" | "training";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Alle" },
  { key: "done", label: "Ausgewertet" },
  { key: "active", label: "In Arbeit" },
  { key: "planned", label: "Geplant" },
  { key: "training", label: "Training" },
];

const ACTIVE_STATUSES = ["live", "tracking", "recording", "processing"];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Zeilen aus useMatches (Supabase-Typen mit Join)
type MatchRow = any;

function timestampOf(match: MatchRow): number {
  return new Date(`${match.date}T${match.kickoff ?? "12:00:00"}`).getTime();
}

function matchesFilter(match: MatchRow, filter: Filter): boolean {
  const isTraining = match.match_type === "training";
  switch (filter) {
    case "done":
      return match.status === "done";
    case "active":
      return ACTIVE_STATUSES.includes(match.status);
    case "planned":
      return !isTraining && match.status !== "done" && !ACTIVE_STATUSES.includes(match.status) && timestampOf(match) >= Date.now();
    case "training":
      return isTraining;
    default:
      return true;
  }
}

/** Noten aller ausgewerteten Spiele in einer Abfrage. */
function useGrades(matchIds: string[]) {
  return useQuery({
    queryKey: ["match-grades", matchIds],
    enabled: matchIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("report_sections")
        .select("match_id, content")
        .eq("section_type", "match_rating")
        .in("match_id", matchIds);
      if (error) throw error;
      const grades: Record<string, string> = {};
      for (const row of data ?? []) {
        try {
          const grade = formatGrade(JSON.parse(row.content)?.overall);
          if (grade) grades[row.match_id] = grade;
        } catch {
          /* Abschnitt ohne gültige Note */
        }
      }
      return grades;
    },
  });
}

function StatusCell({ match, grade }: { match: MatchRow; grade?: string }) {
  if (match.status === "done") {
    const result = resultOf(match.home_score, match.away_score);
    return (
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-1.5">
          {typeof match.home_score === "number" && typeof match.away_score === "number" ? (
            <span className="flex items-center gap-0.5" aria-label={`Ergebnis ${match.home_score} zu ${match.away_score}`}>
              <span className="flex h-8 w-7 items-center justify-center rounded-[3px] bg-ink font-display text-xl font-bold tabular-nums text-chalk">{match.home_score}</span>
              <span className="flex h-8 w-7 items-center justify-center rounded-[3px] bg-ink font-display text-xl font-bold tabular-nums text-chalk">{match.away_score}</span>
            </span>
          ) : null}
          {result && <ResultMark result={result} />}
        </div>
        {grade && <span className="text-xs text-muted-foreground">Note <span className="font-semibold tabular-nums text-foreground">{grade}</span></span>}
      </div>
    );
  }
  if (match.status === "processing") {
    const pct = typeof match.processing_progress?.percent === "number" ? Math.round(match.processing_progress.percent) : null;
    return (
      <div className="flex w-24 flex-col items-end gap-1.5">
        <span className="text-sm font-semibold text-foreground">Auswertung{pct !== null ? ` ${pct} %` : ""}</span>
        <span className="h-1 w-full overflow-hidden rounded-full bg-muted">
          <span className={cn("block h-full rounded-full", pct !== null ? "bg-foreground" : "w-full bg-foreground/40 motion-safe:animate-pulse")} style={pct !== null ? { width: `${pct}%` } : undefined} />
        </span>
      </div>
    );
  }
  if (["live", "tracking", "recording"].includes(match.status)) {
    return (
      <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <span className="h-2.5 w-2.5 rounded-full bg-red-card motion-safe:animate-pulse" aria-hidden="true" />
        Live
      </span>
    );
  }
  if (match.status === "failed") {
    return <span className="text-sm font-semibold text-red-card">Auswertung fehlgeschlagen</span>;
  }
  return (
    <span className="text-sm text-muted-foreground">
      {timestampOf(match) >= Date.now() ? "Geplant" : "Nicht aufgezeichnet"}
      {match.kickoff ? <span className="block text-right tabular-nums text-foreground">{String(match.kickoff).slice(0, 5)} Uhr</span> : null}
    </span>
  );
}

export default function Matches() {
  const { clubName } = useAuth();
  const { data: matches, isLoading } = useMatches();
  const deleteMatch = useDeleteMatch();
  const [filter, setFilter] = useState<Filter>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const doneIds = useMemo(() => (matches ?? []).filter((m) => m.status === "done").map((m) => m.id), [matches]);
  const { data: grades } = useGrades(doneIds);

  const counts = useMemo(() => {
    const list = matches ?? [];
    return Object.fromEntries(FILTERS.map((f) => [f.key, list.filter((m) => matchesFilter(m, f.key)).length])) as Record<Filter, number>;
  }, [matches]);

  const groups = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const list = (matches ?? [])
      .filter((m) => matchesFilter(m, filter))
      .filter((m) => {
        if (!query) return true;
        return [m.away_club_name, m.fields?.name, m.match_type === "training" ? "training" : "spiel"]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => timestampOf(b) - timestampOf(a));

    const byMonth = new Map<string, MatchRow[]>();
    for (const m of list) {
      const key = new Date(`${m.date}T12:00:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
      byMonth.set(key, [...(byMonth.get(key) ?? []), m]);
    }
    return [...byMonth.entries()];
  }, [matches, filter, searchTerm]);

  const total = groups.reduce((n, [, items]) => n + items.length, 0);

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-end justify-between gap-4">
          <h1 className="font-display text-4xl font-bold leading-none">Spiele</h1>
          <Button asChild className="hidden h-11 sm:inline-flex">
            <Link to="/matches/new"><Plus className="mr-1.5 h-5 w-5" aria-hidden="true" /> Spiel anlegen</Link>
          </Button>
        </div>

        <div className="space-y-3">
          <label className="relative block">
            <span className="sr-only">Spiele durchsuchen</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Gegner oder Platz suchen"
              className="h-12 w-full rounded-md border border-input bg-card pl-10 pr-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <div role="tablist" aria-label="Spiele filtern" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  "flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors",
                  filter === f.key
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
                <span className={cn("tabular-nums", filter === f.key ? "text-background/70" : "text-muted-foreground/80")}>{counts[f.key] ?? 0}</span>
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <SkeletonTable rows={5} cols={3} />
        ) : total === 0 ? (
          <div className="rounded-md border border-dashed border-border p-8 text-center">
            <p className="font-display text-2xl font-semibold">
              {(matches ?? []).length === 0 ? "Noch keine Spiele" : "Nichts gefunden"}
            </p>
            <p className="mx-auto mt-2 max-w-sm text-[15px] text-muted-foreground">
              {(matches ?? []).length === 0
                ? "Lege dein erstes Spiel an und nimm es mit dem Handy auf. Die Auswertung kommt automatisch."
                : "Ändere den Filter oder die Suche."}
            </p>
            {(matches ?? []).length === 0 && (
              <Button asChild className="mt-5 h-11">
                <Link to="/matches/new">Erstes Spiel anlegen</Link>
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map(([month, items]) => (
              <section key={month} aria-label={month}>
                <h2 className="mb-2 font-display text-lg font-semibold text-muted-foreground">{month}</h2>
                <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                  {items.map((match) => {
                    const isTraining = match.match_type === "training";
                    const title = isTraining ? "Training" : match.away_club_name || "Gegner offen";
                    const date = new Date(`${match.date}T12:00:00`);
                    const href = match.status === "processing" ? `/matches/${match.id}/processing` : `/matches/${match.id}`;
                    return (
                      <li key={match.id} className="flex items-stretch">
                        <Link to={href} className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-4 py-3 pl-4 pr-2 hover:bg-raised">
                          <span className="flex w-10 shrink-0 flex-col items-center leading-none">
                            <span className="font-display text-2xl font-bold tabular-nums">{date.getDate()}</span>
                            <span className="mt-1 text-xs text-muted-foreground">{date.toLocaleDateString("de-DE", { weekday: "short" })}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 font-display text-xl font-semibold leading-tight">{title}</span>
                            <span className="block truncate text-sm text-muted-foreground">
                              {isTraining ? clubName ?? "Eigenes Team" : match.fields?.name ?? "Platz offen"}
                            </span>
                          </span>
                          <StatusCell match={match} grade={grades?.[match.id]} />
                        </Link>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Aktionen für ${title}`}
                              className="flex w-11 shrink-0 items-center justify-center text-muted-foreground hover:bg-raised hover:text-foreground"
                            >
                              <MoreVertical className="h-5 w-5" aria-hidden="true" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onSelect={() =>
                                setDeleteTarget({ id: match.id, label: `${title} (${date.toLocaleDateString("de-DE")})` })
                              }
                            >
                              <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" /> Löschen
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}

        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
          title="Spiel löschen?"
          description={`„${deleteTarget?.label}" wird mit Aufstellung, Ereignissen und Auswertung gelöscht. Das lässt sich nicht rückgängig machen.`}
          onConfirm={() => {
            if (deleteTarget) {
              deleteMatch.mutate(deleteTarget.id);
              setDeleteTarget(null);
            }
          }}
          destructive
        />
      </div>
    </AppLayout>
  );
}
