export interface CaptureFile {
  frames: string[];
  timestamps: number[];
  duration_sec: number;
  phase: string;
  camera_index?: number;
  captured_at: string;
}

export interface CaptureInput {
  frames: string[];
  timestamps?: number[];
  durationSec: number;
  phase: string;
  cameraIndex: number;
  /** Stable recording start used only for legacy captures without timestamps. */
  fallbackStartedAt?: number;
}

export interface StorageFileData {
  text(): Promise<string>;
}

export interface StorageBucketLike {
  download(path: string): Promise<{ data: StorageFileData | null; error: unknown }>;
  upload(path: string, body: Blob, options: { upsert: boolean }): Promise<{ error: unknown }>;
}

export function uploadErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object" && error !== null) {
    const candidate = error as { message?: unknown; error?: unknown; detail?: unknown };
    if (typeof candidate.message === "string" && candidate.message) return candidate.message;
    if (typeof candidate.detail === "string" && candidate.detail) return candidate.detail;
    if (typeof candidate.error === "string" && candidate.error) return candidate.error;
  }
  if (typeof error === "string" && error) return error;
  return "Unbekannter Fehler";
}

export function isMissingStorageObjectError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as {
    status?: unknown;
    statusCode?: unknown;
    status_code?: unknown;
    error?: unknown;
    message?: unknown;
  };
  const status = Number(candidate.statusCode ?? candidate.status ?? candidate.status_code);
  if (status === 404) return true;
  const code = typeof candidate.error === "string" ? candidate.error : "";
  const message = typeof candidate.message === "string" ? candidate.message : "";
  return /object[ _-]?not[ _-]?found|not[ _-]?found|no such key/i.test(`${code} ${message}`);
}

function validDuration(durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec < 0) {
    throw new Error("Ungültige Aufnahmedauer");
  }
  return durationSec;
}

function createTimestamps(input: CaptureInput): number[] {
  const { frames, timestamps, durationSec, fallbackStartedAt } = input;
  if (timestamps !== undefined) {
    if (timestamps.length !== frames.length) {
      throw new Error("Zeitstempel und Bilder haben unterschiedliche Längen");
    }
    if (timestamps.some((timestamp) => !Number.isFinite(timestamp) || timestamp < 0)) {
      throw new Error("Ungültige echte Frame-Zeitstempel");
    }
    return [...timestamps];
  }

  const start = Number.isFinite(fallbackStartedAt) && (fallbackStartedAt ?? 0) >= 0
    ? fallbackStartedAt!
    : Date.now();
  const interval = frames.length > 1 && durationSec > 0
    ? (durationSec * 1000) / (frames.length - 1)
    : 30_000;
  return frames.map((_, index) => Math.round(start + index * interval));
}

export function createCaptureFile(input: CaptureInput): CaptureFile {
  if (!Array.isArray(input.frames) || input.frames.length === 0) {
    throw new Error("Keine Bilder zum Hochladen vorhanden");
  }
  if (input.frames.some((frame) => typeof frame !== "string" || frame.length === 0)) {
    throw new Error("Ungültige Bilddaten");
  }
  const durationSec = validDuration(input.durationSec);
  const timestamps = createTimestamps(input);
  return {
    frames: [...input.frames],
    timestamps,
    duration_sec: durationSec,
    phase: input.phase,
    camera_index: input.cameraIndex,
    captured_at: new Date(timestamps[0]).toISOString(),
  };
}

