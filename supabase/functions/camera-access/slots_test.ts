import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { normalizeDeviceId, pickHelperSlot } from "./slots.ts";

const s = (id: string, code: string, index: number, status: Record<string, unknown> = {}, created = "2026-12-19T10:00:00Z") =>
  ({ id, code_id: code, camera_index: index, status_data: status, created_at: created });

Deno.test("Erster Helfer bekommt Kamera 1, nicht die 0 des Trainers", () => {
  assertEquals(pickHelperSlot([], "code-a", "device-aaaa1111"), { kind: "new", cameraIndex: 1 });
});

Deno.test("Zweiter Elternteil mit demselben Code wirft den ersten nicht hinaus", () => {
  const sessions = [s("1", "code-a", 1, { device_id: "device-aaaa1111" })];
  assertEquals(pickHelperSlot(sessions, "code-a", "device-bbbb2222"), { kind: "new", cameraIndex: 2 });
  // Dasselbe Handy gibt den Code erneut ein → dieselbe Sitzung.
  assertEquals(pickHelperSlot(sessions, "code-a", "device-aaaa1111").kind, "reuse");
});

Deno.test("Ältere App ohne Geräte-Kennung: eine Sitzung je Code wie bisher", () => {
  const sessions = [s("1", "code-a", 1)];
  assertEquals(pickHelperSlot(sessions, "code-a", null), { kind: "reuse", session: sessions[0] });
  assertEquals(pickHelperSlot(sessions, "code-b", null), { kind: "new", cameraIndex: 2 });
});

Deno.test("Voll: drei Helfer filmen; Platz eines gegangenen Helfers wird frei", () => {
  const full = [s("1", "a", 1, { device_id: "d1-xxxxxxxx" }), s("2", "a", 2, { device_id: "d2-xxxxxxxx" }), s("3", "a", 3, { device_id: "d3-xxxxxxxx" })];
  assertEquals(pickHelperSlot(full, "a", "d4-xxxxxxxx"), { kind: "full" });
  const oneLeft = [...full.slice(0, 2), s("3", "a", 3, { device_id: "d3-xxxxxxxx", phase: "left" })];
  assertEquals(pickHelperSlot(oneLeft, "a", "d4-xxxxxxxx"), { kind: "new", cameraIndex: 3 });
});

Deno.test("Alte Sitzung mit Kamera 0 blockiert keinen Helfer-Platz", () => {
  assertEquals(pickHelperSlot([s("old", "a", 0, { device_id: "d0-xxxxxxxx" })], "a", "d9-xxxxxxxx"), { kind: "new", cameraIndex: 1 });
});

Deno.test("Geräte-Kennung wird geprüft", () => {
  assertEquals(normalizeDeviceId("2f1c8a4e-1111-4b3c-9a2d-ffffffffffff"), "2f1c8a4e-1111-4b3c-9a2d-ffffffffffff");
  assertEquals(normalizeDeviceId("x"), null);
  assertEquals(normalizeDeviceId("<script>alert(1)</script>"), null);
});
