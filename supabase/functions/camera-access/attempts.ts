// Versuchsbegrenzung für den 6-stelligen Kamera-Code. Ohne Seiteneffekte, damit Tests die echte Regel prüfen.

export const MAX_FAILED_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export type AttemptDecision = { blocked: boolean; retryAfterSec: number };

/** Gesperrt, sobald im Zeitfenster MAX_FAILED_ATTEMPTS falsche Codes liegen; frei, wenn der älteste davon herausfällt. */
export function attemptDecision(failedAt: Array<string | number>, now: number): AttemptDecision {
  const recent = failedAt
    .map((t) => (typeof t === "number" ? t : Date.parse(t)))
    .filter((t) => Number.isFinite(t) && t <= now && now - t < ATTEMPT_WINDOW_MS)
    .sort((a, b) => b - a)
    .slice(0, MAX_FAILED_ATTEMPTS);
  if (recent.length < MAX_FAILED_ATTEMPTS) return { blocked: false, retryAfterSec: 0 };
  const oldestCounted = recent[recent.length - 1];
  return { blocked: true, retryAfterSec: Math.max(1, Math.ceil((oldestCounted + ATTEMPT_WINDOW_MS - now) / 1000)) };
}

/**
 * Adresse des Anschlusses. cf-connecting-ip setzt das Netzwerk vor der Funktion selbst;
 * bei x-forwarded-for zählt der letzte Eintrag, weil der Aufrufer nur die vorderen frei wählen kann.
 */
export function clientAddress(headers: Headers): string {
  const direct = headers.get("cf-connecting-ip")?.trim();
  if (direct) return direct;
  const forwarded = (headers.get("x-forwarded-for") ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  return forwarded.length > 0 ? forwarded[forwarded.length - 1] : "unknown";
}

export function blockedMessage(retryAfterSec: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSec / 60));
  return `Zu viele falsche Codes. Bitte in ${minutes} ${minutes === 1 ? "Minute" : "Minuten"} noch einmal versuchen.`;
}
