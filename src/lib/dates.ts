// Datumshilfen in lokaler Zeit.
//
// toISOString() liefert UTC. Zwischen Mitternacht und 1–2 Uhr deutscher Zeit
// war "heute" dadurch noch gestern – ein Spiel vom Vortag erschien dann als
// "Spieltag heute!".

/** Heutiges (oder gegebenes) Datum als YYYY-MM-DD in lokaler Zeit. */
export function localDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Kalendertage von heute bis zum Datum (YYYY-MM-DD): 0 = heute, 1 = morgen, -1 = gestern. */
export function calendarDaysUntil(dateStr: string, now: Date = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr ?? "");
  if (!match) return null;
  const target = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}
