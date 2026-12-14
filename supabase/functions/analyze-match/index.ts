import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { shouldPersistAnalysisResult } from "./result-scope.ts";
import { fallbackChunkDuration } from "./frame-duration.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/** Try to load frames from storage with fallback chain. Camera-files are time-merged. */
/** Aggregated telemetry collected from all loaded frame chunks (Phase 1 quick-wins). */
interface FrameTelemetry {
  total_skipped: number;
  skipped_reasons: { dark: number; uniform: number; blurry: number; duplicate: number };
  adaptive_intervals_seen: number[];
  chunk_count: number;
}

// ─────────────────────────────────────────────────────────────────
// Player-Stats Aggregation: from frame_positions → player_match_stats
// ─────────────────────────────────────────────────────────────────
const PITCH_W_M = 105;
const PITCH_H_M = 68;
const SPRINT_KMH = 20;
const HEATMAP_BINS = 10;

interface AggBucket {
  team: "home" | "away";
  number: number | null;
  role: string | null;
  positions: Array<{ t: number; x: number; y: number }>;
  heatmap: number[][];
  totalDistanceM: number;
  topSpeedKmh: number;
  speedSamples: number[];
  sprintCount: number;
  sprintDistanceM: number;
  inSprint: boolean;
  currentSprintM: number;
}

function makeBucket(team: "home" | "away", number: number | null, role: string | null): AggBucket {
  return {
    team, number, role,
    positions: [],
    heatmap: Array.from({ length: HEATMAP_BINS }, () => Array(HEATMAP_BINS).fill(0)),
    totalDistanceM: 0,
    topSpeedKmh: 0,
    speedSamples: [],
    sprintCount: 0,
    sprintDistanceM: 0,
    inSprint: false,
    currentSprintM: 0,
  };
}

function aggregatePlayerStats(
  frames: any[],
  durationSec: number,
): AggBucket[] {
  if (!Array.isArray(frames) || frames.length === 0) return [];

  const buckets = new Map<string, AggBucket>();
  // Sort by timestamp/frame_index
  const sorted = [...frames].sort((a, b) => {
    const ta = typeof a?.t === "number" ? a.t : (a?.frame_index ?? 0) * 1000;
    const tb = typeof b?.t === "number" ? b.t : (b?.frame_index ?? 0) * 1000;
    return ta - tb;
  });

  // Anonymous slot allocator per (team, role) when number is missing
  const anonCounters = new Map<string, number>();
  const allocAnonNumber = (team: string, role: string | null) => {
    const key = `${team}:${role ?? "X"}`;
    const next = (anonCounters.get(key) ?? 0) + 1;
    anonCounters.set(key, next);
    return -next; // negative numbers = anonymous slots
  };

  for (let i = 0; i < sorted.length; i++) {
    const fr = sorted[i];
    const tMs = typeof fr?.t === "number" ? fr.t : (fr?.frame_index ?? i) * (durationSec * 1000 / Math.max(1, sorted.length));
    if (!Array.isArray(fr?.players)) continue;

    // Reset anon counters per frame so the slot allocation matches across frames
    // by stable (team, role, order) — only used when no jersey number provided
    const perFrameAnonSeen = new Map<string, number>();
    for (const p of fr.players) {
      if (!p || typeof p.x !== "number" || typeof p.y !== "number") continue;
      const team = (p.team === "away" ? "away" : "home") as "home" | "away";
      const role = typeof p.role === "string" ? p.role : null;
      let number: number | null = typeof p.number === "number" ? p.number : null;

      if (number == null) {
        const k = `${team}:${role ?? "X"}`;
        const seen = (perFrameAnonSeen.get(k) ?? 0) + 1;
        perFrameAnonSeen.set(k, seen);
        // stable slot per (team,role,seen-index across frames)
        const slotKey = `${team}:${role ?? "X"}:${seen}`;
        let slot = anonCounters.get(slotKey);
        if (slot == null) {
          slot = allocAnonNumber(team, role);
          anonCounters.set(slotKey, slot);
        }
        number = slot;
      }

      const bKey = `${team}:${number}`;
      let b = buckets.get(bKey);
      if (!b) {
        b = makeBucket(team, number, role);
        buckets.set(bKey, b);
      }

      // Convert 0-100 → meters
      const xm = (p.x / 100) * PITCH_W_M;
      const ym = (p.y / 100) * PITCH_H_M;
      const last = b.positions[b.positions.length - 1];
      b.positions.push({ t: tMs, x: xm, y: ym });

      // Heatmap bin
      const bx = Math.min(HEATMAP_BINS - 1, Math.max(0, Math.floor(p.x / (100 / HEATMAP_BINS))));
      const by = Math.min(HEATMAP_BINS - 1, Math.max(0, Math.floor(p.y / (100 / HEATMAP_BINS))));
      b.heatmap[by][bx]++;

      if (last) {
        const dxm = xm - last.x;
        const dym = ym - last.y;
        const dM = Math.sqrt(dxm * dxm + dym * dym);
        const dtSec = Math.max(0.1, (tMs - last.t) / 1000);
        // Cap unrealistic jumps (camera switch / detection error)
        if (dM < 50 && dtSec < 30) {
          b.totalDistanceM += dM;
          const speedKmh = (dM / dtSec) * 3.6;
          if (speedKmh > 0 && speedKmh < 45) {
            b.speedSamples.push(speedKmh);
            if (speedKmh > b.topSpeedKmh) b.topSpeedKmh = speedKmh;
            if (speedKmh >= SPRINT_KMH) {
              if (!b.inSprint) {
                b.inSprint = true;
                b.sprintCount++;
                b.currentSprintM = 0;
              }
              b.currentSprintM += dM;
            } else if (b.inSprint && speedKmh < SPRINT_KMH * 0.8) {
              b.sprintDistanceM += b.currentSprintM;
              b.inSprint = false;
              b.currentSprintM = 0;
            }
          }
        }
      }
    }
  }

  // Close any open sprints
  for (const b of buckets.values()) {
    if (b.inSprint) {
      b.sprintDistanceM += b.currentSprintM;
      b.inSprint = false;
    }
  }

  return Array.from(buckets.values());
}

