import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventOutbox, newEventId, RejectedError, type LogEntry, type OutboxEntry, type SendResult } from "@/lib/event-outbox";

const log = (id: string, over: Partial<LogEntry> = {}): LogEntry =>
  ({ kind: "log", id, occurredAt: 1, eventType: "goal", team: "home", minute: 5, ...over });

function memory() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, removeItem: (k: string) => { map.delete(k); } };
}
const ok = async (e: OutboxEntry): Promise<SendResult> => ({ id: e.id, deduplicated: false });

describe("EventOutbox", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("behält Eingaben im Funkloch, sendet sie später der Reihe nach und genau einmal", async () => {
    let online = false;
    const sent: string[] = [];
    const box = new EventOutbox({ key: "k", storage: memory(), send: async (e) => {
      if (!online) throw new Error("Failed to fetch");
      sent.push(e.id);
      return ok(e);
    } });
    box.add(log("a"));
    box.add(log("b"));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(box.pending().map((e) => e.id)).toEqual(["a", "b"]);
    online = true;
    box.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual(["a", "b"]);
    expect(box.pending()).toEqual([]);
  });

  it("übersteht Neuladen und verwirft kaputten Speicher", async () => {
    const storage = memory();
    const first = new EventOutbox({ key: "k", storage, send: async () => { throw new Error("offline"); } });
    first.add(log("a"));
    await vi.advanceTimersByTimeAsync(0);
    const send = vi.fn(ok);
    const second = new EventOutbox({ key: "k", storage, send });
    await second.flush();
    expect(send).toHaveBeenCalledTimes(1);
    expect(storage.getItem("k")).toBeNull();
    storage.setItem("k", "{kaputt");
    expect(new EventOutbox({ key: "k", storage, send }).pending()).toEqual([]);
  });

  it("eine endgültige Ablehnung blockiert die folgenden Eingaben nicht", async () => {
    const box = new EventOutbox({ key: "k", storage: memory(), send: async (e) => {
      if (e.id === "a") throw new RejectedError("Ungültig");
      return ok(e);
    } });
    const settled: [string, string | null][] = [];
    box.onSettled((e, _r, error) => settled.push([e.id, error?.message ?? null]));
    box.add(log("a"));
    box.add(log("b"));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toEqual([["a", "Ungültig"], ["b", null]]);
  });

  it("Nachtrag ersetzt die wartende Fassung; gelöscht wird erst nach dem laufenden Senden", async () => {
    let release: () => void = () => {};
    const sent: OutboxEntry[] = [];
    const box = new EventOutbox({ key: "k", storage: memory(), send: async (e) => {
      sent.push(e);
      if (sent.length === 1) await new Promise<void>((r) => { release = r; });
      return ok(e);
    } });
    box.add(log("a"));
    box.add(log("b"));
    box.add(log("b", { lineupId: "9" }));
    box.add({ kind: "delete", id: "a" });
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(sent.map((e) => `${e.kind}:${e.id}`)).toEqual(["log:a", "log:b", "delete:a"]);
    expect((sent[1] as LogEntry).lineupId).toBe("9");
  });

  it("funktioniert auch ohne nutzbaren Speicher", async () => {
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); }, removeItem: () => { throw new Error("x"); } };
    const send = vi.fn(ok);
    const box = new EventOutbox({ key: "k", storage: broken, send });
    box.add(log("a"));
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("vergibt gültige UUIDs", () => {
    expect(newEventId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
