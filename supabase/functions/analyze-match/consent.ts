/**
 * Einwilligung bei Spielerwerten aus den Fotos.
 *
 * Nur Spieler mit ausdrücklicher Einwilligung („granted“) bekommen Einzelwerte
 * (Positionen, Heatmap, geschätzte Laufwerte). Ohne Einwilligung, bei „offen“
 * und bei `excluded_from_tracking` speichert die Analyse für diese Rückennummer
 * gar nichts. Team-Werte (Pressing, Grundordnung) bleiben davon unberührt.
 * Seiteneffektfrei, damit die Regel ohne Server getestet werden kann.
 */

export interface LineupConsentRow {
  player_id: string | null;
  team: string | null;
  shirt_number: number | null;
  player_name: string | null;
  excluded_from_tracking?: boolean | null;
  players?: { tracking_consent_status?: string | null } | Array<{ tracking_consent_status?: string | null }> | null;
}

export interface LineupSlot {
  player_id: string | null;
  player_name: string | null;
  /** false: für diese Nummer keine Einzelwerte speichern. */
  tracking_allowed: boolean;
}

function consentOf(row: LineupConsentRow): string | null {
  const rel = Array.isArray(row.players) ? row.players[0] : row.players;
  return rel?.tracking_consent_status ?? null;
}

export function trackingAllowed(row: LineupConsentRow): boolean {
  if (row.excluded_from_tracking) return false;
  // Ohne verknüpften Spieler (nur Name in der Aufstellung) gibt es keine Einwilligung.
  if (!row.player_id) return false;
  return consentOf(row) === "granted";
}

/** Aufstellung nach Team und Rückennummer, mit der Einwilligungs-Entscheidung je Platz. */
export function buildLineupSlots(rows: LineupConsentRow[] | null | undefined): Map<string, LineupSlot> {
  const map = new Map<string, LineupSlot>();
  for (const row of rows ?? []) {
    if (row.shirt_number == null || !row.team) continue;
    map.set(`${row.team}:${row.shirt_number}`, {
      player_id: row.player_id ?? null,
      player_name: row.player_name ?? null,
      tracking_allowed: trackingAllowed(row),
    });
  }
  return map;
}
