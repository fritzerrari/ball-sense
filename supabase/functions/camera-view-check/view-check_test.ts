import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { normalizeViewCheck, validateImageBase64 } from "./view-check.ts";

Deno.test("Kamera-Check: Prozentzahl schlägt das Urteil der KI", () => {
  const result = normalizeViewCheck({ field_visible: true, field_visible_pct: 40, both_goals_visible: true, verdict: "full_field", advice: "" });
  assertEquals(result.verdict, "partial");
  assertEquals(result.coverage_pct, 40);
  assertEquals(result.advice.length > 10, true);
});

Deno.test("Kamera-Check: ganzes Feld nur mit beiden Toren", () => {
  assertEquals(normalizeViewCheck({ field_visible: true, field_visible_pct: 92, both_goals_visible: true }).verdict, "full_field");
  assertEquals(normalizeViewCheck({ field_visible: true, field_visible_pct: 92, both_goals_visible: false }).verdict, "most_of_field");
});

Deno.test("Kamera-Check: kein Feld oder kaputte Antwort", () => {
  assertEquals(normalizeViewCheck({ field_visible: false, field_visible_pct: 70 }).verdict, "no_field");
  assertEquals(normalizeViewCheck(null).verdict, "no_field");
  assertEquals(normalizeViewCheck({ field_visible_pct: "abc" }).coverage_pct, 0);
  assertEquals(normalizeViewCheck({ field_visible: true, field_visible_pct: 250, both_goals_visible: true }).coverage_pct, 100);
});

Deno.test("Kamera-Check: Tipp wird gekürzt und bereinigt", () => {
  const long = "x ".repeat(200);
  assertEquals(normalizeViewCheck({ field_visible: true, field_visible_pct: 70, advice: long }).advice.length <= 160, true);
});

Deno.test("Kamera-Check: Bildprüfung", () => {
  assertEquals(validateImageBase64(undefined), null);
  assertEquals(validateImageBase64("abc"), null);
  const ok = "A".repeat(1200);
  assertEquals(validateImageBase64(`data:image/jpeg;base64,${ok}`), ok);
  assertEquals(validateImageBase64("<".repeat(1200)), null);
});
