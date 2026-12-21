import { ReportBlock, HairlineList } from "@/components/report/ReportBlock";

interface FormationEntry {
  frame_index: number;
  minute_approx: number;
  home_formation: string;
  away_formation: string;
  change_trigger?: string;
}

interface Segment {
  from: number;
  to: number;
  home: string;
  away: string;
  trigger?: string;
}

/** Gleiche Grundordnungen hintereinander zu einem Abschnitt zusammenfassen. */
function segments(data: FormationEntry[]): Segment[] {
  const sorted = data
    .filter((e) => e && Number.isFinite(e.minute_approx) && (e.home_formation || e.away_formation))
    .sort((a, b) => a.minute_approx - b.minute_approx);
  const end = Math.max(90, sorted[sorted.length - 1]?.minute_approx ?? 90);
  const out: Segment[] = [];
  for (const e of sorted) {
    const last = out[out.length - 1];
    if (last && last.home === e.home_formation && last.away === e.away_formation) continue;
    if (last) last.to = e.minute_approx;
    out.push({ from: e.minute_approx, to: end, home: e.home_formation, away: e.away_formation, trigger: e.change_trigger });
  }
  if (out[0]) out[0].from = 0;
  return out;
}

/** Abschnitte einer Mannschaft: gleiche Grundordnung hintereinander wird zusammengefasst. */
function teamSegments(segs: Segment[], pick: (s: Segment) => string): { from: number; to: number; label: string }[] {
  const out: { from: number; to: number; label: string }[] = [];
  for (const s of segs) {
    const label = pick(s);
    const last = out[out.length - 1];
    if (last && last.label === label) last.to = s.to;
    else out.push({ from: s.from, to: s.to, label });
  }
  return out;
}

function Row({ label, segs, pick, end }: { label: string; segs: Segment[]; pick: (s: Segment) => string; end: number }) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="relative h-9 overflow-hidden rounded-[3px] bg-muted">
        {teamSegments(segs, pick).map((s, i) => {
          const left = (s.from / end) * 100;
          const width = ((s.to - s.from) / end) * 100;
          return (
            <div
              key={i}
              className={`absolute top-0 flex h-full items-center justify-center border-r border-background text-sm font-semibold ${i % 2 === 0 ? "bg-foreground/85 text-background" : "bg-raised text-foreground"}`}
              style={{ left: `${left}%`, width: `${width}%` }}
              title={`${Math.round(s.from)}. bis ${Math.round(s.to)}. Minute: ${s.label}`}
            >
              {width > 16 ? s.label : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Grundordnung beider Teams im Spielverlauf, aus den Spielfotos geschätzt. */
export default function FormationTimeline({ data }: { data: FormationEntry[] }) {
  const segs = segments(Array.isArray(data) ? data : []);
  if (!segs.length) return null;
  const end = Math.max(90, segs[segs.length - 1].to);
  const changes = segs.slice(1).map((s, i) => ({ s, prev: segs[i] }));
  return (
    <ReportBlock title="Grundordnung im Spielverlauf" note="Aus den Spielfotos geschätzt.">
      <div className="space-y-2 rounded-md border border-border bg-card p-4">
        <Row label="Wir" segs={segs} pick={(s) => s.home} end={end} />
        <Row label="Gegner" segs={segs} pick={(s) => s.away} end={end} />
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 text-sm text-muted-foreground">
          <span />
          <div className="flex justify-between tabular-nums">
            <span>0.</span>
            <span>45.</span>
            <span>{Math.round(end)}.</span>
          </div>
        </div>
      </div>
      {changes.length > 0 && (
        <HairlineList>
          {changes.map(({ s, prev }, i) => (
            <li key={i} className="px-4 py-2.5">
              <p className="text-sm text-muted-foreground">etwa {Math.round(s.from)}. Minute</p>
              <p className="text-[15px]">
                {prev.home !== s.home && (
                  <>
                    Wir: {prev.home} zu <span className="font-semibold">{s.home}</span>
                  </>
                )}
                {prev.home !== s.home && prev.away !== s.away && ". "}
                {prev.away !== s.away && (
                  <>
                    Gegner: {prev.away} zu <span className="font-semibold">{s.away}</span>
                  </>
                )}
                {s.trigger ? ` (${s.trigger})` : ""}
              </p>
            </li>
          ))}
        </HairlineList>
      )}
    </ReportBlock>
  );
}
