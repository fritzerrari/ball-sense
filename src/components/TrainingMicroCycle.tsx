import { useSearchParams, useParams } from "react-router-dom";
import { useEffect, useRef, useState, useCallback } from "react";
import { X } from "lucide-react";
import { ReportBlock } from "@/components/report/ReportBlock";
import { clearPinnedTrainingFocus, getPinnedTrainingFocus, type PinnedTrainingFocus } from "@/lib/pinned-training-focus";

interface Drill {
  name: string;
  duration_min: number;
  description: string;
  linked_pattern?: string;
  trigger?: string;
  trigger_minutes?: number[];
  drill_key?: string;
}

interface Session {
  session_number: number;
  session_type: string;
  title: string;
  goal: string;
  drills: Drill[];
}

const SESSION_LABEL: Record<string, string> = {
  recovery: "Regeneration",
  intensity: "Intensität",
  tactical: "Taktik",
};

/** Trainingswoche aus dem Spiel: Einheiten mit Übungen, jeweils mit dem Anlass aus dem Spiel. */
export default function TrainingMicroCycle({ sessions }: { sessions: Session[] }) {
  const [searchParams] = useSearchParams();
  const { id: matchIdParam } = useParams<{ id: string }>();
  const targetDrillKey = searchParams.get("drill");
  const highlightedRef = useRef<HTMLLIElement>(null);
  const [pinned, setPinned] = useState<PinnedTrainingFocus | null>(null);

  const refreshPinned = useCallback(() => {
    if (matchIdParam) setPinned(getPinnedTrainingFocus(matchIdParam));
  }, [matchIdParam]);

  useEffect(() => {
    refreshPinned();
    const handler = () => refreshPinned();
    window.addEventListener("pinned-training-focus-changed", handler);
    return () => window.removeEventListener("pinned-training-focus-changed", handler);
  }, [refreshPinned]);

  useEffect(() => {
    if (targetDrillKey && highlightedRef.current) {
      highlightedRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [targetDrillKey]);

  const list = Array.isArray(sessions) ? sessions : [];
  if (!list.length && !pinned) return null;

  return (
    <ReportBlock title="Trainingswoche" note="Vorschlag der KI aus diesem Spiel. Jede Übung nennt den Anlass.">
      {pinned && (
        <div className="relative rounded-md border border-foreground/30 bg-card p-4 pr-12">
          <p className="text-sm text-muted-foreground">Dein Schwerpunkt aus „Was wäre wenn“</p>
          <p className="mt-0.5 font-display text-xl font-semibold leading-tight">{pinned.focus}</p>
          <p className="mt-1 text-[15px] text-muted-foreground">„{pinned.scenario}“</p>
          {pinned.predicted_outcome && <p className="mt-1 text-[15px]">Erwartung: {pinned.predicted_outcome}</p>}
          <button
            type="button"
            onClick={() => matchIdParam && clearPinnedTrainingFocus(matchIdParam)}
            className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Schwerpunkt entfernen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!list.length && pinned && <p className="text-[15px] text-muted-foreground">Noch keine Trainingswoche erstellt. Dein Schwerpunkt oben gilt trotzdem.</p>}

      {list.map((session, i) => (
        <div key={i} className="space-y-2 pt-2">
          <div>
            <p className="text-sm text-muted-foreground">
              Einheit {session.session_number}
              {SESSION_LABEL[session.session_type] ? `, ${SESSION_LABEL[session.session_type]}` : ""}
            </p>
            <h4 className="font-display text-xl font-semibold leading-tight">{session.title}</h4>
            {session.goal && <p className="text-[15px] text-muted-foreground">{session.goal}</p>}
          </div>
          {Array.isArray(session.drills) && session.drills.length > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
              {session.drills.map((drill, j) => {
                const isTarget = !!targetDrillKey && drill.drill_key === targetDrillKey;
                return (
                  <li
                    key={j}
                    ref={isTarget ? highlightedRef : undefined}
                    className={`grid grid-cols-[3.25rem_minmax(0,1fr)] gap-3 px-4 py-3 ${isTarget ? "bg-raised outline outline-2 -outline-offset-2 outline-foreground" : ""}`}
                  >
                    <span className="font-display text-2xl font-bold leading-none tabular-nums">
                      {drill.duration_min}
                      <span className="text-sm font-medium text-muted-foreground"> Min</span>
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium">{drill.name}</p>
                      {drill.description && <p className="text-[15px] text-muted-foreground">{drill.description}</p>}
                      {drill.trigger ? (
                        <p className="mt-1 text-sm">
                          <span className="font-semibold">Anlass im Spiel: </span>
                          {drill.trigger}
                          {drill.trigger_minutes && drill.trigger_minutes.length > 0 && (
                            <span className="text-muted-foreground"> (Minute {drill.trigger_minutes.join(", ")})</span>
                          )}
                        </p>
                      ) : (
                        drill.linked_pattern && <p className="mt-1 text-sm text-muted-foreground">Anlass: {drill.linked_pattern}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
    </ReportBlock>
  );
}
