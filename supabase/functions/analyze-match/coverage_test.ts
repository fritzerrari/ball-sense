import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  buildCameraInfo,
  buildSegments,
  computeCoverage,
  positionalFrames,
  reconcileFrameViews,
  viewsFromFrames,
} from "./coverage.ts";
import type { FrameMeta } from "./frame-selection.ts";

const KICKOFF = Date.parse("2026-12-19T10:00:00.000Z");
const min = (m: number) => KICKOFF + m * 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

/** Bilder alle `everySec` Sekunden zwischen zwei Spielminuten (absolute Uhrzeit). */
function frames(cam: number, fromMs: number, toMs: number, everySec = 30): FrameMeta[] {
  const out: FrameMeta[] = [];
  for (let ts = fromMs; ts < toMs; ts += everySec * 1000) out.push({ cam, ts });
  return out;
}

const timing = {
  h1_started_at: iso(min(0)),
  h1_ended_at: iso(min(46)),
  h2_started_at: iso(min(61)),
  h2_ended_at: iso(min(108)),
};
const h2 = (m: number) => min(61 + (m - 45)); // Spielminute der 2. Halbzeit → Uhrzeit

Deno.test("Abdeckung: Hauptkamera das ganze Spiel → alles Übersicht, belastbar", () => {
  const meta = [...frames(0, min(0), min(46)), ...frames(0, h2(45), h2(92)), ...frames(2, h2(60), h2(75))];
  const cameras = buildCameraInfo([{ camera_index: 2, status_data: { role: "scenes", device_label: "Mama Mia" } }], {});
  const result = computeCoverage({ meta, timing, cameras })!;
  assertEquals(result.windows.map((w) => `${w.from_min}-${w.to_min}`), ["0-15", "15-30", "30-46", "45-60", "60-75", "75-92"]);
  assert(result.windows.every((w) => w.status === "overview"));
  assertEquals(result.summary.tactics, "belastbar");
  assertEquals(result.windows[2].nominal_end, 45);
  assertEquals(result.cameras.find((c) => c.cam === 2)?.label, "Mama Mia");
});

Deno.test("Abdeckung: Hauptkamera fällt 61.–75. aus, nur Eltern-Kamera → ehrlich „nur Ausschnitt“", () => {
  const meta = [
    ...frames(0, min(0), min(46)),
    ...frames(0, h2(45), h2(60)),
    ...frames(0, h2(75), h2(90)),
    ...frames(2, h2(60), h2(75)),
  ];
  const cameras = buildCameraInfo([{ camera_index: 2, status_data: { role: "scenes" } }], {});
  const result = computeCoverage({ meta, timing, cameras })!;
  const window = result.windows.find((w) => w.from_min === 60)!;
  assertEquals(window.status, "partial");
  assertEquals(window.note, "Nur Ausschnitt einer Eltern-Kamera. Taktikwerte vorläufig.");
  assertEquals(result.summary.tactics, "belastbar"); // 75 von 90 Min. Übersicht
});

Deno.test("Abdeckung: Lücken und fehlende Viertelstunden", () => {
  const meta = [
    ...frames(0, min(0), min(15)),
    ...frames(0, min(15), min(21)), // 6 von 15 Minuten
    // 30.–46. nichts
  ];
  const result = computeCoverage({ meta, timing: { h1_started_at: iso(min(0)), h1_ended_at: iso(min(46)) }, cameras: buildCameraInfo([], {}) })!;
  assertEquals(result.windows.map((w) => w.status), ["overview", "patchy", "none"]);
  assertEquals(result.summary.tactics, "unsicher");
  assert(result.windows[1].note.startsWith("Lückenhaft"));
});

Deno.test("Abdeckung: KI sieht bei der Hauptkamera fast nur Ausschnitte → herabgestuft", () => {
  const meta = frames(0, min(0), min(46));
  const views = [
    { cam: 0, ts: min(2), view: "partial" as const },
    { cam: 0, ts: min(5), view: "partial" as const },
    { cam: 0, ts: min(9), view: "overview" as const },
  ];
  const result = computeCoverage({ meta, timing: { h1_started_at: iso(min(0)), h1_ended_at: iso(min(46)) }, cameras: buildCameraInfo([], {}), views })!;
  assertEquals(result.windows[0].status, "partial");
  assertEquals(result.windows[0].ai, { overview: 1, partial: 2, unusable: 0 });
  assertEquals(result.windows[1].status, "overview");
});

Deno.test("Abdeckung: ohne Halbzeit-Zeiten durchgehende Aufnahme, ältere Dateien mit künstlichen Zeitstempeln", () => {
  const continuous = computeCoverage({
    meta: frames(0, min(0), min(95)),
    timing: { recording_started_at: iso(min(0)) },
    cameras: buildCameraInfo([], {}),
  })!;
  assertEquals(continuous.windows[0].half, 0);
  assertEquals(continuous.windows.at(-1)?.to_min, 95);

  const legacy: FrameMeta[] = Array.from({ length: 120 }, (_, i) => ({ cam: -1, ts: i * 30_000 }));
  const segments = buildSegments(legacy, timing);
  assertEquals(segments.length, 1);
  assertEquals(segments[0].half, 0);
});

