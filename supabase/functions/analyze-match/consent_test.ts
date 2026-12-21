import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { buildLineupSlots, trackingAllowed } from "./consent.ts";

Deno.test("Einzelwerte nur mit ausdrücklicher Einwilligung", () => {
  assertEquals(trackingAllowed({ player_id: "p1", team: "home", shirt_number: 9, player_name: "A", players: { tracking_consent_status: "granted" } }), true);
  assertEquals(trackingAllowed({ player_id: "p1", team: "home", shirt_number: 9, player_name: "A", players: { tracking_consent_status: "unknown" } }), false);
  assertEquals(trackingAllowed({ player_id: "p1", team: "home", shirt_number: 9, player_name: "A", players: { tracking_consent_status: "denied" } }), false);
  assertEquals(trackingAllowed({ player_id: "p1", team: "home", shirt_number: 9, player_name: "A", players: null }), false);
});

Deno.test("Ausschluss in der Aufstellung schlägt die Einwilligung", () => {
  assertEquals(
    trackingAllowed({ player_id: "p1", team: "home", shirt_number: 9, player_name: "A", excluded_from_tracking: true, players: { tracking_consent_status: "granted" } }),
    false,
  );
});

Deno.test("Nur Name ohne Spieler-Verknüpfung: keine Einwilligung", () => {
  assertEquals(trackingAllowed({ player_id: null, team: "home", shirt_number: 9, player_name: "Gastspieler", players: null }), false);
});

Deno.test("Aufstellung nach Team und Nummer, Embed als Objekt oder Liste", () => {
  const slots = buildLineupSlots([
    { player_id: "p1", team: "home", shirt_number: 9, player_name: "A", players: { tracking_consent_status: "granted" } },
    { player_id: "p2", team: "home", shirt_number: 10, player_name: "B", players: [{ tracking_consent_status: "denied" }] },
    { player_id: "p3", team: "home", shirt_number: null, player_name: "C", players: { tracking_consent_status: "granted" } },
    { player_id: null, team: null, shirt_number: 7, player_name: "D", players: null },
  ]);
  assertEquals(slots.size, 2);
  assertEquals(slots.get("home:9")?.tracking_allowed, true);
  assertEquals(slots.get("home:10")?.tracking_allowed, false);
});
