import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
// Test-only cross-function import: production entrypoints remain self-contained.
import { updateCanonicalFrameFile } from "../camera-ops/frame-storage.ts";
import { loadFramesFromStorage, detectSyncBursts } from "./frame-loader.ts";
import { selectAnalysisFrames, shouldSimulateSecondHalf } from "./frame-selection.ts";

class TestBucket {
  files = new Map<string, string>();
  async download(path: string) {
    const text = this.files.get(path);
    return text === undefined
      ? { data: null, error: { statusCode: 404 } }
      : { data: { text: async () => text }, error: null };
  }
  async upload(path: string, data: Blob) {
    this.files.set(path, await data.text());
    return { error: null };
  }
  async list(_path: string, options: { search: string }) {
    return { data: [...this.files.keys()].filter((name) => name.includes(options.search)).map((name) => ({ name })), error: null };
  }
}

Deno.test("reale Writer→Loader→Auswahl: zwei zeitgleiche Kameras inklusive Retry und Sync-Bursts", async () => {
  const bucket = new TestBucket();
  const client = { storage: { from: (_name: string) => bucket } };
  const start = 1_700_000_000_000;
  const timestamps = Array.from({ length: 40 }, (_, index) => start + index * 30_000);
  const cam0 = timestamps.map((_, index) => `cam0-${index}`);
  const cam1 = timestamps.map((_, index) => `cam1-${index}`);
  await Promise.all([
    updateCanonicalFrameFile(client, "match", cam0, timestamps, 0, 1200),
    updateCanonicalFrameFile(client, "match", [...cam1].reverse(), [...timestamps].reverse(), 1, 1200),
  ]);
  const beforeRetry = JSON.parse(bucket.files.get("match.json") ?? "null");
  assertEquals(beforeRetry.frames.length, 80);
  assertEquals(beforeRetry.cams.slice(0, 4), [0, 1, 0, 1]);
  await updateCanonicalFrameFile(client, "match", cam1, timestamps, 1, 1200);
  assertEquals(JSON.parse(bucket.files.get("match.json") ?? "null"), beforeRetry);
  const loaded = await loadFramesFromStorage(client, "match");
  assert(loaded);
  assertEquals(loaded.duration_sec, 1200);
  const selected = selectAnalysisFrames(loaded.frames, loaded.meta);
  assertEquals(selected.frames.length, 20);
  assertEquals(selected.meta.filter((entry) => entry.cam === 0).length, 10);
  assertEquals(selected.meta.filter((entry) => entry.cam === 1).length, 10);
  selected.frames.forEach((frame, index) => {
    const [cam, timeIndex] = frame.split("-");
    assertEquals(selected.meta[index], { cam: Number(cam.slice(3)), ts: timestamps[Number(timeIndex)] });
  });
  assertEquals(detectSyncBursts(selected.meta).burstCount, 10);
});

Deno.test("reale Ladefunktion bleibt mit globalen Legacy-Dateien ohne cams/timestamps kompatibel", async () => {
  const bucket = new TestBucket();
  bucket.files.set("legacy.json", JSON.stringify({ frames: ["old-a", "old-b"], duration_sec: 60 }));
  const loaded = await loadFramesFromStorage({ storage: { from: () => bucket } }, "legacy");
  assert(loaded);
  assertEquals(loaded.frames, ["old-a", "old-b"]);
  assertEquals(loaded.meta, [{ cam: -1, ts: 0 }, { cam: -1, ts: 30_000 }]);
  assertEquals(detectSyncBursts(loaded.meta).burstCount, 0);
});

Deno.test("reale Kamera-Fallback-Dateien behalten Indizes bei identischen Zeitstempeln", async () => {
  const bucket = new TestBucket();
  for (const cam of [0, 1]) {
    bucket.files.set(`legacy_cam${cam}.json`, JSON.stringify({ frames: [`cam${cam}`], timestamps: [1000], duration_sec: 40 }));
  }
  const loaded = await loadFramesFromStorage({ storage: { from: () => bucket } }, "legacy");
  assert(loaded);
  assertEquals(loaded.frames, ["cam0", "cam1"]);
  assertEquals(loaded.meta, [{ cam: 0, ts: 1000 }, { cam: 1, ts: 1000 }]);
  assertEquals(loaded.duration_sec, 40);
});

Deno.test("Legacy-Subsampling verwendet dieselben Quellindizes für Bilder und Meta", () => {
  const frames = Array.from({ length: 40 }, (_, index) => `legacy-${index}`);
  const selected = selectAnalysisFrames(frames, undefined);
  assertEquals(selected.frames, frames.filter((_, index) => index % 2 === 0));
  assertEquals(selected.meta, Array.from({ length: 20 }, (_, index) => ({ cam: -1, ts: index * 60_000 })));
});

Deno.test("Phase h1 verbietet H2-Simulation unabhängig von der Jobart", () => {
  assertEquals(shouldSimulateSecondHalf("h1", "final", false), false);
});

Deno.test("Jobart h1_intermediate verbietet H2-Simulation auch ohne Phase", () => {
  assertEquals(shouldSimulateSecondHalf(undefined, "h1_intermediate", false), false);
  assertEquals(shouldSimulateSecondHalf("full", "h1_intermediate", false), false);
});

Deno.test("Live und echte H2 bleiben ohne Simulation; finaler Legacy-Fallback bleibt erhalten", () => {
  assertEquals(shouldSimulateSecondHalf("live_partial", "live_partial", false), false);
  assertEquals(shouldSimulateSecondHalf("full", "final", true), false);
  assertEquals(shouldSimulateSecondHalf("full", "final", false), true);
});