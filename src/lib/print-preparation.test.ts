import { describe, expect, it } from "vitest";
import { preparationPrintHtml } from "./print-preparation";

describe("Druckfassung Matchplan", () => {
  it("maskiert Texte der KI und ordnet Schwerpunkte nach Priorität", () => {
    const html = preparationPrintHtml(
      {
        opponent_name: "FC <Test>",
        created_at: "2026-12-12T10:00:00Z",
        preparation_data: {
          recommended_formation: "4-3-3",
          tactical_priorities: [
            { title: "Zweiter", priority: 2 },
            { title: "Erster <img src=x onerror=alert(1)>", priority: 1 },
          ],
          lineup_suggestions: [{ player_name: "Max", recommendation: "start", reasoning: "in Form" }],
        },
      },
      "SV Test",
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("FC &lt;Test&gt;");
    expect(html.indexOf("Erster")).toBeLessThan(html.indexOf("Zweiter"));
    expect(html).toContain("Max</strong>: Startelf");
  });

  it("kommt mit leeren oder kaputten Daten zurecht", () => {
    expect(preparationPrintHtml({ opponent_name: "X", created_at: "2026-12-12T10:00:00Z", preparation_data: null }, null)).toContain("Matchplan gegen X");
    expect(preparationPrintHtml({ opponent_name: "X", created_at: "2026-12-12T10:00:00Z", preparation_data: { tactical_priorities: "kaputt" } }, null)).not.toContain("Schwerpunkte");
  });
});
