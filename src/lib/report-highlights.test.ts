import { describe, expect, it } from "vitest";
import { pickActions, pickHighlights, pickRiskItems, pickRisks } from "./report-highlights";

const ins = (title: string, content: Record<string, unknown> | string) => ({
  title,
  content: typeof content === "string" ? content : JSON.stringify(content),
});

describe("pickHighlights", () => {
  it("zeigt Schwächen nie unter Top-Stärken, wenn Einordnung vorhanden ist", () => {
    const result = pickHighlights(
      [
        ins("Rechte Seite anfällig", { description: "Gegentor über rechts", impact_score: 9, polarity: "weakness" }),
        ins("Pressing greift", { description: "9 Ballgewinne vorne", impact_score: 8, polarity: "strength" }),
        ins("Standards gut", { description: "Ecke führt zum 2:0", impact_score: 5, polarity: "strength" }),
      ],
      [],
      null,
    );
    expect(result.strengthsTitle).toBe("Top-Stärken");
    expect(result.strengths).toEqual(["9 Ballgewinne vorne", "Ecke führt zum 2:0"]);
    // ohne Risiko-Matrix rücken Schwächen in "Sofort verbessern"
    expect(result.risks).toEqual(["Rechte Seite anfällig"]);
  });

  it("verwendet bei alten Berichten ohne Einordnung eine neutrale Überschrift", () => {
    const result = pickHighlights(
      [
        ins("A", { description: "a", impact_score: 3 }),
        ins("B", { description: "b", impact_score: 9 }),
      ],
      null,
      null,
    );
    expect(result.strengthsTitle).toBe("Wichtigste Erkenntnisse");
    expect(result.strengths).toEqual(["b", "a"]);
  });

  it("verträgt kaputtes JSON und Text ohne impact_score", () => {
    const result = pickHighlights([ins("Nur Text", "kein json {")], null, null);
    expect(result.strengths).toEqual(["kein json {"]);
  });
});

describe("pickRisks", () => {
  it("wertet numerische Schwere aus (vorher wurde mit 'high' verglichen)", () => {
    const risks = pickRisks([
      { title: "leicht", severity: 3 },
      { title: "schwer", severity: 8 },
      { title: "dringend", severity: 5, urgency: "immediate" },
    ]);
    expect(risks).toEqual(["schwer", "dringend"]);
  });

  it("nimmt ohne dringende Risiken die schwersten", () => {
    expect(pickRisks([{ title: "a", severity: 2 }, { title: "b", severity: 4 }])).toEqual(["b", "a"]);
  });

  it("ignoriert ungültige Einträge", () => {
    expect(pickRisks("nope")).toEqual([]);
    expect(pickRisks([null, 3, { description: "nur Beschreibung", severity: 9 }])).toEqual(["nur Beschreibung"]);
  });
});

describe("pickActions", () => {
  it("unterstützt {do: []}, {actions: []} und reine Listen", () => {
    expect(pickActions({ do: ["A", "B"] })).toEqual(["A", "B"]);
    expect(pickActions({ actions: [{ action: "C" }] })).toEqual(["C"]);
    expect(pickActions(["D", { title: "E" }, null, ""])).toEqual(["D", "E"]);
    expect(pickActions(null)).toEqual([]);
  });
});

describe("pickRiskItems", () => {
  it("markiert dringende oder schwere Risiken rot und sortiert sie nach vorn", () => {
    const items = pickRiskItems([
      { title: "Konditionsabfall", severity: 6, urgency: "next_week" },
      { title: "Flanken über rechts", description: "Außenverteidiger rückt spät raus.", severity: 8, urgency: "immediate" },
      { title: "Standards", severity: "high" },
    ]);
    expect(items.map((i) => [i.title, i.level])).toEqual([
      ["Standards", "red"],
      ["Flanken über rechts", "red"],
      ["Konditionsabfall", "yellow"],
    ]);
    expect(items[1].description).toBe("Außenverteidiger rückt spät raus.");
  });

  it("liefert nichts für ungültige Daten", () => {
    expect(pickRiskItems(null)).toEqual([]);
    expect(pickRiskItems({ title: "x" })).toEqual([]);
  });
});

