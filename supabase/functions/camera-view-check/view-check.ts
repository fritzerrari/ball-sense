/**
 * Hauptkamera-Check: Ist das ganze Feld im Bild?
 * Reine Funktionen (ohne Netzwerk), damit die Bewertung testbar bleibt.
 */

export type ViewVerdict = "full_field" | "most_of_field" | "partial" | "no_field";

export interface ViewCheckResult {
  verdict: ViewVerdict;
  coverage_pct: number;
  both_goals_visible: boolean;
  advice: string;
}

const VERDICTS: readonly ViewVerdict[] = ["full_field", "most_of_field", "partial", "no_field"];

function clampPct(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(100, Math.max(0, n)));
}

/**
 * Macht aus der KI-Antwort ein verlässliches Ergebnis. Die Prozentzahl hat
 * Vorrang vor dem Urteil der KI, damit „ganzes Feld“ nie bei 40 % erscheint.
 */
export function normalizeViewCheck(raw: unknown): ViewCheckResult {
  const r = (raw && typeof raw === "object") ? raw as Record<string, unknown> : {};
  const coverage = clampPct(r.field_visible_pct);
  const bothGoals = r.both_goals_visible === true;
  const fieldSeen = r.field_visible !== false && coverage > 0;
  let verdict: ViewVerdict = VERDICTS.includes(r.verdict as ViewVerdict) ? r.verdict as ViewVerdict : "partial";

  if (!fieldSeen || coverage < 10) verdict = "no_field";
  else if (coverage >= 85 && bothGoals) verdict = "full_field";
  else if (coverage >= 65) verdict = "most_of_field";
  else verdict = "partial";

  const aiAdvice = typeof r.advice === "string" ? r.advice.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  return {
    verdict,
    coverage_pct: coverage,
    both_goals_visible: bothGoals,
    advice: aiAdvice || defaultAdvice(verdict),
  };
}

export function defaultAdvice(verdict: ViewVerdict): string {
  switch (verdict) {
    case "full_field":
      return "Passt so. Handy nicht mehr bewegen.";
    case "most_of_field":
      return "Fast alles drauf. Etwas höher stellen oder 0,5× Weitwinkel einschalten.";
    case "partial":
      return "Nur ein Teil des Feldes ist zu sehen. Höher und weiter weg aufstellen, Querformat, Weitwinkel.";
    default:
      return "Kein Spielfeld erkannt. Kamera aufs Feld richten, nichts vor die Linse halten.";
  }
}

/** Grobe Plausibilität für das hochgeladene Bild (Base64 ohne Präfix). */
export function validateImageBase64(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.startsWith("data:") ? value.slice(value.indexOf(",") + 1) : value;
  if (cleaned.length < 500 || cleaned.length > 600_000) return null;
  if (!/^[A-Za-z0-9+/=\s]+$/.test(cleaned.slice(0, 2000))) return null;
  return cleaned;
}
