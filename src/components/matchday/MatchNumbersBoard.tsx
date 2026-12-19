import type { ReactNode } from "react";
import {
  RELIABILITY_LABEL,
  XG_MODEL,
  describeEvidence,
  type Comparison,
  type MatchNumbers,
  type PhaseSummary,
  type Reliability,
} from "@/lib/engine/match-engine";
import { cn } from "@/lib/utils";

const de = (value: number, digits = 1) =>
  value.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Belastbarkeit eines Werts: drei Punkte wie beim KI-Sicherheitshinweis. */
export function ReliabilityTag({ reliability, className }: { reliability: Reliability; className?: string }) {
  const dots = reliability === "solide" ? 3 : reliability === "vorläufig" ? 2 : 1;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <span aria-hidden="true" className="flex gap-0.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn("h-1.5 w-1.5 rounded-full", i < dots ? "bg-foreground/70" : "bg-foreground/20")} />
        ))}
      </span>
      {RELIABILITY_LABEL[reliability]}
    </span>
  );
}

/** Eine Zeile wie in der TV-Statistik: wir links, Gegner rechts, Balken nach Anteil. */
function StatRow({ label, us, them, usText, themText }: { label: string; us: number; them: number; usText?: string; themText?: string }) {
  const total = us + them;
  const usShare = total > 0 ? (us / total) * 100 : 50;
  return (
    <div className="py-2.5">
      <div className="grid grid-cols-[4rem_minmax(0,1fr)_4rem] items-baseline gap-2">
        <span className="font-display text-2xl font-bold tabular-nums text-foreground">{usText ?? us}</span>
        <span className="text-center text-sm text-muted-foreground">{label}</span>
        <span className="text-right font-display text-2xl font-bold tabular-nums text-muted-foreground">{themText ?? them}</span>
      </div>
      <div className="mt-1.5 flex h-1.5 gap-1" aria-hidden="true">
        <span className="rounded-full bg-foreground" style={{ width: `${usShare}%` }} />
        <span className="flex-1 rounded-full bg-muted-foreground/40" />
      </div>
    </div>
  );
}

