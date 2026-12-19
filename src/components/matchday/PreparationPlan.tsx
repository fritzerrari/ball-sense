import type { ReactNode } from "react";
import { RECOMMENDATION, toPreparationData } from "@/lib/preparation";
import { CardMarker } from "./primitives";

/**
 * Matchplan der KI (Funktion match-preparation): Grundordnung, Schwerpunkte, Warnungen,
 * Aufstellung, Standards, eigene Risiken. Wird in der Vorbereitung und in der Liga-Ansicht genutzt.
 * Die Daten kommen von der KI und können unvollständig sein; fehlende Teile werden weggelassen.
 */

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="font-display text-xl font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">{children}</ul>;
}

export function PreparationPlan({ data: raw, compact = false }: { data: unknown; compact?: boolean }) {
  const data = toPreparationData(raw);
  if (!data) return null;
  if (typeof data === "string") return <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{data}</p>;

  const priorities = [...(data.tactical_priorities ?? [])].sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9));
  const basis: string[] = [];
  if (typeof data.match_history_count === "number") {
    basis.push(
      data.match_history_count === 0
        ? "Noch kein früheres Spiel gegen diesen Gegner"
        : `${data.match_history_count} ${data.match_history_count === 1 ? "früheres Spiel" : "frühere Spiele"} gegen diesen Gegner`,
    );
  }
  if (typeof data.own_matches_count === "number" && data.own_matches_count > 0) {
    basis.push(`eure letzten ${data.own_matches_count} ${data.own_matches_count === 1 ? "Spiel" : "Spiele"}`);
  }

  return (
    <div className="space-y-6">
      {data.recommended_formation && (
        <section className="rounded-md border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Vorschlag für die Grundordnung</p>
          <p className="mt-1 font-display text-4xl font-bold leading-none tabular-nums">{data.recommended_formation}</p>
          {data.formation_reasoning && !compact && <p className="mt-3 max-w-prose text-[15px] leading-relaxed">{data.formation_reasoning}</p>}
        </section>
      )}

      {priorities.length > 0 && (
        <Block title="Schwerpunkte">
          <List>
            {priorities.map((p, i) => (
              <li key={i} className="flex gap-3 px-4 py-3">
                <span className="w-5 shrink-0 font-display text-xl font-bold tabular-nums text-muted-foreground">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block font-medium">{p.title}</span>
                  {p.description && <span className="mt-0.5 block text-[15px] text-muted-foreground">{p.description}</span>}
                </span>
              </li>
            ))}
          </List>
        </Block>
      )}

      {(data.opponent_warnings?.length ?? 0) > 0 && (
        <Block title="Darauf achten">
          <List>
            {data.opponent_warnings!.map((w, i) => (
              <li key={i} className="flex gap-3 px-4 py-3">
                {w.severity === "high" || w.severity === "medium" ? (
                  <CardMarker level={w.severity === "high" ? "red" : "yellow"} className="mt-1" />
                ) : (
                  <span aria-hidden="true" className="w-3 shrink-0" />
                )}
                <span className="min-w-0">
                  <span className="block font-medium">{w.title}</span>
                  {w.description && <span className="mt-0.5 block text-[15px] text-muted-foreground">{w.description}</span>}
                </span>
              </li>
            ))}
          </List>
        </Block>
      )}

      {(data.lineup_suggestions?.length ?? 0) > 0 && (
        <Block title="Aufstellung">
          <List>
            {data.lineup_suggestions!.map((l, i) => (
              <li key={i} className="px-4 py-3">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{l.player_name ?? l.title}</span>
                  {l.recommendation && <span className="text-sm text-muted-foreground">{RECOMMENDATION[l.recommendation] ?? l.recommendation}</span>}
                </span>
                {(l.reasoning ?? l.description) && <span className="mt-0.5 block text-[15px] text-muted-foreground">{l.reasoning ?? l.description}</span>}
              </li>
            ))}
          </List>
        </Block>
      )}

      {data.set_piece_plan && (
        <Block title="Standards">
          <p className="max-w-prose text-[15px] leading-relaxed">{data.set_piece_plan}</p>
        </Block>
      )}

      {(data.own_risk_factors?.length ?? 0) > 0 && (
        <Block title="Eigene Risiken">
          <List>
            {data.own_risk_factors!.map((r, i) => (
              <li key={i} className="px-4 py-3">
                <span className="block font-medium">{r.title}</span>
                {r.description && <span className="mt-0.5 block text-[15px] text-muted-foreground">{r.description}</span>}
              </li>
            ))}
          </List>
        </Block>
      )}

      {(data.confidence_note || basis.length > 0) && (
        <p className="max-w-prose text-sm text-muted-foreground">
          {basis.length > 0 && <>Grundlage: {basis.join(" und ")}. </>}
          {data.confidence_note}
        </p>
      )}
    </div>
  );
}
