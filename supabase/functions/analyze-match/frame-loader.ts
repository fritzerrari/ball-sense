import { fallbackChunkDuration } from "./frame-duration.ts";
import type { FrameMeta } from "./frame-selection.ts";

/** Try to load frames from storage with fallback chain. Camera-files are time-merged. */
/** Aggregated telemetry collected from all loaded frame chunks (Phase 1 quick-wins). */
export interface FrameTelemetry {
  total_skipped: number;
  skipped_reasons: { dark: number; uniform: number; blurry: number; duplicate: number };
  adaptive_intervals_seen: number[];
  chunk_count: number;
}

export function emptyTelemetry(): FrameTelemetry {
  return {
    total_skipped: 0,
    skipped_reasons: { dark: 0, uniform: 0, blurry: 0, duplicate: 0 },
    adaptive_intervals_seen: [],
    chunk_count: 0,
  };
}

function mergeTelemetry(target: FrameTelemetry, raw: any): void {
  if (!raw || typeof raw !== "object") return;
  target.chunk_count++;
  if (typeof raw.skipped_total === "number") target.total_skipped += raw.skipped_total;
  const sr = raw.skipped_reasons;
  if (sr && typeof sr === "object") {
    target.skipped_reasons.dark += Number(sr.dark) || 0;
    target.skipped_reasons.uniform += Number(sr.uniform) || 0;
    target.skipped_reasons.blurry += Number(sr.blurry) || 0;
    target.skipped_reasons.duplicate += Number(sr.duplicate) || 0;
  }
  if (typeof raw.adaptive_interval_sec === "number" && raw.adaptive_interval_sec > 0) {
    target.adaptive_intervals_seen.push(raw.adaptive_interval_sec);
  }
}

/**
 * Per-frame provenance metadata. Aligned 1:1 with the returned `frames` array.
 * - cam: original camera index (0=trainer, 1+=helper). -1 = legacy/unknown.
 * - ts:  unix-millis timestamp from the recording client (best-effort).
 */
