import { durationFromValidTimestamps } from "../_shared/frame-timing.ts";

interface StorageFileData {
  text(): Promise<string>;
}

interface BucketLike {
  download(path: string): Promise<{ data: StorageFileData | null; error: unknown }>;
  upload(path: string, body: Blob, options: { upsert: boolean }): Promise<{ error: unknown }>;
}

export interface StorageAdminLike {
  storage: { from(bucket: string): BucketLike };
}

interface FrameDocument {
  frames: string[];
  timestamps: number[];
  durationSec: number;
  cameraIndex: number;
  hasRealTimestamps: boolean;
  capturedAt: string;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null) {
    const value = error as { message?: unknown; detail?: unknown; error?: unknown };
    if (typeof value.message === "string") return value.message;
    if (typeof value.detail === "string") return value.detail;
    if (typeof value.error === "string") return value.error;
  }
  return String(error);
}

function isMissingObject(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const value = error as { status?: unknown; statusCode?: unknown; status_code?: unknown; message?: unknown; error?: unknown };
  const status = Number(value.statusCode ?? value.status ?? value.status_code);
  if (status === 404) return true;
  return /object[ _-]?not[ _-]?found|not[ _-]?found|no such key/i.test(
    `${typeof value.error === "string" ? value.error : ""} ${typeof value.message === "string" ? value.message : ""}`,
  );
}

function bucket(supabaseAdmin: StorageAdminLike): BucketLike {
  return supabaseAdmin.storage.from("match-frames");
}

async function writeJson(supabaseAdmin: StorageAdminLike, path: string, value: unknown): Promise<void> {
  const body = JSON.stringify(value);
  const { error } = await bucket(supabaseAdmin).upload(
    path,
    new Blob([body], { type: "application/json" }),
    { upsert: true },
  );
  if (error) throw new Error(`Storage-Schreibfehler (${path}): ${errorMessage(error)}`);
}

async function readJson(supabaseAdmin: StorageAdminLike, path: string): Promise<unknown | null> {
  const { data, error } = await bucket(supabaseAdmin).download(path);
  if (error) {
    if (isMissingObject(error)) return null;
    throw new Error(`Storage-Lesefehler (${path}): ${errorMessage(error)}`);
  }
  if (!data) return null;
  try {
    return JSON.parse(await data.text());
  } catch {
    throw new Error(`Beschädigte Frame-Datei (${path})`);
  }
}

function validTimestamps(value: unknown, frameCount: number): value is number[] {
  return Array.isArray(value)
    && value.length === frameCount
    && value.every((timestamp) => Number.isFinite(timestamp) && timestamp >= 0);
}

function parseFrameDocument(raw: unknown, path: string, cameraIndex: number): FrameDocument {
  const value = raw as {
    frames?: unknown;
    timestamps?: unknown;
    duration_sec?: unknown;
    captured_at?: unknown;
    timestamps_synthesized?: unknown;
  };
  if (!Array.isArray(value?.frames) || value.frames.some((frame) => typeof frame !== "string")) {
    throw new Error(`Ungültige Frames in ${path}`);
  }
  const frames = value.frames as string[];
  const hasRealTimestamps = validTimestamps(value.timestamps, frames.length) && value.timestamps_synthesized !== true;
  const capturedAtMs = typeof value.captured_at === "string" ? Date.parse(value.captured_at) : Number.NaN;
  const base = Number.isFinite(capturedAtMs) ? capturedAtMs : 0;
  const timestamps = hasRealTimestamps
    ? [...(value.timestamps as number[])]
    : frames.map((_, index) => base + index * 30_000);
  const durationSec = Number(value.duration_sec ?? 0);
  if (!Number.isFinite(durationSec) || durationSec < 0) {
    throw new Error(`Ungültige Dauer in ${path}`);
  }
  return {
    frames,
    timestamps,
    durationSec,
    cameraIndex,
    hasRealTimestamps,
    capturedAt: new Date(timestamps[0] ?? base).toISOString(),
  };
}