Deno.test("Abdeckung: unbekannte Helfer-Kamera wird über die KI-Einordnung bestimmt", () => {
  const meta = [...frames(1, min(0), min(46))];
  const views = [
    { cam: 1, ts: min(3), view: "overview" as const },
    { cam: 1, ts: min(20), view: "overview" as const },
    { cam: 1, ts: min(40), view: "partial" as const },
  ];
  const result = computeCoverage({ meta, timing: { h1_started_at: iso(min(0)), h1_ended_at: iso(min(46)) }, cameras: buildCameraInfo([{ camera_index: 1, status_data: {} }], {}), views })!;
  assertEquals(result.cameras[0].role, "overview");
  assertEquals(result.windows[0].status, "overview");
});

Deno.test("Bild-Einordnung: Rolle als Vorwissen, unbrauchbare Bilder ohne Positionen", () => {
  const selectedMeta: FrameMeta[] = [{ cam: 0, ts: 1 }, { cam: 2, ts: 2 }, { cam: 2, ts: 3 }, { cam: 0, ts: 4 }, { cam: 0, ts: 5 }];
  const cameras = buildCameraInfo([{ camera_index: 2, status_data: { role: "scenes" } }], {});
  const fp = [
    { frame_index: 0, frame_type: "detail", visible_area: { estimated_coverage_pct: 85 }, players: [{ x: 1 }] },
    { frame_index: 1, frame_type: "tactical", visible_area: { estimated_coverage_pct: 40 }, players: [{ x: 1 }] },
    { frame_index: 2, frame_type: "tactical", visible_area: { estimated_coverage_pct: 70 }, players: [{ x: 1 }] },
    { frame_index: 3, frame_type: "unusable", visible_area: { estimated_coverage_pct: 0 }, players: [{ x: 1 }] },
    { frame_index: 4, frame_type: "tactical", visible_area: { estimated_coverage_pct: 20 }, players: [] },
  ];
  const counts = reconcileFrameViews(fp, selectedMeta, cameras);
  assertEquals(fp.map((f: any) => f.view), ["overview", "partial", "overview", "unusable", "partial"]);
  assertEquals(fp[3].players, []);
  assertEquals(counts, { overview: 2, partial: 2, unusable: 1 });
  assertEquals(viewsFromFrames(fp, selectedMeta).length, 5);
});

Deno.test("Positionen: nur Übersichtsbilder, sonst ehrlich markierter Rückfall", () => {
  const overview = Array.from({ length: 4 }, () => ({ view: "overview" }));
  assertEquals(positionalFrames([...overview, { view: "partial" }]).basis, "overview");
  assertEquals(positionalFrames([...overview, { view: "partial" }]).frames.length, 4);
  assertEquals(positionalFrames([{ view: "partial" }, { view: "unusable" }]), { frames: [{ view: "partial" }], basis: "partial" });
  assertEquals(positionalFrames([]).basis, "none");
  // Ältere Analysen ohne Einordnung bleiben vollständig nutzbar.
  assertEquals(positionalFrames([{}, {}, {}]).basis, "overview");
});

Deno.test("Kamera-Rollen: Trainer ist Hauptkamera, spätere Sitzung ohne Rolle löscht keine Rolle", () => {
  const cameras = buildCameraInfo([
    { camera_index: 1, status_data: { role: "overview", device_label: "Zaun" }, last_used_at: "2026-12-19T10:00:00Z" },
    { camera_index: 1, status_data: {}, last_used_at: "2026-12-19T10:30:00Z" },
    { camera_index: 2, status_data: { role: "nonsense" } },
  ], { trainer_device_label: "Trainer-iPhone" });
  assertEquals(cameras.get(0), { role: "overview", label: "Trainer-iPhone" });
  assertEquals(cameras.get(1), { role: "overview", label: "Zaun" });
  assertEquals(cameras.get(2)?.role, "unknown");
});

Deno.test("Nur 1. Halbzeit aufgenommen: 2. Halbzeit erscheint als Lücke, Minuten gelten für die 1. Halbzeit", () => {
  const start = Date.UTC(2026, 11, 14, 13, 0, 0);
  const meta = Array.from({ length: 46 }, (_, i) => ({ cam: 0, ts: start + i * 60_000 }));
  const result = computeCoverage({
    meta,
    timing: { h1_started_at: new Date(start).toISOString(), h1_ended_at: new Date(start + 46 * 60_000).toISOString() },
    cameras: buildCameraInfo([{ camera_index: 0, status_data: { role: "overview" } }], null),
    secondHalfMissing: true,
  });
  assert(result !== null);
  const last = result.windows[result.windows.length - 1];
  assertEquals([last.half, last.from_min, last.to_min, last.status], [2, 45, 90, "none"]);
  assertEquals(last.note, "Nicht aufgezeichnet.");
  assertEquals(result.summary.h2_recorded, false);
  assertEquals(result.summary.none_min, 0);
  assertEquals(result.summary.total_min, 46);
  assert(result.summary.text.startsWith("2. Halbzeit nicht aufgezeichnet."));
});

Deno.test("Durchgehende Aufnahme ohne Halbzeit-Pause: keine Lücke behaupten", () => {
  const start = Date.UTC(2026, 11, 14, 13, 0, 0);
  const meta = Array.from({ length: 95 }, (_, i) => ({ cam: 0, ts: start + i * 60_000 }));
  const result = computeCoverage({
    meta,
    timing: { h1_started_at: new Date(start).toISOString(), recording_ended_at: new Date(start + 95 * 60_000).toISOString() },
    cameras: buildCameraInfo([{ camera_index: 0, status_data: { role: "overview" } }], null),
    secondHalfMissing: true,
  });
  assert(result !== null);
  assertEquals(result.summary.h2_recorded, undefined);
  assertEquals(result.windows.some((w) => w.note === "Nicht aufgezeichnet."), false);
});
