export type MatchResult = "S" | "U" | "N";

/** Ergebnis aus Sicht des eigenen Teams: S(ieg), U(nentschieden), N(iederlage). */
export function resultOf(ours: number | null | undefined, theirs: number | null | undefined): MatchResult | null {
  if (typeof ours !== "number" || typeof theirs !== "number") return null;
  return ours > theirs ? "S" : ours < theirs ? "N" : "U";
}

/** Deutsche Dezimalschreibweise für Noten, z. B. 7.4 -> "7,4". */
export function formatGrade(value: unknown): string | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
