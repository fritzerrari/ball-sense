import { HairlineList } from "@/components/report/ReportBlock";
import { dimensionLabel } from "@/lib/tactic-labels";

interface TacticalGrade {
  dimension?: string;
  grade?: string;
  reasoning?: string;
}

/** Noten je Spielbereich (Schulnoten A–F der KI). */
export default function TacticalGradeMatrix({ grades }: { grades: TacticalGrade[] }) {
  const items = (Array.isArray(grades) ? grades : []).filter((g) => g && g.dimension);
  if (items.length === 0) return null;
  return (
    <HairlineList>
      {items.map((g, i) => (
        <li key={i} className="flex items-start gap-4 px-4 py-3">
          <span className="w-8 shrink-0 font-display text-3xl font-bold leading-none">{g.grade ?? "–"}</span>
          <div className="min-w-0">
            <p className="font-medium">{dimensionLabel(g.dimension!)}</p>
            {g.reasoning && <p className="text-[15px] text-muted-foreground">{g.reasoning}</p>}
          </div>
        </li>
      ))}
    </HairlineList>
  );
}
