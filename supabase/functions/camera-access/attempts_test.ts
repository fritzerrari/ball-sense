import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { ATTEMPT_WINDOW_MS, MAX_FAILED_ATTEMPTS, attemptDecision, blockedMessage, clientAddress } from "./attempts.ts";

const NOW = Date.parse("2026-12-24T15:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

Deno.test("Vier falsche Codes sperren noch nicht, der fünfte schon", () => {
  assertEquals(MAX_FAILED_ATTEMPTS, 5);
  assertEquals(attemptDecision([ago(1), ago(2), ago(3), ago(4)], NOW).blocked, false);
  assertEquals(attemptDecision([ago(1), ago(2), ago(3), ago(4), ago(5)], NOW).blocked, true);
});

Deno.test("Die Sperre endet 15 Minuten nach dem ältesten gezählten Fehlversuch", () => {
  assertEquals(ATTEMPT_WINDOW_MS, 15 * 60_000);
  const failures = [ago(1), ago(2), ago(3), ago(4), ago(10)];
  assertEquals(attemptDecision(failures, NOW), { blocked: true, retryAfterSec: 5 * 60 });
  assertEquals(attemptDecision(failures, NOW + 5 * 60_000).blocked, false);
});

Deno.test("Fehlversuche älter als 15 Minuten zählen nicht mehr", () => {
  assertEquals(attemptDecision([ago(16), ago(17), ago(18), ago(19), ago(20), ago(1)], NOW).blocked, false);
});

Deno.test("Bei mehr als fünf Fehlversuchen zählen die jüngsten fünf", () => {
  const failures = [ago(1), ago(2), ago(3), ago(4), ago(5), ago(14)];
  assertEquals(attemptDecision(failures, NOW).retryAfterSec, 10 * 60);
});

Deno.test("Vorangestellte, frei gewählte Adressen ändern den Anschluss nicht", () => {
  assertEquals(clientAddress(new Headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" })), "203.0.113.9");
  assertEquals(clientAddress(new Headers({ "x-forwarded-for": "9.9.9.9, 203.0.113.9" })), "203.0.113.9");
  assertEquals(clientAddress(new Headers({ "cf-connecting-ip": "198.51.100.7", "x-forwarded-for": "1.2.3.4" })), "198.51.100.7");
  assertEquals(clientAddress(new Headers()), "unknown");
});

Deno.test("Hinweis nennt die Wartezeit in Minuten", () => {
  assertEquals(blockedMessage(30), "Zu viele falsche Codes. Bitte in 1 Minute noch einmal versuchen.");
  assertEquals(blockedMessage(601), "Zu viele falsche Codes. Bitte in 11 Minuten noch einmal versuchen.");
});
