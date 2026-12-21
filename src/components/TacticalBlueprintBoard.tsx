import { ReportBlock, HairlineList } from "@/components/report/ReportBlock";
import { dimensionLabel } from "@/lib/tactic-labels";

interface BlueprintBlock {
  dimension?: string;
  headline?: string;
  observation?: string;
  recommendation?: string;
  evidence?: string;
}



/** Taktik-Bild: je Spielbereich Beobachtung, Empfehlung und Beleg. */
export default function TacticalBlueprintBoard({ blocks }: { blocks: BlueprintBlock[] }) {
  const items = (Array.isArray(blocks) ? blocks : []).filter((b) => b && (b.headline || b.observation));
  if (items.length === 0) return null;
  return (
    <ReportBlock title="Taktik-Bild" note="Was die KI im Spiel gesehen hat, je Spielbereich mit Beleg.">
      <HairlineList>
        {items.map((b, i) => (
          <li key={i} className="space-y-1.5 px-4 py-3">
            {b.dimension && <p className="text-sm text-muted-foreground">{dimensionLabel(b.dimension)}</p>}
            {b.headline && <p className="font-display text-xl font-semibold leading-tight">{b.headline}</p>}
            {b.observation && <p className="text-[15px] leading-relaxed">{b.observation}</p>}
            {b.recommendation && (
              <p className="text-[15px] leading-relaxed">
                <span className="font-semibold">Empfehlung: </span>
                {b.recommendation}
              </p>
            )}
            {b.evidence && <p className="text-sm text-muted-foreground">Beleg: {b.evidence}</p>}
          </li>
        ))}
      </HairlineList>
    </ReportBlock>
  );
}
