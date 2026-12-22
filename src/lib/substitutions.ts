/**
 * Wer steht auf dem Platz? Aus Aufstellung und Wechsel-Ereignissen berechnet.
 * Die Ereignisse sind die einzige Quelle: Löschen oder Nachtragen eines Wechsels wirkt
 * sofort überall. Rückwechsel (raus und später wieder rein) sind erlaubt.
 */
export interface SubEvent {
  event_type: string;
  team?: string | null;
  minute?: number | null;
  created_at?: string | null;
  /** raus */
  player_id?: string | null;
  player_name?: string | null;
  /** rein */
  related_player_id?: string | null;
  related_player_name?: string | null;
}

export interface SquadRow {
  player_id: string | null;
  player_name?: string | null;
  starting?: boolean | null;
  subbed_in_min?: number | null;
  subbed_out_min?: number | null;
}

const norm = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();

function is(row: SquadRow, id: string | null | undefined, name: string | null | undefined): boolean {
  if (id && row.player_id) return id === row.player_id;
  return !!norm(name) && norm(name) === norm(row.player_name);
}

function ordered(events: SubEvent[]): SubEvent[] {
  return events
    .filter((e) => e.event_type === "substitution" && e.team !== "away")
    .sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0) || String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")));
}

export function splitSquad<T extends SquadRow>(squad: T[], events: SubEvent[]): { onPitch: T[]; bench: T[] } {
  const playing = new Set(squad.filter((r) => r.starting));
  for (const e of ordered(events)) {
    for (const row of squad) {
      if (is(row, e.player_id, e.player_name)) playing.delete(row);
      if (is(row, e.related_player_id, e.related_player_name)) playing.add(row);
    }
  }
  return { onPitch: squad.filter((r) => playing.has(r)), bench: squad.filter((r) => !playing.has(r)) };
}

/** Erste Einwechslung und letzte Auswechslung je Spieler; vorhandene Werte bleiben stehen. */
export function withSubMinutes<T extends SquadRow>(squad: T[], events: SubEvent[]): T[] {
  const subs = ordered(events);
  if (subs.length === 0) return squad;
  return squad.map((row) => {
    const ins = subs.filter((e) => is(row, e.related_player_id, e.related_player_name));
    const outs = subs.filter((e) => is(row, e.player_id, e.player_name));
    if (ins.length === 0 && outs.length === 0) return row;
    return {
      ...row,
      subbed_in_min: row.subbed_in_min ?? (row.starting ? null : ins[0]?.minute ?? null),
      subbed_out_min: row.subbed_out_min ?? outs[outs.length - 1]?.minute ?? null,
    };
  });
}
