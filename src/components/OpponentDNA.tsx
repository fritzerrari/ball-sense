import { ReportBlock, HairlineList } from "@/components/report/ReportBlock";

interface OpponentProfile {
  possession_control?: number;
  pressing_intensity?: number;
  counter_attack_threat?: number;
  defensive_discipline?: number;
  set_piece_danger?: number;
  transition_speed?: number;
  style_label?: string;
}

/** Die KI liefert die Hinweise fürs nächste Spiel als Liste oder als {do_actions, dont_actions}. */
type NextMatchActions = { do_actions?: unknown; dont_actions?: unknown } | unknown[] | null | undefined;

const DIMENSIONS: { key: keyof OpponentProfile; label: string }[] = [
  { key: "possession_control", label: "Ballbesitz" },
  { key: "pressing_intensity", label: "Pressing" },
  { key: "counter_attack_threat", label: "Konter" },
  { key: "transition_speed", label: "Umschalten" },
  { key: "defensive_discipline", label: "Ordnung hinten" },
  { key: "set_piece_danger", label: "Standards" },
];

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);

/** So spielt der Gegner: Stärken als Balken (0–100, Einschätzung der KI) und Hinweise fürs nächste Spiel. */
export default function OpponentDNA({ dna, actions }: { dna: OpponentProfile; actions?: NextMatchActions }) {
  const rows = DIMENSIONS.map((d) => ({ ...d, value: Number(dna?.[d.key]) })).filter((d) => Number.isFinite(d.value));
  const list = Array.isArray(actions) ? strings(actions) : [];
  const dos = !Array.isArray(actions) && actions ? strings(actions.do_actions) : [];
  const donts = !Array.isArray(actions) && actions ? strings(actions.dont_actions) : [];

  if (rows.length === 0 && list.length + dos.length + donts.length === 0) return null;

  return (
    <ReportBlock title="So spielt der Gegner" note="Einschätzung der KI aus den Spielfotos und euren Einträgen, 0 bis 100. Rot heißt: hier ist der Gegner besonders stark.">
      {typeof dna?.style_label === "string" && dna.style_label && <p className="font-display text-xl font-semibold">{dna.style_label}</p>}
      {rows.length > 0 && (
        <HairlineList>
          {rows.map((r) => {
            const v = Math.max(0, Math.min(100, Math.round(r.value)));
            return (
              <li key={r.key} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 px-4 py-2.5">
                <span className="text-[15px]">{r.label}</span>
                <span className="h-2.5 overflow-hidden rounded-[2px] bg-muted" aria-hidden="true">
                  <span className={`block h-full rounded-[2px] ${v >= 70 ? "bg-red-card" : "bg-foreground/60"}`} style={{ width: `${v}%` }} />
                </span>
                <span className="text-right text-sm font-semibold tabular-nums">{v}</span>
              </li>
            );
          })}
        </HairlineList>
      )}
      {list.length > 0 && (
        <div className="space-y-2 pt-2">
          <h4 className="font-display text-xl font-semibold">Fürs nächste Spiel</h4>
          <HairlineList>
            {list.map((a) => (
              <li key={a} className="px-4 py-2.5 text-[15px]">
                {a}
              </li>
            ))}
          </HairlineList>
        </div>
      )}
      {(dos.length > 0 || donts.length > 0) && (
        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          {dos.length > 0 && (
            <div className="space-y-2">
              <h4 className="font-display text-xl font-semibold">Machen</h4>
              <HairlineList>
                {dos.map((a) => (
                  <li key={a} className="flex gap-3 px-4 py-2.5 text-[15px]">
                    <span aria-hidden="true" className="mt-2 h-1.5 w-3 shrink-0 rounded-full bg-win" />
                    {a}
                  </li>
                ))}
              </HairlineList>
            </div>
          )}
          {donts.length > 0 && (
            <div className="space-y-2">
              <h4 className="font-display text-xl font-semibold">Lassen</h4>
              <HairlineList>
                {donts.map((a) => (
                  <li key={a} className="flex gap-3 px-4 py-2.5 text-[15px]">
                    <span aria-hidden="true" className="mt-2 h-1.5 w-3 shrink-0 rounded-full bg-red-card" />
                    {a}
                  </li>
                ))}
              </HairlineList>
            </div>
          )}
        </div>
      )}
    </ReportBlock>
  );
}
