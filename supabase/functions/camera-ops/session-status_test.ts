import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  buildStatusData,
  enqueueCommand,
  helperMatchState,
  helperTimingUpdate,
  legacyCommand,
  normalizeRole,
  parseCommandQueue,
  serializeCommandQueue,
} from "./session-status.ts";

Deno.test("Rollen: nur bekannte Werte", () => {
  assertEquals(normalizeRole("overview"), "overview");
  assertEquals(normalizeRole("scenes"), "scenes");
  assertEquals(normalizeRole("events"), "events");
  assertEquals(normalizeRole("admin"), null);
  assertEquals(normalizeRole(undefined), null);
});

Deno.test("Befehle: altes Einzelwort wird gelesen, Unsinn verworfen", () => {
  assertEquals(parseCommandQueue("start", 1000), [{ c: "start", at: 1000 }]);
  assertEquals(parseCommandQueue("drop table", 1000), []);
  assertEquals(parseCommandQueue(null, 1000), []);
  assertEquals(parseCommandQueue("[{\"c\":\"stop\",\"at\":5},{\"c\":\"evil\",\"at\":6}]", 1000), [{ c: "stop", at: 5 }]);
  assertEquals(parseCommandQueue("[kaputt", 1000), []);
});

Deno.test("Befehle: Anstupsen überschreibt keinen offenen Halbzeit-Befehl mehr", () => {
  let queue = enqueueCommand([], "start", 100);
  queue = enqueueCommand(queue, "ping", 200);
  queue = enqueueCommand(queue, "ping", 300);
  assertEquals(queue.map((entry) => entry.c), ["start", "ping"]);
  assertEquals(legacyCommand(queue), "start");
  const raw = serializeCommandQueue(queue);
  assertEquals(parseCommandQueue(raw, 999), queue);
});

Deno.test("Befehle: Kennungen steigen streng, Doppelte direkt hintereinander verschmelzen", () => {
  let queue = enqueueCommand([], "halftime", 100);
  queue = enqueueCommand(queue, "halftime", 100);
  assertEquals(queue.length, 1);
  queue = enqueueCommand(queue, "start", 100);
  assertEquals(queue.map((entry) => entry.at), [101, 102]);
});

Deno.test("Befehle: Warteschlange bleibt begrenzt", () => {
  let queue = [] as ReturnType<typeof enqueueCommand>;
  for (let i = 0; i < 20; i++) queue = enqueueCommand(queue, i % 2 ? "start" : "halftime", i * 10);
  assertEquals(queue.length, 8);
  assertEquals(queue[queue.length - 1].c, "start");
});

Deno.test("Status: Vorschaubild, Rolle und Gerätename bleiben erhalten", () => {
  const first = buildStatusData({}, {
    phase: "recording", frame_count: 12, thumbnail: "abc", device_label: "  Tribüne  ", role: "overview",
    health: { condition: "ok" }, gaps: { count: 1, total_sec: 42, last: { reason: "hidden", started_at: 5, seconds: 42 } },
    battery: 57.4,
  }, "2026-12-19T10:00:00.000Z");
  assertEquals(first.device_label, "Tribüne");
  assertEquals(first.role, "overview");
  assertEquals(first.battery, 57);
  const second = buildStatusData({ ...first, synced_frames: 9 }, { phase: "recording", frame_count: 13 }, "2026-12-19T10:00:20.000Z");
  assertEquals(second.thumbnail, "abc");
  assertEquals(second.thumbnail_at, "2026-12-19T10:00:00.000Z");
  assertEquals(second.role, "overview");
  assertEquals(second.device_label, "Tribüne");
  assertEquals(second.synced_frames, 9);
  assertEquals((second.gaps as { count: number }).count, 1);
  assertEquals(second.health, undefined);
});

Deno.test("Status: Geräte-Kennung aus dem Beitritt bleibt erhalten", () => {
  const status = buildStatusData({ device_id: "2f1c8a4e-1111-4b3c-9a2d-ffffffffffff", phase: "setup" }, { phase: "ready" }, "2026-12-19T10:00:00.000Z");
  assertEquals(status.device_id, "2f1c8a4e-1111-4b3c-9a2d-ffffffffffff");
  assertEquals(buildStatusData({ device_id: "<x>" }, { phase: "ready" }, "2026-12-19T10:00:00.000Z").device_id, undefined);
});

