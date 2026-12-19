/**
 * Seitenwechsel zur 2. Halbzeit: x-Koordinaten der H2-Bilder spiegeln, damit alle
 * Positionen aus Sicht der 1. Halbzeit vergleichbar bleiben. Der Abschluss-Auftrag
 * enthält beide Halbzeiten; Bilder vor dem Anpfiff der 2. Halbzeit bleiben unverändert.
 * Ohne verlässliche Zeit (ältere Analysen) wird wie bisher alles gespiegelt.
 */
export function mirrorSecondHalfFrames(framePositions: any[] | undefined, h2StartMs: number): number {
  if (!Array.isArray(framePositions)) return 0;
  let mirrored = 0;
  for (const fr of framePositions) {
    if (!fr || typeof fr !== "object") continue;
    if (Number.isFinite(h2StartMs) && typeof fr.frame_ts === "number" && fr.frame_ts > 1e11 && fr.frame_ts < h2StartMs) continue;
    mirrored++;
    if (Array.isArray(fr.players)) {
      for (const p of fr.players) {
        if (p && typeof p.x === "number") p.x = 100 - p.x;
      }
    }
    if (fr.ball && typeof fr.ball.x === "number") fr.ball.x = 100 - fr.ball.x;
  }
  return mirrored;
}
