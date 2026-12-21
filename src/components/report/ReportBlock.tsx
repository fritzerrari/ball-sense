import type { ReactNode } from "react";
import { ConfidenceTag } from "@/components/matchday/primitives";

/** Abschnitt im Spielbericht: Überschrift in Tafel-Schrift, optional Sicherheit und kurzer Hinweis. */
export function ReportBlock({
  title,
  confidence,
  note,
  action,
  children,
}: {
  title: string;
  confidence?: string | null;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-display text-2xl font-semibold leading-tight">{title}</h3>
        {confidence && <ConfidenceTag confidence={confidence} />}
        {action}
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      {children}
    </section>
  );
}

/** Liste mit Haarlinien, wie überall im Matchday-Design. */
export function HairlineList({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <ul className={`divide-y divide-border overflow-hidden rounded-md border border-border bg-card ${className}`}>{children}</ul>;
}
