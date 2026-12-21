import { describe, expect, it } from "vitest";
import { firstSteps, firstStepsComplete } from "./first-steps";

describe("Erste Schritte", () => {
  it("neuer Verein: nichts erledigt, Mannschaft ist der nächste Schritt", () => {
    const steps = firstSteps({ hasTeam: false, matchStatuses: [] });
    expect(steps.map((s) => s.done)).toEqual([false, false, false, false]);
    expect(steps.filter((s) => s.next).map((s) => s.id)).toEqual(["team"]);
  });

  it("angelegtes Spiel ohne Aufnahme: Aufnehmen ist der nächste Schritt", () => {
    const steps = firstSteps({ hasTeam: true, matchStatuses: ["setup"] });
    expect(steps.map((s) => s.done)).toEqual([true, true, false, false]);
    expect(steps.find((s) => s.next)?.id).toBe("record");
  });

  it("laufende Auswertung zählt als aufgenommen, aber noch nicht als Bericht", () => {
    const steps = firstSteps({ hasTeam: false, matchStatuses: ["processing"] });
    expect(steps.find((s) => s.id === "record")?.done).toBe(true);
    expect(steps.find((s) => s.id === "report")?.done).toBe(false);
    expect(steps.find((s) => s.next)?.id).toBe("team");
  });

  it("fertiges Spiel und Mannschaft: alles erledigt, kein nächster Schritt", () => {
    const steps = firstSteps({ hasTeam: true, matchStatuses: ["setup", "done"] });
    expect(firstStepsComplete(steps)).toBe(true);
    expect(steps.some((s) => s.next)).toBe(false);
  });
});
