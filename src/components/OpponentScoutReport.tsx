import { ReportBlock, HairlineList } from "@/components/report/ReportBlock";

interface ScoutingData {
  preferred_attack_side?: string;
  formation_weaknesses?: string;
  recommended_counter_strategy?: string;
  pressing_behavior?: string;
  transition_speed?: string;
}

const SIDE: Record<string, string> = { left: "über links", right: "über rechts", center: "durch die Mitte", mixed: "über alle Seiten" };
const LEVEL: Record<string, string> = {
  high: "hoch",
  medium: "mittel",
  moderate: "mittel",
  low: "niedrig",
  fast: "schnell",
  slow: "langsam",
  aggressive: "aggressiv",
  passive: "abwartend",
};
const word = (v: string | undefined, map: Record<string, string>) => (v ? (map[v.toLowerCase()] ?? v) : null);

/** Scouting der KI: wie der Gegner angreift, wo er verwundbar ist und was dagegen hilft. */
export default function OpponentScoutReport({ data }: { data: ScoutingData }) {
  const rows = [
    { label: "Greift am liebsten an", value: word(data.preferred_attack_side, SIDE) },
    { label: "Pressing", value: word(data.pressing_behavior, LEVEL) },
    { label: "Umschalten", value: word(data.transition_speed, LEVEL) },
  ].filter((r) => r.value);
  if (rows.length === 0 && !data.formation_weaknesses && !data.recommended_counter_strategy) return null;
  return (
    <ReportBlock title="Scouting" note="Einschätzung der KI aus diesem Spiel.">
      {rows.length > 0 && (
        <HairlineList>
          {rows.map((r) => (
            <li key={r.label} className="flex items-baseline justify-between gap-4 px-4 py-2.5">
              <span className="text-[15px] text-muted-foreground">{r.label}</span>
              <span className="text-right font-medium">{r.value}</span>
            </li>
          ))}
        </HairlineList>
      )}
      {data.formation_weaknesses && (
        <div className="pt-1">
          <h4 className="font-display text-xl font-semibold">Hier ist der Gegner verwundbar</h4>
          <p className="mt-1 text-[15px] leading-relaxed">{data.formation_weaknesses}</p>
        </div>
      )}
      {data.recommended_counter_strategy && (
        <div className="pt-1">
          <h4 className="font-display text-xl font-semibold">Was dagegen hilft</h4>
          <p className="mt-1 text-[15px] leading-relaxed">{data.recommended_counter_strategy}</p>
        </div>
      )}
    </ReportBlock>
  );
}