export function parseCaptureFile(raw: string, path: string): CaptureFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Gespeicherte Datei ist beschädigt: ${path}`);
  }

  const value = parsed as Partial<CaptureFile> | null;
  if (!value || !Array.isArray(value.frames) || value.frames.some((frame) => typeof frame !== "string")) {
    throw new Error(`Gespeicherte Datei enthält keine gültigen Bilder: ${path}`);
  }
  if (value.frames.length === 0) {
    return {
      frames: [],
      timestamps: [],
      duration_sec: 0,
      phase: typeof value.phase === "string" ? value.phase : "full",
      camera_index: value.camera_index,
      captured_at: typeof value.captured_at === "string" ? value.captured_at : new Date(0).toISOString(),
    };
  }

  const capturedAtMs = typeof value.captured_at === "string" ? Date.parse(value.captured_at) : Number.NaN;
  const durationSec = validDuration(Number(value.duration_sec ?? 0));
  const capture = createCaptureFile({
    frames: value.frames,
    timestamps: value.timestamps === undefined ? undefined : value.timestamps,
    durationSec,
    phase: typeof value.phase === "string" ? value.phase : "full",
    cameraIndex: Number(value.camera_index ?? 0),
    fallbackStartedAt: Number.isFinite(capturedAtMs) ? capturedAtMs : 0,
  });
  return capture;
}

export async function readCaptureFile(
  bucket: StorageBucketLike,
  path: string,
): Promise<CaptureFile | null> {
  const { data, error } = await bucket.download(path);
  if (error) {
    if (isMissingStorageObjectError(error)) return null;
    throw new Error(`Datei konnte nicht gelesen werden (${path}): ${uploadErrorMessage(error)}`);
  }
  if (!data) return null;
  return parseCaptureFile(await data.text(), path);
}

async function uploadCaptureFile(
  bucket: StorageBucketLike,
  path: string,
  capture: CaptureFile | (Omit<CaptureFile, "camera_index"> & { camera_count?: number }),
): Promise<void> {
  const body = JSON.stringify(capture);
  const { error } = await bucket.upload(path, new Blob([body], { type: "application/json" }), { upsert: true });
  if (error) {
    throw new Error(`Datei konnte nicht gespeichert werden (${path}): ${uploadErrorMessage(error)}`);
  }
}

/** Merge by the real timestamp and image identity. Exact retries add neither frames nor duration. */
export function mergeCaptureFiles(existing: CaptureFile | null, incoming: CaptureFile): CaptureFile {
  type Entry = { frame: string; timestamp: number; incoming: boolean };
  const entries: Entry[] = [];
  const identities = new Set<string>();
  let addedIncoming = false;

  const append = (capture: CaptureFile, incomingEntry: boolean) => {
    for (let index = 0; index < capture.frames.length; index += 1) {
      const frame = capture.frames[index];
      const timestamp = capture.timestamps[index];
      const identity = `${timestamp}:${frame}`;
      if (identities.has(identity)) continue;
      identities.add(identity);
      entries.push({ frame, timestamp, incoming: incomingEntry });
      if (incomingEntry) addedIncoming = true;
    }
  };

  if (existing) append(existing, false);
  append(incoming, true);
  entries.sort((a, b) => a.timestamp - b.timestamp);

  const firstTimestamp = entries[0]?.timestamp ?? incoming.timestamps[0];
  return {
    frames: entries.map((entry) => entry.frame),
    timestamps: entries.map((entry) => entry.timestamp),
    duration_sec: existing
      ? existing.duration_sec + (addedIncoming ? incoming.duration_sec : 0)
      : incoming.duration_sec,
    phase: "full",
    camera_index: incoming.camera_index,
    captured_at: new Date(firstTimestamp).toISOString(),
  };
}

export interface DirectStorageUploadResult {
  cameraFrameCount: number;
  mergedFrameCount: number;
  totalDurationSec: number;
}

/**
 * Writes phase snapshots only for H1/H2, then updates the camera canonical and global merge.
 * In particular, a full upload never pre-writes the canonical path before reading it.
 */
export async function uploadDirectCaptureToStorage(
  bucket: StorageBucketLike,
  matchId: string,
  input: CaptureInput,
): Promise<DirectStorageUploadResult> {
  const incoming = createCaptureFile(input);
  const cameraPath = `${matchId}_cam${input.cameraIndex}.json`;

  if (input.phase !== "full") {
    await uploadCaptureFile(bucket, `${matchId}_cam${input.cameraIndex}_${input.phase}.json`, incoming);
  }

  const existing = await readCaptureFile(bucket, cameraPath);
  const cameraCapture = mergeCaptureFiles(existing, incoming);
  await uploadCaptureFile(bucket, cameraPath, cameraCapture);

  type TaggedFrame = { frame: string; timestamp: number; cameraIndex: number };
  const merged: TaggedFrame[] = [];
  let totalDurationSec = 0;
  let cameraCount = 0;

  for (let cameraIndex = 0; cameraIndex < 4; cameraIndex += 1) {
    const path = `${matchId}_cam${cameraIndex}.json`;
    const capture = await readCaptureFile(bucket, path);
    if (!capture) {
      if (cameraIndex === input.cameraIndex) {
        throw new Error(`Kamera-Datei ist nach dem Upload nicht lesbar: ${path}`);
      }
      continue;
    }
    cameraCount += 1;
    // Parallel cameras cover the same time period, so the match duration is MAX.
    totalDurationSec = Math.max(totalDurationSec, capture.duration_sec);
    for (let index = 0; index < capture.frames.length; index += 1) {
      merged.push({
        frame: capture.frames[index],
        timestamp: capture.timestamps[index],
        cameraIndex,
      });
    }
  }

  if (merged.length === 0) throw new Error("Keine gespeicherten Bilder für die Zusammenführung gefunden");
  merged.sort((a, b) => a.timestamp - b.timestamp || a.cameraIndex - b.cameraIndex);
  const globalCapture = {
    frames: merged.map((entry) => entry.frame),
    timestamps: merged.map((entry) => entry.timestamp),
    cams: merged.map((entry) => entry.cameraIndex),
    duration_sec: totalDurationSec,
    phase: "full",
    camera_count: cameraCount,
    captured_at: new Date(merged[0].timestamp).toISOString(),
  };
  await uploadCaptureFile(bucket, `${matchId}.json`, globalCapture);

  return {
    cameraFrameCount: cameraCapture.frames.length,
    mergedFrameCount: merged.length,
    totalDurationSec,
  };
}

/** Clear the local safety copy only after the remote upload has completely succeeded. */
export async function clearBackupAfterConfirmedUpload<T>(
  upload: () => Promise<T>,
  clearBackup: () => Promise<void>,
): Promise<T> {
  const result = await upload();
  await clearBackup();
  return result;
}

export interface DeltaCaptureSource {
  getFrameCount(): number;
  getNewFramesSince(startIndex: number): string[];
  getNewTimestampsSince(startIndex: number): number[];
  getSkippedReasons?(): unknown;
  getCurrentIntervalSec?(): number;
  getSkippedCount?(): number;
}

export interface DeltaUploadRequest {
  frames: string[];
  timestamps: number[];
  chunkIndex: number;
  uploadedSoFar: number;
  telemetry: {
    skipped_total: number;
    skipped_reasons: unknown;
    adaptive_interval_sec: number | null;
    uploaded_so_far: number;
  };
}

export interface DeltaUploadAcknowledgement {
  success?: unknown;
  chunk_index?: unknown;
  frames_in_chunk?: unknown;
}

export type DeltaUploadStatus = "idle" | "busy" | "confirmed" | "stale" | "error";

export interface DeltaUploadResult {
  status: DeltaUploadStatus;
  confirmedFrames: number;
  pendingFrames: number;
  failures: number;
  nextChunkIndex: number;
  error?: string;
}

interface ActiveDeltaRequest {
  id: number;
  generation: number;
  controller: AbortController;
}

/** Serializes delta requests and ties every cursor update to one capture generation. */
export class DeltaUploadCoordinator {
  private capture: DeltaCaptureSource | null = null;
  private generation = 0;
  private requestId = 0;
  private cursor = 0;
  private nextChunkIndex = 0;
  private failures = 0;
  private active: ActiveDeltaRequest | null = null;

  constructor(private readonly timeoutMs = 30_000) {}

  beginCapture(
    capture: DeltaCaptureSource,
    options: { resetChunk?: boolean; initialCursor?: number } = {},
  ): void {
    this.cancel();
    this.capture = capture;
    this.cursor = Math.max(0, Math.min(options.initialCursor ?? 0, capture.getFrameCount()));
    if (options.resetChunk) this.nextChunkIndex = 0;
    this.failures = 0;
  }

  cancel(): void {
    this.generation += 1;
    this.capture = null;
    this.active?.controller.abort();
    this.active = null;
  }

  getNextChunkIndex(): number {
    return this.nextChunkIndex;
  }

  private result(status: DeltaUploadStatus, error?: string): DeltaUploadResult {
    return {
      status,
      confirmedFrames: this.cursor,
      pendingFrames: Math.max(0, (this.capture?.getFrameCount() ?? this.cursor) - this.cursor),
      failures: this.failures,
      nextChunkIndex: this.nextChunkIndex,
      ...(error ? { error } : {}),
    };
  }

  async flush(
    send: (request: DeltaUploadRequest, signal: AbortSignal) => Promise<DeltaUploadAcknowledgement>,
  ): Promise<DeltaUploadResult> {
    if (this.active) return this.result("busy");
    const capture = this.capture;
    if (!capture) return this.result("idle");

    const generation = this.generation;
    const startCursor = this.cursor;
    const chunkIndex = this.nextChunkIndex;
    const frames = capture.getNewFramesSince(startCursor);
    if (frames.length === 0) return this.result("idle");
    const timestamps = capture.getNewTimestampsSince(startCursor);
    if (timestamps.length !== frames.length) {
      this.failures += 1;
      return this.result("error", "Zeitstempel und Bilder haben unterschiedliche Längen");
    }

    const controller = new AbortController();
    const id = ++this.requestId;
    this.active = { id, generation, controller };
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);

    const isCurrent = () => this.active?.id === id
      && this.generation === generation
      && this.capture === capture;

    try {
      const uploadedSoFar = startCursor + frames.length;
      const acknowledgement = await send({
        frames,
        timestamps,
        chunkIndex,
        uploadedSoFar,
        telemetry: {
          skipped_total: capture.getSkippedCount?.() ?? 0,
          skipped_reasons: capture.getSkippedReasons?.() ?? null,
          adaptive_interval_sec: capture.getCurrentIntervalSec?.() ?? null,
          uploaded_so_far: uploadedSoFar,
        },
      }, controller.signal);

      if (!isCurrent()) return this.result("stale");
      if (acknowledgement?.success !== true
        || Number(acknowledgement.chunk_index) !== chunkIndex
        || Number(acknowledgement.frames_in_chunk) !== frames.length) {
        throw new Error("Server hat den Upload nicht vollständig bestätigt");
      }

      this.cursor = uploadedSoFar;
      this.nextChunkIndex = chunkIndex + 1;
      this.failures = 0;
      return this.result("confirmed");
    } catch (error) {
      if (!isCurrent()) return this.result("stale");
      this.failures += 1;
      const message = timedOut
        ? `Zeitüberschreitung nach ${Math.round(this.timeoutMs / 1000)} Sekunden`
        : uploadErrorMessage(error);
      return this.result("error", message);
    } finally {
      clearTimeout(timeout);
      if (this.active?.id === id) this.active = null;
    }
  }
}
