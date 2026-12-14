import { describe, expect, it, vi, afterEach } from "vitest";
import {
  DeltaUploadCoordinator,
  type DeltaCaptureSource,
  type DeltaUploadRequest,
  type StorageBucketLike,
  clearBackupAfterConfirmedUpload,
  uploadDirectCaptureToStorage,
} from "./camera-upload";

function capture(frames: string[], timestamps: number[]): DeltaCaptureSource {
  return {
    getFrameCount: () => frames.length,
    getNewFramesSince: (start) => frames.slice(start),
    getNewTimestampsSince: (start) => timestamps.slice(start),
    getSkippedCount: () => 0,
    getSkippedReasons: () => ({ dark: 0 }),
    getCurrentIntervalSec: () => 30,
  };
}

function ack(request: DeltaUploadRequest) {
  return {
    success: true,
    chunk_index: request.chunkIndex,
    frames_in_chunk: request.frames.length,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("DeltaUploadCoordinator", () => {
  it("serialisiert parallele Uploads und bestätigt den Cursor nur einmal", async () => {
    const coordinator = new DeltaUploadCoordinator();
    coordinator.beginCapture(capture(["a", "b"], [1000, 2000]), { resetChunk: true });
    let resolveRequest!: (value: ReturnType<typeof ack>) => void;
    const send = vi.fn((_request: DeltaUploadRequest) => new Promise<ReturnType<typeof ack>>((resolve) => {
      resolveRequest = resolve;
    }));

    const first = coordinator.flush(send);
    const second = await coordinator.flush(send);
    expect(second.status).toBe("busy");
    expect(send).toHaveBeenCalledTimes(1);

    const request = send.mock.calls[0][0];
    resolveRequest(ack(request));
    const result = await first;
    expect(result.status).toBe("confirmed");
    expect(result.confirmedFrames).toBe(2);
    expect(result.nextChunkIndex).toBe(1);
  });

  it("verwirft verspätete Erfolge nach einem Capture-Wechsel", async () => {
    const coordinator = new DeltaUploadCoordinator();
    const oldCapture = capture(["alt"], [1000]);
    const newCapture = capture(["neu"], [5000]);
    coordinator.beginCapture(oldCapture, { resetChunk: true });

    let resolveOld!: (value: { success: boolean; chunk_index: number; frames_in_chunk: number }) => void;
    const oldRequest = coordinator.flush((request) => new Promise((resolve) => {
      resolveOld = () => resolve(ack(request));
    }));
    coordinator.beginCapture(newCapture, { initialCursor: 0 });
    resolveOld!({ success: true, chunk_index: 0, frames_in_chunk: 1 });

    expect((await oldRequest).status).toBe("stale");
    const current = await coordinator.flush(async (request) => ack(request));
    expect(current.confirmedFrames).toBe(1);
    expect(current.nextChunkIndex).toBe(1);
    expect(current.status).toBe("confirmed");
  });

  it("bricht hängende Requests ab, ohne Cursor oder Chunk weiterzusetzen", async () => {
    vi.useFakeTimers();
    const coordinator = new DeltaUploadCoordinator(30_000);
    coordinator.beginCapture(capture(["a"], [1000]), { resetChunk: true });
    const pending = coordinator.flush((_request, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    }));
    await vi.advanceTimersByTimeAsync(30_000);
    const result = await pending;
    expect(result.status).toBe("error");
    expect(result.error).toContain("Zeitüberschreitung");
    expect(result.confirmedFrames).toBe(0);
    expect(result.nextChunkIndex).toBe(0);
  });

  it("akzeptiert keine unbestätigte oder unvollständige Serverantwort", async () => {
    const coordinator = new DeltaUploadCoordinator();
    coordinator.beginCapture(capture(["a"], [1000]), { resetChunk: true });
    const result = await coordinator.flush(async () => ({ success: true, chunk_index: 0, frames_in_chunk: 0 }));
    expect(result.status).toBe("error");
    expect(result.confirmedFrames).toBe(0);
    expect(result.nextChunkIndex).toBe(0);
  });

  it("wiederholt nach einem Fehler denselben Cursor und dieselbe Chunknummer", async () => {
    const coordinator = new DeltaUploadCoordinator();
    coordinator.beginCapture(capture(["a"], [1000]), { resetChunk: true });
    const failed = await coordinator.flush(async () => ({ success: false }));
    expect(failed.nextChunkIndex).toBe(0);

    const retried = await coordinator.flush(async (request) => {
      expect(request.chunkIndex).toBe(0);
      expect(request.uploadedSoFar).toBe(1);
      return ack(request);
    });
    expect(retried.status).toBe("confirmed");
    expect(retried.confirmedFrames).toBe(1);
    expect(retried.nextChunkIndex).toBe(1);
  });

  it("führt Chunknummern über Halbzeit und Fortsetzen fort", async () => {
    const coordinator = new DeltaUploadCoordinator();
    coordinator.beginCapture(capture(["h1"], [1000]), { resetChunk: true });
    await coordinator.flush(async (request) => ack(request));

    coordinator.beginCapture(capture([], []), { initialCursor: 0 });
    coordinator.beginCapture(capture(["h2"], [5000]), { initialCursor: 0 });
    const h2 = await coordinator.flush(async (request) => ack(request));
    expect(h2.nextChunkIndex).toBe(2);

    coordinator.beginCapture(capture(["h2", "resume"], [5000, 8000]), { initialCursor: 1 });
    const resumed = await coordinator.flush(async (request) => ack(request));
    expect(resumed.confirmedFrames).toBe(2);
    expect(resumed.nextChunkIndex).toBe(3);
  });
});

class FakeBucket implements StorageBucketLike {
  files = new Map<string, string>();
  downloads: string[] = [];
  uploads: string[] = [];
  readErrors = new Map<string, unknown>();
  writeErrors = new Map<string, unknown>();

  async download(path: string) {
    this.downloads.push(path);
    if (this.readErrors.has(path)) return { data: null, error: this.readErrors.get(path) };
    if (!this.files.has(path)) {
      return { data: null, error: { statusCode: "404", message: "Object not found" } };
    }
    const raw = this.files.get(path)!;
    return { data: { text: async () => raw }, error: null };
  }

  async upload(path: string, body: Blob) {
    this.uploads.push(path);
    if (this.writeErrors.has(path)) return { error: this.writeErrors.get(path) };
    const raw = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(body);
    });
    this.files.set(path, raw);
    return { error: null };
  }
}

