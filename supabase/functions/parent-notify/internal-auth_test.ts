import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { isInternalCall } from "./internal-auth.ts";

const secret = "a".repeat(64);

Deno.test("Elternbenachrichtigung: ohne Prüfschlüssel abgelehnt", () => {
  assertEquals(isInternalCall(null, secret), false);
  assertEquals(isInternalCall("", secret), false);
});

Deno.test("Elternbenachrichtigung: falscher Prüfschlüssel abgelehnt", () => {
  assertEquals(isInternalCall("b".repeat(64), secret), false);
  assertEquals(isInternalCall("a".repeat(63), secret), false);
});

Deno.test("Elternbenachrichtigung: fehlender gespeicherter Schlüssel lässt niemanden durch", () => {
  assertEquals(isInternalCall("", ""), false);
  assertEquals(isInternalCall("x", "x"), false);
  assertEquals(isInternalCall(secret, null), false);
});

Deno.test("Elternbenachrichtigung: richtiger Prüfschlüssel angenommen", () => {
  assertEquals(isInternalCall(secret, secret), true);
});
