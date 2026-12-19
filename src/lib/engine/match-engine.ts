/**
 * Auswertungs-Engine: Kennzahlen aus den tatsächlich erfassten Spielereignissen.
 *
 * Grundsätze
 * - Jede Zahl trägt ihren Beleg (wie viele Ereignisse, von Hand oder KI) und eine Belastbarkeit.
 * - Nichts wird erfunden: Fehlen Ereignisse, gibt es keinen Wert (null), keinen Platzhalter.
 * - xG ist eine Schätzung aus einem einfachen, offen dokumentierten Modell (Zone und Art des Abschlusses).
 *
 * Seiten: "home" ist immer der eigene Verein (matches.home_club_id), "away" der Gegner.
 */

export type Side = "us" | "them";

export interface EngineEvent {
  minute: number;
  team: string;
  event_type: string;
  event_zone?: string | null;
  auto_detected?: boolean | null;
  verified?: boolean | null;
  player_name?: string | null;
}

export interface Evidence {
  /** Zahl der Ereignisse, auf denen der Wert beruht */
  n: number;
  /** davon von Trainer oder Helfer erfasst */
  manual: number;
  /** davon von der KI erkannt und nicht bestätigt */
  aiUnverified: number;
}

export type Reliability = "solide" | "vorläufig" | "unsicher";

export const RELIABILITY_LABEL: Record<Reliability, string> = {
  solide: "belastbar",
  vorläufig: "vorläufig",
  unsicher: "unsicher",
};

// ---------------------------------------------------------------------------
// Grundlagen

/** Wer hat das Ereignis ausgeführt? Eigentore zählen beim Gegner der ausführenden Mannschaft. */
export function sideOf(e: EngineEvent): Side | null {
  if (e.event_type === "conceded_goal") return "them";
  if (e.team === "home") return "us";
  if (e.team === "away") return "them";
  return null;
}

export function other(side: Side): Side {
  return side === "us" ? "them" : "us";
}

/** Für welche Seite zählt ein Tor? (Eigentor: für den Gegner der ausführenden Mannschaft) */
export function goalFor(e: EngineEvent): Side | null {
  if (e.event_type === "conceded_goal") return "them";
  const side = sideOf(e);
  if (!side) return null;
  if (e.event_type === "goal") return side;
  if (e.event_type === "own_goal") return other(side);
  return null;
}

export function evidenceOf(events: EngineEvent[]): Evidence {
  return {
    n: events.length,
    manual: events.filter((e) => !e.auto_detected).length,
    aiUnverified: events.filter((e) => e.auto_detected && !e.verified).length,
  };
}

/**
 * Belastbarkeit: unter 3 Ereignissen unsicher; überwiegend unbestätigte KI-Erkennung oder
 * weniger als 8 Ereignisse vorläufig; sonst belastbar.
 */
export function reliabilityOf(ev: Evidence): Reliability {
  if (ev.n < 3) return "unsicher";
  if (ev.aiUnverified / ev.n > 0.5 || ev.n < 8) return "vorläufig";
  return "solide";
}

export function describeEvidence(ev: Evidence): string {
  if (ev.n === 0) return "keine erfassten Ereignisse";
  const parts: string[] = [];
  if (ev.manual > 0) parts.push(`${ev.manual} von Hand`);
  const ai = ev.n - ev.manual;
  if (ai > 0) parts.push(`${ai} von der KI${ev.aiUnverified > 0 && ev.aiUnverified < ai ? `, ${ev.aiUnverified} unbestätigt` : ev.aiUnverified > 0 ? ", unbestätigt" : ""}`);
  return `aus ${ev.n} ${ev.n === 1 ? "Ereignis" : "Ereignissen"} (${parts.join(", ")})`;
}

// ---------------------------------------------------------------------------
// Abschlüsse und xG

/**
 * Einfaches xG-Modell (Wahrscheinlichkeit, dass ein Abschluss ein Tor wird) nach Zone und Art.
 * Richtwerte aus öffentlich bekannten Modellen für den Herrenfußball; für Jugend und
 * Amateurbereich eine grobe Orientierung, deshalb überall als Schätzung gekennzeichnet.
 */
