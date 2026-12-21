/**
 * Matchplan der KI (Funktion match-preparation) in einer festen Form.
 * Die KI liefert manchmal unvollständige oder verschachtelte Daten; fehlende Teile bleiben leer.
 */

export type PreparationItem = {
  title?: string;
  description?: string;
  severity?: string;
  priority?: number;
  player_name?: string;
  recommendation?: string;
  reasoning?: string;
};

export type PreparationData = {
  recommended_formation?: string;
  formation_reasoning?: string;
  tactical_priorities?: PreparationItem[];
  opponent_warnings?: PreparationItem[];
  lineup_suggestions?: PreparationItem[];
  set_piece_plan?: string;
  own_risk_factors?: PreparationItem[];
  confidence_note?: string;
  match_history_count?: number;
  own_matches_count?: number;
};

const items = (value: unknown): PreparationItem[] =>
  Array.isArray(value) ? value.filter((v): v is PreparationItem => !!v && typeof v === "object") : [];
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

export const RECOMMENDATION: Record<string, string> = { start: "Startelf", bench: "Bank", watch: "Beobachten" };

/** Akzeptiert die gespeicherte Vorbereitung in allen bekannten Formen (direkt oder verschachtelt). */
export function toPreparationData(raw: unknown): PreparationData | string | null {
  if (typeof raw === "string") return text(raw);
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const nested = (obj.preparation as Record<string, unknown> | undefined)?.preparation_data ?? obj.preparation_data;
  const data = (nested && typeof nested === "object" ? nested : obj) as Record<string, unknown>;
  return {
    recommended_formation: text(data.recommended_formation) ?? undefined,
    formation_reasoning: text(data.formation_reasoning) ?? undefined,
    tactical_priorities: items(data.tactical_priorities),
    opponent_warnings: items(data.opponent_warnings),
    lineup_suggestions: items(data.lineup_suggestions),
    set_piece_plan: text(data.set_piece_plan) ?? undefined,
    own_risk_factors: items(data.own_risk_factors),
    confidence_note: text(data.confidence_note) ?? undefined,
    match_history_count: typeof data.match_history_count === "number" ? data.match_history_count : undefined,
    own_matches_count: typeof data.own_matches_count === "number" ? data.own_matches_count : undefined,
  };
}
