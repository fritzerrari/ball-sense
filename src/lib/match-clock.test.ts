import { describe, expect, it } from "vitest";
import { clockFromState, matchMinute, secondHalfRunning } from "./match-clock";

const KICKOFF = Date.parse("2026-12-19T10:00:00.000Z");
const at = (min: number) => KICKOFF + min * 60_000;

describe("Spieluhr für Helfer", () => {
  const clock = clockFromState({
    h1_started_at: new Date(at(0)).toISOString(),
    h1_ended_at: new Date(at(46)).toISOString(),
    h2_started_at: new Date(at(61)).toISOString(),
  });

  it("später beigetretener Helfer bekommt die echte Spielminute", () => {
    // Helfer startete in der 20. Minute, Tor in der 23. Minute.
    expect(matchMinute(at(23), clock, { startMs: at(20), half: 1 })).toEqual({ minute: 23, half: 1 });
  });

  it("2. Halbzeit zählt ab 45, Pause nicht mitgerechnet", () => {
    expect(matchMinute(at(71), clock, { startMs: at(20), half: 1 })).toEqual({ minute: 55, half: 2 });
    expect(secondHalfRunning(clock, at(70))).toBe(true);
    expect(secondHalfRunning(clock, at(50))).toBe(false);
  });

  it("ohne Server-Zeiten wie bisher ab eigenem Start", () => {
    expect(matchMinute(at(10), clockFromState(null), { startMs: at(0), half: 1 })).toEqual({ minute: 10, half: 1 });
    expect(matchMinute(at(10), null, { startMs: at(0), half: 2 })).toEqual({ minute: 55, half: 2 });
    expect(matchMinute(at(0), null, { startMs: 0, half: 1 }).minute).toBe(1);
  });
});
