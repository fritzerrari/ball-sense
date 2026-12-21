import { ReportBlock } from "@/components/report/ReportBlock";

interface TeamChance {
  shots_total?: number;
  shots_on_target?: number;
  accuracy_pct?: number;
  conversion_pct?: number;
  summary?: string;
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const fmt = (v: number | null, suffix = "") => (v === null ? "–" : `${Math.round(v)}${suffix}`);

/** Chancen aus den eingetragenen Abschlüssen: Wir gegen den Gegner. */
export default function ChanceQualityPanel({
  data,
  homeName,
  awayName,
}: {
  data: { home?: TeamChance; away?: TeamChance; verdict?: string };
  homeName: string;
  awayName: string;
}) {
  const home = data?.home ?? {};
  const away = data?.away ?? {};
  const rows: { label: string; us: string; them: string }[] = [
    { label: "Abschlüsse", us: fmt(n(home.shots_total)), them: fmt(n(away.shots_total)) },
    { label: "aufs Tor", us: fmt(n(home.shots_on_target)), them: fmt(n(away.shots_on_target)) },
    { label: "Genauigkeit", us: fmt(n(home.accuracy_pct), " %"), them: fmt(n(away.accuracy_pct), " %") },
    { label: "Verwertung", us: fmt(n(home.conversion_pct), " %"), them: fmt(n(away.conversion_pct), " %") },
  ];
  return (
    <ReportBlock title="Chancen" note="Aus den eingetragenen Abschlüssen und Toren.">
      <div className="overflow-hidden rounded-md border border-border bg-card">
        <div className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] gap-2 border-b border-border px-4 py-2 text-sm text-muted-foreground">
          <span />
          <span className="text-right">Wir</span>
          <span className="text-right">Gegner</span>
        </div>
        <dl className="divide-y divide-border">
          {rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-baseline gap-2 px-4 py-2.5">
              <dt className="text-[15px]">{r.label}</dt>
              <dd className="text-right font-display text-2xl font-bold tabular-nums">{r.us}</dd>
              <dd className="text-right font-display text-2xl font-bold tabular-nums text-muted-foreground">{r.them}</dd>
            </div>
          ))}
        </dl>
      </div>
      {data?.verdict && <p className="text-[15px] font-medium">{data.verdict}</p>}
      {(home.summary || away.summary) && (
        <div className="space-y-1 text-sm text-muted-foreground">
          {home.summary && (
            <p>
              {homeName}: {home.summary}
            </p>
          )}
          {away.summary && (
            <p>
              {awayName}: {away.summary}
            </p>
          )}
        </div>
      )}
    </ReportBlock>
  );
}
