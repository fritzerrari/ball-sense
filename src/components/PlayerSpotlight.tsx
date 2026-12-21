import { ReportBlock } from "@/components/report/ReportBlock";

interface SpotlightPlayer {
  name?: string;
  player_name?: string;
  description?: string;
  key_actions?: string;
  rating?: number;
  issues?: string;
  recommendation?: string;
}

/** Zwei Auffälligkeiten aus diesem Spiel: eine starke Leistung und wer Unterstützung braucht. Sachlich, ohne Rangliste. */
export default function PlayerSpotlight({ mvp, concern }: { mvp?: SpotlightPlayer | null; concern?: SpotlightPlayer | null }) {
  const entries = [
    { label: "Stark heute", p: mvp, detail: mvp?.key_actions, next: null as string | null | undefined },
    { label: "Braucht Unterstützung", p: concern, detail: concern?.issues, next: concern?.recommendation },
  ].filter((e): e is typeof e & { p: SpotlightPlayer } => !!e.p && !!(e.p.description || e.p.name || e.p.player_name));
  if (entries.length === 0) return null;
  return (
    <ReportBlock title="Auffällig in diesem Spiel" note="Einschätzung der KI. Bitte mit eigenem Blick prüfen, bevor du es weitergibst.">
      <div className="grid gap-3 sm:grid-cols-2">
        {entries.map((e) => (
          <div key={e.label} className="rounded-md border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">{e.label}</p>
            {(e.p.name || e.p.player_name) && <p className="font-display text-xl font-semibold">{e.p.name ?? e.p.player_name}</p>}
            {e.p.description && <p className="mt-1 text-[15px] leading-relaxed">{e.p.description}</p>}
            {e.detail && <p className="mt-1 text-sm text-muted-foreground">{e.detail}</p>}
            {e.next && (
              <p className="mt-2 text-[15px]">
                <span className="font-semibold">Nächster Schritt: </span>
                {e.next}
              </p>
            )}
          </div>
        ))}
      </div>
    </ReportBlock>
  );
}