function createIncomingDocument(
  frames: string[],
  timestamps: number[] | undefined,
  durationSec: number,
  cameraIndex: number,
): FrameDocument {
  if (!Array.isArray(frames) || frames.length === 0) throw new Error("Keine Frames übergeben");
  if (!Number.isFinite(durationSec) || durationSec < 0) throw new Error("Ungültige Aufnahmedauer");
  if (timestamps !== undefined && !validTimestamps(timestamps, frames.length)) {
    throw new Error("Zeitstempel und Frames haben unterschiedliche oder ungültige Werte");
  }
  const hasRealTimestamps = timestamps !== undefined;
  const base = Date.now() - frames.length * 30_000;
  const effectiveTimestamps = hasRealTimestamps
    ? [...timestamps]
    : frames.map((_, index) => base + index * 30_000);
  return {
    frames: [...frames],
    timestamps: effectiveTimestamps,
    durationSec,
    cameraIndex,
    hasRealTimestamps,
    capturedAt: new Date(effectiveTimestamps[0]).toISOString(),
  };
}

/** Exact retries are recognized by real timestamp + image; legacy retries by image identity. */
function mergeDocuments(existing: FrameDocument | null, incoming: FrameDocument): FrameDocument {
  type Entry = { frame: string; timestamp: number; incoming: boolean };
  const entries: Entry[] = [];
  const identities = new Set<string>();
  let addedIncoming = false;

  const append = (document: FrameDocument, isIncoming: boolean) => {
    for (let index = 0; index < document.frames.length; index += 1) {
      const frame = document.frames[index];
      const timestamp = document.timestamps[index];
      const identity = document.hasRealTimestamps ? `${timestamp}:${frame}` : `legacy:${frame}`;
      if (identities.has(identity)) continue;
      identities.add(identity);
      entries.push({ frame, timestamp, incoming: isIncoming });
      if (isIncoming) addedIncoming = true;
    }
  };

  if (existing) append(existing, false);
  append(incoming, true);
  entries.sort((a, b) => a.timestamp - b.timestamp);
  const firstTimestamp = entries[0]?.timestamp ?? incoming.timestamps[0];
  return {
    frames: entries.map((entry) => entry.frame),
    timestamps: entries.map((entry) => entry.timestamp),
    durationSec: existing
      ? existing.durationSec + (addedIncoming ? incoming.durationSec : 0)
      : incoming.durationSec,
    cameraIndex: incoming.cameraIndex,
    hasRealTimestamps: incoming.hasRealTimestamps || (existing?.hasRealTimestamps ?? false),
    capturedAt: new Date(firstTimestamp).toISOString(),
  };
}

function serializedDocument(document: FrameDocument, phase = "full") {
  return {
    frames: document.frames,
    timestamps: document.timestamps,
    duration_sec: document.durationSec,
    phase,
    camera_index: document.cameraIndex,
    captured_at: document.capturedAt,
    timestamps_synthesized: !document.hasRealTimestamps,
  };
}

export function phaseSnapshotPath(matchId: string, cameraIndex: number, phase: string): string | null {
  return phase === "full" ? null : `${matchId}_cam${cameraIndex}_${phase}.json`;
}

export function analysisJobKindForPhase(phase: string): "h1_intermediate" | "final" {
  return phase === "h1" ? "h1_intermediate" : "final";
}

export async function updateCanonicalFrameFile(
  supabaseAdmin: StorageAdminLike,
  matchId: string,
  newFrames: string[],
  newTimestamps: number[] | undefined,
  cameraIndex: number | null,
  durationSec: number,
): Promise<void> {
  const camera = cameraIndex ?? 0;
  const cameraPath = `${matchId}_cam${camera}.json`;
  const rawExisting = await readJson(supabaseAdmin, cameraPath);
  const existing = rawExisting === null ? null : parseFrameDocument(rawExisting, cameraPath, camera);
  const incoming = createIncomingDocument(newFrames, newTimestamps, durationSec, camera);
  const merged = mergeDocuments(existing, incoming);
  await writeJson(supabaseAdmin, cameraPath, serializedDocument(merged));
  await mergeAllCameraCanonicals(supabaseAdmin, matchId);
}