export async function loadFramesFromStorage(
  supabase: any,
  matchId: string,
): Promise<{ frames: string[]; meta: FrameMeta[]; duration_sec: number; telemetry: FrameTelemetry } | null> {
  const listChunkFiles = async (prefix: string): Promise<string[]> => {
    const { data } = await supabase.storage.from("match-frames").list("", {
      limit: 500,
      search: prefix,
    });
    return (data ?? [])
      .map((entry: { name: string }) => entry.name)
      .filter((name: string) => name.startsWith(prefix));
  };

  const telemetry = emptyTelemetry();

  // 1. Try canonical file (already time-merged across all cameras by camera-ops).
  //    New writers carry parallel cam ids; legacy files fall back to cam=-1.
  const { data: mainFile } = await supabase.storage.from("match-frames").download(`${matchId}.json`);
  if (mainFile) {
    try {
      const parsed = JSON.parse(await mainFile.text());
      mergeTelemetry(telemetry, parsed.telemetry);
      if (parsed.frames?.length) {
        const meta: FrameMeta[] = parsed.frames.map((_: string, i: number) => ({
          cam: typeof parsed.cams?.[i] === "number" ? parsed.cams[i] : -1,
          ts: typeof parsed.timestamps?.[i] === "number" ? parsed.timestamps[i] : i * 30_000,
        }));
        return { frames: parsed.frames, meta, duration_sec: parsed.duration_sec ?? 0, telemetry };
      }
    } catch { /* corrupt */ }
  }

  // 2. Re-merge camera-specific canonical files (cam0-3) by timestamp.
  type Tagged = { frame: string; ts: number; cam: number; realTs?: boolean };
  const taggedCam: Tagged[] = [];
  let camDuration = 0;
  for (let cam = 0; cam < 4; cam++) {
    const { data: camFile } = await supabase.storage.from("match-frames").download(`${matchId}_cam${cam}.json`);
    if (!camFile) continue;
    try {
      const parsed = JSON.parse(await camFile.text());
      mergeTelemetry(telemetry, parsed.telemetry);
      const fr: string[] = parsed.frames ?? [];
      const ts: number[] = parsed.timestamps ?? [];
      // Parallel cameras cover the same match time; never sum their durations.
      camDuration = Math.max(camDuration, Number(parsed.duration_sec ?? 0));
      for (let i = 0; i < fr.length; i++) {
        taggedCam.push({ frame: fr[i], ts: ts[i] ?? i * 30_000 + cam * 1_000, cam });
      }
    } catch { /* skip */ }
  }
  if (taggedCam.length > 0) {
    taggedCam.sort((a, b) => a.ts - b.ts);
    return {
      frames: taggedCam.map((t) => t.frame),
      meta: taggedCam.map((t) => ({ cam: t.cam, ts: t.ts })),
      duration_sec: camDuration,
      telemetry,
    };
  }

  // 3. Try half files (_h1 + _h2) — trainer self-recording (cam=0).
  const halfTagged: Tagged[] = [];
  let totalDuration = 0;
  for (const suffix of ["_h1", "_h2"]) {
    const { data: halfFile } = await supabase.storage.from("match-frames").download(`${matchId}${suffix}.json`);
    if (halfFile) {
      try {
        const parsed = JSON.parse(await halfFile.text());
        mergeTelemetry(telemetry, parsed.telemetry);
        const fr: string[] = parsed.frames ?? [];
        const ts: number[] = parsed.timestamps ?? [];
        if (fr.length) {
          for (let i = 0; i < fr.length; i++) {
            halfTagged.push({ frame: fr[i], ts: ts[i] ?? i * 30_000, cam: 0 });
          }
          totalDuration += parsed.duration_sec ?? 0;
        }
      } catch { /* skip */ }
    }
  }
  if (halfTagged.length > 0) {
    return {
      frames: halfTagged.map((t) => t.frame),
      meta: halfTagged.map((t) => ({ cam: t.cam, ts: t.ts })),
      duration_sec: totalDuration,
      telemetry,
    };
  }

  // 4. Try chunk files (camera-specific first, then legacy) — also time-merge if timestamps present.
  const taggedChunks: Tagged[] = [];
  for (let cam = 0; cam < 4; cam++) {
    const chunkNames = (await listChunkFiles(`${matchId}_cam${cam}_chunk_`))
      .sort((a: string, b: string) => {
        const aIdx = Number(a.match(/_chunk_(\d+)\.json$/)?.[1] ?? -1);
        const bIdx = Number(b.match(/_chunk_(\d+)\.json$/)?.[1] ?? -1);
        return aIdx - bIdx;
      });
    for (const chunkName of chunkNames) {
      try {
        const { data: chunkFile } = await supabase.storage.from("match-frames").download(chunkName);
        if (!chunkFile) continue;
        const parsed = JSON.parse(await chunkFile.text());
        mergeTelemetry(telemetry, parsed.telemetry);
        const fr: string[] = parsed.frames ?? [];
        const ts: number[] = parsed.timestamps ?? [];
        const chunkIndex = Number(chunkName.match(/_chunk_(\d+)\.json$/)?.[1] ?? 0);
        const hasRealTimestamps = Array.isArray(ts) && ts.length === fr.length
          && ts.every((timestamp) => Number.isFinite(timestamp) && timestamp >= 0);
        for (let j = 0; j < fr.length; j++) {
          taggedChunks.push({
            frame: fr[j],
            ts: hasRealTimestamps ? ts[j] : (chunkIndex * 100 + j) * 30_000 + cam * 1_000,
            cam,
            realTs: hasRealTimestamps,
          });
        }
      } catch { /* skip corrupt */ }
    }
  }
  // Then try legacy non-camera chunks (cam=-1 → unknown)
  const legacyChunkNames = (await listChunkFiles(`${matchId}_chunk_`))
    .sort((a: string, b: string) => {
      const aIdx = Number(a.match(/_chunk_(\d+)\.json$/)?.[1] ?? -1);
      const bIdx = Number(b.match(/_chunk_(\d+)\.json$/)?.[1] ?? -1);
      return aIdx - bIdx;
    });
  for (const chunkName of legacyChunkNames) {
    try {
      const { data: chunkFile } = await supabase.storage.from("match-frames").download(chunkName);
      if (!chunkFile) continue;
      const parsed = JSON.parse(await chunkFile.text());
      mergeTelemetry(telemetry, parsed.telemetry);
      const fr: string[] = parsed.frames ?? [];
      const chunkIndex = Number(chunkName.match(/_chunk_(\d+)\.json$/)?.[1] ?? 0);
      for (let j = 0; j < fr.length; j++) {
        taggedChunks.push({ frame: fr[j], ts: (chunkIndex * 100 + j) * 30_000, cam: -1, realTs: false });
      }
    } catch { /* skip corrupt */ }
  }
  if (taggedChunks.length > 0) {
    taggedChunks.sort((a, b) => a.ts - b.ts);
    return {
      frames: taggedChunks.map((t) => t.frame),
      meta: taggedChunks.map((t) => ({ cam: t.cam, ts: t.ts })),
      duration_sec: fallbackChunkDuration(taggedChunks),
      telemetry,
    };
  }

  return null;
}

/**
 * Sync-Burst Fusion: groups frames captured by different cameras within a small
 * time window into "bursts". A burst represents the same on-pitch moment seen
 * from multiple angles — Gemini receives them together with a hint to fuse them
 * into ONE scene description (avoids double-counting players).
 *
 * Returns a parallel `bursts` array with the same length as the input,
 * where bursts[i] is the burst id (>=0) of frame i, or -1 if the frame is alone.
 *
 * Bursts only form when 2+ DIFFERENT cameras contribute within `windowMs`.
 */
export function detectSyncBursts(meta: FrameMeta[], windowMs = 5000): { bursts: number[]; burstCount: number } {
  const bursts = new Array(meta.length).fill(-1);
  if (meta.length < 2) return { bursts, burstCount: 0 };

  let burstId = 0;
  let i = 0;
  while (i < meta.length) {
    const t0 = meta[i].ts;
    const cam0 = meta[i].cam;
    let j = i + 1;
    const camsInWindow = new Set<number>([cam0]);
    while (j < meta.length && meta[j].ts - t0 <= windowMs) {
      camsInWindow.add(meta[j].cam);
      j++;
    }
    // Burst only if 2+ distinct REAL cameras (-1 = unknown excluded)
    const realCams = [...camsInWindow].filter((c) => c >= 0);
    if (realCams.length >= 2) {
      for (let k = i; k < j; k++) bursts[k] = burstId;
      burstId++;
    }
    i = j;
  }
  return { bursts, burstCount: burstId };
}


