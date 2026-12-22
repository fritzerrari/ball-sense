import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventOutbox, RejectedError, type LogEntry, type OutboxEntry, type SendResult } from "@/lib/event-outbox";

const h = vi.hoisted(() => ({ box: null as unknown, send: null as unknown }));

vi.mock("@/integrations/supabase/client", () => {
  const channel = { on: () => channel, subscribe: () => channel };
  const query = { select: () => query, eq: () => query, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok) };
  return { supabase: { channel: () => channel, removeChannel: () => {}, from: () => query } };
});
vi.mock("@/lib/match-events", () => ({
  getEventOutbox: () => h.box,
  loadSquad: async () => [
    { id: "L1", team: "home", player_id: "P1", player_name: "Tim Müller", shirt_number: 9, starting: true },
    { id: "L2", team: "home", player_id: "P2", player_name: "Elias Wolf", shirt_number: 12, starting: false },
  ],
}));

import MatchEventQuickBar from "./MatchEventQuickBar";

const sent: OutboxEntry[] = [];
let reply: (e: OutboxEntry) => Promise<SendResult | null>;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function setup() {
  const onGoalEvent = vi.fn();
  const onEventDeleted = vi.fn();
  render(
    <MatchEventQuickBar matchId="m1" recorderRef={{ current: null }} recordingStartTime={Date.now() - 22 * 60_000}
      onGoalEvent={onGoalEvent} onEventDeleted={onEventDeleted} />,
  );
  await settle();
  return { onGoalEvent, onEventDeleted };
}

describe("MatchEventQuickBar (Trainer)", () => {
  beforeEach(() => {
    sent.length = 0;
    reply = async (e) => ({ id: e.id, deduplicated: false });
    h.box = new EventOutbox({ key: "t", storage: null, send: (e) => { sent.push(e); return reply(e); } });
  });

  it("zählt ein Tor sofort, auch ohne Netz, und zeigt die Wartemeldung", async () => {
    reply = async () => { throw new Error("offline"); };
    const { onGoalEvent, onEventDeleted } = await setup();
    fireEvent.click(screen.getByRole("button", { name: /Tor/ }));
    await settle();
    expect(onGoalEvent).toHaveBeenCalledWith("home");
    expect(onEventDeleted).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("1 Eingabe wartet");
  });

  it("nimmt den Zähler zurück, wenn das Tor schon erfasst war oder abgelehnt wird", async () => {
    reply = async () => ({ id: "fremd", deduplicated: true });
    const { onEventDeleted } = await setup();
    fireEvent.click(screen.getByRole("button", { name: /Tor/ }));
    await settle();
    expect(onEventDeleted).toHaveBeenCalledTimes(1);
    reply = async () => { throw new RejectedError("nein"); };
    fireEvent.click(screen.getByRole("button", { name: /Heim/ }));
    fireEvent.click(screen.getAllByRole("button", { name: /Tor/ })[0]);
    await settle();
    expect(onEventDeleted).toHaveBeenLastCalledWith("goal", "away");
  });

  it("speichert beim Wechsel beide Spieler", async () => {
    await setup();
    fireEvent.click(screen.getByRole("button", { name: /Wechsel/ }));
    fireEvent.click(screen.getByRole("button", { name: /Müller/ }));
    fireEvent.click(screen.getByRole("button", { name: /Wolf/ }));
    await settle();
    expect(sent).toHaveLength(1);
    expect(sent[0] as LogEntry).toMatchObject({ eventType: "substitution", lineupId: "L1", relatedLineupId: "L2", minute: 22 });
  });
});