export const XG_MODEL = {
  penalty: 0.76,
  bigChance: 0.38,
  boxFoot: 0.18,
  boxHeader: 0.1,
  centralOutside: 0.06,
  wide: 0.035,
  farOut: 0.03,
  unknownZone: 0.09,
} as const;

export type ShotZone = "box" | "center" | "wide" | "far" | "unknown";

export function shotZone(zone: string | null | undefined): ShotZone {
  const z = String(zone ?? "").toLowerCase();
  if (!z) return "unknown";
  if (/(box|strafraum|penalty_area|sechzehner|fünfer)/.test(z)) return "box";
  if (/(left|right|links|rechts|wing|flügel|fluegel)/.test(z)) return "wide";
  if (/(midfield|mittelfeld|defensive|defensiv|own_half|eigene)/.test(z)) return "far";
  if (/(center|centre|zentrum|zentral|middle)/.test(z)) return "center";
  return "unknown";
}

export interface Shot {
  side: Side;
  minute: number;
  zone: ShotZone;
  header: boolean;
  penalty: boolean;
  bigChance: boolean;
  onTarget: boolean;
  goal: boolean;
  /** aus einer Parade abgeleitet, ohne eigenes Schuss-Ereignis */
  inferred: boolean;
  xg: number;
  events: EngineEvent[];
}

export function xgForShot(s: Pick<Shot, "zone" | "header" | "penalty" | "bigChance">): number {
  if (s.penalty) return XG_MODEL.penalty;
  let base: number;
  switch (s.zone) {
    case "box":
      base = s.header ? XG_MODEL.boxHeader : XG_MODEL.boxFoot;
      break;
    case "center":
      base = XG_MODEL.centralOutside;
      break;
    case "wide":
      base = XG_MODEL.wide;
      break;
    case "far":
      base = XG_MODEL.farOut;
      break;
    default:
      base = XG_MODEL.unknownZone;
  }
  return s.bigChance ? Math.max(base, XG_MODEL.bigChance) : base;
}

const PLAIN_SHOT = new Set(["shot", "shot_on_target", "blocked_shot"]);

/**
 * Fasst die Ereignisse zu Abschlüssen zusammen. Ein Tor und ein Schuss in derselben Minute
 * derselben Seite sind ein Abschluss (häufig doppelt erfasst); mehrere einfache Schüsse
 * in einer Minute bleiben getrennt.
 */
