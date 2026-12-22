import { useState } from "react";
import { X } from "lucide-react";
import type { SquadPlayer } from "@/lib/match-events";
import { splitSquad, type SubEvent } from "@/lib/substitutions";

function PlayerGrid({ players, selected, onPick, label }: {
  players: SquadPlayer[];
  selected?: string | null;
  onPick: (player: SquadPlayer) => void;
  label: string;
}) {
  const sorted = [...players].sort((a, b) => (a.shirt_number ?? 999) - (b.shirt_number ?? 999));
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
      {sorted.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-pressed={selected === p.id}
          onClick={() => onPick(p)}
          className={`flex min-h-12 min-w-0 items-center gap-1.5 rounded-lg border px-2 text-left text-sm active:scale-[0.97] ${
            selected === p.id ? "border-primary bg-primary/15" : "border-border bg-card"
          }`}
        >
          <span className="font-display text-lg font-semibold tabular-nums">{p.shirt_number ?? "–"}</span>
          <span className="truncate">{p.player_name?.trim().split(/\s+/).pop() ?? "Ohne Namen"}</span>
        </button>
      ))}
    </div>
  );
}

const CloseButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label={label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground">
    <X className="h-5 w-5" aria-hidden />
  </button>
);

/** Zwei Tipps: raus, rein. Wer auf dem Platz steht, ergibt sich aus Startelf und bisherigen Wechseln. */
export function SubstitutionPicker({ squad, events, onSave, onCancel }: {
  squad: SquadPlayer[];
  events: SubEvent[];
  onSave: (out: SquadPlayer | null, into: SquadPlayer | null) => void;
  onCancel: () => void;
}) {
  const [out, setOut] = useState<SquadPlayer | null>(null);
  const { onPitch, bench } = splitSquad(squad, events);

  return (
    <section aria-label="Wechsel eintragen" className="space-y-2 rounded-xl border border-border bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">{out ? `${out.player_name ?? out.shirt_number} raus. Wer kommt rein?` : "Wer geht raus?"}</p>
        <CloseButton label="Wechsel abbrechen" onClick={onCancel} />
      </div>
      <PlayerGrid
        label={out ? "Spieler rein" : "Spieler raus"}
        players={out ? bench.filter((p) => p.id !== out.id) : onPitch}
        onPick={(p) => { if (out) onSave(out, p); else setOut(p); }}
      />
      <button type="button" onClick={() => (out ? onSave(out, null) : onSave(null, null))} className="min-h-11 w-full rounded-lg text-sm text-muted-foreground underline underline-offset-4">
        {out ? "Ohne Einwechselspieler speichern" : "Ohne Namen speichern"}
      </button>
    </section>
  );
}

/** Nachtrag zu einem schon gespeicherten Ereignis; darf jederzeit ignoriert werden. */
export function PlayerFollowUp({ question, squad, events, onPick, onDismiss }: {
  question: string;
  squad: SquadPlayer[];
  events: SubEvent[];
  onPick: (player: SquadPlayer) => void;
  onDismiss: () => void;
}) {
  const { onPitch } = splitSquad(squad, events);
  return (
    <section aria-label={question} className="space-y-2 rounded-xl border border-primary/40 bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">{question}</p>
        <CloseButton label="Ohne Spieler lassen" onClick={onDismiss} />
      </div>
      <PlayerGrid label={question} players={onPitch.length ? onPitch : squad} onPick={onPick} />
    </section>
  );
}
