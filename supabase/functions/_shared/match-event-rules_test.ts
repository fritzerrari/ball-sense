import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  dedupWindowMs, type EventInput, findInRoster, parseEventInput, pickDuplicate, type RosterRow, saveMatchEvent, type StoredEvent,
} from "./match-event-rules.ts";

const NOW = Date.parse("2026-12-20T14:30:00Z");
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MATCH = "m1";

function input(n: number, over: Partial<EventInput> = {}): EventInput {
  return {
    id: ID(n), event_type: "goal", team: "home", minute: 23, occurred_at: new Date(NOW).toISOString(),
    player_id: null, player_name: null, related_player_id: null, related_player_name: null, notes: null, ...over,
  };
}
const later = (ms: number) => new Date(NOW + ms).toISOString();

/** Kleine Tabelle mit genau den Abfragen, die saveMatchEvent benutzt. */
function fakeDb(rows: Record<string, unknown>[] = []) {
  const db = {
    rows,
    failInsert: null as { code: string } | null,
    from() {
      const filters: ((r: Record<string, unknown>) => boolean)[] = [];
      let patch: Record<string, unknown> | null = null;
      const run = () => {
        const hit = rows.filter((r) => filters.every((f) => f(r)));
        if (patch) hit.forEach((r) => Object.assign(r, patch));
        return { data: hit, error: null };
      };
      const q = {
        select: () => q,
        update: (p: Record<string, unknown>) => { patch = p; return q; },
        eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return q; },
        gte: (k: string, v: string) => { filters.push((r) => String(r[k]) >= v); return q; },
        lte: (k: string, v: string) => { filters.push((r) => String(r[k]) <= v); return q; },
        maybeSingle: () => Promise.resolve({ data: run().data[0] ?? null, error: null }),
        insert: (row: Record<string, unknown>) => {
          if (db.failInsert) return Promise.resolve({ error: db.failInsert });
          rows.push({ ...row });
          return Promise.resolve({ error: null });
        },
        then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
      };
      return q;
    },
  };
  return db;
}

Deno.test("Eingabe: Alter bestimmt den Zeitpunkt, unbekannte Typen und kaputte Werte werden abgelehnt", () => {
  const ok = parseEventInput({ event_type: "corner", minute: 12, team: "away", age_ms: 60_000 }, NOW, () => ID(1));
  assertEquals("value" in ok && [ok.value.occurred_at, ok.value.id], [later(-60_000), ID(1)]);
  const alias = parseEventInput({ event_type: "shot_off_target", minute: 1 }, NOW, () => ID(1));
  assertEquals("value" in alias && alias.value.event_type, "shot");
  for (const bad of [
    { event_type: "player_deactivated", minute: 1 }, { event_type: "goal", minute: null }, { event_type: "goal", minute: 999 },
    { event_type: "goal", minute: 1, team: "x" }, { event_type: "goal", minute: 1, client_event_id: "abc" },
  ]) assertEquals("error" in parseEventInput(bad, NOW, () => ID(1)), true);
});

Deno.test("Zukunft und absurdes Alter werden begrenzt", () => {
  const future = parseEventInput({ event_type: "goal", minute: 1, age_ms: -5_000 }, NOW, () => ID(1));
  assertEquals("value" in future && future.value.occurred_at, later(0));
});

Deno.test("Wiederholtes Senden nach Funkloch bleibt ein Ereignis", async () => {
  const db = fakeDb();
  await saveMatchEvent(db, MATCH, input(1));
  const again = await saveMatchEvent(db, MATCH, input(1));
  assertEquals([db.rows.length, again], [1, { id: ID(1), deduplicated: false }]);
});

Deno.test("Zwei Handys, ein Tor: eine Zeile, fehlender Schütze wird ergänzt, nicht überschrieben", async () => {
  const db = fakeDb();
  await saveMatchEvent(db, MATCH, input(1));
  const second = await saveMatchEvent(db, MATCH, input(2, { occurred_at: later(14_000), player_id: "p9", player_name: "Tim Müller" }));
  assertEquals([db.rows.length, second.id, second.deduplicated, db.rows[0].player_name], [1, ID(1), true, "Tim Müller"]);
  await saveMatchEvent(db, MATCH, input(3, { occurred_at: later(5_000), player_id: "p7", player_name: "Jan Schmidt" }));
  assertEquals([db.rows.length, db.rows[0].player_name], [1, "Tim Müller"]);
});

