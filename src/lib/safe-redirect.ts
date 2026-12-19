/**
 * Ziel nach der Anmeldung (?redirect=…) nur innerhalb der App zulassen.
 *
 * "//fremde-seite.de" oder "/\fremde-seite.de" würde der Router sonst per
 * window.location auf eine fremde Seite schicken (Phishing nach dem Login).
 * Steuerzeichen (Tab, Zeilenumbruch) entfernt der Browser beim Parsen und
 * macht daraus ebenfalls "//…". Ziele auf /login selbst ergäben eine Schleife.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  if (value === "/login" || value.startsWith("/login?") || value.startsWith("/login/") || value.startsWith("/login#")) return fallback;
  return value;
}
