import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { buildRoster, cleanCards, rosterForAi } from "./cards.ts";

const granted = (name: string) => ({ name, position: "ZM", tracking_consent_status: "granted" });

Deno.test("nur Spieler mit Einwilligung und Daten bekommen eine Karte", () => {
  const { roster, withoutConsent } = buildRoster(
    [
      { player_id: "a", minutes_played: 60, passes_completed: 12, passes_total: 18, players: granted("Anna") },
      { player_id: "b", minutes_played: 70, players: { name: "Ben", tracking_consent_status: "pending" } },
      { player_id: "c", minutes_played: 0, players: granted("Cem") },
    ],
    [
      { player_id: "a", player_name: "Anna" },
      { player_id: "b", player_name: "Ben" },
      { player_id: "c", player_name: "Cem" },
      { player_id: "d", player_name: "Dana", players: { name: "Dana", tracking_consent_status: "denied" } },
    ],
    [],
  );
  assertEquals(roster.map((r) => r.name), ["Anna"]);
  assertEquals(roster[0].passes, "12/18");
  // Ben (offen) und Dana (abgelehnt) zählen als ohne Einwilligung, Cem hat Einwilligung, aber keine Daten.
  assertEquals(withoutConsent, 2);
});

Deno.test("ausgenommene Spieler bekommen trotz Einwilligung keine Karte", () => {
  const { roster, withoutConsent } = buildRoster(
    [{ player_id: "a", minutes_played: 60, players: granted("Anna") }],
    [{ player_id: "a", player_name: "Anna", excluded_from_tracking: true }],
    [],
  );
  assertEquals(roster.length, 0);
  assertEquals(withoutConsent, 1);
});

Deno.test("eingetragene Ereignisse reichen als Daten und werden zugeordnet", () => {
  const { roster } = buildRoster(
    [],
    [{ player_id: "a", player_name: "Anna", players: granted("Anna") }],
    [
      { minute: 23, event_type: "goal", player_name: "anna " },
      { minute: 40, event_type: "assist", player_id: "x", player_name: "Anna" },
    ],
  );
  assertEquals(roster.length, 1);
  // Ereignis mit fremder player_id zählt nicht, auch wenn der Name passt.
  assertEquals(roster[0].events, [{ min: 23, type: "goal" }]);
});

Deno.test("die KI sieht Kürzel statt Namen und keine Laufwerte", () => {
  const { roster } = buildRoster(
    [{ player_id: "a", minutes_played: 60, players: granted("Anna") }],
    [],
    [],
  );
  const ai = rosterForAi(roster);
  const json = JSON.stringify(ai);
  assertEquals(ai[0].spieler, "S1");
  assert(!json.includes("Anna"));
  assert(!json.includes("distance") && !json.includes("speed") && !json.includes("sprint"));
});

Deno.test("Antwort: unbekannte Kürzel fallen weg, Minuten nur mit Beleg", () => {
  const { roster } = buildRoster(
    [{ player_id: "a", minutes_played: 60, players: granted("Anna") }],
    [],
    [{ minute: 23, event_type: "goal", player_id: "a" }],
  );
  const cards = cleanCards(
    {
      players: [
        {
          player_key: "S1",
          strengths: [
            { text: "Tor nach Ballgewinn", evidence_minute: 24 },
            { text: "Ruhig am Ball", evidence_minute: 70 },
          ],
          development_areas: [{ text: "Schulterblick vor der Annahme", situation: "" }],
          recommended_drill: "Rondo 4 gegen 2",
          rating: 9.5,
        },
        { player_key: "S9", strengths: [{ text: "erfunden" }], development_areas: [], recommended_drill: "" },
        { player_key: "S1", strengths: [{ text: "doppelt" }], development_areas: [], recommended_drill: "" },
      ],
    },
    roster,
  );
  assertEquals(cards.length, 1);
  assertEquals(cards[0].player_name, "Anna");
  assertEquals(cards[0].strengths, [{ text: "Tor nach Ballgewinn", evidence_minute: 24 }, { text: "Ruhig am Ball" }]);
  assertEquals(cards[0].development_areas, [{ text: "Schulterblick vor der Annahme" }]);
  assert(!("rating" in cards[0]));
});

Deno.test("kaputte Antwort ergibt keine Karten", () => {
  assertEquals(cleanCards(null, []), []);
  assertEquals(cleanCards({ players: "x" }, []), []);
});
