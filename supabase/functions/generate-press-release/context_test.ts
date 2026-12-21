import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { eventsForPress, givenQuotes, pick, storedQuotes } from "./context.ts";

Deno.test("Ereignisse ohne Notizen", () => {
  const out = eventsForPress([
    { minute: 12, team: "home", event_type: "goal", player_name: "Leo", notes: "nach Ecke, danach Knie verletzt" },
    { minute: null, event_type: "goal" },
  ]);
  assertEquals(out.length, 1);
  assert(!JSON.stringify(out).includes("Knie"));
  assertEquals(out[0], { minute: 12, team: "home", type: "goal", player: "Leo", related_player: null, verified: false });
});

Deno.test("eigene Zitate gehen vor, Vorschläge werden markiert", () => {
  const own = givenQuotes([{ author: "", text: "Wir haben als Team verteidigt." }, { author: "X", text: "kurz" }]);
  assertEquals(own, [{ author: "Trainer", text: "Wir haben als Team verteidigt." }]);
  assertEquals(storedQuotes(own, [{ author: "Trainer", text: "KI" }]), [{ author: "Trainer", text: "Wir haben als Team verteidigt.", suggested: false }]);
  assertEquals(storedQuotes([], [{ author: "Trainer", text: "Ein Vorschlag" }, { author: "", text: "ohne Namen" }]), [
    { author: "Trainer", text: "Ein Vorschlag", suggested: true },
  ]);
  assertEquals(storedQuotes([], "kaputt"), []);
});

Deno.test("unbekannte Einstellungen fallen auf Standardwerte zurück", () => {
  assertEquals(pick("loud", ["neutral", "enthusiastic", "analytical"] as const, "neutral"), "neutral");
  assertEquals(pick("long", ["short", "medium", "long"] as const, "medium"), "long");
  assertEquals(pick(undefined, ["pre_match", "post_match"] as const, "post_match"), "post_match");
});
