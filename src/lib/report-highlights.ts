// Wählt die Inhalte für die drei Schnellüberblick-Karten im Spielbericht.
//
// Vorher landeten einfach die drei Erkenntnisse mit der höchsten Wirkung unter
// "Top-Stärken" – auch Schwächen wie die Ursache eines Gegentors. Neue Berichte
// liefern eine Einordnung (polarity); ältere Berichte ohne Einordnung bekommen
// eine neutrale Überschrift statt einer falschen.

export type InsightPolarity = "strength" | "weakness" | "neutral";

export interface InsightSectionLike {
  title: string;
  content: string;
}

interface ParsedInsight {
  title: string;
  description: string;
  impact: number;
  polarity: InsightPolarity | null;
}

export interface ReportHighlights {
  strengthsTitle: string;
  strengths: string[];
  risks: string[];
  actions: string[];
}

function parseJson(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function asPolarity(value: unknown): InsightPolarity | null {
  return value === "strength" || value === "weakness" || value === "neutral" ? value : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function parseInsights(insights: InsightSectionLike[]): ParsedInsight[] {
  return insights.map((ins) => {
    const parsed = parseJson(ins.content);
    const obj = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    const impact = typeof obj.impact_score === "number" && Number.isFinite(obj.impact_score) ? obj.impact_score : 0;
    return {
      title: ins.title,
      description: text(obj.description) ?? text(ins.content) ?? ins.title,
      impact,
      polarity: asPolarity(obj.polarity),
    };
  });
}

function severityScore(risk: Record<string, unknown>): number {
  const s = risk.severity;
  if (typeof s === "number" && Number.isFinite(s)) return s;
  if (s === "high" || s === "critical") return 9;
  if (s === "medium") return 5;
  if (s === "low") return 2;
  return 0;
}

export function pickRisks(riskMatrix: unknown, limit = 3): string[] {
  if (!Array.isArray(riskMatrix)) return [];
  const risks = riskMatrix.filter((r): r is Record<string, unknown> => !!r && typeof r === "object");
  const urgent = risks
    .filter((r) => r.urgency === "immediate" || severityScore(r) >= 7)
    .sort((a, b) => severityScore(b) - severityScore(a));
  const pool = urgent.length > 0 ? urgent : [...risks].sort((a, b) => severityScore(b) - severityScore(a));
  return pool
    .slice(0, limit)
    .map((r) => text(r.title) ?? text(r.description) ?? "Risiko");
}

export interface RiskItem {
  title: string;
  description: string | null;
  /** Rot = sofort angehen (dringend oder schwer), Gelb = bald angehen. */
  level: "red" | "yellow";
}

/** Risiken mit Dringlichkeit für die Kartenmarker (Rot vor Gelb, schwerste zuerst). */
export function pickRiskItems(riskMatrix: unknown, limit = 3): RiskItem[] {
  if (!Array.isArray(riskMatrix)) return [];
  return riskMatrix
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => {
      const score = severityScore(r);
      const level: RiskItem["level"] = r.urgency === "immediate" || score >= 8 ? "red" : "yellow";
      return {
        title: text(r.title) ?? text(r.description) ?? "Risiko",
        description: text(r.title) ? text(r.description) : null,
        level,
        score,
      };
    })
    .sort((a, b) => (a.level === b.level ? b.score - a.score : a.level === "red" ? -1 : 1))
    .slice(0, limit)
    .map(({ title, description, level }) => ({ title, description, level }));
}

export function pickActions(nextMatchActions: unknown, limit = 3): string[] {
  let list: unknown[] = [];
  if (Array.isArray(nextMatchActions)) list = nextMatchActions;
  else if (nextMatchActions && typeof nextMatchActions === "object") {
    const obj = nextMatchActions as Record<string, unknown>;
    const candidate = obj.do ?? obj.actions ?? obj.items;
    if (Array.isArray(candidate)) list = candidate;
  }
  return list
    .map((a) => {
      if (typeof a === "string") return text(a);
      if (a && typeof a === "object") {
        const o = a as Record<string, unknown>;
        return text(o.action) ?? text(o.title) ?? text(o.description);
      }
      return null;
    })
    .filter((a): a is string => !!a)
    .slice(0, limit);
}

export function pickHighlights(
  insights: InsightSectionLike[],
  riskMatrix: unknown,
  nextMatchActions: unknown,
): ReportHighlights {
  const parsed = parseInsights(insights).sort((a, b) => b.impact - a.impact);
  const classified = parsed.some((p) => p.polarity !== null);

  const strengths = classified
    ? parsed.filter((p) => p.polarity === "strength").slice(0, 3).map((p) => p.description)
    : parsed.slice(0, 3).map((p) => p.description);

  let risks = pickRisks(riskMatrix);
  if (risks.length === 0 && classified) {
    risks = parsed.filter((p) => p.polarity === "weakness").slice(0, 3).map((p) => p.title);
  }

  return {
    strengthsTitle: classified ? "Top-Stärken" : "Wichtigste Erkenntnisse",
    strengths,
    risks,
    actions: pickActions(nextMatchActions),
  };
}
