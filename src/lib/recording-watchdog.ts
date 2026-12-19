/**
 * Aufnahme-Wächter (reine Logik, ohne DOM): erkennt eingefrorene, schwarze oder
 * verdeckte Bilder und misst Lücken. Die Kamera selbst startet der Hook
 * `use-recording-watchdog` neu; hier wird nur entschieden.
 */

export interface ProbeSample {
  at: number;
  /** Liefert das Video überhaupt Bilder (videoWidth > 0)? */
  videoReady: boolean;
  /** Mittlere Helligkeit 0–255 des kleinen Prüfbilds. */
  brightness: number | null;
  /** Streuung der Helligkeit (niedrig = einfarbig, z. B. Tasche, Himmel, Boden). */
  variance: number | null;
  /** Mittlere Pixeländerung zum vorherigen Prüfbild (null beim ersten Bild). */
  meanDiff: number | null;
  /** video.currentTime; steht die Zahl still, ist der Videostrom eingefroren. */
  currentTime: number | null;
}

export interface HealthState {
  lastSampleAt: number | null;
  lastFrameAt: number | null;
  noVideoSince: number | null;
  frozenSince: number | null;
  coveredSince: number | null;
  lastCurrentTime: number | null;
  brightness: number | null;
  variance: number | null;
}

export type CaptureCondition = "starting" | "ok" | "no_video" | "frozen" | "covered";

export const HEALTH_LIMITS = {
  /** Unter dieser Helligkeit gilt das Bild als dunkel (Tasche, Hand vor der Linse). */
  darkBrightness: 20,
  /** Unter dieser Streuung gilt das Bild als einfarbig (Himmel, Boden, Hosentasche). */
  uniformVariance: 60,
  /** Kleiner als das: zwei Prüfbilder sind praktisch identisch (echtes Kamerarauschen ist größer). */
  frozenDiff: 0.05,
  /** So lange muss die Linse verdeckt sein, bevor die Aufnahme als pausiert gilt. */
  coveredAfterMs: 8_000,
  /** Eingefroren: erst leiser Neustart … */
  frozenRestartMs: 20_000,
  /** … dann lauter Hinweis (zugesagt: nach spätestens 60 Sekunden). */
  frozenWarnMs: 60_000,
  /** Kein Bild vom Video: Neustart. */
  noVideoRestartMs: 5_000,
} as const;

export function initialHealth(): HealthState {
  return {
    lastSampleAt: null,
    lastFrameAt: null,
    noVideoSince: null,
    frozenSince: null,
    coveredSince: null,
    lastCurrentTime: null,
    brightness: null,
    variance: null,
  };
}

export function reduceHealth(state: HealthState, sample: ProbeSample): HealthState {
  const next: HealthState = { ...state, lastSampleAt: sample.at };
  if (!sample.videoReady) {
    next.noVideoSince = state.noVideoSince ?? sample.at;
    // Ohne Bild kann nichts eingefroren oder verdeckt sein.
    next.frozenSince = null;
    next.coveredSince = null;
    next.lastCurrentTime = null;
    return next;
  }
  next.noVideoSince = null;
  next.brightness = sample.brightness;
  next.variance = sample.variance;

  const covered = (sample.brightness !== null && sample.brightness < HEALTH_LIMITS.darkBrightness)
    || (sample.variance !== null && sample.variance < HEALTH_LIMITS.uniformVariance);
  next.coveredSince = covered ? (state.coveredSince ?? sample.at) : null;

  const timeStalled = sample.currentTime !== null && state.lastCurrentTime !== null
    && sample.currentTime === state.lastCurrentTime;
  const identical = sample.meanDiff !== null && sample.meanDiff < HEALTH_LIMITS.frozenDiff;
  // Eine verdeckte Linse liefert ebenfalls „gleiche“ schwarze Bilder: das ist Tasche, nicht Absturz.
  const frozen = (timeStalled || identical) && !covered;
  next.frozenSince = frozen ? (state.frozenSince ?? sample.at) : null;
  next.lastCurrentTime = sample.currentTime;
  return next;
}

export function markFrameStored(state: HealthState, at: number): HealthState {
  return { ...state, lastFrameAt: at };
}

export interface Classification {
  condition: CaptureCondition;
  /** Seit wann der Zustand besteht (ms), für „ok“ null. */
  since: number | null;
}

