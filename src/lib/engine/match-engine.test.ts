import { describe, expect, it } from "vitest";
import {
  XG_MODEL,
  analyzeMatch,
  compareToAverage,
  describeEvidence,
  extractShots,
  findPatterns,
  goalFor,
  momentumFromEvents,
  phaseIndex,
  reliabilityOf,
  shotZone,
  summarizeDuels,
  type EngineEvent,
} from "./match-engine";

const ev = (minute: number, team: "home" | "away", event_type: string, extra: Partial<EngineEvent> = {}): EngineEvent => ({
  minute,
  team,
  event_type,
  ...extra,
});

describe("Seiten und Tore", () => {
  it("zählt Eigentore für den Gegner der ausführenden Mannschaft", () => {
    expect(goalFor(ev(10, "home", "goal"))).toBe("us");
    expect(goalFor(ev(10, "away", "goal"))).toBe("them");
    expect(goalFor(ev(10, "away", "own_goal"))).toBe("us");
    expect(goalFor(ev(10, "home", "conceded_goal"))).toBe("them");
  });
});

describe("Abschlüsse", () => {
  it("führt Tor und Schuss derselben Minute zu einem Abschluss zusammen", () => {
    const shots = extractShots([ev(14, "home", "shot_on_target", { event_zone: "box" }), ev(14, "home", "goal")]);
    expect(shots).toHaveLength(1);
    expect(shots[0]).toMatchObject({ goal: true, onTarget: true, zone: "box" });
    expect(shots[0].xg).toBe(XG_MODEL.boxFoot);
  });

  it("lässt zwei einfache Schüsse in einer Minute getrennt", () => {
    expect(extractShots([ev(20, "home", "shot"), ev(20, "home", "shot")])).toHaveLength(2);
  });

  it("bewertet Elfmeter, Großchance und Kopfball", () => {
    const [pen] = extractShots([ev(30, "home", "penalty"), ev(30, "home", "goal")]);
    expect(pen.xg).toBe(XG_MODEL.penalty);
    expect(pen.goal).toBe(true);
    const [big] = extractShots([ev(40, "home", "shot", { event_zone: "right" }), ev(40, "home", "big_chance")]);
    expect(big.xg).toBe(XG_MODEL.bigChance);
    const [head] = extractShots([ev(50, "home", "goal", { event_zone: "box" }), ev(50, "home", "header")]);
    expect(head.xg).toBe(XG_MODEL.boxHeader);
  });

  it("wertet einen Kopfball allein nicht als Abschluss", () => {
    expect(extractShots([ev(12, "home", "header")])).toHaveLength(0);
  });

  it("leitet aus einer Parade einen Schuss aufs Tor der anderen Seite ab", () => {
    const shots = extractShots([ev(60, "home", "save")]);
    expect(shots).toHaveLength(1);
    expect(shots[0]).toMatchObject({ side: "them", onTarget: true, inferred: true });
  });

  it("ordnet Zonen robust zu", () => {
    expect(shotZone("Strafraum")).toBe("box");
    expect(shotZone("left")).toBe("wide");
    expect(shotZone("center")).toBe("center");
    expect(shotZone("defensive")).toBe("far");
    expect(shotZone(null)).toBe("unknown");
  });
});

describe("Zweikämpfe", () => {
  it("zählt verlorene Zweikämpfe des Gegners als eigene Gewinne", () => {
    const d = summarizeDuels([ev(1, "home", "won_duel"), ev(2, "away", "lost_duel"), ev(3, "home", "lost_duel")]);
    expect(d).toMatchObject({ won: 2, lost: 1 });
    expect(d.rate).toBeCloseTo(2 / 3);
  });
});

describe("Belastbarkeit und Beleg", () => {
  it("stuft nach Menge und KI-Anteil ein", () => {
    expect(reliabilityOf({ n: 2, manual: 2, aiUnverified: 0 })).toBe("unsicher");
    expect(reliabilityOf({ n: 10, manual: 3, aiUnverified: 7 })).toBe("vorläufig");
    expect(reliabilityOf({ n: 5, manual: 5, aiUnverified: 0 })).toBe("vorläufig");
    expect(reliabilityOf({ n: 12, manual: 12, aiUnverified: 0 })).toBe("solide");
  });

  it("beschreibt die Quelle verständlich", () => {
    expect(describeEvidence({ n: 12, manual: 10, aiUnverified: 2 })).toBe("aus 12 Ereignissen (10 von Hand, 2 von der KI, unbestätigt)");
    expect(describeEvidence({ n: 0, manual: 0, aiUnverified: 0 })).toBe("keine erfassten Ereignisse");
  });
});

