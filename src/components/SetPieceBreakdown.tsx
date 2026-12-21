import { ReportBlock } from "@/components/report/ReportBlock";

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Standards: Ecken beider Teams und Tore nach Standards. */
export default function SetPieceBreakdown({
  data,
}: {
  data: { home_corners?: number; away_corners?: number; goals_from_set_pieces?: number; summary?: string };
  homeName?: string;
  awayName?: string;
}) {
  const goals = n(data?.goals_from_set_pieces);
  return (
    <ReportBlock title="Standards" note="Aus den eingetragenen Ecken und Toren.">
      <dl className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-md border border-border bg-card">
        <div className="px-3 py-3">
          <dt className="text-sm text-muted-foreground">Ecken wir</dt>
          <dd className="font-display text-3xl font-bold tabular-nums">{n(data?.home_corners) ?? "–"}</dd>
        </div>
        <div className="px-3 py-3">
          <dt className="text-sm text-muted-foreground">Ecken Gegner</dt>
          <dd className="font-display text-3xl font-bold tabular-nums">{n(data?.away_corners) ?? "–"}</dd>
        </div>
        <div className="px-3 py-3">
          <dt className="text-sm text-muted-foreground">Tore aus Standards</dt>
          <dd className="font-display text-3xl font-bold tabular-nums">{goals ?? "–"}</dd>
        </div>
      </dl>
      {data?.summary && <p className="text-[15px] leading-relaxed">{data.summary}</p>}
    </ReportBlock>
  );
}