Deno.test("Status: unbekannte Phase und kaputte Werte werden entschärft", () => {
  const status = buildStatusData(null, {
    phase: "<script>", frame_count: -5, role: "chef", health: { condition: "exploded" },
    gaps: { count: "x" }, battery: 400,
  }, "2026-12-19T10:00:00.000Z");
  assertEquals(status.phase, "unknown");
  assertEquals(status.frame_count, 0);
  assertEquals(status.role, undefined);
  assertEquals(status.health, undefined);
  assertEquals(status.gaps, undefined);
  assertEquals(status.battery, 100);
});

Deno.test("Status: „Ich muss los“ setzt den Zeitpunkt nur einmal", () => {
  const left = buildStatusData({}, { phase: "left" }, "2026-12-19T11:00:00.000Z");
  assertEquals(left.left_at, "2026-12-19T11:00:00.000Z");
  const again = buildStatusData(left, { phase: "left" }, "2026-12-19T11:05:00.000Z");
  assertEquals(again.left_at, "2026-12-19T11:00:00.000Z");
  const rejoined = buildStatusData(again, { phase: "ready" }, "2026-12-19T11:10:00.000Z");
  assertEquals(rejoined.left_at, undefined);
});

Deno.test("Zeiten: später beitretender Helfer überschreibt den Anpfiff nicht", () => {
  const current = { recording_started_at: "2026-12-19T10:00:00.000Z", h1_started_at: "2026-12-19T10:00:00.000Z" };
  const update = helperTimingUpdate(current, {
    recording_started_at: "2026-12-19T10:20:00.000Z",
    h1_started_at: "2026-12-19T10:20:00.000Z",
  });
  assertEquals(update, {});
});

Deno.test("Zeiten: leere Anfangszeiten darf der Helfer füllen, Enden nie", () => {
  assertEquals(helperTimingUpdate({}, { h1_started_at: "2026-12-19T10:00:00.000Z" }), { h1_started_at: "2026-12-19T10:00:00.000Z" });
  // Ein Ende vom Helfer würde nach der nächsten Analyse alle Bilder und Sitzungen löschen.
  assertEquals(helperTimingUpdate({ h1_started_at: "2026-12-19T10:00:00.000Z" }, {
    h1_ended_at: "2026-12-19T10:46:00.000Z",
    h2_ended_at: "2026-12-19T11:40:00.000Z",
    recording_ended_at: "2026-12-19T11:00:00.000Z",
  }), {});
  assertEquals(helperTimingUpdate({}, { h1_started_at: "kein Datum" }), {});
});

Deno.test("Zeiten: Seitenwechsel nur, wenn dieser Helfer die 2. Halbzeit als Erster startet", () => {
  assertEquals(helperTimingUpdate({ h2_started_at: "2026-12-19T11:00:00.000Z" }, {
    h2_started_at: "2026-12-19T11:01:00.000Z", h2_sides_swapped: false,
  }), {});
  assertEquals(helperTimingUpdate({}, { h2_started_at: "2026-12-19T11:01:00.000Z", h2_sides_swapped: true }), {
    h2_started_at: "2026-12-19T11:01:00.000Z", h2_sides_swapped: true,
  });
  assertEquals(helperTimingUpdate({}, { h2_sides_swapped: true }), {});
});

Deno.test("Spielstand für Helfer: nur benötigte Felder", () => {
  const state = helperMatchState({
    processing_progress: { event_lead_only: true, secret: "x" },
    h1_started_at: "2026-12-19T10:00:00.000Z",
    h2_started_at: null,
    away_club_name: "SV Gegner",
    home_club_id: "club-1",
  }, "FC Heim");
  assertEquals(state, {
    event_lead_only: true,
    h1_started_at: "2026-12-19T10:00:00.000Z",
    h1_ended_at: null,
    h2_started_at: null,
    h2_ended_at: null,
    recording_ended_at: null,
    away_club_name: "SV Gegner",
    home_club_name: "FC Heim",
  });
  assertEquals(helperMatchState(null), null);
});