export async function mergeAllCameraCanonicals(
  supabaseAdmin: StorageAdminLike,
  matchId: string,
): Promise<void> {
  type Tagged = { frame: string; timestamp: number; cameraIndex: number };
  const all: Tagged[] = [];
  let parallelCameraDuration = 0;
  let cameraCount = 0;

  for (let camera = 0; camera < 4; camera += 1) {
    const path = `${matchId}_cam${camera}.json`;
    const raw = await readJson(supabaseAdmin, path);
    if (raw === null) continue;
    const document = parseFrameDocument(raw, path, camera);
    cameraCount += 1;
    parallelCameraDuration = Math.max(parallelCameraDuration, document.durationSec);
    for (let index = 0; index < document.frames.length; index += 1) {
      all.push({ frame: document.frames[index], timestamp: document.timestamps[index], cameraIndex: camera });
    }
  }

  if (all.length === 0) throw new Error("Keine kanonischen Kamera-Frames zum Zusammenführen gefunden");
  all.sort((a, b) => a.timestamp - b.timestamp || a.cameraIndex - b.cameraIndex);
  await writeJson(supabaseAdmin, `${matchId}.json`, {
    frames: all.map((entry) => entry.frame),
    timestamps: all.map((entry) => entry.timestamp),
    cams: all.map((entry) => entry.cameraIndex),
    duration_sec: parallelCameraDuration,
    phase: "full",
    camera_count: cameraCount,
    captured_at: new Date(all[0].timestamp).toISOString(),
  });
}

export interface LivePartialPreview {
  frames: string[];
  timestamps: number[];
  durationSec: number;
  chunkIndices: number[];
}

/** Only the six newest chunks are loaded for live_partial, with at most three reads in flight. */
export async function loadLatestLivePartialPreview(
  supabaseAdmin: StorageAdminLike,
  matchId: string,
  cameraIndex: number,
  currentChunkIndex: number,
  chunkLimit = 6,
  concurrency = 3,
): Promise<LivePartialPreview | null> {
  const firstChunk = Math.max(0, currentChunkIndex - chunkLimit + 1);
  const indices = Array.from(
    { length: currentChunkIndex - firstChunk + 1 },
    (_, index) => firstChunk + index,
  );
  const documents = new Array<FrameDocument | null>(indices.length).fill(null);
  let next = 0;

  const worker = async () => {
    while (next < indices.length) {
      const position = next++;
      const chunkIndex = indices[position];
      const path = `${matchId}_cam${cameraIndex}_chunk_${chunkIndex}.json`;
      const raw = await readJson(supabaseAdmin, path);
      documents[position] = raw === null ? null : parseFrameDocument(raw, path, cameraIndex);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, indices.length) }, () => worker()),
  );

  const loaded = documents.filter((document): document is FrameDocument => document !== null && document.frames.length > 0);
  if (loaded.length === 0) return null;
  const frames = loaded.flatMap((document) => document.frames);
  const timestamps = loaded.flatMap((document) => document.timestamps);
  const allHaveRealTimestamps = loaded.every((document) => document.hasRealTimestamps);
  const durationSec = allHaveRealTimestamps
    ? durationFromValidTimestamps(timestamps, frames.length)
    : loaded.reduce(
      (total, document) => total + durationFromValidTimestamps(
        document.hasRealTimestamps ? document.timestamps : [],
        document.frames.length,
      ),
      0,
    );

  return { frames, timestamps, durationSec, chunkIndices: indices };
}
