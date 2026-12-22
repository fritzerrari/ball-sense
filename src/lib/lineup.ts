/**
 * Aufstellung: wer spielt von Anfang an, wer sitzt auf der Bank.
 * Reine Funktionen; gespeichert wird nur der Unterschied zum Stand in der Datenbank,
 * damit Zeilen (und ihr Tracking-Ausschluss) erhalten bleiben.
 */
export type Role = "start" | "bench";
export type Selection = Record<string, Role>;

export interface LineupRow {
  id: string;
  player_id: string | null;
  player_name: string | null;
  shirt_number: number | null;
  starting: boolean;
}

export interface LineupPlayer {
  id: string;
  name: string;
  number: number | null;
}

export const SQUAD_SIZES = [11, 9, 7, 5] as const;

export function countRoles(selection: Selection): { start: number; bench: number } {
  const roles = Object.values(selection);
  const start = roles.filter((r) => r === "start").length;
  return { start, bench: roles.length - start };
}

/** Antippen: dazu (Startplatz, solange einer frei ist, sonst Bank) oder wieder weg. */
export function togglePlayer(selection: Selection, playerId: string, size: number): Selection {
  const next = { ...selection };
  if (next[playerId]) delete next[playerId];
  else next[playerId] = countRoles(selection).start < size ? "start" : "bench";
  return next;
}

export function setRole(selection: Selection, playerId: string, role: Role): Selection {
  return { ...selection, [playerId]: role };
}

/** Auswahl aus gespeicherten Zeilen; Spieler, die es im Kader nicht mehr gibt, fallen weg. */
export function selectionFromRows(rows: LineupRow[], playerIds: Set<string>): Selection {
  const selection: Selection = {};
  for (const row of rows) {
    if (row.player_id && playerIds.has(row.player_id)) selection[row.player_id] = row.starting ? "start" : "bench";
  }
  return selection;
}

export interface LineupChanges {
  insert: { match_id: string; team: "home"; player_id: string; player_name: string; shirt_number: number | null; starting: boolean }[];
  startIds: string[];
  benchIds: string[];
  removeIds: string[];
}

export function lineupChanges(matchId: string, rows: LineupRow[], selection: Selection, players: LineupPlayer[]): LineupChanges {
  const changes: LineupChanges = { insert: [], startIds: [], benchIds: [], removeIds: [] };
  const byId = new Map(players.map((p) => [p.id, p]));
  const seen = new Set<string>();

  for (const row of rows) {
    // Zeilen ohne Kader-Spieler (z. B. von Hand benannt) bleiben unangetastet.
    if (!row.player_id || !byId.has(row.player_id)) continue;
    const role = selection[row.player_id];
    if (!role || seen.has(row.player_id)) {
      changes.removeIds.push(row.id);
      continue;
    }
    seen.add(row.player_id);
    if (row.starting !== (role === "start")) (role === "start" ? changes.startIds : changes.benchIds).push(row.id);
  }

  for (const [playerId, role] of Object.entries(selection)) {
    const player = byId.get(playerId);
    if (!player || seen.has(playerId)) continue;
    changes.insert.push({
      match_id: matchId,
      team: "home",
      player_id: player.id,
      player_name: player.name,
      shirt_number: player.number,
      starting: role === "start",
    });
  }
  return changes;
}