function PhaseBars({ phases }: { phases: PhaseSummary[] }) {
  const max = Math.max(1, ...phases.map((p) => Math.abs(p.balance)));
  return (
    <div className="grid grid-cols-6 gap-1.5" role="img" aria-label="Kräfteverhältnis je Viertelstunde">
      {phases.map((p) => {
        const h = Math.round((Math.abs(p.balance) / max) * 100);
        return (
          <div key={p.label} className="flex flex-col items-center">
            <div className="relative flex h-24 w-full flex-col">
              <div className="flex flex-1 items-end justify-center border-b border-foreground/30">
                {p.balance > 0 && <span className="w-full max-w-8 rounded-t-[3px] bg-foreground/80" style={{ height: `${h}%` }} />}
              </div>
              <div className="flex flex-1 items-start justify-center">
                {p.balance < 0 && <span className="w-full max-w-8 rounded-b-[3px] bg-red-card/80" style={{ height: `${h}%` }} />}
              </div>
            </div>
            <span className="mt-1 text-xs tabular-nums text-muted-foreground">{p.label.replace("–", "-")}</span>
            <span className="text-xs tabular-nums text-foreground">
              {p.goals.us}:{p.goals.them}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function formatComparison(c: Comparison, value: number) {
  if (c.format === "percent") return `${Math.round(value * 100)} %`;
  if (c.format === "decimal") return de(value);
  return Number.isInteger(value) ? String(value) : de(value);
}

function Block({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="border-t border-border pt-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-xl font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </div>
  );
}

/**
 * „Spiel in Zahlen“: alles aus erfassten Ereignissen, mit Beleg und Belastbarkeit.
 * Ohne Ereignisse gibt es keine Zahlen, sondern einen Hinweis, wie man sie bekommt.
 */
export function MatchNumbersBoard({ numbers, comparisons }: { numbers: MatchNumbers; comparisons: Comparison[] }) {
  const { shots, setPieces, corners, duels, ballWins } = numbers;
  const hasShots = shots.us.shots + shots.them.shots > 0;

  if (numbers.evidence.n === 0) {
    return (
      <section aria-labelledby="numbers-heading" className="rounded-md border border-dashed border-border p-5 md:p-6">
        <h2 id="numbers-heading" className="font-display text-2xl font-semibold">Spiel in Zahlen</h2>
        <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">
          Für dieses Spiel sind noch keine Ereignisse erfasst. Trage mit „Events nacherfassen“ Tore, Schüsse, Ecken und
          Zweikämpfe nach. Dann erscheinen hier Zahlen, die sich auf jedes einzelne Ereignis zurückführen lassen.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="numbers-heading" className="space-y-4 rounded-md border border-border bg-card p-5 md:p-6">
      <header className="space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="numbers-heading" className="font-display text-2xl font-semibold">Spiel in Zahlen</h2>
          <ReliabilityTag reliability={numbers.reliability} />
        </div>
        <p className="text-sm text-muted-foreground">Gezählt {describeEvidence(numbers.evidence)}.</p>
        {numbers.goalsMatchScore === false && numbers.score && (
          <p className="rounded-md bg-yellow-card/15 px-3 py-2 text-sm text-foreground">
            Erfasste Tore {numbers.eventGoals.us}:{numbers.eventGoals.them}, Ergebnis {numbers.score.us}:{numbers.score.them}. Es
            fehlen Ereignisse. Die Zahlen sind deshalb unvollständig.
          </p>
        )}
      </header>

      {hasShots && (
        <div>
          <div className="grid grid-cols-[4rem_minmax(0,1fr)_4rem] gap-2 text-xs text-muted-foreground">
            <span>Wir</span>
            <span />
            <span className="text-right">Gegner</span>
          </div>
          <StatRow label="Abschlüsse" us={shots.us.shots} them={shots.them.shots} />
          <StatRow label="aufs Tor" us={shots.us.onTarget} them={shots.them.onTarget} />
          <StatRow label="Chancenqualität (xG)" us={shots.us.xg} them={shots.them.xg} usText={de(shots.us.xg)} themText={de(shots.them.xg)} />
          {corners.us + corners.them > 0 && <StatRow label="Ecken" us={corners.us} them={corners.them} />}
          {setPieces.us.count + setPieces.them.count > 0 && (
            <StatRow
              label="Standards mit Abschluss"
              us={setPieces.us.leadingToShot}
              them={setPieces.them.leadingToShot}
              usText={`${setPieces.us.leadingToShot}/${setPieces.us.count}`}
              themText={`${setPieces.them.leadingToShot}/${setPieces.them.count}`}
            />
          )}
          <p className="mt-2 text-sm text-muted-foreground">
            {shots.us.shots > 0
              ? `Verwertung: ${shots.us.goals} ${shots.us.goals === 1 ? "Tor" : "Tore"} aus ${shots.us.shots} Abschlüssen (${Math.round((shots.us.conversion ?? 0) * 100)} %), erwartet waren etwa ${de(shots.us.xg)}.`
              : "Keine eigenen Abschlüsse erfasst."}
          </p>
        </div>
      )}

      {(duels.won + duels.lost > 0 || ballWins.total > 0) && (
        <Block title="Zweikämpfe und Ballgewinne">
          <dl className="grid grid-cols-2 gap-4">
            {duels.rate !== null && (
              <div>
                <dt className="text-sm text-muted-foreground">Zweikampfquote</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{Math.round(duels.rate * 100)} %</dd>
                <dd className="text-xs text-muted-foreground">
                  {duels.won} von {duels.won + duels.lost} gewonnen
                </dd>
              </div>
            )}
            {ballWins.total > 0 && (
              <div>
                <dt className="text-sm text-muted-foreground">Ballgewinne</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{ballWins.total}</dd>
                <dd className="text-xs text-muted-foreground">
                  meist {ballWins.byZone[0]?.label ?? "ohne Zonenangabe"}
                </dd>
              </div>
            )}
          </dl>
        </Block>
      )}

      {hasShots && (
        <Block
          title="Spielphasen"
          aside={<span className="text-xs text-muted-foreground">oben eure Phasen, unten die des Gegners</span>}
        >
          <PhaseBars phases={numbers.phases} />
          {(numbers.strongestPhase || numbers.weakestPhase) && (
            <ul className="mt-3 space-y-1 text-[15px]">
              {numbers.strongestPhase && (
                <li>
                  Stärkste Phase: <span className="font-semibold">{numbers.strongestPhase.label} Minute</span>
                  <span className="text-muted-foreground"> ({numbers.strongestPhase.shots.us} zu {numbers.strongestPhase.shots.them} Abschlüssen)</span>
                </li>
              )}
              {numbers.weakestPhase && (
                <li>
                  Schwächste Phase: <span className="font-semibold">{numbers.weakestPhase.label} Minute</span>
                  <span className="text-muted-foreground"> ({numbers.weakestPhase.shots.us} zu {numbers.weakestPhase.shots.them} Abschlüssen)</span>
                </li>
              )}
            </ul>
          )}
        </Block>
      )}

      {comparisons.length > 0 && (
        <Block title="Im Vergleich zu eurem Schnitt" aside={<span className="text-xs text-muted-foreground">aus {comparisons[0].basedOn} früheren Spielen</span>}>
          <ul className="divide-y divide-border">
            {comparisons.map((c) => (
              <li
                key={c.key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_7rem_6rem]"
              >
                <span className="text-[15px]">{c.label}</span>
                <span className="text-right font-display text-xl font-bold tabular-nums">{formatComparison(c, c.value)}</span>
                <span className="text-sm text-muted-foreground tabular-nums sm:text-right">Schnitt {formatComparison(c, c.average)}</span>
                <span
                  className={cn(
                    "text-right text-sm font-semibold",
                    c.verdict === "besser" ? "text-success" : c.verdict === "schlechter" ? "text-red-card" : "text-muted-foreground",
                  )}
                >
                  {c.verdict}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {hasShots && (
        <details className="group border-t border-border pt-3 text-sm text-muted-foreground">
          <summary className="flex min-h-11 cursor-pointer list-none items-center font-medium text-foreground">
            Wie wird die Chancenqualität (xG) geschätzt?
          </summary>
          <p className="mt-1 max-w-prose">
            Jeder Abschluss bekommt eine Torwahrscheinlichkeit nach Ort und Art: Elfmeter {de(XG_MODEL.penalty, 2)}, Großchance{" "}
            {de(XG_MODEL.bigChance, 2)}, Schuss im Strafraum {de(XG_MODEL.boxFoot, 2)}, Kopfball im Strafraum {de(XG_MODEL.boxHeader, 2)},
            zentral vor dem Strafraum {de(XG_MODEL.centralOutside, 2)}, von außen {de(XG_MODEL.wide, 3)}, ohne Ortsangabe{" "}
            {de(XG_MODEL.unknownZone, 2)}. Die Werte stammen aus dem Profifußball und sind für Amateur- und Jugendspiele eine
            grobe Orientierung, keine Messung.
          </p>
        </details>
      )}
    </section>
  );
}
