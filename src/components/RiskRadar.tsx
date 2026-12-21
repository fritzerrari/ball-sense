import { ReportBlock, HairlineList } from "@/components/report/ReportBlock";
import { CardMarker } from "@/components/matchday/primitives";

interface Risk {
  title?: string;
  description?: string;
  severity?: number;
  urgency?: string;
  affected_zone?: string;
}

const URGENCY: Record<string, string> = {
  immediate: "sofort",
  now: "sofort",
  next_week: "nächste Woche",
  short_term: "nächste Woche",
  medium_term: "die nächsten Wochen",
  monitor: "beobachten",
  long_term: "langfristig",
};

type Level = "red" | "yellow" | "watch";
const levelOf = (r: Risk): Level => {
  if (r.urgency === "immediate" || r.urgency === "now" || (Number(r.severity) || 0) >= 8) return "red";
  if (r.urgency === "monitor" || r.urgency === "long_term") return "watch";
  return "yellow";
};

/** Alle Baustellen der KI, die dringendsten zuerst. Gelb = bald, Rot = sofort. */
export default function RiskRadar({ risks }: { risks: Risk[] }) {
  const items = (Array.isArray(risks) ? risks : [])
    .filter((r) => r && r.title)
    .sort((a, b) => (Number(b.severity) || 0) - (Number(a.severity) || 0));
  if (items.length === 0) return null;
  return (
    <ReportBlock title="Alle Baustellen" note="Rot heißt sofort angehen, Gelb bald, Grau nur beobachten.">
      <HairlineList>
        {items.map((r, i) => {
          const level = levelOf(r);
          const when = r.urgency ? URGENCY[r.urgency] ?? null : null;
          return (
            <li key={i} className="flex gap-3 px-4 py-3">
              {level === "watch" ? (
                <span role="img" aria-label="Beobachten" className="mt-1 inline-block h-4 w-3 shrink-0 rotate-[-6deg] rounded-[2px] border-2 border-muted-foreground/60" />
              ) : (
                <CardMarker level={level} className="mt-1" />
              )}
              <div className="min-w-0">
                <p className="font-display text-xl font-semibold leading-tight">{r.title}</p>
                {r.description && <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{r.description}</p>}
                {(when || r.affected_zone) && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {[when ? (level === "watch" ? "Beobachten" : `Angehen: ${when}`) : null, r.affected_zone ? `Bereich: ${r.affected_zone}` : null].filter(Boolean).join(". ")}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </HairlineList>
    </ReportBlock>
  );
}