export function extractShots(events: EngineEvent[]): Shot[] {
  const groups = new Map<string, EngineEvent[]>();
  for (const e of events) {
    if (!Number.isFinite(e.minute)) continue;
    let side: Side | null;
    if (e.event_type === "goal" || e.event_type === "conceded_goal") side = goalFor(e);
    else if (e.event_type === "save") side = sideOf(e) ? other(sideOf(e)!) : null; // Parade: Schuss der anderen Seite
    else if (e.event_type === "own_goal") continue; // kein Abschluss
    else side = sideOf(e);
    if (!side) continue;
    const key = `${side}|${Math.round(e.minute)}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }

  const shots: Shot[] = [];
  for (const [key, group] of groups) {
    const [side, minuteStr] = key.split("|") as [Side, string];
    const minute = Number(minuteStr);
    const plain = group.filter((e) => PLAIN_SHOT.has(e.event_type));
    // "conceded_goal" und ein gegnerisches "goal" in derselben Minute sind dasselbe Tor (doppelt erfasst).
    const realGoals = group.filter((e) => e.event_type === "goal");
    const concededMarks = group.filter((e) => e.event_type === "conceded_goal");
    const goalCount = Math.max(realGoals.length, concededMarks.length);
    const goals = [...realGoals, ...concededMarks].slice(0, goalCount);
    const duplicateMarks = [...realGoals, ...concededMarks].slice(goalCount);
    const penalties = group.filter((e) => e.event_type === "penalty");
    const bigChances = group.filter((e) => e.event_type === "big_chance");
    const headers = group.filter((e) => e.event_type === "header");
    const saves = group.filter((e) => e.event_type === "save");

    const make = (main: EngineEvent | null, extra: Partial<Shot> = {}): Shot => {
      const s: Shot = {
        side,
        minute,
        zone: shotZone(main?.event_zone ?? group.find((g) => g.event_zone)?.event_zone),
        header: false,
        penalty: false,
        bigChance: false,
        onTarget: main?.event_type === "shot_on_target" || main?.event_type === "goal" || main?.event_type === "conceded_goal",
        goal: main?.event_type === "goal" || main?.event_type === "conceded_goal",
        inferred: false,
        xg: 0,
        events: main ? [main] : [],
        ...extra,
      };
      return s;
    };

    const unusedPlain = [...plain];
    const built: Shot[] = [];
    // Tore: mit einem Schuss derselben Minute zusammenführen
    for (const g of goals) {
      const partner = unusedPlain.shift();
      const shot = make(g);
      if (partner) shot.events.push(partner);
      built.push(shot);
    }
    // doppelt erfasste Tore als Beleg an das jeweilige Tor hängen
    duplicateMarks.forEach((d, i) => built[i % Math.max(1, built.length)]?.events.push(d));
    // übrige einfache Schüsse
    for (const p of unusedPlain) built.push(make(p));

    // Elfmeter: an ein Tor hängen, sonst eigener (vergebener) Abschluss
    for (const pen of penalties) {
      const target = built.find((s) => s.goal && !s.penalty) ?? built.find((s) => !s.penalty);
      if (target) {
        target.penalty = true;
        target.events.push(pen);
      } else built.push(make(pen, { penalty: true, onTarget: false }));
    }
    // Großchance: erhöht einen Abschluss derselben Minute, sonst eigener Abschluss
    for (const bc of bigChances) {
      const target = built.find((s) => !s.bigChance);
      if (target) {
        target.bigChance = true;
        target.events.push(bc);
      } else built.push(make(bc, { bigChance: true }));
    }
    // Kopfball: nur als Merkmal eines Abschlusses derselben Minute (allein kann er auch Abwehr sein)
    for (const h of headers) {
      const target = built.find((s) => s.goal && !s.header) ?? built.find((s) => !s.header);
      if (target) {
        target.header = true;
        target.events.push(h);
      }
    }
    // Parade: Abschluss war aufs Tor; ohne Schuss-Ereignis wird er abgeleitet
    for (const sv of saves) {
      const target = built.find((s) => !s.goal && !s.onTarget);
      if (target) {
        target.onTarget = true;
        target.events.push(sv);
      } else if (!built.some((s) => s.onTarget && !s.goal)) {
        built.push(make(null, { onTarget: true, inferred: true, events: [sv] }));
      }
    }
    for (const s of built) s.xg = xgForShot(s);
    shots.push(...built);
  }
  return shots.sort((a, b) => a.minute - b.minute);
}

export interface ShotSummary {
  shots: number;
  onTarget: number;
  goals: number;
  /** Summe der Torwahrscheinlichkeiten (Schätzung) */
  xg: number;
  /** Tore je Abschluss, null ohne Abschlüsse */
  conversion: number | null;
  byZone: Record<ShotZone, number>;
  evidence: Evidence;
}

export function summarizeShots(shots: Shot[], side: Side): ShotSummary {
  const own = shots.filter((s) => s.side === side);
  const byZone: Record<ShotZone, number> = { box: 0, center: 0, wide: 0, far: 0, unknown: 0 };
  for (const s of own) byZone[s.zone] += 1;
  const goals = own.filter((s) => s.goal).length;
  return {
    shots: own.length,
    onTarget: own.filter((s) => s.onTarget).length,
    goals,
    xg: round(own.reduce((sum, s) => sum + s.xg, 0), 2),
    conversion: own.length > 0 ? goals / own.length : null,
    byZone,
    evidence: evidenceOf(own.flatMap((s) => s.events)),
  };
}

// ---------------------------------------------------------------------------
// Standards, Zweikämpfe, Ballgewinne

const SET_PIECE = new Set(["corner", "free_kick", "set_piece", "penalty"]);

export interface SetPieceSummary {
  count: number;
  /** Standards, nach denen dieselbe Seite innerhalb von 2 Minuten abschloss */
  leadingToShot: number;
  goals: number;
  evidence: Evidence;
}

export function summarizeSetPieces(events: EngineEvent[], shots: Shot[], side: Side): SetPieceSummary {
  const pieces = events.filter((e) => SET_PIECE.has(e.event_type) && sideOf(e) === side);
  const ownShots = shots.filter((s) => s.side === side);
  let leadingToShot = 0;
  let goals = 0;
  const usedShots = new Set<Shot>();
  for (const p of pieces) {
    const follow = ownShots.find((s) => !usedShots.has(s) && s.minute >= p.minute && s.minute <= p.minute + 2);
    if (follow) {
      usedShots.add(follow);
      leadingToShot += 1;
      if (follow.goal) goals += 1;
    }
  }
  return { count: pieces.length, leadingToShot, goals, evidence: evidenceOf(pieces) };
}

export interface DuelSummary {
  won: number;
  lost: number;
  /** Anteil gewonnener Zweikämpfe, null ohne Zweikämpfe */
  rate: number | null;
  evidence: Evidence;
}

/** Zweikämpfe aus eigener Sicht: gewonnene eigene + verlorene des Gegners zählen als gewonnen. */
export function summarizeDuels(events: EngineEvent[]): DuelSummary {
  const duelEvents = events.filter((e) => e.event_type === "won_duel" || e.event_type === "lost_duel");
  let won = 0;
  let lost = 0;
  for (const e of duelEvents) {
    const side = sideOf(e);
    if (!side) continue;
    const usWon = (e.event_type === "won_duel") === (side === "us");
    if (usWon) won += 1;
    else lost += 1;
  }
  return { won, lost, rate: won + lost > 0 ? won / (won + lost) : null, evidence: evidenceOf(duelEvents) };
}

const BALL_WIN = new Set(["ball_recovery", "interception", "tackle"]);

export const ZONE_LABEL: Record<string, string> = {
  left: "links",
  right: "rechts",
  center: "Zentrum",
  box: "Strafraum",
  midfield: "Mittelfeld",
  defensive: "Defensivzone",
  unknown: "ohne Angabe",
};

export interface BallWinSummary {
  total: number;
  /** Zonen so, wie sie erfasst wurden (die Erfassung kennt keine eindeutigen Drittel) */
  byZone: { zone: string; label: string; count: number }[];
  evidence: Evidence;
}

export function summarizeBallWins(events: EngineEvent[], side: Side): BallWinSummary {
  const wins = events.filter((e) => BALL_WIN.has(e.event_type) && sideOf(e) === side);
  const counts = new Map<string, number>();
  for (const w of wins) {
    const z = String(w.event_zone ?? "").toLowerCase() || "unknown";
    counts.set(z, (counts.get(z) ?? 0) + 1);
  }
  const byZone = [...counts.entries()]
    .map(([zone, count]) => ({ zone, label: ZONE_LABEL[zone] ?? zone, count }))
    .sort((a, b) => b.count - a.count);
  return { total: wins.length, byZone, evidence: evidenceOf(wins) };
}

// ---------------------------------------------------------------------------
// 15-Minuten-Phasen

export interface PhaseSummary {
  label: string;
  from: number;
  to: number;
  goals: Record<Side, number>;
  shots: Record<Side, number>;
  xg: Record<Side, number>;
  /** > 0: Phase gehörte uns, < 0: dem Gegner */
  balance: number;
}

export const PHASES: { label: string; from: number; to: number }[] = [
  { label: "1.–15.", from: 0, to: 15 },
  { label: "16.–30.", from: 16, to: 30 },
  { label: "31.–45.", from: 31, to: 45 },
  { label: "46.–60.", from: 46, to: 60 },
  { label: "61.–75.", from: 61, to: 75 },
  { label: "76.–90.", from: 76, to: Number.POSITIVE_INFINITY },
];

export function phaseIndex(minute: number): number {
  const i = PHASES.findIndex((p) => minute >= p.from && minute <= p.to);
  return i === -1 ? (minute < 0 ? 0 : PHASES.length - 1) : i;
}

export function summarizePhases(shots: Shot[]): PhaseSummary[] {
  return PHASES.map((p, i) => {
    const inPhase = shots.filter((s) => phaseIndex(s.minute) === i);
    const of = (side: Side) => inPhase.filter((s) => s.side === side);
    const goals = { us: of("us").filter((s) => s.goal).length, them: of("them").filter((s) => s.goal).length };
    const shotsCount = { us: of("us").length, them: of("them").length };
    const xg = { us: round(sum(of("us").map((s) => s.xg)), 2), them: round(sum(of("them").map((s) => s.xg)), 2) };
    const balance = (goals.us - goals.them) * 3 + (xg.us - xg.them) * 2 + (shotsCount.us - shotsCount.them) * 0.3;
    return { label: p.label, from: p.from, to: p.to, goals, shots: shotsCount, xg, balance: round(balance, 2) };
  });
}

// ---------------------------------------------------------------------------
// Momentum aus Ereignissen

const MOMENTUM_WEIGHT: Record<string, number> = {
  goal: 1,
  conceded_goal: 1,
  penalty: 0.6,
  big_chance: 0.6,
  shot_on_target: 0.45,
  shot: 0.3,
  blocked_shot: 0.25,
  corner: 0.2,
  free_kick: 0.1,
  counter_attack: 0.25,
  cross: 0.08,
  dribble: 0.08,
  won_duel: 0.08,
  ball_recovery: 0.08,
  interception: 0.08,
  tackle: 0.06,
  lost_duel: -0.08,
  bad_pass: -0.06,
};

/**
 * Druckverlauf aus Ereignissen: gewichtete Aktionen beider Seiten, über ±7 Minuten geglättet,
 * auf −100 (Gegner) bis +100 (wir) skaliert. Unter 8 gewerteten Ereignissen: keine Kurve.
 */
export function momentumFromEvents(events: EngineEvent[], endMinute = 90): { minute: number; score: number }[] {
  const raw = new Map<number, number>();
  let counted = 0;
  for (const e of events) {
    const w = MOMENTUM_WEIGHT[e.event_type];
    if (w === undefined || !Number.isFinite(e.minute)) continue;
    const side = e.event_type === "goal" || e.event_type === "conceded_goal" ? goalFor(e) : sideOf(e);
    if (!side) continue;
    counted += 1;
    const m = Math.max(0, Math.round(e.minute));
    raw.set(m, (raw.get(m) ?? 0) + (side === "us" ? w : -w));
  }
  if (counted < 8) return [];
  const end = Math.max(endMinute, ...raw.keys());
  const radius = 7;
  const points: { minute: number; score: number }[] = [];
  for (let m = 0; m <= end; m += 3) {
    let v = 0;
    for (const [minute, value] of raw) {
      const d = Math.abs(minute - m);
      if (d <= radius) v += value * (1 - d / (radius + 1));
    }
    points.push({ minute: m, score: v });
  }
  const maxAbs = Math.max(...points.map((p) => Math.abs(p.score)), 0.0001);
  return points.map((p) => ({ minute: p.minute, score: Math.round((p.score / maxAbs) * 100) }));
}

// ---------------------------------------------------------------------------
// Gesamtauswertung eines Spiels

export interface MatchNumbers {
  shots: Record<Side, ShotSummary>;
  setPieces: Record<Side, SetPieceSummary>;
  corners: Record<Side, number>;
  duels: DuelSummary;
  ballWins: BallWinSummary;
  phases: PhaseSummary[];
  strongestPhase: PhaseSummary | null;
  weakestPhase: PhaseSummary | null;
  momentum: { minute: number; score: number }[];
  /** Tore laut Ergebnis, falls bekannt (die Ereignisse können unvollständig sein) */
  score: Record<Side, number> | null;
  /** Tore laut Ereignissen */
  eventGoals: Record<Side, number>;
  /** Stimmen Ereignis-Tore und Ergebnis überein? null ohne Ergebnis */
  goalsMatchScore: boolean | null;
  evidence: Evidence;
  reliability: Reliability;
}

export function analyzeMatch(events: EngineEvent[], score?: { us: number | null | undefined; them: number | null | undefined }): MatchNumbers {
  const shots = extractShots(events);
  const shotsUs = summarizeShots(shots, "us");
  const shotsThem = summarizeShots(shots, "them");
  const phases = summarizePhases(shots);
  const decisive = phases.filter((p) => p.shots.us + p.shots.them > 0);
  const strongest = decisive.length >= 2 ? decisive.reduce((a, b) => (b.balance > a.balance ? b : a)) : null;
  const weakest = decisive.length >= 2 ? decisive.reduce((a, b) => (b.balance < a.balance ? b : a)) : null;

  const eventGoals = {
    us: events.filter((e) => goalFor(e) === "us").length,
    them: dedupeTheirGoals(events),
  };
  const knownScore =
    typeof score?.us === "number" && typeof score?.them === "number" ? { us: score.us, them: score.them } : null;
  const evidence = evidenceOf(events);

  return {
    shots: { us: shotsUs, them: shotsThem },
    setPieces: { us: summarizeSetPieces(events, shots, "us"), them: summarizeSetPieces(events, shots, "them") },
    corners: {
      us: events.filter((e) => e.event_type === "corner" && sideOf(e) === "us").length,
      them: events.filter((e) => e.event_type === "corner" && sideOf(e) === "them").length,
    },
    duels: summarizeDuels(events),
    ballWins: summarizeBallWins(events, "us"),
    phases,
    strongestPhase: strongest && strongest.balance > 0 ? strongest : null,
    weakestPhase: weakest && weakest.balance < 0 ? weakest : null,
    momentum: momentumFromEvents(events),
    score: knownScore,
    eventGoals,
    goalsMatchScore: knownScore ? knownScore.us === eventGoals.us && knownScore.them === eventGoals.them : null,
    evidence,
    reliability: reliabilityOf(evidence),
  };
}

/** Gegentore: "conceded_goal" und ein gegnerisches "goal" in derselben Minute sind dasselbe Tor. */
function dedupeTheirGoals(events: EngineEvent[]): number {
  const minutes = new Map<number, { conceded: number; goal: number }>();
  for (const e of events) {
    if (goalFor(e) !== "them") continue;
    const m = Math.round(e.minute);
    const entry = minutes.get(m) ?? { conceded: 0, goal: 0 };
    if (e.event_type === "conceded_goal") entry.conceded += 1;
    else entry.goal += 1;
    minutes.set(m, entry);
  }
  let total = 0;
  for (const { conceded, goal } of minutes.values()) total += Math.max(conceded, goal);
  return total;
}

// ---------------------------------------------------------------------------
// Vergleich mit dem eigenen Schnitt

export interface HistoryMatch {
  id: string;
  date: string;
  opponent: string | null;
  numbers: MatchNumbers;
}

export interface Comparison {
  key: string;
  label: string;
  value: number;
  average: number;
  /** besser/schlechter aus eigener Sicht (bei Gegentoren ist weniger besser) */
  verdict: "besser" | "schlechter" | "wie immer";
  format: "count" | "decimal" | "percent";
  basedOn: number;
}

type MetricDef = {
  key: string;
  label: string;
  format: Comparison["format"];
  higherIsBetter: boolean;
  get: (n: MatchNumbers) => number | null;
  /** nur Spiele mit erfassten Abschlüssen bzw. Zweikämpfen vergleichen */
};

const METRICS: MetricDef[] = [
  { key: "goals", label: "Tore", format: "count", higherIsBetter: true, get: (n) => n.score?.us ?? null },
  { key: "conceded", label: "Gegentore", format: "count", higherIsBetter: false, get: (n) => n.score?.them ?? null },
  { key: "shots", label: "Abschlüsse", format: "count", higherIsBetter: true, get: (n) => (n.shots.us.shots + n.shots.them.shots > 0 ? n.shots.us.shots : null) },
  { key: "shotsAgainst", label: "Abschlüsse des Gegners", format: "count", higherIsBetter: false, get: (n) => (n.shots.us.shots + n.shots.them.shots > 0 ? n.shots.them.shots : null) },
  { key: "xg", label: "Chancenqualität (xG)", format: "decimal", higherIsBetter: true, get: (n) => (n.shots.us.shots > 0 ? n.shots.us.xg : null) },
  { key: "duels", label: "Zweikampfquote", format: "percent", higherIsBetter: true, get: (n) => (n.duels.won + n.duels.lost >= 5 ? n.duels.rate : null) },
];

/** Aktuelles Spiel gegen den Schnitt früherer Spiele; erst ab 3 Vergleichsspielen. */
export function compareToAverage(current: MatchNumbers, previous: MatchNumbers[]): Comparison[] {
  const out: Comparison[] = [];
  for (const m of METRICS) {
    const value = m.get(current);
    if (value === null) continue;
    const values = previous.map(m.get).filter((v): v is number => v !== null);
    if (values.length < 3) continue;
    const average = sum(values) / values.length;
    const tolerance = m.format === "percent" ? 0.05 : m.format === "decimal" ? 0.2 : Math.max(0.5, average * 0.15);
    const diff = value - average;
    const verdict: Comparison["verdict"] =
      Math.abs(diff) <= tolerance ? "wie immer" : (diff > 0) === m.higherIsBetter ? "besser" : "schlechter";
    out.push({ key: m.key, label: m.label, value, average, verdict, format: m.format, basedOn: values.length });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Muster über mehrere Spiele

export interface Pattern {
  id: string;
  text: string;
  evidence: string;
  level: "red" | "yellow" | "info";
  reliability: Reliability;
}

function patternReliability(n: number, matches: number): Reliability {
  if (n >= 10 && matches >= 8) return "solide";
  if (n >= 4 && matches >= 3) return "vorläufig";
  return "unsicher";
}

/**
 * Wiederkehrende Muster aus den Ereignissen mehrerer Spiele. Nur Aussagen mit genug Beleg;
 * lieber keine Aussage als eine zufällige.
 */
export function findPatterns(history: { events: EngineEvent[]; numbers: MatchNumbers }[]): Pattern[] {
  const patterns: Pattern[] = [];
  const withEvents = history.filter((h) => h.events.length > 0);
  const matchCount = withEvents.length;
  if (matchCount < 3) return patterns;

  // 1) Wann fallen Gegentore bzw. eigene Tore?
  const goalsBy = (side: Side) => {
    const perPhase = PHASES.map(() => 0);
    let total = 0;
    for (const h of withEvents) {
      for (const s of extractShots(h.events)) {
        if (s.side === side && s.goal) {
          perPhase[phaseIndex(s.minute)] += 1;
          total += 1;
        }
      }
    }
    return { perPhase, total };
  };
  for (const side of ["them", "us"] as Side[]) {
    const { perPhase, total } = goalsBy(side);
    if (total < 4) continue;
    const max = Math.max(...perPhase);
    const idx = perPhase.indexOf(max);
    if (max / total >= 0.4 && max >= 3) {
      const label = PHASES[idx].label;
      patterns.push({
        id: `goals-phase-${side}`,
        text:
          side === "them"
            ? `Gegentore häufen sich zwischen der ${label.replace("–", " und der ").replace(/\.$/, ".")} Minute.`
            : `Eure Tore fallen gehäuft zwischen der ${label.replace("–", " und der ").replace(/\.$/, ".")} Minute.`,
        evidence: `${max} von ${total} ${side === "them" ? "Gegentoren" : "Toren"} in ${matchCount} Spielen`,
        level: side === "them" ? "red" : "info",
        reliability: patternReliability(total, matchCount),
      });
    }
  }

  // 2) Gegentore nach Standards
  let conceded = 0;
  let concededAfterSetPiece = 0;
  for (const h of withEvents) {
    const shots = extractShots(h.events);
    const pieces = h.events.filter((e) => SET_PIECE.has(e.event_type) && sideOf(e) === "them");
    for (const s of shots.filter((x) => x.side === "them" && x.goal)) {
      conceded += 1;
      if (s.penalty || pieces.some((p) => s.minute >= p.minute && s.minute <= p.minute + 2)) concededAfterSetPiece += 1;
    }
  }
  if (conceded >= 4 && concededAfterSetPiece >= 3 && concededAfterSetPiece / conceded >= 0.35) {
    patterns.push({
      id: "conceded-set-pieces",
      text: "Ein großer Teil der Gegentore entsteht nach Standards des Gegners.",
      evidence: `${concededAfterSetPiece} von ${conceded} Gegentoren nach Ecke, Freistoß oder Elfmeter`,
      level: "red",
      reliability: patternReliability(conceded, matchCount),
    });
  }

  // 3) Chancenverwertung gegenüber den Chancen
  const finishing = withEvents
    .filter((h) => h.numbers.shots.us.shots >= 3)
    .map((h) => (h.numbers.score?.us ?? h.numbers.shots.us.goals) - h.numbers.shots.us.xg);
  if (finishing.length >= 4) {
    const below = finishing.filter((d) => d < -0.5).length;
    const above = finishing.filter((d) => d > 0.5).length;
    if (below / finishing.length >= 0.6) {
      patterns.push({
        id: "finishing-below",
        text: "Ihr trefft seltener, als eure Chancen erwarten lassen. Abschlusstraining lohnt sich.",
        evidence: `in ${below} von ${finishing.length} Spielen mindestens ein halbes Tor unter der Chancenqualität (xG, Schätzung)`,
        level: "yellow",
        reliability: patternReliability(finishing.length * 3, finishing.length),
      });
    } else if (above / finishing.length >= 0.6) {
      patterns.push({
        id: "finishing-above",
        text: "Ihr verwertet eure Chancen besser als erwartet. Das kann Qualität sein, aber auch Glück.",
        evidence: `in ${above} von ${finishing.length} Spielen mindestens ein halbes Tor über der Chancenqualität (xG, Schätzung)`,
        level: "info",
        reliability: patternReliability(finishing.length * 3, finishing.length),
      });
    }
  }

  // 4) Erstes Tor
  const firstGoal = withEvents
    .map((h) => {
      const goals = extractShots(h.events).filter((s) => s.goal);
      const first = goals[0];
      const s = h.numbers.score;
      if (!first || !s) return null;
      return { first: first.side, result: s.us > s.them ? "S" : s.us < s.them ? "N" : "U" };
    })
    .filter((x): x is { first: Side; result: string } => x !== null);
  const scoredFirst = firstGoal.filter((f) => f.first === "us");
  if (scoredFirst.length >= 4) {
    const wins = scoredFirst.filter((f) => f.result === "S").length;
    if (wins / scoredFirst.length <= 0.5) {
      patterns.push({
        id: "lead-lost",
        text: "Nach eigener Führung gebt ihr oft noch Punkte ab.",
        evidence: `nur ${wins} Siege in ${scoredFirst.length} Spielen, in denen ihr das erste Tor geschossen habt`,
        level: "yellow",
        reliability: patternReliability(scoredFirst.length * 2, scoredFirst.length),
      });
    }
  }

  return patterns;
}

// ---------------------------------------------------------------------------
// Hilfen

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function round(value: number, digits = 0): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
