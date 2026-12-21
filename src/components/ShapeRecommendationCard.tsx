import { ReportBlock } from "@/components/report/ReportBlock";

/** Vorschlag der KI für die Grundordnung im nächsten Spiel. */
export default function ShapeRecommendationCard({ data }: { data: { formation?: string; reasoning?: string; key_roles?: unknown } }) {
  const roles = Array.isArray(data?.key_roles) ? data.key_roles.filter((r): r is string => typeof r === "string" && r.trim() !== "") : [];
  if (!data?.formation && !data?.reasoning) return null;
  return (
    <ReportBlock title="Grundordnung fürs nächste Spiel" note="Vorschlag der KI. Du entscheidest, was passt.">
      <div className="rounded-md border border-border bg-card p-4">
        {data.formation && <p className="font-display text-4xl font-bold leading-none tabular-nums">{data.formation}</p>}
        {data.reasoning && <p className="mt-3 text-[15px] leading-relaxed">{data.reasoning}</p>}
        {roles.length > 0 && (
          <>
            <p className="mt-4 text-sm text-muted-foreground">Wichtige Aufgaben</p>
            <ul className="mt-1 space-y-1.5">
              {roles.map((r) => (
                <li key={r} className="flex gap-3 text-[15px]">
                  <span aria-hidden="true" className="mt-2 h-1.5 w-3 shrink-0 rounded-full bg-foreground/60" />
                  {r}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </ReportBlock>
  );
}
