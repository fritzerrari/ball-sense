/**
 * Ehrliche Abdeckung je Viertelstunde und Einordnung jedes KI-Bildes.
 *
 * Seitenwirkungsfrei (AGENTS.md): keine Datenbank, kein Netzwerk. Die Analyse
 * übergibt Frame-Zeitstempel, Kamera-Rollen, Spielzeiten und die KI-Einordnung
 * der ausgewählten Bilder; heraus kommt, was der Bericht anzeigen darf.
 */
import type { FrameMeta } from "./frame-selection.ts";

export type CameraRole = "overview" | "scenes" | "events" | "unknown";
export type FrameView = "overview" | "partial" | "unusable";
export type WindowStatus = "overview" | "partial" | "patchy" | "none";

export interface CameraInfo {
  role: CameraRole;
  label: string | null;
}

const KNOWN_ROLES = new Set(["overview", "scenes", "events"]);

/**
 * Rollen je Kamera: Kamera 0 ist das Trainer-Handy (Hauptkamera, sofern nicht
 * anders gespeichert), Helfer bringen ihre Rolle aus dem Heartbeat mit.
 */
export function buildCameraInfo(
  sessions: Array<{ camera_index?: number | null; status_data?: unknown; last_used_at?: string | null }> | null | undefined,
  processingProgress: unknown,
): Map<number, CameraInfo> {
  const map = new Map<number, CameraInfo>();
  const pp = processingProgress && typeof processingProgress === "object" ? processingProgress as Record<string, unknown> : {};
  const trainerRole = typeof pp.trainer_camera_role === "string" && KNOWN_ROLES.has(pp.trainer_camera_role)
    ? pp.trainer_camera_role as CameraRole
    : "overview";
  const trainerLabel = typeof pp.trainer_device_label === "string" && pp.trainer_device_label.trim()
    ? pp.trainer_device_label.trim().slice(0, 60)
    : null;
  map.set(0, { role: trainerRole, label: trainerLabel });

  const sorted = [...(sessions ?? [])].sort((a, b) =>
    String(a.last_used_at ?? "").localeCompare(String(b.last_used_at ?? "")));
  for (const row of sorted) {
    const cam = typeof row.camera_index === "number" ? row.camera_index : null;
    if (cam === null || cam < 1) continue;
    const status = row.status_data && typeof row.status_data === "object" ? row.status_data as Record<string, unknown> : {};
    const role = typeof status.role === "string" && KNOWN_ROLES.has(status.role) ? status.role as CameraRole : null;
    const label = typeof status.device_label === "string" && status.device_label.trim() ? status.device_label.trim().slice(0, 60) : null;
    const previous = map.get(cam);
    // Spätere Sitzung derselben Kamera gewinnt, aber eine bekannte Rolle wird nicht durch „unbekannt“ ersetzt.
    map.set(cam, {
      role: role ?? previous?.role ?? "unknown",
      label: label ?? previous?.label ?? null,
    });
  }
  return map;
}

export function roleOf(cameras: Map<number, CameraInfo>, cam: number): CameraRole {
  return cameras.get(cam)?.role ?? (cam === 0 ? "overview" : "unknown");
}

// ── Einordnung jedes KI-Bildes ──────────────────────────────────────────

export interface ViewCounts {
  overview: number;
  partial: number;
  unusable: number;
}

/**
 * Gleicht die KI-Einordnung (tactical/detail/unusable) mit der Kamera-Rolle ab
 * und schreibt `view` an jedes Bild. Eine Eltern-Kamera liefert nur dann
 * „Übersicht“, wenn wirklich mehr als die Hälfte des Feldes zu sehen ist.
 * Unbrauchbare Bilder verlieren ihre (geratenen) Spielerpositionen.
 */
