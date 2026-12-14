import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { durationFromValidTimestamps } from "../_shared/frame-timing.ts";
import {
  analysisJobKindForPhase,
  loadLatestLivePartialPreview,
  mergeAllCameraCanonicals,
  phaseSnapshotPath,
  updateCanonicalFrameFile,
} from "./frame-storage.ts";

class FakeBucket {
  files = new Map<string, string>();
  downloads: string[] = [];
  uploads: string[] = [];
  readErrors = new Map<string, unknown>();
  writeErrors = new Map<string, unknown>();
  activeReads = 0;
  maxActiveReads = 0;

  async download(path: string) {
    this.downloads.push(path);
    this.activeReads++;
    this.maxActiveReads = Math.max(this.maxActiveReads, this.activeReads);
    await new Promise((resolve) => setTimeout(resolve, 1));
    this.activeReads--;
    if (this.readErrors.has(path)) return { data: null, error: this.readErrors.get(path) };
    if (!this.files.has(path)) return { data: null, error: { statusCode: "404", message: "Object not found" } };
    const raw = this.files.get(path)!;
    return { data: { text: async () => raw }, error: null };
  }

  async upload(path: string, body: Blob) {
    this.uploads.push(path);
    if (this.writeErrors.has(path)) return { error: this.writeErrors.get(path) };
    this.files.set(path, await body.text());
    return { error: null };
  }
}

function admin(bucket: FakeBucket) {
  return { storage: { from: (_name: string) => bucket } };
}

Deno.test("Zeitspanne nutzt echte timestamps und legacy sonst Frame-Schätzung", () => {
  assertEquals(durationFromValidTimestamps([1000, 31_000, 61_000], 3), 60);
  assertEquals(durationFromValidTimestamps([], 3), 90);
  assertEquals(durationFromValidTimestamps([1000], 1), 30);
});

Deno.test("Full hat keinen Snapshot-Pfad und H1 wird h1_intermediate", () => {
  assertEquals(phaseSnapshotPath("match", 0, "full"), null);
  assertEquals(phaseSnapshotPath("match", 0, "h1"), "match_cam0_h1.json");
  assertEquals(analysisJobKindForPhase("h1"), "h1_intermediate");
  assertEquals(analysisJobKindForPhase("h2"), "final");
  assertEquals(analysisJobKindForPhase("full"), "final");
});

Deno.test("kanonischer Upload dedupliziert Retry inklusive tatsächlicher Dauer", async () => {
  const bucket = new FakeBucket();
  const args = [["a", "b"], [1_700_000_000_000, 1_700_000_030_000]] as const;
  await updateCanonicalFrameFile(admin(bucket), "match", [...args[0]], [...args[1]], 0, 47);
  await updateCanonicalFrameFile(admin(bucket), "match", [...args[0]], [...args[1]], 0, 47);

  assertEquals(bucket.uploads, ["match_cam0.json", "match.json", "match_cam0.json", "match.json"]);
  const canonical = JSON.parse(bucket.files.get("match_cam0.json")!);
  const global = JSON.parse(bucket.files.get("match.json")!);
  assertEquals(canonical.frames, ["a", "b"]);
  assertEquals(canonical.duration_sec, 47);
  assertEquals(global.duration_sec, 47);
});

Deno.test("Legacy-Retry ohne timestamps bleibt ebenfalls idempotent", async () => {
  const bucket = new FakeBucket();
  await updateCanonicalFrameFile(admin(bucket), "match", ["a"], undefined, 0, 12);
  await updateCanonicalFrameFile(admin(bucket), "match", ["a"], undefined, 0, 12);
  const canonical = JSON.parse(bucket.files.get("match_cam0.json")!);
  assertEquals(canonical.frames, ["a"]);
  assertEquals(canonical.duration_sec, 12);
});

Deno.test("Lese- und Schreibfehler werden nicht verschluckt", async () => {
  const readBucket = new FakeBucket();
  readBucket.readErrors.set("match_cam0.json", { statusCode: 500, message: "read failed" });
  await assertRejects(
    () => updateCanonicalFrameFile(admin(readBucket), "match", ["a"], [1000], 0, 10),
    Error,
    "read failed",
  );
  assertEquals(readBucket.uploads.length, 0);

  const writeBucket = new FakeBucket();
  writeBucket.writeErrors.set("match_cam0.json", { message: "write failed" });
  await assertRejects(
    () => updateCanonicalFrameFile(admin(writeBucket), "match", ["a"], [1000], 0, 10),
    Error,
    "write failed",
  );
  assert(!writeBucket.uploads.includes("match.json"));
});

Deno.test("parallele Kameradauer ist MAX statt Summe", async () => {
  const bucket = new FakeBucket();
  bucket.files.set("match_cam1.json", JSON.stringify({
    frames: ["cam1"], timestamps: [1000], duration_sec: 120, camera_index: 1, captured_at: new Date(1000).toISOString(),
  }));
  await updateCanonicalFrameFile(admin(bucket), "match", ["cam0"], [1000], 0, 45);
  const global = JSON.parse(bucket.files.get("match.json")!);
  assertEquals(global.duration_sec, 120);

  await mergeAllCameraCanonicals(admin(bucket), "match");
  assertEquals(JSON.parse(bucket.files.get("match.json")!).duration_sec, 120);
});

Deno.test("live_partial lädt nur sechs neue Chunks mit maximal drei parallelen Reads", async () => {
  const bucket = new FakeBucket();
  for (let chunk = 0; chunk <= 8; chunk++) {
    bucket.files.set(`match_cam1_chunk_${chunk}.json`, JSON.stringify({
      frames: [`frame-${chunk}`],
      timestamps: [chunk * 30_000],
      camera_index: 1,
    }));
  }
  const preview = await loadLatestLivePartialPreview(admin(bucket), "match", 1, 8);
  assert(preview);
  assertEquals(preview.chunkIndices, [3, 4, 5, 6, 7, 8]);
  assertEquals(preview.frames, ["frame-3", "frame-4", "frame-5", "frame-6", "frame-7", "frame-8"]);
  assertEquals(preview.durationSec, 150);
  assertEquals(bucket.downloads.length, 6);
  assert(!bucket.downloads.includes("match_cam1_chunk_2.json"));
  assert(bucket.maxActiveReads <= 3);
  assert(bucket.maxActiveReads > 1);
});

Deno.test("live_partial behält legacy Dauer-Fallback und lässt Abschlussdateien unangetastet", async () => {
  const bucket = new FakeBucket();
  bucket.files.set("match_cam0.json", JSON.stringify({ frames: ["final"], duration_sec: 5400 }));
  for (const chunk of [0, 1]) {
    bucket.files.set(`match_cam0_chunk_${chunk}.json`, JSON.stringify({ frames: ["a", "b"] }));
  }
  const preview = await loadLatestLivePartialPreview(admin(bucket), "match", 0, 1);
  assert(preview);
  assertEquals(preview.frames.length, 4);
  assertEquals(preview.durationSec, 120);
  assert(!bucket.downloads.includes("match_cam0.json"));
});
