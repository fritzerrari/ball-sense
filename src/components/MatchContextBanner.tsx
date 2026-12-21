import { useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import ContextKpiDetailDialog, { type KpiKey } from "@/components/ContextKpiDetailDialog";
import { cn } from "@/lib/utils";

interface DeltaValue {
  abs: number | null;
  pct: number | null;
}
interface KpiBlock {
  label: string;
  sample_size: number;
  possession: DeltaValue;
  total_distance: DeltaValue;
  avg_distance: DeltaValue;
  top_speed: DeltaValue;
}
interface MatchContext {
  generated_at: string;
  current: Record<string, number | null>;
  vs_club_history: KpiBlock | null;
  vs_opponent_history: KpiBlock | null;
  vs_league: KpiBlock | null;
  league_participants: number | null;
}

const KPI_TO_CURRENT_KEY: Record<KpiKey, string> = {
  possession: "possession_pct",
  total_distance: "total_distance_km",
  avg_distance: "avg_distance_km",
  top_speed: "top_speed_kmh",
};

/** Laufwerte sind aus Fotos nicht messbar: getrennt und eingeklappt. */
const ESTIMATES: { key: KpiKey; label: string }[] = [
  { key: "total_distance", label: "Laufstrecke Team" },
  { key: "avg_distance", label: "pro Spieler" },
  { key: "top_speed", label: "Höchstes Tempo" },
];

function Delta({ value }: { value: DeltaValue | undefined }) {
  const pct = value?.pct;
  if (pct == null || !Number.isFinite(pct)) return <span className="text-muted-foreground">–</span>;
  const flat = Math.abs(pct) < 1;
  return (
    <span className={cn("font-semibold tabular-nums", flat ? "text-muted-foreground" : pct > 0 ? "text-win" : "text-foreground")}>
      {flat ? "gleich" : `${pct > 0 ? "+" : "−"}${Math.abs(pct).toFixed(0)} %`}
    </span>
  );
}

/** Vergleich mit eigenen früheren Spielen, dem Gegner und (mit Teilnahme) der Liga. */
export default function MatchContextBanner({ matchId }: { matchId: string; compact?: boolean }) {
  const { clubId } = useAuth();
  const [context, setContext] = useState<MatchContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [drill, setDrill] = useState<{ kpi: KpiKey; scope: string; benchmark: number | null } | null>(null);

  const load = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("match-context", { body: { match_id: matchId, force_refresh: force } });
      if (error) throw error;
      if (data?.context) setContext(data.context as MatchContext);
    } catch {
      if (force) toast.error("Der Vergleich konnte nicht aktualisiert werden.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (matchId) void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  if (loading) return <div className="h-24 animate-pulse rounded-md bg-muted" />;
  if (!context) return null;

  const blocks = [
    { key: "club", label: "eure früheren Spiele", data: context.vs_club_history },
    { key: "opp", label: "frühere Spiele gegen diesen Gegner", data: context.vs_opponent_history },
    { key: "league", label: context.league_participants ? `Liga-Durchschnitt (${context.league_participants} Vereine)` : "Liga-Durchschnitt", data: context.vs_league },
  ].filter((b): b is { key: string; label: string; data: KpiBlock } => !!b.data && b.data.sample_size > 0);

  if (blocks.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border px-4 py-3 text-[15px] text-muted-foreground">
        Noch keine Vergleichswerte. Der Vergleich erscheint nach zwei bis drei Spielen oder mit Teilnahme am Liga-Vergleich.
      </p>
    );
  }

  const open = (kpi: KpiKey, block: { label: string; data: KpiBlock }) => setDrill({ kpi, scope: block.label, benchmark: block.data[kpi]?.abs ?? null });

  return (
    <section aria-labelledby="context-heading" className="rounded-md border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <h3 id="context-heading" className="font-display text-xl font-semibold">
          Im Vergleich
        </h3>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          aria-label="Vergleich neu berechnen"
          className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {refreshing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      <ul className="divide-y divide-border">
        {blocks.map((b) => (
          <li key={b.key}>
            <button type="button" onClick={() => open("possession", b)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-raised">
              <span className="text-[15px]">
                Ballbesitz gegenüber {b.label}
                <span className="block text-sm text-muted-foreground">aus {b.data.sample_size} {b.data.sample_size === 1 ? "Spiel" : "Spielen"}</span>
              </span>
              <Delta value={b.data.possession} />
            </button>
          </li>
        ))}
      </ul>
      <details className="group border-t border-border">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-[15px] font-medium">
          Laufwerte, grob geschätzt
          <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90">
            ›
          </span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
          <p className="text-sm text-muted-foreground">Aus Einzelbildern im Abstand von 15 bis 60 Sekunden. Nur eine grobe Richtung, kein Messwert.</p>
          {blocks.map((b) => (
            <div key={b.key}>
              <p className="text-sm text-muted-foreground">Gegenüber {b.label}</p>
              <div className="mt-1 grid grid-cols-3 gap-2">
                {ESTIMATES.map((e) => (
                  <button key={e.key} type="button" onClick={() => open(e.key, b)} className="min-h-11 rounded-md border border-border px-2 py-2 text-left hover:bg-raised">
                    <span className="block text-sm text-muted-foreground">{e.label}</span>
                    <span className="block text-[15px]">
                      <Delta value={b.data[e.key]} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </details>
      <p className="border-t border-border px-4 py-2 text-sm text-muted-foreground">Ballbesitz ist aus den Fotos geschätzt.</p>

      <ContextKpiDetailDialog
        open={!!drill}
        onOpenChange={(o) => !o && setDrill(null)}
        matchId={matchId}
        clubId={clubId}
        kpiKey={drill?.kpi ?? null}
        scopeLabel={drill?.scope ?? ""}
        currentValue={drill ? (context.current?.[KPI_TO_CURRENT_KEY[drill.kpi]] ?? null) : null}
        benchmarkValue={drill?.benchmark ?? null}
      />
    </section>
  );
}