Deno.test("Eigener Nachtrag darf den Schützen korrigieren", async () => {
  const db = fakeDb();
  await saveMatchEvent(db, MATCH, input(1, { player_id: "p1", player_name: "A" }));
  await saveMatchEvent(db, MATCH, input(1, { player_id: "p2", player_name: "B" }));
  assertEquals([db.rows.length, db.rows[0].player_id], [1, "p2"]);
});

Deno.test("Spät gesendetes Ereignis wird mit dem Zeitpunkt des Tippens verglichen", async () => {
  const db = fakeDb();
  await saveMatchEvent(db, MATCH, input(1, { occurred_at: later(-600_000) }));
  await saveMatchEvent(db, MATCH, input(2));
  assertEquals(db.rows.length, 2);
  await saveMatchEvent(db, MATCH, input(3, { occurred_at: later(-598_000) }));
  assertEquals(db.rows.length, 2);
});

Deno.test("Doppelwechsel im selben Moment bleiben zwei Wechsel, zwei schnelle Ecken nach 10 s auch", async () => {
  const db = fakeDb();
  const sub = (n: number, out: string, into: string) => input(n, { event_type: "substitution", player_id: out, player_name: out, related_player_id: into, related_player_name: into });
  await saveMatchEvent(db, MATCH, sub(1, "a", "b"));
  await saveMatchEvent(db, MATCH, sub(2, "c", "d"));
  await saveMatchEvent(db, MATCH, sub(3, "a", "b"));
  assertEquals(db.rows.length, 2);
  await saveMatchEvent(db, MATCH, input(4, { event_type: "corner" }));
  await saveMatchEvent(db, MATCH, input(5, { event_type: "corner", occurred_at: later(10_000) }));
  assertEquals(db.rows.length, 4);
  assertEquals(dedupWindowMs("corner") < dedupWindowMs("goal"), true);
});

Deno.test("Gleichzeitig angekommene Wiederholung (23505) gilt als gespeichert, andere Fehler werden geworfen", async () => {
  const db = fakeDb();
  db.failInsert = { code: "23505" };
  assertEquals(await saveMatchEvent(db, MATCH, input(1)), { id: ID(1), deduplicated: false });
  db.failInsert = { code: "57014" };
  let thrown = false;
  try { await saveMatchEvent(db, MATCH, input(2)); } catch { thrown = true; }
  assertEquals(thrown, true);
});

Deno.test("Gegnertor ist nie das Duplikat des eigenen", () => {
  const stored = { ...input(1), match_id: MATCH, created_at: later(0) } as unknown as StoredEvent;
  assertEquals(pickDuplicate([stored], input(2))?.id, ID(1));
  assertEquals(pickDuplicate([{ ...stored, created_at: later(26_000) }], input(2)), null);
});

Deno.test("Spielersuche: eindeutiger Nachname ja, Namensvettern nur mit Nummer, fremdes Team nie", () => {
  const row = (id: string, player_name: string, shirt_number: number, team = "home"): RosterRow => ({ id, team, player_id: `p-${id}`, player_name, shirt_number });
  const roster = [row("1", "Tim Müller", 9), row("2", "Jan Müller", 4), row("3", "Leo Özdemir", 7), row("4", "Max Gegner", 9, "away")];
  assertEquals(findInRoster(roster, "home", { name: "Müller" }), null);
  assertEquals(findInRoster(roster, "home", { name: "Müller", number: 4 })?.id, "2");
  assertEquals(findInRoster(roster, "home", { name: "özdemir" })?.id, "3");
  assertEquals(findInRoster(roster, "home", { number: 9 })?.id, "1");
  assertEquals(findInRoster(roster, "home", { name: "Unbekannt", number: 9 }), null);
  assertEquals(findInRoster(roster, "home", { lineupId: "4" }), null);
});
