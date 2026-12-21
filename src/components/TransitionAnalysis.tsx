import { ReportBlock, HairlineList } from "@/components/report/ReportBlock";

interface Transition {
  frame_index: number;
  type: "ball_win_counter" | "ball_loss_gegenpressing";
  speed: "fast" | "medium" | "slow";
  players_in_new_phase: number;
  description: string;
}

const SPEED: Record<string, string> = { fast: "schnell", medium: "mittel", slow: "langsam" };

function usualSpeed(items: Transition[]): string | null {
  if (!items.length) return null;
  const scores = items.map((i) => (i.speed === "fast" ? 3 : i.speed === "medium" ? 2 : 1));
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return avg >= 2.5 ? "schnell" : avg >= 1.5 ? "mittel" : "langsam";
}

/** Umschaltmomente aus den Spielfotos: Konter nach Ballgewinn und Gegenpressing nach Ballverlust. */
export default function TransitionAnalysis({ data, intervalSec }: { data: Transition[]; intervalSec: number }) {
  const list = Array.isArray(data) ? data.filter((t) => t && (t.type === "ball_win_counter" || t.type === "ball_loss_gegenpressing")) : [];
  if (!list.length) return null;
  const counters = list.filter((t) => t.type === "ball_win_counter");
  const pressing = list.filter((t) => t.type === "ball_loss_gegenpressing");
  const cells = [
    { label: "Konter nach Ballgewinn", count: counters.length, speed: usualSpeed(counters) },
    { label: "Gegenpressing nach Ballverlust", count: pressing.length, speed: usualSpeed(pressing) },
  ];
  return (
    <ReportBlock title="Umschalten" note="Aus den Spielfotos geschätzt. Zwischen zwei Fotos liegen 15 bis 60 Sekunden, das Tempo ist nur ein grober Hinweis.">
      <dl className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-md border border-border bg-card">
        {cells.map((c) => (
          <div key={c.label} className="px-4 py-3">
            <dt className="text-sm text-muted-foreground">{c.label}</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">{c.count}</dd>
            {c.speed && <dd className="text-sm text-muted-foreground">Tempo meist {c.speed}</dd>}
          </div>
        ))}
      </dl>
      <HairlineList>
        {list.slice(0, 5).map((t, i) => {
          const minute = Math.max(1, Math.round((t.frame_index * intervalSec) / 60));
          return (
            <li key={i} className="px-4 py-3">
              <p className="text-sm text-muted-foreground">
                etwa {minute}. Minute, {t.type === "ball_win_counter" ? "Konter" : "Gegenpressing"}
                {SPEED[t.speed] ? `, Tempo ${SPEED[t.speed]}` : ""}
                {t.players_in_new_phase ? `, ${t.players_in_new_phase} Spieler beteiligt` : ""}
              </p>
              {t.description && <p className="text-[15px]">{t.description}</p>}
            </li>
          );
        })}
      </HairlineList>
    </ReportBlock>
  );
}
