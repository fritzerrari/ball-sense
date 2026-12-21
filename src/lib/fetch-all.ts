/** Eine Seite einer Supabase-Abfrage (from/to sind die Zeilen-Indizes für `.range()`). */
type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/**
 * Lädt alle Zeilen seitenweise. Supabase liefert pro Anfrage höchstens 1000 Zeilen und schneidet
 * den Rest still ab; bei Ereignissen über viele Spiele kommt man schnell darüber.
 * Die Abfrage braucht eine feste Sortierung (z. B. `.order("id")`), sonst können Seiten springen.
 */
export async function fetchAllRows<T>(page: (from: number, to: number) => Page<T>, pageSize = 1000, maxRows = 20_000): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw error;
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return rows;
}
