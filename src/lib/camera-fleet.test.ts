import { describe, expect, it } from "vitest";
import { deriveFleet, mainCameraAlarm, type CameraSessionRow } from "./camera-fleet";

const NOW = Date.parse("2026-12-19T10:30:00.000Z");
const ago = (sec: number) => new Date(NOW - sec * 1000).toISOString();

function row(over: Partial<CameraSessionRow> & { status?: Record<string, unknown> }): CameraSessionRow {
  return {
    id: over.id ?? "s1",
    camera_index: over.camera_index ?? 1,
    created_at: ago(1200),
    last_used_at: over.last_used_at ?? ago(5),
    transfer_authorized: over.transfer_authorized ?? true,
    status_data: over.status ?? { phase: "recording", role: "overview", device_label: "Zaun" },
  };
}

describe("Trainer-Übersicht", () => {
  it("leitet Zustände ab", () => {
    const fleet = deriveFleet([
      row({ id: "a", camera_index: 1 }),
      row({ id: "b", camera_index: 2, status: { phase: "recording", role: "scenes", health: { condition: "covered" } } }),
      row({ id: "c", camera_index: 3, last_used_at: ago(120), status: { phase: "recording", role: "scenes" } }),
      row({ id: "d", camera_index: 4, transfer_authorized: false, status: { phase: "ready" } }),
      row({ id: "e", camera_index: 5, status: { phase: "left", left_at: ago(60) } }),
    ], NOW);
    expect(fleet.map((c) => c.state)).toEqual(["recording", "covered", "offline", "waiting_auth", "left"]);
    expect(fleet[0].label).toBe("Zaun");
    expect(fleet[1].label).toBe("Eltern-Kamera 2");
    expect(fleet[2].lastSeenSec).toBe(120);
  });

  it("Alarm, wenn die Hauptkamera eines Helfers ausfällt", () => {
    const fleet = deriveFleet([row({ id: "main", last_used_at: ago(90) })], NOW);
    const alarm = mainCameraAlarm(fleet, "recording", NOW);
    expect(alarm.level).toBe("alarm");
    expect(alarm.message).toContain("Zaun");
    expect(alarm.message).toContain("seit 1 Min.");
  });

  it("kein Alarm, solange der Trainer nicht filmt oder nur Eltern-Kameras fehlen", () => {
    const fleet = deriveFleet([row({ id: "main", last_used_at: ago(90) })], NOW);
    expect(mainCameraAlarm(fleet, "halftime_pause", NOW).level).toBe("none");
    const parents = deriveFleet([row({ id: "p", last_used_at: ago(90), status: { phase: "recording", role: "scenes" } })], NOW);
    expect(mainCameraAlarm(parents, "recording", NOW).level).toBe("none");
  });

  it("Hinweis, wenn die Hauptkamera die 2. Halbzeit verschläft", () => {
    const fleet = deriveFleet([row({ id: "main", status: { phase: "halftime_pause", role: "overview", device_label: "Zaun" } })], NOW);
    const alarm = mainCameraAlarm(fleet, "recording", NOW);
    expect(alarm.level).toBe("warn");
    expect(alarm.message).toContain("2. Halbzeit");
  });
});