const input = {
  frames: ["frame-a", "frame-b"],
  timestamps: [1_700_000_000_000, 1_700_000_030_000],
  durationSec: 30,
  cameraIndex: 0,
};

describe("uploadDirectCaptureToStorage", () => {
  it("schreibt zwei zeitgleiche Kameras mit deckungsgleichen cams und bleibt beim Retry stabil", async () => {
    const bucket = new FakeBucket();
    await uploadDirectCaptureToStorage(bucket, "match", {
      frames: ["cam1-b", "cam1-a"], timestamps: [2000, 1000], durationSec: 50, cameraIndex: 1, phase: "full",
    });
    const cam0 = { frames: ["cam0-a", "cam0-b"], timestamps: [1000, 2000], durationSec: 50, cameraIndex: 0, phase: "full" };
    await uploadDirectCaptureToStorage(bucket, "match", cam0);
    const beforeRetry = JSON.parse(bucket.files.get("match.json")!);
    await uploadDirectCaptureToStorage(bucket, "match", cam0);
    const merged = JSON.parse(bucket.files.get("match.json")!);
    expect(merged).toEqual(beforeRetry);
    expect(merged.frames).toEqual(["cam0-a", "cam1-a", "cam0-b", "cam1-b"]);
    expect(merged.timestamps).toEqual([1000, 1000, 2000, 2000]);
    expect(merged.cams).toEqual([0, 1, 0, 1]);
    expect(merged.duration_sec).toBe(50);
  });

  it("schreibt bei full keinen Vorab-Snapshot und verdoppelt keine Frames", async () => {
    const bucket = new FakeBucket();
    await uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" });

    expect(bucket.downloads[0]).toBe("match_cam0.json");
    expect(bucket.uploads).toEqual(["match_cam0.json", "match.json"]);
    const canonical = JSON.parse(bucket.files.get("match_cam0.json")!);
    expect(canonical.frames).toEqual(input.frames);
    expect(canonical.duration_sec).toBe(30);
  });

  it("ist bei Wiederholungen über echte Zeitstempel inklusive Dauer idempotent", async () => {
    const bucket = new FakeBucket();
    await uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" });
    await uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" });

    const canonical = JSON.parse(bucket.files.get("match_cam0.json")!);
    const merged = JSON.parse(bucket.files.get("match.json")!);
    expect(canonical.frames).toEqual(input.frames);
    expect(canonical.timestamps).toEqual(input.timestamps);
    expect(canonical.duration_sec).toBe(30);
    expect(merged.frames).toEqual(input.frames);
    expect(merged.duration_sec).toBe(30);
  });

  it("verdoppelt nach einem späten Global-Fehler beim erneuten Versuch weder Bilder noch Dauer", async () => {
    const bucket = new FakeBucket();
    bucket.writeErrors.set("match.json", { message: "Temporary storage failure" });
    await expect(uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" }))
      .rejects.toThrow("Temporary storage failure");

    bucket.writeErrors.delete("match.json");
    await uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" });
    const canonical = JSON.parse(bucket.files.get("match_cam0.json")!);
    expect(canonical.frames).toEqual(input.frames);
    expect(canonical.duration_sec).toBe(30);
  });

  it("behält getrennte H1/H2-Snapshots und addiert ihre Dauer nur einmal", async () => {
    const bucket = new FakeBucket();
    await uploadDirectCaptureToStorage(bucket, "match", { ...input, frames: ["h1"], timestamps: [1000], phase: "h1" });
    await uploadDirectCaptureToStorage(bucket, "match", { ...input, frames: ["h2"], timestamps: [5000], phase: "h2" });
    await uploadDirectCaptureToStorage(bucket, "match", { ...input, frames: ["h2"], timestamps: [5000], phase: "h2" });

    expect(bucket.uploads.filter((path) => path === "match_cam0_h1.json")).toHaveLength(1);
    expect(bucket.uploads.filter((path) => path === "match_cam0_h2.json")).toHaveLength(2);
    const canonical = JSON.parse(bucket.files.get("match_cam0.json")!);
    expect(canonical.frames).toEqual(["h1", "h2"]);
    expect(canonical.duration_sec).toBe(60);
  });

  it("verwendet bei parallelen Kameras die maximale statt die summierte Dauer", async () => {
    const bucket = new FakeBucket();
    bucket.files.set("match_cam1.json", JSON.stringify({
      frames: ["other-camera"],
      timestamps: [1_700_000_000_000],
      duration_sec: 120,
      phase: "full",
      camera_index: 1,
      captured_at: new Date(1_700_000_000_000).toISOString(),
    }));
    const result = await uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" });
    const merged = JSON.parse(bucket.files.get("match.json")!);
    expect(result.totalDurationSec).toBe(120);
    expect(merged.duration_sec).toBe(120);
  });

  it("unterscheidet fehlende Dateien von echten Lesefehlern", async () => {
    const bucket = new FakeBucket();
    bucket.readErrors.set("match_cam0.json", new Error("Forbidden"));
    await expect(uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" }))
      .rejects.toThrow("Forbidden");
    expect(bucket.uploads).toHaveLength(0);
  });

  it("meldet Storage-Schreibfehler statt eines falschen Erfolgs", async () => {
    const bucket = new FakeBucket();
    bucket.writeErrors.set("match_cam0.json", { message: "Quota exceeded" });
    await expect(uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" }))
      .rejects.toThrow("Quota exceeded");
    expect(bucket.uploads).not.toContain("match.json");
  });

  it("bricht auch bei Lesefehlern anderer Kameras ab", async () => {
    const bucket = new FakeBucket();
    bucket.readErrors.set("match_cam1.json", { statusCode: 500, message: "Storage unavailable" });
    await expect(uploadDirectCaptureToStorage(bucket, "match", { ...input, phase: "full" }))
      .rejects.toThrow("Storage unavailable");
    expect(bucket.uploads).not.toContain("match.json");
  });
});

describe("clearBackupAfterConfirmedUpload", () => {
  it("löscht lokale Daten erst nach Erfolg und behält sie bei Fehlern", async () => {
    const clear = vi.fn(async () => {});
    await expect(clearBackupAfterConfirmedUpload(async () => {
      throw new Error("offline");
    }, clear)).rejects.toThrow("offline");
    expect(clear).not.toHaveBeenCalled();

    await clearBackupAfterConfirmedUpload(async () => ({ job_id: "job-1" }), clear);
    expect(clear).toHaveBeenCalledTimes(1);
  });
});