async function persistPlayerMatchStats(
  supabase: any,
  matchId: string,
  buckets: AggBucket[],
  matchDurationMin: number,
): Promise<{ inserted: number; matched: number }> {
  if (buckets.length === 0) return { inserted: 0, matched: 0 };

  // Load lineup once for jersey-number → player_id mapping
  const { data: lineups } = await supabase
    .from("match_lineups")
    .select("player_id, team, shirt_number, player_name")
    .eq("match_id", matchId);

  const lineupMap = new Map<string, { player_id: string | null; player_name: string | null }>();
  if (Array.isArray(lineups)) {
    for (const l of lineups) {
      if (l.shirt_number != null && l.team) {
        lineupMap.set(`${l.team}:${l.shirt_number}`, {
          player_id: l.player_id ?? null,
          player_name: l.player_name ?? null,
        });
      }
    }
  }

  // Wipe any previous stats for this match (re-run case)
  await supabase.from("player_match_stats").delete().eq("match_id", matchId);

  const rows: any[] = [];
  let matched = 0;
  for (const b of buckets) {
    const isAnon = b.number != null && b.number < 0;
    const lookupKey = isAnon ? null : `${b.team}:${b.number}`;
    const lineup = lookupKey ? lineupMap.get(lookupKey) : undefined;
    if (lineup?.player_id) matched++;

    const avgSpeed = b.speedSamples.length
      ? b.speedSamples.reduce((a, c) => a + c, 0) / b.speedSamples.length
      : null;

    rows.push({
      match_id: matchId,
      player_id: lineup?.player_id ?? null,
      team: b.team,
      data_source: "fieldiq",
      period: "full",
      minutes_played: Math.round(matchDurationMin),
      distance_km: Math.round((b.totalDistanceM / 1000) * 100) / 100,
      top_speed_kmh: Math.round(b.topSpeedKmh * 10) / 10,
      avg_speed_kmh: avgSpeed != null ? Math.round(avgSpeed * 10) / 10 : null,
      sprint_count: b.sprintCount,
      sprint_distance_m: Math.round(b.sprintDistanceM),
      heatmap_grid: b.heatmap,
      positions_raw: b.positions.slice(0, 500), // cap payload size
      raw_metrics: {
        jersey_number: b.number,
        role: b.role,
        anonymous: isAnon,
        sample_count: b.positions.length,
        speed_samples: b.speedSamples.length,
      },
      anomaly_flags: [],
    });
  }

  if (rows.length === 0) return { inserted: 0, matched: 0 };

  // Insert in chunks to avoid payload limits
  const CHUNK = 25;
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    const { error } = await supabase.from("player_match_stats").insert(slice);
    if (error) {
      console.error("[player_match_stats] insert error:", error.message);
    } else {
      inserted += slice.length;
    }
  }
  return { inserted, matched };
}

