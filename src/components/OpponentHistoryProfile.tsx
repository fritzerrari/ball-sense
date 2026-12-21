import { ReportBlock, HairlineList } from "@/components/report/ReportBlock";
import type { OpponentProfile } from "@/hooks/use-opponent-history";

const SIDE: Record<string, string> = { left: "links", right: "rechts", center: "durch die Mitte" };
const fmt = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });

/** Bilanz gegen diesen Gegner, nur aus euren eigenen Spielen. */
export default function OpponentHistoryProfile({ profile }: { profile: OpponentProfile }) {
  const { opponent, matchCount, wins, draws, losses, avgPossession, avgGoalsScored, avgGoalsConceded, commonFormation, attackSide, weaknesses } = profile;
  const facts = [
    { label: "Tore im Schnitt", value: `${fmt(avgGoalsScored)} : ${fmt(avgGoalsConceded)}` },
    avgPossession != null ? { label: "Euer Ballbesitz im Schnitt (geschätzt)", value: `${Math.round(avgPossession)} %` } : null,
    commonFormation ? { label: "Eure häufigste Grundordnung", value: commonFormation } : null,
    attackSide ? { label: "Eure gefährlichste Seite", value: SIDE[attackSide] ?? attackSide } : null,
  ].filter((f): f is { label: string; value: string } => f !== null);
  const dates = profile.matches
    .slice(0, 5)
    .map((m) => new Date(m.date).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }));

  return (
    <ReportBlock title={`Bilanz gegen ${opponent}`} note={`Aus ${matchCount === 1 ? "einem Spiel" : `${matchCount} Spielen`} gegen diesen Gegner, nur eure eigenen Daten.`}>
      <dl className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-md border border-border bg-card">
        {[
          { label: wins === 1 ? "Sieg" : "Siege", value: wins },
          { label: "Unentschieden", value: draws },
          { label: losses === 1 ? "Niederlage" : "Niederlagen", value: losses },
        ].map((c) => (
          <div key={c.label} className="px-3 py-3">
            <dt className="text-sm text-muted-foreground">{c.label}</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">{c.value}</dd>
          </div>
        ))}
      </dl>
      {facts.length > 0 && (
        <HairlineList>
          {facts.map((f) => (
            <li key={f.label} className="flex items-baseline justify-between gap-4 px-4 py-2.5">
              <span className="text-[15px] text-muted-foreground">{f.label}</span>
              <span className="text-right font-medium tabular-nums">{f.value}</span>
            </li>
          ))}
        </HairlineList>
      )}
      {weaknesses.length > 0 && (
        <div className="space-y-2 pt-1">
          <h4 className="font-display text-xl font-semibold">Hier war der Gegner stärker</h4>
          <HairlineList>
            {weaknesses.map((w, i) => (
              <li key={i} className="px-4 py-2.5 text-[15px]">
                {w}
              </li>
            ))}
          </HairlineList>
        </div>
      )}
      {dates.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {dates.length === 1 ? "Spiel vom " : "Spiele vom "}
          {dates.join(", ")}
          {profile.matches.length > 5 ? ` und ${profile.matches.length - 5} weitere` : ""}
        </p>
      )}
    </ReportBlock>
  );
}
