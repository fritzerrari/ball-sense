import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ list: vi.fn(), clear: vi.fn(), upload: vi.fn() }));
vi.mock("@/lib/frame-persistence", () => ({ listPendingSessions: mocks.list, clearPendingFrames: mocks.clear, isOrphaned: () => true }));
vi.mock("@/lib/frame-recovery", () => ({ uploadPendingFrameSession: mocks.upload }));
import PendingFramesRecoveryBanner from "./PendingFramesRecoveryBanner";
const session = { matchId: "match-recovery", frames: ["a", "b"], timestamps: [0, 30000], cameraIndex: 1, halfNumber: 2, startedAt: 1000, lastWrittenAt: 1000 };
beforeEach(() => { vi.clearAllMocks(); Object.defineProperty(navigator, "onLine", { configurable: true, value: true }); mocks.list.mockResolvedValue([session]); });
describe("Automatische Rettung", () => {
  it("lädt beim Wiederöffnen genau einmal hoch und löscht erst nach Bestätigung", async () => {
    mocks.upload.mockResolvedValue(undefined);
    mocks.clear.mockImplementation(async () => { mocks.list.mockResolvedValue([]); });
    render(<PendingFramesRecoveryBanner autoRecover />);
    await waitFor(() => expect(mocks.clear).toHaveBeenCalledWith("match-recovery"));
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.upload.mock.invocationCallOrder[0]).toBeLessThan(mocks.clear.mock.invocationCallOrder[0]);
  });
  it("behält die Sicherung bei Fehlern ohne automatische Endlosschleife", async () => {
    mocks.upload.mockRejectedValue(new Error("offline"));
    render(<PendingFramesRecoveryBanner autoRecover />);
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1));
    expect(mocks.clear).not.toHaveBeenCalled();
  });
});