describe("Spielauswertung", () => {
  const events: EngineEvent[] = [
    ev(5, "home", "shot", { event_zone: "center" }),
    ev(9, "home", "corner"),
    ev(10, "home", "shot_on_target", { event_zone: "box" }),
    ev(14, "home", "goal", { event_zone: "box" }),
    ev(22, "away", "shot", { event_zone: "left" }),
    ev(36, "home", "goal", { event_zone: "box" }),
    ev(50, "home", "won_duel"),
    ev(52, "away", "won_duel"),
    ev(64, "away", "corner"),
    ev(65, "away", "conceded_goal"),
    ev(65, "away", "goal"),
    ev(80, "home", "ball_recovery", { event_zone: "midfield" }),
  ];

  it("berechnet Abschlüsse, Standards und Phasen", () => {
    const n = analyzeMatch(events, { us: 2, them: 1 });
    expect(n.shots.us.shots).toBe(4);
    expect(n.shots.us.goals).toBe(2);
    expect(n.shots.them.goals).toBe(1);
    expect(n.eventGoals).toEqual({ us: 2, them: 1 });
    expect(n.goalsMatchScore).toBe(true);
    expect(n.setPieces.them).toMatchObject({ count: 1, leadingToShot: 1, goals: 1 });
    expect(n.corners).toEqual({ us: 1, them: 1 });
    expect(n.weakestPhase?.label).toBe("61.–75.");
    expect(n.strongestPhase?.label).toBeTruthy();
    expect(n.ballWins.byZone[0]).toMatchObject({ zone: "midfield", label: "Mittelfeld", count: 1 });
  });

  it("meldet abweichende Ereignis-Tore gegenüber dem Ergebnis", () => {
    expect(analyzeMatch(events, { us: 3, them: 1 }).goalsMatchScore).toBe(false);
    expect(analyzeMatch(events).goalsMatchScore).toBeNull();
  });

  it("liefert ohne genug Ereignisse keinen Momentum-Verlauf", () => {
    expect(momentumFromEvents(events.slice(0, 3))).toEqual([]);
    const curve = momentumFromEvents(events);
    expect(curve.length).toBeGreaterThan(20);
    expect(Math.max(...curve.map((p) => Math.abs(p.score)))).toBe(100);
  });

  it("ordnet Minuten den Phasen zu", () => {
    expect(phaseIndex(0)).toBe(0);
    expect(phaseIndex(45)).toBe(2);
    expect(phaseIndex(46)).toBe(3);
    expect(phaseIndex(93)).toBe(5);
  });
});

describe("Vergleich und Muster", () => {
  const match = (goalsUs: number, goalsThem: number, concededMinute: number, setPiece = false): EngineEvent[] => [
    ...Array.from({ length: goalsUs }, (_, i) => ev(20 + i * 5, "home", "goal", { event_zone: "box" })),
    ev(30, "home", "shot", { event_zone: "box" }),
    ev(31, "home", "shot", { event_zone: "center" }),
    ev(32, "home", "shot", { event_zone: "box" }),
    ...(setPiece ? [ev(concededMinute - 1, "away", "corner")] : []),
    ...Array.from({ length: goalsThem }, () => ev(concededMinute, "away", "goal")),
  ];

  it("vergleicht erst ab drei früheren Spielen", () => {
    const now = analyzeMatch(match(3, 0, 70), { us: 3, them: 0 });
    const prev = [analyzeMatch(match(1, 1, 70), { us: 1, them: 1 }), analyzeMatch(match(1, 2, 70), { us: 1, them: 2 })];
    expect(compareToAverage(now, prev)).toEqual([]);
    prev.push(analyzeMatch(match(0, 1, 70), { us: 0, them: 1 }));
    const result = compareToAverage(now, prev);
    expect(result.find((c) => c.key === "goals")).toMatchObject({ value: 3, verdict: "besser", basedOn: 3 });
    expect(result.find((c) => c.key === "conceded")).toMatchObject({ verdict: "besser" });
  });

  it("erkennt gehäufte Gegentore in einer Phase und nach Standards", () => {
    const games = [match(1, 1, 66, true), match(0, 2, 70, true), match(2, 1, 72, true), match(1, 1, 20)];
    const history = games.map((events) => ({ events, numbers: analyzeMatch(events) }));
    const patterns = findPatterns(history);
    const phase = patterns.find((p) => p.id === "goals-phase-them");
    expect(phase?.text).toBe("Gegentore häufen sich zwischen der 61. und der 75. Minute.");
    expect(phase?.evidence).toBe("4 von 5 Gegentoren in 4 Spielen");
    expect(patterns.some((p) => p.id === "conceded-set-pieces")).toBe(true);
  });

  it("schweigt bei zu wenigen Spielen", () => {
    const history = [match(1, 1, 66)].map((events) => ({ events, numbers: analyzeMatch(events) }));
    expect(findPatterns(history)).toEqual([]);
  });
});