export function reconcileFrameViews(
  framePositions: any[] | undefined,
  selectedMeta: FrameMeta[],
  cameras: Map<number, CameraInfo>,
): ViewCounts {
  const counts: ViewCounts = { overview: 0, partial: 0, unusable: 0 };
  if (!Array.isArray(framePositions)) return counts;
  for (const fr of framePositions) {
    if (!fr || typeof fr !== "object") continue;
    const index = typeof fr.frame_index === "number" ? fr.frame_index : -1;
    const meta = selectedMeta[index];
    const role = meta ? roleOf(cameras, meta.cam) : "unknown";
    const pctRaw = fr.visible_area?.estimated_coverage_pct;
    const pct = typeof pctRaw === "number" && Number.isFinite(pctRaw) ? pctRaw : null;
    const aiType = typeof fr.frame_type === "string" ? fr.frame_type : null;

    let view: FrameView;
    if (aiType === "unusable") view = "unusable";
    else if (aiType === "tactical") {
      if (role === "scenes" && (pct === null || pct < 55)) view = "partial";
      else if (pct !== null && pct < 35) view = "partial";
      else view = "overview";
    } else if (aiType === "detail") {
      view = role === "overview" && pct !== null && pct >= 80 ? "overview" : "partial";
    } else {
      view = pct !== null ? (pct >= 50 ? "overview" : "partial") : (role === "overview" ? "overview" : "partial");
    }

    fr.view = view;
    fr.frame_type = view === "overview" ? "tactical" : view === "partial" ? "detail" : "unusable";
    if (view === "unusable" && Array.isArray(fr.players)) fr.players = [];
    counts[view]++;
  }
  return counts;
}

/**
 * Bilder für Laufwege, Heatmaps und Spielerwerte: nur Übersichtsbilder.
 * Gibt es kaum welche (ältere Spiele, eine Kamera), bleiben alle brauchbaren
 * Bilder erhalten und das Ergebnis wird als „aus Ausschnitten“ markiert.
 */
export function positionalFrames(framePositions: any[] | undefined): { frames: any[]; basis: "overview" | "partial" | "none" } {
  if (!Array.isArray(framePositions) || framePositions.length === 0) return { frames: [], basis: "none" };
  const overview = framePositions.filter((fr) => fr?.view === "overview" || fr?.view === undefined);
  if (overview.length >= 3) return { frames: overview, basis: "overview" };
  const usable = framePositions.filter((fr) => fr?.view !== "unusable");
  return usable.length > 0 ? { frames: usable, basis: "partial" } : { frames: [], basis: "none" };
}

// ── Abdeckung je Viertelstunde ──────────────────────────────────────────

export interface MatchTiming {
  recording_started_at?: string | null;
  recording_ended_at?: string | null;
  h1_started_at?: string | null;
  h1_ended_at?: string | null;
  h2_started_at?: string | null;
  h2_ended_at?: string | null;
}

export interface CoverageCameraShare {
  cam: number;
  role: CameraRole;
  frames: number;
  covered_pct: number;
}

export interface CoverageWindow {
  half: 0 | 1 | 2;
  from_min: number;
  to_min: number;
  /** Reguläres Ende der Halbzeit (45/90), wenn das Fenster Nachspielzeit enthält. */
  nominal_end: number | null;
  status: WindowStatus;
  cameras: CoverageCameraShare[];
  ai: ViewCounts;
  note: string;
}

export interface CoverageCamera {
  cam: number;
  role: CameraRole;
  label: string | null;
  frames: number;
  minutes: number;
}

export interface CoverageResult {
  version: 1;
  windows: CoverageWindow[];
  cameras: CoverageCamera[];
  summary: {
    total_min: number;
    overview_min: number;
    partial_min: number;
    patchy_min: number;
    none_min: number;
    tactics: "belastbar" | "vorläufig" | "unsicher";
    /** false, wenn nur die 1. Halbzeit aufgezeichnet wurde (Minutenwerte gelten dann für sie). */
    h2_recorded?: false;
    positions_basis?: "overview" | "partial" | "none";
    text: string;
  };
}

export interface CoverageInput {
  meta: FrameMeta[];
  timing: MatchTiming;
  cameras: Map<number, CameraInfo>;
  /** KI-Einordnung der ausgewählten Bilder (Zeitstempel + Kamera). */
  views?: Array<{ cam: number; ts: number; view: FrameView }>;
  positionsBasis?: "overview" | "partial" | "none";
  /** Abschlussanalyse ohne Aufnahme der 2. Halbzeit: als Lücke zeigen, nie hochrechnen. */
  secondHalfMissing?: boolean;
}

const BUCKET_MS = 2 * 60_000;
const WINDOW_MIN = 15;
const COVER_THRESHOLD = 0.6;
const PATCHY_THRESHOLD = 0.25;

function toMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

interface Segment {
  half: 0 | 1 | 2;
  startMs: number;
  endMs: number;
  offsetMin: number;
  nominalLen: number | null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** Halbzeiten aus den Spielzeiten; ohne Zeiten eine durchgehende Aufnahme. */
export function buildSegments(meta: FrameMeta[], timing: MatchTiming): Segment[] {
  const stamps = meta.map((m) => m.ts).filter((ts) => Number.isFinite(ts));
  if (stamps.length === 0) return [];
  const minTs = Math.min(...stamps.slice(0, 50_000));
  let maxTs = minTs;
  for (const ts of stamps) if (ts > maxTs) maxTs = ts;
  // Ältere Dateien haben künstliche Zeitstempel (0, 30000, …) statt Uhrzeit.
  const synthetic = median(stamps) < 1e11;

  const h1Start = synthetic ? null : toMs(timing.h1_started_at);
  const h2Start = synthetic ? null : toMs(timing.h2_started_at);
  if (h1Start !== null && h2Start !== null && h2Start > h1Start) {
    const h1End = toMs(timing.h1_ended_at);
    const h1EndSafe = h1End !== null && h1End > h1Start && h1End <= h2Start ? h1End : h2Start;
    const h2EndRaw = toMs(timing.h2_ended_at) ?? toMs(timing.recording_ended_at);
    const h2End = h2EndRaw !== null && h2EndRaw > h2Start ? h2EndRaw : Math.max(maxTs, h2Start + 60_000);
    return [
      { half: 1, startMs: h1Start, endMs: h1EndSafe, offsetMin: 0, nominalLen: 45 },
      { half: 2, startMs: h2Start, endMs: h2End, offsetMin: 45, nominalLen: 45 },
    ];
  }
  if (h1Start !== null) {
    const endRaw = toMs(timing.h1_ended_at) ?? toMs(timing.recording_ended_at);
    const end = endRaw !== null && endRaw > h1Start ? endRaw : Math.max(maxTs, h1Start + 60_000);
    // Ohne Halbzeit-Pause ist es eine durchgehende Aufnahme (z. B. ganzes Spiel am Stück).
    const half = (end - h1Start) / 60_000 <= 55 ? 1 : 0;
    return [{ half, startMs: h1Start, endMs: end, offsetMin: 0, nominalLen: half === 1 ? 45 : null }];
  }
  const start = synthetic ? minTs : (toMs(timing.recording_started_at) ?? minTs);
  const endRaw = synthetic ? null : toMs(timing.recording_ended_at);
  const end = endRaw !== null && endRaw > start ? endRaw : Math.max(maxTs, start + 60_000);
  return [{ half: 0, startMs: Math.min(start, minTs), endMs: end, offsetMin: 0, nominalLen: null }];
}

function windowsForSegment(segment: Segment): Array<{ startMs: number; endMs: number; fromMin: number; toMin: number; nominalEnd: number | null }> {
  const lengthMin = (segment.endMs - segment.startMs) / 60_000;
  if (lengthMin <= 0) return [];
  const limit = segment.nominalLen ?? Infinity;
  const out: Array<{ startMs: number; endMs: number; fromMin: number; toMin: number; nominalEnd: number | null }> = [];
  let from = 0;
  while (from < lengthMin) {
    let to = Math.min(lengthMin, from + WINDOW_MIN);
    // Das letzte Fenster einer Halbzeit nimmt die Nachspielzeit mit; Reste unter 5 Minuten ebenso.
    if (to >= limit || lengthMin - to < 5) to = lengthMin;
    out.push({
      startMs: segment.startMs + from * 60_000,
      endMs: segment.startMs + to * 60_000,
      fromMin: segment.offsetMin + from,
      toMin: segment.offsetMin + Math.round(to),
      nominalEnd: null,
    });
    from = to;
  }
  if (out.length > 0 && segment.nominalLen !== null) {
    const last = out[out.length - 1];
    const nominal = segment.offsetMin + segment.nominalLen;
    if (last.toMin > nominal) last.nominalEnd = nominal;
  }
  return out;
}

function roleLabel(role: CameraRole): string {
  switch (role) {
    case "overview": return "Hauptkamera";
    case "scenes": return "Eltern-Kamera";
    case "events": return "Ereignis-Helfer";
    default: return "Helfer-Kamera";
  }
}

/** Rolle für die Abdeckung; unbekannte Kameras werden über die KI-Einordnung bestimmt. */
function effectiveRole(cam: number, cameras: Map<number, CameraInfo>, views: CoverageInput["views"]): CameraRole {
  const role = roleOf(cameras, cam);
  if (role !== "unknown") return role;
  const own = (views ?? []).filter((v) => v.cam === cam && v.view !== "unusable");
  if (own.length >= 2) {
    const overview = own.filter((v) => v.view === "overview").length;
    return overview * 2 > own.length ? "overview" : "scenes";
  }
  return "unknown";
}

export function computeCoverage(input: CoverageInput): CoverageResult | null {
  const segments = buildSegments(input.meta, input.timing);
  if (segments.length === 0) return null;

  const camIds = Array.from(new Set(input.meta.map((m) => m.cam))).sort((a, b) => a - b);
  const roles = new Map<number, CameraRole>();
  for (const cam of camIds) roles.set(cam, cam < 0 ? "unknown" : effectiveRole(cam, input.cameras, input.views));

  // Zeitstempel je Kamera, sortiert.
  const byCam = new Map<number, number[]>();
  for (const m of input.meta) {
    if (!Number.isFinite(m.ts)) continue;
    const list = byCam.get(m.cam) ?? [];
    list.push(m.ts);
    byCam.set(m.cam, list);
  }
  for (const list of byCam.values()) list.sort((a, b) => a - b);

  const windows: CoverageWindow[] = [];
  const minutesByCam = new Map<number, Set<number>>();

  for (const segment of segments) {
    for (const w of windowsForSegment(segment)) {
      const bucketCount = Math.max(1, Math.ceil((w.endMs - w.startMs) / BUCKET_MS));
      const union = new Set<number>();
      const overviewUnion = new Set<number>();
      const shares: CoverageCameraShare[] = [];

      for (const [cam, stamps] of byCam) {
        const buckets = new Set<number>();
        let frames = 0;
        for (const ts of stamps) {
          if (ts < w.startMs || ts >= w.endMs) continue;
          frames++;
          const bucket = Math.floor((ts - w.startMs) / BUCKET_MS);
          buckets.add(bucket);
          const minuteKey = Math.floor(ts / 60_000);
          const set = minutesByCam.get(cam) ?? new Set<number>();
          set.add(minuteKey);
          minutesByCam.set(cam, set);
        }
        if (frames === 0) continue;
        for (const b of buckets) union.add(b);
        const role = roles.get(cam) ?? "unknown";
        if (role === "overview") for (const b of buckets) overviewUnion.add(b);
        shares.push({ cam, role, frames, covered_pct: Math.round((buckets.size / bucketCount) * 100) });
      }

      const ai: ViewCounts = { overview: 0, partial: 0, unusable: 0 };
      for (const v of input.views ?? []) {
        if (v.ts >= w.startMs && v.ts < w.endMs) ai[v.view]++;
      }
      const overviewAi = (input.views ?? []).filter((v) =>
        v.ts >= w.startMs && v.ts < w.endMs && (roles.get(v.cam) ?? "unknown") === "overview");
      const overviewAiGood = overviewAi.filter((v) => v.view === "overview").length;

      const overviewShare = overviewUnion.size / bucketCount;
      const unionShare = union.size / bucketCount;
      let status: WindowStatus;
      let note: string;
      const windowMin = Math.round((w.endMs - w.startMs) / 60_000);
      const coveredMin = Math.min(windowMin, Math.round((union.size * BUCKET_MS) / 60_000));

      if (overviewShare >= COVER_THRESHOLD && !(overviewAi.length >= 2 && overviewAiGood * 2 < overviewAi.length)) {
        status = "overview";
        note = "Ganzes Feld im Bild.";
      } else if (overviewShare >= COVER_THRESHOLD) {
        status = "partial";
        note = "Die Hauptkamera zeigte meist nur einen Ausschnitt. Taktikwerte vorläufig.";
      } else if (unionShare >= COVER_THRESHOLD) {
        status = "partial";
        const sources = Array.from(new Set(shares
          .filter((s) => s.role !== "overview" && s.covered_pct >= 25)
          .map((s) => roleLabel(s.role))));
        const who = sources.length === 1 ? `einer ${sources[0]}` : "von Helfer-Kameras";
        note = `Nur Ausschnitt ${who}. Taktikwerte vorläufig.`;
      } else if (unionShare >= PATCHY_THRESHOLD) {
        status = "patchy";
        note = `Lückenhaft: Bilder für etwa ${coveredMin} von ${windowMin} Minuten.`;
      } else {
        status = "none";
        note = "Keine verwertbaren Bilder.";
      }

      windows.push({
        half: segment.half,
        from_min: Math.round(w.fromMin),
        to_min: w.toMin,
        nominal_end: w.nominalEnd,
        status,
        cameras: shares.sort((a, b) => a.cam - b.cam),
        ai,
        note,
      });
    }
  }

  const durationOf = (w: CoverageWindow) => Math.max(0, w.to_min - w.from_min);
  const sumBy = (status: WindowStatus) => windows.filter((w) => w.status === status).reduce((sum, w) => sum + durationOf(w), 0);
  const total = windows.reduce((sum, w) => sum + durationOf(w), 0);
  const overviewMin = sumBy("overview");
  const share = total > 0 ? overviewMin / total : 0;
  const tactics: CoverageResult["summary"]["tactics"] = share >= 0.8 ? "belastbar" : share >= 0.5 ? "vorläufig" : "unsicher";
  const partialMin = sumBy("partial");
  const patchyMin = sumBy("patchy");
  const noneMin = sumBy("none");

  // Nur die 1. Halbzeit aufgenommen (eine Hälfte bis ~55 Min): die 2. Halbzeit als Lücke anhängen.
  // Die Taktik-Einstufung gilt dann für die aufgezeichneten Minuten.
  const h2Missing = !!input.secondHalfMissing && windows.length > 0 && windows.every((w) => w.half === 1);
  if (h2Missing) {
    windows.push({
      half: 2,
      from_min: 45,
      to_min: 90,
      nominal_end: null,
      status: "none",
      cameras: [],
      ai: { overview: 0, partial: 0, unusable: 0 },
      note: "Nicht aufgezeichnet.",
    });
  }
  const text = total === 0
    ? "Keine Aufnahmezeit erkannt."
    : h2Missing
      ? `2. Halbzeit nicht aufgezeichnet. In der 1. Halbzeit ganzes Feld in ${overviewMin} von ${total} Minuten, Taktikwerte ${tactics}.`
      : `Ganzes Feld in ${overviewMin} von ${total} Minuten. Taktikwerte ${tactics}.`;

  const cameras: CoverageCamera[] = camIds.filter((cam) => cam >= 0).map((cam) => ({
    cam,
    role: roles.get(cam) ?? "unknown",
    label: input.cameras.get(cam)?.label ?? null,
    frames: byCam.get(cam)?.length ?? 0,
    minutes: minutesByCam.get(cam)?.size ?? 0,
  }));

  return {
    version: 1,
    windows,
    cameras,
    summary: {
      total_min: total,
      overview_min: overviewMin,
      partial_min: partialMin,
      patchy_min: patchyMin,
      none_min: noneMin,
      tactics,
      ...(h2Missing ? { h2_recorded: false } : {}),
      ...(input.positionsBasis ? { positions_basis: input.positionsBasis } : {}),
      text,
    },
  };
}

/** KI-Einordnung der ausgewählten Bilder mit Kamera und Zeit verknüpfen. */
export function viewsFromFrames(framePositions: any[] | undefined, selectedMeta: FrameMeta[]): Array<{ cam: number; ts: number; view: FrameView }> {
  if (!Array.isArray(framePositions)) return [];
  const out: Array<{ cam: number; ts: number; view: FrameView }> = [];
  for (const fr of framePositions) {
    const meta = selectedMeta[typeof fr?.frame_index === "number" ? fr.frame_index : -1];
    if (!meta || (fr.view !== "overview" && fr.view !== "partial" && fr.view !== "unusable")) continue;
    out.push({ cam: meta.cam, ts: meta.ts, view: fr.view });
  }
  return out;
}
