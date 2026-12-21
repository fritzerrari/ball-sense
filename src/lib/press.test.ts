import { describe, expect, it } from "vitest";
import { escapeHtml, isSuggestedQuote, publishableQuotes } from "./press";

describe("Pressetexte", () => {
  it("erkennt Zitatvorschläge an der Markierung oder am alten Hinweis", () => {
    expect(isSuggestedQuote({ author: "Trainer", text: "Wir bleiben dran.", suggested: true })).toBe(true);
    expect(isSuggestedQuote({ author: "Trainer (Vorschlag)", text: "Wir bleiben dran." })).toBe(true);
    expect(isSuggestedQuote({ author: "Trainer", text: "Vorschlag ist gut", suggested: false })).toBe(false);
    expect(isSuggestedQuote({ author: "Trainer", text: "Wir bleiben dran." })).toBe(false);
  });

  it("exportiert nur echte Zitate", () => {
    const quotes = [
      { author: "Trainer", text: "Echt.", suggested: false },
      { author: "Trainer", text: "Erfunden.", suggested: true },
      { author: "Trainer", text: "  " },
    ];
    expect(publishableQuotes(quotes).map((q) => q.text)).toEqual(["Echt."]);
    expect(publishableQuotes(null)).toEqual([]);
  });

  it("maskiert HTML", () => {
    expect(escapeHtml('<img src=x onerror="a">&')).toBe("&lt;img src=x onerror=&quot;a&quot;&gt;&amp;");
    expect(escapeHtml(undefined)).toBe("");
  });
});
