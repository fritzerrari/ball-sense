/** Hilfen für Pressetexte: Zitatvorschläge erkennen und Texte sicher exportieren. */

export interface QuoteLike {
  author?: string | null;
  text?: string | null;
  suggested?: boolean | null;
}

/**
 * Zitatvorschlag der KI? Neue Texte tragen `suggested: true`. Ältere Texte kennen das Feld nicht;
 * dort hat die KI Vorschläge mit „Vorschlag“ markiert.
 */
export function isSuggestedQuote(q: QuoteLike): boolean {
  if (q.suggested === true) return true;
  if (q.suggested === false) return false;
  return /vorschlag/i.test(`${q.author ?? ""} ${q.text ?? ""}`);
}

/** Nur echte Zitate gehen in Kopie, WhatsApp, E-Mail und Datei. */
export function publishableQuotes<T extends QuoteLike>(quotes: T[] | null | undefined): T[] {
  return (quotes ?? []).filter((q) => q && typeof q.text === "string" && q.text.trim() !== "" && !isSuggestedQuote(q));
}

export function escapeHtml(s: string | null | undefined): string {
  return (s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}
