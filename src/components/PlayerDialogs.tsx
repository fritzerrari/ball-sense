import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlayerConsentFields } from "@/components/PlayerConsentFields";
import { useCreatePlayer, useUpdatePlayer, useUpdatePlayerConsent } from "@/hooks/use-players";
import { POSITION_LABELS } from "@/lib/constants";
import { LINE_LABEL, numberTakenBy, type SquadPlayer } from "@/lib/squad";
import type { TrackingConsentStatus } from "@/lib/types";

/** Positionen nach Mannschaftsteil, so wie ein Trainer aufstellt. */
const POSITION_GROUPS: { label: string; codes: string[] }[] = [
  { label: LINE_LABEL.tor, codes: ["TW"] },
  { label: LINE_LABEL.abwehr, codes: ["IV", "LIV", "RIV", "LV", "RV"] },
  { label: LINE_LABEL.mittelfeld, codes: ["ZDM", "ZM", "LM", "RM", "ZOM"] },
  { label: LINE_LABEL.sturm, codes: ["LA", "RA", "HS", "ST"] },
];

const inputClass =
  "h-12 w-full rounded-md border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

type EditablePlayer = { id: string; name: string; number: number | null; position: string | null };

/** Anlegen (player = null) oder Bearbeiten eines Spielers. */
export function PlayerFormDialog({
  open,
  onOpenChange,
  player,
  squad,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  player: EditablePlayer | null;
  /** Für den Hinweis auf doppelte Rückennummern. */
  squad: SquadPlayer[];
}) {
  const createPlayer = useCreatePlayer();
  const updatePlayer = useUpdatePlayer();
  const ids = { name: useId(), number: useId(), position: useId(), hint: useId() };
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [position, setPosition] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(player?.name ?? "");
    setNumber(typeof player?.number === "number" ? String(player.number) : "");
    setPosition(player?.position ?? "");
  }, [open, player]);

  const parsedNumber = number === "" ? null : Number.parseInt(number, 10);
  const duplicate = numberTakenBy(squad, parsedNumber, player?.id);
  const saving = createPlayer.isPending || updatePlayer.isPending;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const data = { name: trimmed, number: parsedNumber, position: position || null };
    try {
      if (player) await updatePlayer.mutateAsync({ id: player.id, ...data });
      else await createPlayer.mutateAsync(data);
      onOpenChange(false);
    } catch {
      // Meldung kommt aus dem Hook; Formular bleibt offen, damit nichts verloren geht.
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{player ? "Spieler bearbeiten" : "Spieler anlegen"}</DialogTitle>
          <DialogDescription>Name reicht. Nummer und Position helfen bei Aufstellung und Auswertung.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-1 space-y-4">
          <div>
            <label htmlFor={ids.name} className="mb-1.5 block text-sm font-medium">Name</label>
            <input
              id={ids.name}
              type="text"
              required
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Max Müller"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-[7rem_1fr] gap-3">
            <div>
              <label htmlFor={ids.number} className="mb-1.5 block text-sm font-medium">Nummer</label>
              <input
                id={ids.number}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                value={number}
                onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, 2))}
                aria-describedby={duplicate ? ids.hint : undefined}
                placeholder="10"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor={ids.position} className="mb-1.5 block text-sm font-medium">Position</label>
              <select id={ids.position} value={position} onChange={(e) => setPosition(e.target.value)} className={inputClass}>
                <option value="">Ohne Position</option>
                {POSITION_GROUPS.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.codes.map((code) => (
                      <option key={code} value={code}>{POSITION_LABELS[code]} ({code})</option>
                    ))}
                  </optgroup>
                ))}
                {/* Ältere Einträge mit anderem Kürzel bleiben auswählbar. */}
                {position && !POSITION_GROUPS.some((g) => g.codes.includes(position)) && <option value={position}>{position}</option>}
              </select>
            </div>
          </div>
          {duplicate && (
            <p id={ids.hint} className="flex items-center gap-2 text-sm">
              <span aria-hidden="true" className="inline-block h-4 w-3 shrink-0 -rotate-6 rounded-[2px] bg-yellow-card" />
              Nummer {parsedNumber} trägt schon {duplicate.name}.
            </p>
          )}
          <Button type="submit" className="h-12 w-full text-base" disabled={!name.trim() || saving}>
            {saving ? "Wird gespeichert …" : player ? "Änderungen speichern" : "Spieler anlegen"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type ConsentPlayer = {
  id: string;
  name: string;
  number: number | null;
  tracking_consent_status?: TrackingConsentStatus | null;
  tracking_consent_notes?: string | null;
  tracking_consent_updated_at?: string | null;
};

/** Einwilligung (Foto-Auswertung) für einen Spieler eintragen – nur für Vereins-Admins. */
export function PlayerConsentDialog({ player, onClose }: { player: ConsentPlayer | null; onClose: () => void }) {
  const updateConsent = useUpdatePlayerConsent();
  const [status, setStatus] = useState<TrackingConsentStatus>("unknown");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!player) return;
    setStatus(player.tracking_consent_status ?? "unknown");
    setNotes(player.tracking_consent_notes ?? "");
  }, [player]);

  const save = async () => {
    if (!player) return;
    try {
      await updateConsent.mutateAsync({
        playerId: player.id,
        tracking_consent_status: status,
        tracking_consent_notes: notes.trim() || null,
      });
      onClose();
    } catch {
      // Meldung kommt aus dem Hook.
    }
  };

  return (
    <Dialog open={!!player} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="border-border bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Einwilligung pflegen</DialogTitle>
          <DialogDescription>
            {player ? `${player.name}${typeof player.number === "number" ? `, Nummer ${player.number}` : ""}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <PlayerConsentFields
            status={status}
            notes={notes}
            updatedAt={player?.tracking_consent_updated_at}
            onStatusChange={setStatus}
            onNotesChange={setNotes}
            disabled={updateConsent.isPending}
          />
          <Button className="h-12 w-full text-base" onClick={save} disabled={updateConsent.isPending}>
            Einwilligung speichern
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
