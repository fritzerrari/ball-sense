import { describe, expect, it } from "vitest";
import {
  classifyHealth,
  formatGap,
  GapTracker,
  HEALTH_LIMITS,
  initialHealth,
  lumaStats,
  reduceHealth,
  type ProbeSample,
} from "./recording-watchdog";

const sample = (at: number, over: Partial<ProbeSample> = {}): ProbeSample => ({
  at,
  videoReady: true,
  brightness: 110,
  variance: 900,
  meanDiff: 3,
  currentTime: at / 1000,
  ...over,
});

describe("Aufnahme-Wächter", () => {
  it("normales Bild bleibt ok", () => {
    let s = initialHealth();
    for (let t = 0; t <= 60_000; t += 5_000) s = reduceHealth(s, sample(t));
    expect(classifyHealth(s, 60_000).condition).toBe("ok");
  });

  it("stillstehende Videozeit gilt nach 20 s als eingefroren", () => {
    let s = initialHealth();
    s = reduceHealth(s, sample(0, { currentTime: 12 }));
    for (let t = 5_000; t <= 25_000; t += 5_000) s = reduceHealth(s, sample(t, { currentTime: 12, meanDiff: 0 }));
    const c = classifyHealth(s, 25_000);
    expect(c.condition).toBe("frozen");
    expect(25_000 - (c.since ?? 0)).toBeGreaterThanOrEqual(HEALTH_LIMITS.frozenRestartMs);
  });

  it("dunkles oder einfarbiges Bild ist Tasche/Boden, nicht eingefroren", () => {
    let s = initialHealth();
    for (let t = 0; t <= 10_000; t += 5_000) s = reduceHealth(s, sample(t, { brightness: 4, variance: 2, meanDiff: 0, currentTime: 5 }));
    expect(classifyHealth(s, 10_000).condition).toBe("covered");
    // Wieder aufs Feld gerichtet → sofort ok.
    s = reduceHealth(s, sample(15_000));
    expect(classifyHealth(s, 15_000).condition).toBe("ok");
  });

  it("Himmel (hell, einfarbig) zählt ebenfalls als verdeckt", () => {
    let s = initialHealth();
    for (let t = 0; t <= 10_000; t += 5_000) s = reduceHealth(s, sample(t, { brightness: 230, variance: 20 }));
    expect(classifyHealth(s, 10_000).condition).toBe("covered");
  });

  it("kein Videobild → nach 5 s Neustart nötig", () => {
    let s = initialHealth();
    s = reduceHealth(s, sample(0, { videoReady: false, brightness: null, variance: null, currentTime: null }));
    expect(classifyHealth(s, 4_000).condition).toBe("ok");
    expect(classifyHealth(s, 5_000).condition).toBe("no_video");
  });

  it("vor dem ersten Prüfbild: starting", () => {
    expect(classifyHealth(initialHealth(), 1000).condition).toBe("starting");
  });

  it("Helligkeit und Streuung", () => {
    expect(lumaStats([0, 0, 0, 255, 0, 0, 0, 255]).brightness).toBe(0);
    const mixed = lumaStats([0, 0, 0, 255, 255, 255, 255, 255]);
    expect(Math.round(mixed.brightness)).toBe(128);
    expect(mixed.variance).toBeGreaterThan(10_000);
  });
});

describe("Lücken", () => {
  it("misst Lücken ab 5 Sekunden und fasst sie zusammen", () => {
    const g = new GapTracker();
    g.begin("hidden", 1_000);
    g.begin("camera_lost", 2_000); // bleibt bei „hidden“ und dem ersten Anfang
    expect(g.end(135_000)).toEqual({ reason: "hidden", startedAt: 1_000, endedAt: 135_000, seconds: 134 });
    g.begin("covered", 200_000);
    expect(g.end(203_000)).toBeNull(); // zu kurz
    const summary = g.summary();
    expect(summary.count).toBe(1);
    expect(summary.total_sec).toBe(134);
    expect(summary.last?.reason).toBe("hidden");
  });

  it("offene Lücke zählt in der Zusammenfassung mit", () => {
    const g = new GapTracker();
    g.begin("frozen", 0);
    expect(g.summary(30_000)).toEqual({ count: 1, total_sec: 30 });
  });

  it("Formatierung", () => {
    expect(formatGap(45)).toBe("45 Sek.");
    expect(formatGap(134)).toBe("2:14 Min.");
  });
});