export function classifyHealth(state: HealthState, now: number): Classification {
  if (state.lastSampleAt === null) return { condition: "starting", since: null };
  if (state.noVideoSince !== null && now - state.noVideoSince >= HEALTH_LIMITS.noVideoRestartMs) {
    return { condition: "no_video", since: state.noVideoSince };
  }
  if (state.coveredSince !== null && now - state.coveredSince >= HEALTH_LIMITS.coveredAfterMs) {
    return { condition: "covered", since: state.coveredSince };
  }
  if (state.frozenSince !== null && now - state.frozenSince >= HEALTH_LIMITS.frozenRestartMs) {
    return { condition: "frozen", since: state.frozenSince };
  }
  return { condition: "ok", since: null };
}

// ── Lücken ──────────────────────────────────────────────────────────────

export type GapReason = "hidden" | "camera_lost" | "frozen" | "covered" | "no_video";

export interface Gap {
  reason: GapReason;
  startedAt: number;
  endedAt: number;
  seconds: number;
}

export interface GapSummary {
  count: number;
  total_sec: number;
  last?: { reason: GapReason; started_at: number; seconds: number };
}

/** Lücken unter dieser Länge zählen nicht (kurzes Ruckeln, Kamerawechsel). */
export const MIN_GAP_SEC = 5;

export class GapTracker {
  private open: { reason: GapReason; startedAt: number } | null = null;
  private closed: Gap[] = [];

  get current(): { reason: GapReason; startedAt: number } | null {
    return this.open;
  }

  /** Beginnt eine Lücke; eine bereits offene behält ihren Anfang (und ihren ersten Grund). */
  begin(reason: GapReason, at: number): void {
    if (!this.open) this.open = { reason, startedAt: at };
  }

  /** Schließt die offene Lücke. Gibt sie zurück, wenn sie lang genug war. */
  end(at: number): Gap | null {
    if (!this.open) return null;
    const seconds = Math.max(0, Math.round((at - this.open.startedAt) / 1000));
    const gap: Gap = { reason: this.open.reason, startedAt: this.open.startedAt, endedAt: at, seconds };
    this.open = null;
    if (seconds < MIN_GAP_SEC) return null;
    this.closed.push(gap);
    if (this.closed.length > 50) this.closed.shift();
    return gap;
  }

  list(): Gap[] {
    return [...this.closed];
  }

  summary(now?: number): GapSummary {
    const totals = this.closed.reduce((sum, gap) => sum + gap.seconds, 0);
    const openSec = this.open && now !== undefined ? Math.max(0, Math.round((now - this.open.startedAt) / 1000)) : 0;
    const countOpen = openSec >= MIN_GAP_SEC ? 1 : 0;
    const last = this.closed[this.closed.length - 1];
    return {
      count: this.closed.length + countOpen,
      total_sec: totals + (countOpen ? openSec : 0),
      ...(last ? { last: { reason: last.reason, started_at: last.startedAt, seconds: last.seconds } } : {}),
    };
  }

  reset(): void {
    this.open = null;
    this.closed = [];
  }
}

/** „2:14 Min.“ bzw. „45 Sek.“ */
export function formatGap(seconds: number): string {
  if (seconds < 60) return `${seconds} Sek.`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")} Min.`;
}

export const GAP_REASON_TEXT: Record<GapReason, string> = {
  hidden: "Handy gesperrt oder andere App geöffnet",
  camera_lost: "Kamera wurde vom Handy beendet",
  frozen: "Bild war eingefroren",
  covered: "Kamera war verdeckt",
  no_video: "Kamera lieferte kein Bild",
};

/**
 * Helligkeit und Streuung eines kleinen RGBA-Prüfbilds (z. B. 64×36).
 * Liegt hier, damit die Formel testbar ist und Aufnahme wie Prüfung dieselbe nutzen.
 */
export function lumaStats(data: Uint8ClampedArray | number[]): { brightness: number; variance: number } {
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let i = 0; i + 2 < data.length; i += 4) {
    const luma = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    sum += luma;
    sumSq += luma * luma;
    count++;
  }
  if (count === 0) return { brightness: 0, variance: 0 };
  const brightness = sum / count;
  return { brightness, variance: Math.max(0, sumSq / count - brightness * brightness) };
}
