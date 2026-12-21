/** Spielbereiche der KI-Auswertung auf Deutsch. Unbekannte Schlüssel bleiben, wie sie sind. */
const DIMENSION_LABEL: Record<string, string> = {
  pressing: "Pressing",
  build_up: "Spielaufbau",
  build_play: "Spielaufbau",
  buildup: "Spielaufbau",
  final_third: "Letztes Drittel",
  defensive_shape: "Ordnung gegen den Ball",
  defense: "Abwehr",
  defending: "Abwehr",
  transitions: "Umschalten",
  transition: "Umschalten",
  attack: "Angriff",
  offense: "Angriff",
  set_pieces: "Standards",
  set_piece: "Standards",
  compactness: "Kompaktheit",
  width: "Breite",
};

export const dimensionLabel = (d: string) => DIMENSION_LABEL[d.toLowerCase()] ?? d;