function emptyTelemetry(): FrameTelemetry {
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
export interface FrameMeta {
  cam: number;
  ts: number;
}

async function loadFramesFromStorage(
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
  //    The canonical file does not carry per-frame cam ids — fall back to cam=-1.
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
function detectSyncBursts(meta: FrameMeta[], windowMs = 5000): { bursts: number[]; burstCount: number } {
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


/** Numeric clamp helper. */
function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Synthesize a plausible H2 dataset from H1 analysis.
 *
 * Strategy:
 *   - Both teams ~15-20% schwächer (Kondition lässt nach, Pressing-Linie sinkt).
 *   - Pressing-Linie 5-8 Punkte tiefer, Kompaktheit ~10% breiter (lockerer).
 *   - Chancen leicht reduziert, Ballverluste leicht häufiger.
 *   - Frame-Positionen werden NICHT erfunden (vermeidet falsche Heatmaps).
 *   - Resultat klar als simulated=true markiert mit Begründung.
 */
function synthesizeSecondHalf(h1: any): any {
  const dampen = (v: number, factor = 0.18): number => clamp(v * (1 - factor), 0, 100);
  const slightlyMore = (v: number, factor = 0.10): number => clamp(v * (1 + factor), 0, 100);

  const pressing = Array.isArray(h1.pressing_data)
    ? h1.pressing_data.slice(0, 8).map((p: any, i: number) => ({
        frame_index: 1000 + i,
        pressing_line_home: clamp((p.pressing_line_home ?? 50) - 6, 0, 100),
        pressing_line_away: clamp((p.pressing_line_away ?? 50) - 5, 0, 100),
        compactness_home: clamp((p.compactness_home ?? 30) * 1.12, 0, 100),
        compactness_away: clamp((p.compactness_away ?? 30) * 1.10, 0, 100),
      }))
    : [];

  const transitions = Array.isArray(h1.transitions)
    ? h1.transitions.slice(0, 4).map((t: any, i: number) => ({
        frame_index: 1000 + i * 2,
        type: t.type ?? "ball_loss_gegenpressing",
        speed: t.speed === "fast" ? "medium" : t.speed ?? "slow",
        players_in_new_phase: Math.max(2, Math.round((t.players_in_new_phase ?? 4) * 0.8)),
        description: `${t.description ?? "Umschaltmoment"} (Schlussphase, geringere Intensität)`,
      }))
    : [];

  const passDirHome = h1.pass_directions?.home ?? {};
  const passDirAway = h1.pass_directions?.away ?? {};
  const passDirections = {
    home: {
      long_pct: slightlyMore(passDirHome.long_pct ?? 35, 0.15), // mehr lange Bälle bei Müdigkeit
      short_pct: dampen(passDirHome.short_pct ?? 65, 0.10),
      build_up_left_pct: passDirHome.build_up_left_pct ?? 33,
      build_up_center_pct: passDirHome.build_up_center_pct ?? 34,
      build_up_right_pct: passDirHome.build_up_right_pct ?? 33,
    },
    away: {
      long_pct: slightlyMore(passDirAway.long_pct ?? 40, 0.20),
      short_pct: dampen(passDirAway.short_pct ?? 60, 0.15),
      build_up_left_pct: passDirAway.build_up_left_pct ?? 33,
      build_up_center_pct: passDirAway.build_up_center_pct ?? 34,
      build_up_right_pct: passDirAway.build_up_right_pct ?? 33,
    },
  };

  const chances = {
    home_chances: Math.max(0, Math.round((h1.chances?.home_chances ?? 3) * 0.85)),
    away_chances: Math.max(0, Math.round((h1.chances?.away_chances ?? 2) * 0.75)),
    home_shots: Math.max(0, Math.round((h1.chances?.home_shots ?? 5) * 0.80)),
    away_shots: Math.max(0, Math.round((h1.chances?.away_shots ?? 3) * 0.70)),
    pattern_notes: "Beide Teams agieren mit nachlassender Intensität — typische Schlussphasen-Dynamik.",
  };

  return {
    simulated: true,
    reason: "Keine Frames der 2. Halbzeit verfügbar (H2-Aufnahme nicht persistiert). Werte wurden auf Basis der H1-Muster mit ~15-20% Leistungsdämpfung beider Teams plausibel synthetisiert.",
    pressing_data: pressing,
    transitions,
    pass_directions: passDirections,
    chances,
    intensity_drop_pct: 18,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// A — Persistent Field Calibration / Coverage Correction
// ─────────────────────────────────────────────────────────────────────────────

function transformPoint(x: number, y: number, calibration: any): { x: number; y: number } {
  if (!calibration || typeof calibration !== "object") return { x, y };
  try {
    const H = calibration.homography_matrix;
    if (Array.isArray(H) && H.length === 9 && H.every((n: any) => typeof n === "number")) {
      const u = x / 100, v = y / 100;
      const denom = H[6] * u + H[7] * v + H[8];
      if (Math.abs(denom) > 1e-6) {
        const gx = (H[0] * u + H[1] * v + H[2]) / denom;
        const gy = (H[3] * u + H[4] * v + H[5]) / denom;
        return { x: clamp(gx * 100, 0, 100), y: clamp(gy * 100, 0, 100) };
      }
    }
    const coverage = calibration.coverage;
    if (coverage === "left_half") return { x: clamp(x * 0.5, 0, 100), y };
    if (coverage === "right_half") return { x: clamp(50 + x * 0.5, 0, 100), y };
    if (coverage === "custom" && calibration.rect) {
      const r = calibration.rect;
      const rx = Number(r.x) || 0, ry = Number(r.y) || 0;
      const rw = Number(r.w) || 1, rh = Number(r.h) || 1;
      return {
        x: clamp(rx * 100 + (x / 100) * rw * 100, 0, 100),
        y: clamp(ry * 100 + (y / 100) * rh * 100, 0, 100),
      };
    }
  } catch (e) {
    console.warn("[A] transformPoint failed, identity fallback:", e);
  }
  return { x, y };
}

function applyFieldCalibration(analysis: any, calibration: any): void {
  if (!calibration || typeof calibration !== "object") return;
  if ((calibration.coverage === "full" || !calibration.coverage) && !calibration.homography_matrix && !calibration.rect) {
    return;
  }
  try {
    if (Array.isArray(analysis?.frame_positions)) {
      for (const fr of analysis.frame_positions) {
        if (Array.isArray(fr?.players)) {
          for (const p of fr.players) {
            if (typeof p?.x === "number" && typeof p?.y === "number") {
              const t = transformPoint(p.x, p.y, calibration);
              p.x = t.x; p.y = t.y;
            }
          }
        }
        if (fr?.ball && typeof fr.ball.x === "number" && typeof fr.ball.y === "number") {
          const t = transformPoint(fr.ball.x, fr.ball.y, calibration);
          fr.ball.x = t.x; fr.ball.y = t.y;
        }
      }
    }
    if (Array.isArray(analysis?.danger_zones)) {
      for (const z of analysis.danger_zones) {
        if (typeof z?.x === "number" && typeof z?.y === "number") {
          const t = transformPoint(z.x, z.y, calibration);
          z.x = t.x; z.y = t.y;
        }
      }
    }
    console.log(`[A] Field calibration applied (coverage=${calibration.coverage ?? "n/a"}, homography=${!!calibration.homography_matrix})`);
  } catch (e) {
    console.warn("[A] applyFieldCalibration failed, analysis untouched:", e);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// B — Trajectory Smoothing (1D Kalman per axis, per stable-key entity)
// ─────────────────────────────────────────────────────────────────────────────

function kalman1D(values: number[], Q: number, R: number): number[] {
  if (!values.length) return values;
  const out = new Array(values.length);
  let x = values[0];
  let p = 1.0;
  out[0] = x;
  for (let i = 1; i < values.length; i++) {
    p = p + Q;
    const k = p / (p + R);
    x = x + k * (values[i] - x);
    p = (1 - k) * p;
    out[i] = x;
  }
  return out;
}

function playerKey(team: string | undefined | null, p: any): string | null {
  if (!p || !team) return null;
  if (p.id) return `${team}#id:${p.id}`;
  if (typeof p.shirt_number === "number") return `${team}#n:${p.shirt_number}`;
  if (typeof p.number === "number") return `${team}#n:${p.number}`;
  return null;
}

function smoothTrajectories(analysis: any): void {
  const frames = analysis?.frame_positions;
  if (!Array.isArray(frames) || frames.length < 3) return;
  try {
    type Obs = { frameIdx: number; playerRef: any };
    const groups = new Map<string, Obs[]>();
    const ballObs: { frameIdx: number; ballRef: any }[] = [];

    for (let i = 0; i < frames.length; i++) {
      const fr = frames[i];
      if (Array.isArray(fr?.players)) {
        for (const p of fr.players) {
          if (p?.estimated === true) continue;
          if (typeof p?.x !== "number" || typeof p?.y !== "number") continue;
          const team = p.team ?? p.side ?? null;
          const key = playerKey(team, p);
          if (!key) continue;
          const list = groups.get(key) ?? [];
          list.push({ frameIdx: i, playerRef: p });
          groups.set(key, list);
        }
      }
      if (fr?.ball && typeof fr.ball.x === "number" && typeof fr.ball.y === "number") {
        ballObs.push({ frameIdx: i, ballRef: fr.ball });
      }
    }

    let smoothedPlayers = 0;
    for (const [, list] of groups) {
      if (list.length < 3) continue;
      const xs = list.map((o) => o.playerRef.x);
      const ys = list.map((o) => o.playerRef.y);
      const sxs = kalman1D(xs, 2.0, 8.0);
      const sys = kalman1D(ys, 2.0, 8.0);
      for (let i = 0; i < list.length; i++) {
        list[i].playerRef.x = clamp(sxs[i], 0, 100);
        list[i].playerRef.y = clamp(sys[i], 0, 100);
      }
      smoothedPlayers++;
    }

    if (ballObs.length >= 3) {
      const bxs = ballObs.map((o) => o.ballRef.x);
      const bys = ballObs.map((o) => o.ballRef.y);
      const sbxs = kalman1D(bxs, 10.0, 6.0);
      const sbys = kalman1D(bys, 10.0, 6.0);
      for (let i = 0; i < ballObs.length; i++) {
        ballObs[i].ballRef.x = clamp(sbxs[i], 0, 100);
        ballObs[i].ballRef.y = clamp(sbys[i], 0, 100);
      }
    }

    console.log(`[B] Trajectory smoothing applied (${smoothedPlayers} players, ball=${ballObs.length >= 3})`);
  } catch (e) {
    console.warn("[B] smoothTrajectories failed, raw values kept:", e);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// C — Quality-aware prompt hint (Phase-1 telemetry → Gemini prompt)
// ─────────────────────────────────────────────────────────────────────────────

function buildQualityHint(t: FrameTelemetry | undefined): string {
  if (!t || t.total_skipped <= 0) return "";
  try {
    const r = t.skipped_reasons;
    const intervals = t.adaptive_intervals_seen;
    const intervalLine = intervals.length > 0
      ? ` Adaptives Capture-Intervall: ${Math.min(...intervals)}–${Math.max(...intervals)}s je nach Spielintensität.`
      : "";
    return `\n\nFRAME-QUALITÄT (vor Upload gefiltert): ${t.total_skipped} Frames verworfen (dunkel: ${r.dark}, einheitlich: ${r.uniform}, unscharf: ${r.blurry}, Duplikat: ${r.duplicate}).${intervalLine} Bewerte Konfidenz konservativ wenn ein Bild dennoch unscharf oder unvollständig wirkt.`;
  } catch {
    return "";
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let job_id: string | undefined;

  try {
    const body = await req.json();
    const { match_id, job_id: bodyJobId, frames: inlineFrames, duration_sec: inlineDuration, phase } = body;
    job_id = bodyJobId;

    if (!match_id || !job_id) {
      return new Response(JSON.stringify({ error: "match_id and job_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let frames = inlineFrames as string[] | undefined;
    let frameMeta: FrameMeta[] | undefined;
    let duration_sec = inlineDuration as number | undefined;
    let frameTelemetry: FrameTelemetry | undefined;
    const isLivePartial = phase === "live_partial";

    // If no inline frames, load from Storage with fallback chain
    if (!frames || !Array.isArray(frames) || frames.length === 0) {
      console.log("No inline frames, loading from storage...");
      const storageResult = await loadFramesFromStorage(supabase, match_id);

      if (!storageResult) {
        await supabase.from("analysis_jobs").update({
          status: "failed",
          error_message: "Keine Frames gefunden. Bitte Video erneut hochladen.",
        }).eq("id", job_id);
        return new Response(JSON.stringify({ error: "No frames available" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      frames = storageResult.frames;
      frameMeta = storageResult.meta;
      duration_sec = storageResult.duration_sec;
      frameTelemetry = storageResult.telemetry;
    }

    if (!frames || frames.length === 0) {
      await supabase.from("analysis_jobs").update({
        status: "failed",
        error_message: "Gespeicherte Frames sind leer.",
      }).eq("id", job_id);
      return new Response(JSON.stringify({ error: "Stored frames empty" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update job status
    await supabase.from("analysis_jobs").update({
      status: "analyzing",
      started_at: new Date().toISOString(),
      progress: 10,
    }).eq("id", job_id);

    // Get match info with field calibration data
    const { data: match } = await supabase
      .from("matches")
      .select("*, fields(name, width_m, height_m, calibration)")
      .eq("id", match_id)
      .single();

    // Extract calibration context for better analysis
    const fieldCalibration = match?.fields?.calibration as any;
    const coverage = fieldCalibration?.coverage ?? "full";
    const fieldType = fieldCalibration?.field_type ?? "unknown";
    const calibrationNote = coverage !== "full"
      ? `\nWICHTIG: Die Kamera zeigt nur einen Teilausschnitt des Feldes (${coverage === "left_half" ? "linke Hälfte" : coverage === "right_half" ? "rechte Hälfte" : "individueller Ausschnitt"}). Positionsangaben normalisieren auf das GESAMTE Feld.`
      : "";

    // Jersey colors — provide stable team-assignment hint to Gemini
    const homeJersey = (match as any)?.home_jersey_color as string | null;
    const awayJersey = (match as any)?.away_jersey_color as string | null;
    const jerseyNote = (homeJersey || awayJersey)
      ? `\nTRIKOTFARBEN: Heim-Team trägt ${homeJersey ?? "unbekannt"}, Gast-Team trägt ${awayJersey ?? "unbekannt"} (Hex-Farbcodes). Verwende diese Farben als primären Hinweis zur Team-Zuordnung — nicht Position oder Spielrichtung. Bei ähnlichen Farben oder schwachem Licht: konservativ kennzeichnen statt raten.`
      : "";

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      await supabase.from("analysis_jobs").update({
        status: "failed",
        error_message: "AI gateway not configured",
      }).eq("id", job_id);
      return new Response(JSON.stringify({ error: "AI gateway not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Select subset of frames (max ~20). Keep meta in sync so we know which
    // camera + burst each selected frame belongs to.
    const maxFrames = 20;
    let selectedFrames = frames!;
    let selectedMeta: FrameMeta[] = frameMeta ?? frames!.map((_, i) => ({ cam: -1, ts: i * 30_000 }));
    if (selectedFrames.length > maxFrames) {
      const step = selectedFrames.length / maxFrames;
      const indices = Array.from({ length: maxFrames }, (_, i) =>
        Math.min(Math.floor(i * step), frames!.length - 1),
      );
      selectedFrames = indices.map((i) => frames![i]);
      selectedMeta = indices.map((i) => selectedMeta[i] ?? { cam: -1, ts: i * 30_000 });
    }

    // Detect sync-bursts among the selected frames
    const burstResult = detectSyncBursts(selectedMeta, 5_000);
    const burstNote = burstResult.burstCount > 0
      ? `\n\nMULTI-KAMERA SYNC-BURSTS: ${burstResult.burstCount} Burst(s) erkannt. Mehrere Frames zeigen denselben Spielmoment aus unterschiedlichen Winkeln. Frame-Index-Zuordnung:\n${selectedMeta.map((m, i) => `  Frame ${i}: cam=${m.cam}${burstResult.bursts[i] >= 0 ? ` burst=${burstResult.bursts[i]}` : ""}`).join("\n")}\n\nWICHTIG: Frames aus demselben Burst NICHT als separate Spielmomente werten — fasse Spieler-Positionen zu EINEM Frame zusammen, nutze beide Winkel zur Plausibilitätsprüfung.`
      : "";

    await supabase.from("analysis_jobs").update({ progress: 25 }).eq("id", job_id);

    // Build multi-image message
    const userContent: any[] = [
      {
        type: "text",
        text: `Analysiere diese ${selectedFrames.length} Standbilder eines Fußballspiels (alle ${Math.round((duration_sec ?? 0) / selectedFrames.length)} Sekunden aufgenommen).

Kontext:
- ${match?.away_club_name ? `Heim vs ${match.away_club_name}` : "Spiel"}
- Datum: ${match?.date ?? "unbekannt"}
- Platzgröße: ${match?.fields?.width_m ?? 105}x${match?.fields?.height_m ?? 68}m
- Feldtyp: ${fieldType !== "unknown" ? fieldType : "Standard-Großfeld"}
- Gesamtdauer: ca. ${duration_sec ? Math.round(duration_sec / 60) : "?"} Minuten${calibrationNote}${jerseyNote}${buildQualityHint(frameTelemetry)}${burstNote}

Analysiere was du auf den Bildern TATSÄCHLICH siehst:
- Spielerverteilung und Formationen
- Angriffsrichtungen und Raumbesetzung
- Erkennbare Muster und Spielphasen
- Ballpositionen und Druckzonen
- Für JEDEN Frame: Schätze die Positionen (x,y in 0-100% des Spielfelds) ALLER Spieler beider Teams und des Balls. x=0 ist die linke Torlinie, x=100 die rechte. y=0 oben, y=100 unten. WICHTIG: Du MUSST für JEDES Team die volle Spieleranzahl liefern (z.B. 11 pro Team bei 11v11, 7 bei 7v7). Wenn Spieler nicht direkt sichtbar sind, schätze ihre Position basierend auf der erkannten Formation und Spielsituation und markiere sie mit "estimated": true. Gib auch Trikotnummern an, wenn erkennbar.
- Für JEDEN Frame: Schätze den sichtbaren Feldausschnitt (visible_area). Wenn die Kamera geschwenkt oder gezoomt wurde, zeigen verschiedene Frames unterschiedliche Bereiche.
- Für JEDEN Frame: Schätze die Pressing-Linie beider Teams (y-Koordinate des höchsten Verteidigungsspielers, 0=oben, 100=unten) und die Kompaktheit (Abstand zwischen höchstem und tiefstem Feldspieler).
- Erkenne Umschaltmomente: Wann gewinnt ein Team den Ball und kontert? Wann verliert ein Team den Ball und presst sofort nach?
- Schätze die Passrichtungs-Tendenzen: Bevorzugt das Team lange oder kurze Bälle? Spielaufbau über links, zentral oder rechts?
- Erkenne Formationswechsel im Spielverlauf: Wann ändert sich die Grundordnung? Was war der Auslöser?

WICHTIG: 
- Beschreibe NUR was du siehst. Wenn ein Bild unklar ist, sage das ehrlich.
- Wenn ein Frame eine Nahaufnahme zeigt (< 30% Feldabdeckung), markiere ihn als "detail" Frame.
- Frames mit schlechter Qualität oder ohne erkennbares Spielfeld als "unusable" markieren.

ZUSÄTZLICH (optional, NUR wenn klar erkennbar):
- scenes: Klassifiziere Frames mit erkennbarer Spielsituation (Eckball/Freistoß/Einwurf/Anstoß/Strafstoß/Spielfluss/Unterbrechung/Torjubel). Frame_index = Index im übergebenen Bilderstrom.
- goal_candidates: Frames bei denen mit hoher Wahrscheinlichkeit ein TOR gefallen ist. Achte auf: Ball im Netz, Spieler-Jubeltrauben, Spieler laufen zur Mittellinie, Gegner stehen niedergeschlagen, Schiri zeigt zur Mitte. Nur starke Hinweise (confidence >= 0.5) angeben. Schätze die Spielminute aus dem Frame-Index (Frame ${selectedFrames.length} ≈ Ende, Frame 0 ≈ Anfang) und der Gesamtdauer ${duration_sec ? Math.round(duration_sec / 60) : "?"} min.`,
      },
    ];

    for (const frame of selectedFrames) {
      userContent.push({
        type: "image_url",
        image_url: { url: `data:image/jpeg;base64,${frame}` },
      });
    }

    await supabase.from("analysis_jobs").update({ progress: 40 }).eq("id", job_id);

    // Use lighter model for live partial analysis or very few frames
    const isLightweight = isLivePartial || selectedFrames.length < 5;
    const modelName = isLightweight ? "google/gemini-2.5-flash-lite" : "google/gemini-2.5-flash";
    console.log(`Using model: ${modelName} (${selectedFrames.length} frames, lightweight: ${isLightweight})`);

    const aiRequestBody = JSON.stringify({
        model: modelName,
        messages: [
          {
            role: "system",
            content: `Du bist ein erfahrener Fußball-Analyst. Du analysierst Standbilder eines Fußballspiels.
Fokussiere dich auf das, was du TATSÄCHLICH auf den Bildern erkennst.
Sei ehrlich über die Grenzen deiner Analyse. Markiere geschätzte Werte als solche.

WICHTIGE REGELN ZUR SPIELERERKENNUNG:
- Das Spielformat ist UNBEKANNT. Es kann 3v3, 4v4, 5v5, 7v7, 9v9, 11v11 oder jede andere Variante sein (auch Trainingsspiele).
- Zähle die tatsächliche Anzahl erkannter Spieler pro Team. Gehe NICHT von 11v11 aus.
- SCHLIESSE Schiedsrichter, Linienrichter und andere Offizielle AUS. Diese tragen typischerweise schwarze/dunkle Einheitskleidung, bewegen sich isoliert entlang der Seitenlinien oder stehen abseits des Spielgeschehens.
- Wenn weniger Spieler sichtbar sind als logisch (z.B. 4 von geschätzt 7), notiere wie viele du SIEHST und schätze die Gesamtzahl basierend auf Formation und sichtbarem Feldausschnitt.

KAMERA-PERSPEKTIVE ERKENNEN:
- Bestimme die Kameraausrichtung: QUER (Seitenansicht von der Mittellinie), LÄNGS (hinter dem Tor), SCHRÄG (von der Eckfahne oder diagonal), TEILAUSSCHNITT (nur ein Bereich des Feldes sichtbar).
- Die Perspektive beeinflusst massiv, wie x/y Koordinaten zu interpretieren sind.
- Melde die erkannte Perspektive im Feld camera_perspective.

UMGANG MIT UNSICHERHEIT (kritisch für Datenqualität):
- Wenn du eine Spielerposition NICHT klar erkennen kannst (verdeckt, Nahaufnahme, Bildunschärfe): markiere "estimated": true.
- Wenn du dir bei einer ZUORDNUNG (Team, Trikotnummer) unsicher bist: gib NULL zurück statt zu raten. Falsche Zuordnungen verschlechtern die Heatmaps stärker als fehlende Werte.
- Wenn ein ganzer Frame unbrauchbar ist (Kamera bewegt, schwarz, totale Nahaufnahme ohne Kontext): markiere "unusable": true und liefere KEINE Spielerpositionen für diesen Frame.
- Beispiel Schiri-Ausschluss: Eine Person in schwarzem Trikot, die zwischen den Teams alleine läuft → Schiedsrichter, NICHT in players[]. Eine Person in dunklem Trikot, die mit anderen Spielern interagiert und sich zur Spielform passend bewegt → Spieler.`,
          },
          { role: "user", content: userContent },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "submit_analysis",
              description: "Submit structured match analysis based on observed frames",
              parameters: {
                type: "object",
                properties: {
                  match_structure: {
                    type: "object",
                    properties: {
                      dominant_team: { type: "string", enum: ["home", "away", "balanced"] },
                      tempo: { type: "string", enum: ["high", "medium", "low"] },
                      phases: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            period: { type: "string" },
                            description: { type: "string" },
                            momentum: { type: "string", enum: ["home", "away", "neutral"] },
                          },
                          required: ["period", "description", "momentum"],
                        },
                      },
                    },
                    required: ["dominant_team", "tempo", "phases"],
                  },
                  danger_zones: {
                    type: "object",
                    properties: {
                      home_attack_zones: { type: "array", items: { type: "string", enum: ["left", "center", "right"] } },
                      away_attack_zones: { type: "array", items: { type: "string", enum: ["left", "center", "right"] } },
                      home_vulnerable_zones: { type: "array", items: { type: "string" } },
                      away_vulnerable_zones: { type: "array", items: { type: "string" } },
                    },
                    required: ["home_attack_zones", "away_attack_zones"],
                  },
                  chances: {
                    type: "object",
                    properties: {
                      home_chances: { type: "integer" },
                      away_chances: { type: "integer" },
                      home_shots: { type: "integer" },
                      away_shots: { type: "integer" },
                      pattern_notes: { type: "string" },
                    },
                    required: ["home_chances", "away_chances"],
                  },
                  ball_loss_patterns: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        zone: { type: "string" },
                        frequency: { type: "string", enum: ["frequent", "occasional", "rare"] },
                        description: { type: "string" },
                      },
                      required: ["zone", "frequency", "description"],
                    },
                  },
                  frame_positions: {
                    type: "array",
                    description: "For each analyzed frame, estimate approximate player and ball positions on the pitch (0-100 coordinate system). Only include players you can clearly see.",
                    items: {
                      type: "object",
                      properties: {
                      frame_index: { type: "integer", description: "0-based index of the frame" },
                        label: { type: "string", description: "Short description of what happens in this frame, e.g. 'Angriff über links'" },
                        frame_type: { type: "string", enum: ["tactical", "detail", "unusable"], description: "tactical = full field view, detail = close-up/zoom, unusable = blurry or no field visible" },
                        visible_area: {
                          type: "object",
                          description: "Estimated visible portion of the pitch in this frame",
                          properties: {
                            description: { type: "string", description: "e.g. 'Full pitch', 'Left half + center', 'Penalty area close-up'" },
                            estimated_coverage_pct: { type: "number", description: "Estimated percentage of total pitch visible (0-100)" },
                          },
                          required: ["description", "estimated_coverage_pct"],
                        },
                        ball: {
                          type: "object",
                          properties: {
                            x: { type: "number", description: "0=left goal line, 100=right goal line" },
                            y: { type: "number", description: "0=top touchline, 100=bottom touchline" },
                          },
                          required: ["x", "y"],
                        },
                        players: {
                          type: "array",
                          description: "ALL players of BOTH teams. You MUST include estimated positions for players not directly visible. For a detected 11v11 match, provide exactly 11 home + 11 away players. Mark non-visible players with estimated=true.",
                          items: {
                            type: "object",
                            properties: {
                              team: { type: "string", enum: ["home", "away"] },
                              x: { type: "number" },
                              y: { type: "number" },
                              role: { type: "string", description: "GK, DEF, MID, or FWD" },
                              number: { type: "integer", description: "Jersey number if identifiable" },
                              estimated: { type: "boolean", description: "true if this player position is estimated (not directly visible). Default false." },
                            },
                            required: ["team", "x", "y"],
                          },
                        },
                      },
                      required: ["frame_index", "ball", "players", "frame_type", "visible_area"],
                    },
                  },
                  pressing_data: {
                    type: "array",
                    description: "For each analyzed frame, estimate pressing line heights and team compactness.",
                    items: {
                      type: "object",
                      properties: {
                        frame_index: { type: "integer" },
                        pressing_line_home: { type: "number" },
                        pressing_line_away: { type: "number" },
                        compactness_home: { type: "number" },
                        compactness_away: { type: "number" },
                      },
                      required: ["frame_index", "pressing_line_home", "pressing_line_away", "compactness_home", "compactness_away"],
                    },
                  },
                  transitions: {
                    type: "array",
                    description: "Detected transition moments.",
                    items: {
                      type: "object",
                      properties: {
                        frame_index: { type: "integer" },
                        type: { type: "string", enum: ["ball_win_counter", "ball_loss_gegenpressing"] },
                        speed: { type: "string", enum: ["fast", "medium", "slow"] },
                        players_in_new_phase: { type: "integer" },
                        description: { type: "string" },
                      },
                      required: ["frame_index", "type", "speed", "players_in_new_phase", "description"],
                    },
                  },
                  pass_directions: {
                    type: "object",
                    description: "Estimated passing tendencies for both teams.",
                    properties: {
                      home: {
                        type: "object",
                        properties: {
                          long_pct: { type: "number" },
                          short_pct: { type: "number" },
                          build_up_left_pct: { type: "number" },
                          build_up_center_pct: { type: "number" },
                          build_up_right_pct: { type: "number" },
                        },
                        required: ["long_pct", "short_pct", "build_up_left_pct", "build_up_center_pct", "build_up_right_pct"],
                      },
                      away: {
                        type: "object",
                        properties: {
                          long_pct: { type: "number" },
                          short_pct: { type: "number" },
                          build_up_left_pct: { type: "number" },
                          build_up_center_pct: { type: "number" },
                          build_up_right_pct: { type: "number" },
                        },
                        required: ["long_pct", "short_pct", "build_up_left_pct", "build_up_center_pct", "build_up_right_pct"],
                      },
                    },
                    required: ["home", "away"],
                  },
                  formation_timeline: {
                    type: "array",
                    description: "Formation changes detected throughout the match.",
                    items: {
                      type: "object",
                      properties: {
                        frame_index: { type: "integer" },
                        minute_approx: { type: "integer" },
                        home_formation: { type: "string" },
                        away_formation: { type: "string" },
                        change_trigger: { type: "string" },
                      },
                      required: ["frame_index", "minute_approx", "home_formation", "away_formation"],
                    },
                  },
                  camera_perspective: {
                    type: "object",
                    description: "Detected camera orientation and coverage",
                    properties: {
                      orientation: { type: "string", enum: ["landscape_side", "landscape_behind_goal", "diagonal", "partial"], description: "landscape_side=Seitenansicht von Mittellinie, landscape_behind_goal=hinter dem Tor, diagonal=Eckfahne/schräg, partial=nur Teilausschnitt" },
                      coverage_description: { type: "string", description: "e.g. 'Volle Seitenansicht von der Mittellinie' oder 'Hälfte des Feldes von schräg links'" },
                      estimated_pitch_coverage_pct: { type: "number", description: "Estimated percentage of pitch visible 0-100" },
                    },
                    required: ["orientation", "coverage_description", "estimated_pitch_coverage_pct"],
                  },
                  team_size_detected: {
                    type: "object",
                    description: "Detected team sizes (excluding referees)",
                    properties: {
                      home: { type: "integer", description: "Estimated total players in home team (e.g. 7 for 7v7)" },
                      away: { type: "integer", description: "Estimated total players in away team" },
                      format_label: { type: "string", description: "e.g. '7v7', '11v11', '5v5'" },
                      officials_excluded: { type: "integer", description: "Number of officials/referees identified and excluded" },
                    },
                    required: ["home", "away", "format_label"],
                  },
                  visual_quality: { type: "string", enum: ["good", "moderate", "poor"] },
                  confidence: { type: "number" },
                  scenes: {
                    type: "array",
                    description: "Detected play scenes per frame: open_play, corner_kick, free_kick, throw_in, kickoff, penalty, stoppage, goal_celebration. Optional — only include frames where scene is identifiable.",
                    items: {
                      type: "object",
                      properties: {
                        frame_index: { type: "integer" },
                        type: { type: "string", enum: ["open_play", "corner_kick", "free_kick", "throw_in", "kickoff", "penalty", "stoppage", "goal_celebration"] },
                        team: { type: "string", enum: ["home", "away", "neutral"] },
                        confidence: { type: "number" },
                        notes: { type: "string" },
                      },
                      required: ["frame_index", "type", "confidence"],
                    },
                  },
                  goal_candidates: {
                    type: "array",
                    description: "Frames where a goal LIKELY occurred. Indicators: ball in net, players celebrating in groups, players running to halfway line, opponents standing dejected, referee gesture toward center. Only include strong candidates (confidence >= 0.5).",
                    items: {
                      type: "object",
                      properties: {
                        frame_index: { type: "integer" },
                        team: { type: "string", enum: ["home", "away"] },
                        minute: { type: "integer", description: "Estimated match minute" },
                        confidence: { type: "number" },
                        evidence: { type: "string", description: "What you observed (e.g. 'home players celebrating, away keeper retrieving ball from net')" },
                      },
                      required: ["frame_index", "team", "confidence", "evidence"],
                    },
                  },
                },
                required: ["match_structure", "danger_zones", "chances", "ball_loss_patterns", "frame_positions", "pressing_data", "transitions", "pass_directions", "formation_timeline", "camera_perspective", "team_size_detected", "visual_quality", "confidence"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "submit_analysis" } },
      });

    // Retry logic for transient network errors (connection reset, timeout)
    const MAX_RETRIES = 3;
    let analysisResponse: Response | null = null;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        analysisResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: aiRequestBody,
        });
        break; // success — exit retry loop
      } catch (fetchErr) {
        console.error(`AI fetch attempt ${attempt}/${MAX_RETRIES} failed:`, fetchErr);
        if (attempt === MAX_RETRIES) throw fetchErr;
        // Exponential backoff: 2s, 4s
        await new Promise(r => setTimeout(r, 2000 * attempt));
      }
    }

    if (!analysisResponse) throw new Error("AI gateway fetch failed after retries");

    if (!analysisResponse.ok) {
      const errText = await analysisResponse.text();
      console.error("AI gateway error:", analysisResponse.status, errText);
      const errorMessages: Record<number, string> = {
        429: "Rate limit erreicht. Bitte später erneut versuchen.",
        402: "AI-Kontingent aufgebraucht.",
      };
      if (errorMessages[analysisResponse.status]) {
        await supabase.from("analysis_jobs").update({
          status: "failed",
          error_message: errorMessages[analysisResponse.status],
        }).eq("id", job_id);
        return new Response(JSON.stringify({ error: errorMessages[analysisResponse.status] }), {
          status: analysisResponse.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI gateway error: ${analysisResponse.status}`);
    }

    const aiResult = await analysisResponse.json();
    const toolCall = aiResult.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call response from AI");

    const analysis = JSON.parse(toolCall.function.arguments);

    // ── Multi-Camera provenance: stamp every frame_position with its source cam + burst id.
    // Allows downstream consumers (CameraCoverageMap, Truth Mode, Admin telemetry) to
    // attribute detections back to a specific camera and detect burst-fused scenes.
    if (Array.isArray(analysis.frame_positions)) {
      for (const fr of analysis.frame_positions) {
        const idx = typeof fr.frame_index === "number" ? fr.frame_index : -1;
        if (idx >= 0 && idx < selectedMeta.length) {
          fr.camera_index = selectedMeta[idx].cam;
          fr.frame_ts = selectedMeta[idx].ts;
          if (burstResult.bursts[idx] >= 0) fr.burst_id = burstResult.bursts[idx];
        }
      }
    }

    await supabase.from("analysis_jobs").update({ progress: 70 }).eq("id", job_id);

    // ── H2 side-swap normalization ──
    // If this is the second-half analysis and teams swapped sides at halftime,
    // mirror x-coordinates so all positions stay consistent with H1's perspective.
    const isH2 = phase === "h2";
    const sidesSwapped = isH2 && match?.h2_sides_swapped === true;
    if (sidesSwapped && Array.isArray(analysis.frame_positions)) {
      console.log(`[H2-SWAP] Mirroring x-coordinates for ${analysis.frame_positions.length} frames`);
      for (const fr of analysis.frame_positions) {
        if (Array.isArray(fr.players)) {
          for (const p of fr.players) {
            if (typeof p.x === "number") p.x = 100 - p.x;
          }
        }
        if (fr.ball && typeof fr.ball.x === "number") fr.ball.x = 100 - fr.ball.x;
      }
      // Mirror danger_zones x if present
      if (Array.isArray(analysis.danger_zones)) {
        for (const z of analysis.danger_zones) {
          if (typeof z.x === "number") z.x = 100 - z.x;
        }
      }
    }

    // ── A: Persistente Field-Calibration auf alle Koordinaten anwenden ──
    applyFieldCalibration(analysis, match?.fields?.calibration);

    // ── B: Trajectory-Smoothing (Kalman 1D) für Spieler & Ball ──
    smoothTrajectories(analysis);

    // For live_partial: don't delete old results, just add new ones
    if (!isLivePartial) {
      await supabase.from("analysis_results").delete().eq("match_id", match_id);
    }

    // Store analysis results
    const resultTypes = [
      { type: "match_structure", data: analysis.match_structure },
      { type: "danger_zones", data: analysis.danger_zones },
      { type: "chances", data: analysis.chances },
      { type: "ball_loss_patterns", data: analysis.ball_loss_patterns },
      ...(analysis.frame_positions?.length ? [{ type: "frame_positions", data: { frames: analysis.frame_positions, interval_sec: Math.round((duration_sec ?? 0) / selectedFrames.length) } }] : []),
      ...(analysis.pressing_data?.length ? [{ type: "pressing_data", data: analysis.pressing_data }] : []),
      ...(analysis.transitions?.length ? [{ type: "transitions", data: analysis.transitions }] : []),
      ...(analysis.pass_directions ? [{ type: "pass_directions", data: analysis.pass_directions }] : []),
      ...(analysis.formation_timeline?.length ? [{ type: "formation_timeline", data: analysis.formation_timeline }] : []),
      ...(analysis.camera_perspective ? [{ type: "camera_perspective", data: analysis.camera_perspective }] : []),
      ...(analysis.team_size_detected ? [{ type: "team_size_detected", data: analysis.team_size_detected }] : []),
      ...(Array.isArray(analysis.scenes) && analysis.scenes.length ? [{ type: "scenes", data: analysis.scenes }] : []),
      ...(Array.isArray(analysis.goal_candidates) && analysis.goal_candidates.length ? [{ type: "goal_candidates", data: analysis.goal_candidates }] : []),
    ];

    // ── H2 SIMULATION (only for final jobs without H2 frames) ──
    // If the match recording has no H2 data (no h2_started_at OR no H2-tagged frames),
    // synthesize a plausible second half by dampening H1 metrics ~15-25% and
    // mirroring patterns. The result is clearly flagged so the UI can warn the trainer.
    const hasH2Recording = !!match?.h2_started_at && !!match?.h2_ended_at;
    const isFinalJob = !isLivePartial;
    const shouldSimulateH2 = isFinalJob && !hasH2Recording;

    if (shouldSimulateH2) {
      console.log("[H2-SIM] No H2 recording detected — synthesizing dampened second half");
      const simulated = synthesizeSecondHalf(analysis);
      resultTypes.push({ type: "h2_simulated", data: simulated });
    }

    for (const result of resultTypes) {
      // Live previews contribute raw observations only. Aggregate totals and
      // player/team stats remain exclusively with non-live analysis jobs.
      if (!shouldPersistAnalysisResult(phase, result.type)) continue;
      await supabase.from("analysis_results").insert({
        job_id, match_id,
        result_type: result.type,
        data: result.data,
        confidence: analysis.confidence ?? 0.5,
      });
    }

    // For live_partial: mark complete without triggering insights
    if (isLivePartial) {
      await supabase.from("analysis_jobs").update({
        status: "complete",
        progress: 100,
        completed_at: new Date().toISOString(),
      }).eq("id", job_id);

      return new Response(JSON.stringify({
        success: true,
        frames_analyzed: selectedFrames.length,
        phase: "live_partial",
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Aggregate & persist player_match_stats from frame_positions ──
    let aggResult = { inserted: 0, matched: 0 };
    try {
      const matchDurationMin = duration_sec ? duration_sec / 60 : 90;
      const buckets = aggregatePlayerStats(analysis.frame_positions ?? [], duration_sec ?? 5400);
      aggResult = await persistPlayerMatchStats(supabase, match_id, buckets, matchDurationMin);
      console.log(`[player_stats] persisted ${aggResult.inserted} buckets, ${aggResult.matched} matched to roster`);
    } catch (err) {
      console.error("[player_stats] aggregation failed:", err);
    }

    // ── Persist tracking telemetry on the match (Phase A) ──
    // Aggregate per-frame player detections + AI token usage for trend analysis
    try {
      let totalDetected = 0;
      let frameCount = 0;
      if (Array.isArray(analysis.frame_positions)) {
        for (const fr of analysis.frame_positions) {
          if (Array.isArray(fr.players)) {
            totalDetected += fr.players.length;
            frameCount++;
          }
        }
      }
      const usage = aiResult.usage ?? {};
      const telemetry = frameTelemetry ?? emptyTelemetry();
      const telemetryPayload = {
        frames_total: selectedFrames.length,
        frames_skipped_quality: telemetry.total_skipped,
        skipped_reasons: telemetry.skipped_reasons,
        avg_players_detected: frameCount > 0 ? Math.round((totalDetected / frameCount) * 10) / 10 : null,
        avg_adaptive_interval_sec: telemetry.adaptive_intervals_seen.length
          ? Math.round(telemetry.adaptive_intervals_seen.reduce((a, b) => a + b, 0) / telemetry.adaptive_intervals_seen.length)
          : null,
        ai_model: modelName,
        ai_tokens_total: usage.total_tokens ?? null,
        ai_tokens_prompt: usage.prompt_tokens ?? null,
        ai_tokens_completion: usage.completion_tokens ?? null,
        analysis_confidence: analysis.confidence ?? null,
        h2_simulated: shouldSimulateH2,
        sync_bursts_detected: burstResult.burstCount,
        cameras_active: Array.from(new Set(selectedMeta.map((m) => m.cam).filter((c) => c >= 0))).length,
        player_buckets_persisted: aggResult.inserted,
        player_buckets_matched_to_roster: aggResult.matched,
        updated_at: new Date().toISOString(),
      };
      await supabase.from("matches").update({ tracking_telemetry: telemetryPayload }).eq("id", match_id);
    } catch (err) {
      console.warn("[telemetry] failed to persist tracking_telemetry:", err);
    }


    await supabase.from("analysis_jobs").update({ progress: 85, status: "interpreting" }).eq("id", job_id);

    // Fire-and-forget: trigger generate-insights from server (no client dependency)
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    fetch(`${supabaseUrl}/functions/v1/generate-insights`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ match_id, job_id }),
    }).catch((err) => console.error("generate-insights server trigger error:", err));

    // Fire-and-forget: refresh opponent scouting profile after final analysis
    fetch(`${supabaseUrl}/functions/v1/update-opponent-scout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ match_id }),
    }).catch((err) => console.error("update-opponent-scout trigger error:", err));

    // Block D #1 — finalize match status so DB trigger fires parent-notify
    // System-wide canonical final status is 'done' (not 'completed').
    try {
      await supabase.from("matches")
        .update({ status: "done" })
        .eq("id", match_id)
        .neq("status", "done");
    } catch (err) {
      console.error("[finalize] failed to set match status to done:", err);
    }

    // Block D #11 — Auto-Run Coach-Inbox after final analysis (fire-and-forget)
    fetch(`${supabaseUrl}/functions/v1/coach-inbox-generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ match_id, trigger: "post_analysis" }),
    }).catch((err) => console.error("coach-inbox auto-trigger error:", err));

    return new Response(JSON.stringify({
      success: true,
      frames_analyzed: selectedFrames.length,
      visual_quality: analysis.visual_quality,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("analyze-match error:", error);
    const errMsg = error instanceof Error ? error.message : "Unbekannter Fehler bei der Analyse";
    if (job_id) {
      await supabase.from("analysis_jobs").update({
        status: "failed",
        error_message: errMsg,
      }).eq("id", job_id);
    }
    return new Response(JSON.stringify({ error: errMsg }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
