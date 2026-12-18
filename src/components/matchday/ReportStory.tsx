import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { pickActions, pickHighlights, pickRiskItems, type InsightSectionLike } from "@/lib/report-highlights";
import { CardMarker, ConfidenceTag } from "./primitives";

interface StoryCard {
  key: string;
  title: string;
  body: ReactNode;
  footer?: ReactNode;
}

/** Erster Absatz der Zusammenfassung, höchstens etwa drei Sätze. */
function leadParagraph(text: string, maxChars = 420): string {
  const first = text.split(/\n\s*\n/)[0]?.trim() ?? "";
  if (first.length <= maxChars) return first;
  const sentences = first.match(/[^.!?]+[.!?]+/g) ?? [first];
  let out = "";
  for (const s of sentences) {
    if ((out + s).length > maxChars) break;
    out += s;
  }
  return (out || first.slice(0, maxChars)).trim();
}

function OpenLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 items-center gap-1 text-[15px] font-semibold text-foreground underline-offset-4 hover:underline"
    >
      {children}
      <ChevronRight className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

/**
 * Der Bericht als Abfolge der Fragen, die ein Trainer nach dem Spiel stellt:
 * Was ist passiert? Was lief gut? Was muss sich ändern? Was tun wir als Nächstes?
 * Mobil zum Wischen, am Desktop als Raster.
 */
export function ReportStory({
  summary,
  insights,
  riskMatrix,
  riskConfidence,
  nextMatchActions,
  training,
  onOpenTab,
}: {
  summary: { content: string; confidence: string | null } | null;
  insights: (InsightSectionLike & { confidence?: string | null })[];
  riskMatrix: unknown;
  riskConfidence?: string | null;
  nextMatchActions: unknown;
  training: { id: string; title: string; description: string }[];
  onOpenTab: (tab: string) => void;
}) {
  const highlights = pickHighlights(insights, riskMatrix, nextMatchActions);
  const risks = pickRiskItems(riskMatrix, 3);
  const actions = pickActions(nextMatchActions, 4);
  // Nur wenn die KI Stärken als Stärken markiert hat, gibt es grüne Punkte.
  const classified = highlights.strengthsTitle === "Top-Stärken";
  const cards: StoryCard[] = [];

  if (summary?.content) {
    cards.push({
      key: "summary",
      title: "So lief das Spiel",
      body: <p className="text-[15px] leading-relaxed text-foreground">{leadParagraph(summary.content)}</p>,
      footer: (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ConfidenceTag confidence={summary.confidence} />
          <OpenLink onClick={() => onOpenTab("overview")}>Ganzer Bericht</OpenLink>
        </div>
      ),
    });
  }

  if (highlights.strengths.length > 0) {
    cards.push({
      key: "strengths",
      title: classified ? "Das hat funktioniert" : "Das fällt auf",
      body: (
        <ul className="space-y-3">
          {highlights.strengths.map((s) => (
            <li key={s} className="flex gap-3 text-[15px] leading-snug">
              <span
                className={`mt-2 h-1.5 w-3 shrink-0 rounded-full ${classified ? "bg-win" : "bg-foreground/60"}`}
                aria-hidden="true"
              />
              <span>{s}</span>
            </li>
          ))}
        </ul>
      ),
      footer: <ConfidenceTag confidence={insights[0]?.confidence ?? null} />,
    });
  }

  if (risks.length > 0) {
    cards.push({
      key: "risks",
      title: "Baustellen",
      body: (
        <ul className="space-y-3">
          {risks.map((r) => (
            <li key={r.title} className="flex gap-3">
              <CardMarker level={r.level} className="mt-0.5" />
              <div className="min-w-0">
                <p className="text-[15px] font-semibold leading-snug">{r.title}</p>
                {r.description && <p className="mt-0.5 text-sm text-muted-foreground">{r.description}</p>}
              </div>
            </li>
          ))}
        </ul>
      ),
      footer: (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><CardMarker level="red" className="h-3 w-2" /> sofort angehen</span>
          <span className="flex items-center gap-1.5"><CardMarker level="yellow" className="h-3 w-2" /> bald angehen</span>
          <ConfidenceTag confidence={riskConfidence} />
        </div>
      ),
    });
  }

  if (actions.length > 0) {
    cards.push({
      key: "actions",
      title: "Fürs nächste Spiel",
      body: (
        <ul className="space-y-3">
          {actions.map((a) => (
            <li key={a} className="flex gap-3 text-[15px] leading-snug">
              <span className="mt-1 h-4 w-4 shrink-0 rounded-[3px] border-2 border-foreground/60" aria-hidden="true" />
              <span>{a}</span>
            </li>
          ))}
        </ul>
      ),
    });
  }

  if (training.length > 0) {
    cards.push({
      key: "training",
      title: "Fürs Training",
      body: (
        <ul className="space-y-3">
          {training.slice(0, 3).map((t) => (
            <li key={t.id}>
              <p className="text-[15px] font-semibold leading-snug">{t.title}</p>
              <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
            </li>
          ))}
        </ul>
      ),
      footer: <OpenLink onClick={() => onOpenTab("training")}>Trainingsplan öffnen</OpenLink>,
    });
  }

  if (cards.length === 0) return null;

  return (
    <section aria-label="Bericht in Kürze">
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-3">
        {cards.map((card, i) => (
          <article
            key={card.key}
            aria-labelledby={`story-${card.key}`}
            className="flex w-[86%] shrink-0 snap-start scroll-ml-4 flex-col rounded-md border border-border bg-card p-5 md:w-auto"
          >
            <header className="mb-4 flex items-baseline justify-between gap-3">
              <h2 id={`story-${card.key}`} className="font-display text-2xl font-semibold leading-tight">{card.title}</h2>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground" aria-label={`Karte ${i + 1} von ${cards.length}`}>
                {i + 1}/{cards.length}
              </span>
            </header>
            <div className="flex-1">{card.body}</div>
            {card.footer && <footer className="mt-5 border-t border-border pt-3">{card.footer}</footer>}
          </article>
        ))}
      </div>
    </section>
  );
}
