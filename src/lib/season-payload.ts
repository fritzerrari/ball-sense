// Die Saison-Funktion liefert je nach Quelle (API-Football, fussball.de, eigene Historie)
// unterschiedlich vollständige Daten. Listen fehlen manchmal ganz – dann stürzte die Seite ab.

const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

export function normalizeSeasonPayload<T extends Record<string, unknown>>(raw: unknown): T | undefined {
  const candidate =
    raw && typeof raw === "object" && "data" in (raw as Record<string, unknown>) && (raw as Record<string, unknown>).data
      ? (raw as Record<string, unknown>).data
      : raw;
  if (!candidate || typeof candidate !== "object") return undefined;
  const obj = candidate as Record<string, unknown>;
  // Ohne Vereins- und Tabellendaten ist es keine Saisonantwort (z. B. Fehlerobjekt mit Status 200).
  if (!obj.club && !Array.isArray(obj.standings) && !Array.isArray(obj.last_results)) return undefined;
  return {
    ...obj,
    club: obj.club && typeof obj.club === "object" ? obj.club : { name: "" },
    standings: list(obj.standings),
    last_results: list(obj.last_results),
    upcoming: list(obj.upcoming),
    top_scorers: list(obj.top_scorers),
    injuries: list(obj.injuries),
    club_news: list(obj.club_news),
  } as unknown as T;
}
