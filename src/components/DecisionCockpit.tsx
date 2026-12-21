import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CardMarker } from "@/components/matchday/primitives";
import { ReportBlock } from "@/components/report/ReportBlock";

interface Priority {
  rank: 1 | 2 | 3;
  impact_type: "kostet_tore" | "bringt_tore" | "risiko" | "staerke";
  title: string;
  evidence: string;
  linked_event_minutes: number[];
  linked_video_id?: string;
  linked_drill_key?: string;
  recommendation: string;
}

interface Cockpit {
  dna_match_score: number;
  dna_comment?: string;
  team_identity?: string;
  priorities: Priority[];
  generated_at?: string;
}

interface Props {
  matchId: string;
  onJumpToTab: (tab: string, extra?: Record<string, string>) => void;
}

/** Rot = kostet Tore, Gelb = Risiko, Grün = Stärke oder bringt Tore. */
const IMPACT: Record<Priority["impact_type"], { label: string; mark: "red" | "yellow" | "good" }> = {
  kostet_tore: { label: "Kostet Tore", mark: "red" },
  risiko: { label: "Risiko", mark: "yellow" },
  staerke: { label: "Stärke ausbauen", mark: "good" },
  bringt_tore: { label: "Bringt Tore", mark: "good" },
};

const IDENTITY_LABELS: Record<string, string> = {
  pressing: "Pressing",
  ballbesitz: "Ballbesitz",
  umschalt: "Umschaltspiel",
  defensiv: "kompakte Abwehr",
};

export default function DecisionCockpit({ matchId, onJumpToTab }: Props) {
  const [cockpit, setCockpit] = useState<Cockpit | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("decision-cockpit", {
        body: { match_id: matchId, force_refresh: force },
      });
      if (error) throw error;
      if (data?.cockpit) setCockpit(data.cockpit);
    } catch (err) {
      console.error("Cockpit load error", err);
      toast.error("Die Prioritäten konnten gerade nicht geladen werden.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (matchId) void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  if (loading) {
    return (
      <div className="space-y-3" aria-label="Wird geladen">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-28 w-full rounded-md" />
        <Skeleton className="h-28 w-full rounded-md" />
      </div>
    );
  }

  if (!cockpit?.priorities?.length) {
    return (
      <ReportBlock title="Die drei wichtigsten Punkte">
        <div className="space-y-3 rounded-md border border-dashed border-border p-4">
          <p className="text-[15px] text-muted-foreground">Für dieses Spiel hat die KI noch keine Prioritäten gesetzt.</p>
          <Button variant="outline" onClick={() => load(true)} disabled={refreshing} className="h-11 gap-2">
            {refreshing && <Loader2 className="h-4 w-4 animate-spin" />}
            Prioritäten erstellen
          </Button>
        </div>
      </ReportBlock>
    );
  }

  const dnaScore = Math.max(0, Math.min(100, Math.round(cockpit.dna_match_score ?? 0)));
  const identity = cockpit.team_identity ? IDENTITY_LABELS[cockpit.team_identity] : undefined;

  return (
    <ReportBlock
      title="Die drei wichtigsten Punkte"
      note="Von der KI aus euren Einträgen und den Spielfotos priorisiert. Prüf es mit deinem eigenen Blick."
      action={
        <Button variant="outline" onClick={() => load(true)} disabled={refreshing} className="h-11 gap-2">
          {refreshing && <Loader2 className="h-4 w-4 animate-spin" />}
          Neu bewerten
        </Button>
      }
    >
      {identity && (
        <p className="text-[15px]">
          Eure Spielidee: <span className="font-semibold">{identity}</span>. Passt dazu laut KI-Schätzung: <span className="font-semibold tabular-nums">{dnaScore} von 100</span>.
        </p>
      )}
      {cockpit.dna_comment && <p className="text-[15px] text-muted-foreground">{cockpit.dna_comment}</p>}

      <ol className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
        {cockpit.priorities.map((p) => {
          const impact = IMPACT[p.impact_type] ?? IMPACT.risiko;
          const minutes = Array.isArray(p.linked_event_minutes) ? p.linked_event_minutes : [];
          return (
            <li key={p.rank} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3 px-4 py-4">
              <span className="font-display text-3xl font-bold leading-none tabular-nums">{p.rank}</span>
              <div className="min-w-0 space-y-1.5">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  {impact.mark === "good" ? (
                    <span aria-hidden="true" className="inline-block h-1.5 w-3 rounded-full bg-win" />
                  ) : (
                    <CardMarker level={impact.mark} />
                  )}
                  <span>
                    {impact.label}
                    {minutes.length > 0 ? `, Minute ${minutes.join(", ")}` : ""}
                  </span>
                </p>
                <p className="font-display text-xl font-semibold leading-tight">{p.title}</p>
                {p.evidence && <p className="text-[15px] leading-relaxed text-muted-foreground">{p.evidence}</p>}
                {p.recommendation && (
                  <p className="text-[15px] leading-relaxed">
                    <span className="font-semibold">Was tun: </span>
                    {p.recommendation}
                  </p>
                )}
                {(p.linked_video_id || p.linked_drill_key) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {p.linked_video_id && (
                      <Button variant="outline" className="h-11" onClick={() => onJumpToTab("tactics", { clip: p.linked_video_id! })}>
                        Szene ansehen
                      </Button>
                    )}
                    {p.linked_drill_key && (
                      <Button variant="outline" className="h-11" onClick={() => onJumpToTab("training", { drill: p.linked_drill_key! })}>
                        Zur Übung
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {cockpit.generated_at && (
        <p className="text-sm text-muted-foreground">Erstellt am {new Date(cockpit.generated_at).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}</p>
      )}
    </ReportBlock>
  );
}
