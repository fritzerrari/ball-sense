import { afterEach, describe, expect, it, vi } from "vitest";
import type { PendingFrameSession } from "./frame-persistence";
import { clearBackupAfterConfirmedUpload } from "./camera-upload";
import { recoveryChunkIndex, uploadPendingFrameSession } from "./frame-recovery";

const pending: PendingFrameSession = {
  matchId: "match-1",
  sessionToken: "stored-camera-token",
  cameraIndex: 0,
  halfNumber: 1,
  frames: ["frame-a", "frame-b"],
  timestamps: [1_700_000_000_000, 1_700_000_030_000],
  startedAt: 1_700_000_000_000,
  lastWrittenAt: 1_700_000_060_000,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Helfer-Frame-Wiederherstellung", () => {
  it("nutzt die Kamera-Session und löscht lokale Bilder erst nach vollständiger Bestätigung", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({
      success: true,
      chunk_index: recoveryChunkIndex(pending.startedAt),
      frames_in_chunk: 2,
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const clearBackup = vi.fn(async () => {});

    await clearBackupAfterConfirmedUpload(
      () => uploadPendingFrameSession(pending, { isAuthenticated: false }),
      clearBackup,
    );

    expect(clearBackup).toHaveBeenCalledTimes(1);
    const [, request] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(request?.body));
    expect(body.action).toBe("append-frames");
    expect(body.session_token).toBe("stored-camera-token");
    expect(body.match_id).toBe("match-1");
    expect(body.chunk_index).toBe(recoveryChunkIndex(pending.startedAt));
    expect(body.timestamps).toEqual(pending.timestamps);
  });

  it("behält lokale Bilder bei HTTP-Fehlern und unvollständigen Bestätigungen", async () => {
    const clearBackup = vi.fn(async () => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      success: true,
      chunk_index: recoveryChunkIndex(pending.startedAt),
      frames_in_chunk: 1,
    }), { status: 200 })));

    await expect(clearBackupAfterConfirmedUpload(
      () => uploadPendingFrameSession(pending, { isAuthenticated: false }),
      clearBackup,
    )).rejects.toThrow("nicht vollständig bestätigt");
    expect(clearBackup).not.toHaveBeenCalled();
  });

  it("verwendet beim Retry denselben Chunk und erklärt eine fehlende Kamera-Sitzung", async () => {
    const chunkIndexes: number[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, request) => {
      chunkIndexes.push(JSON.parse(String(request.body)).chunk_index);
      return new Response(JSON.stringify({ success: false, error: "offline" }), { status: 503 });
    }));
    await expect(uploadPendingFrameSession(pending, { isAuthenticated: false })).rejects.toThrow("offline");
    await expect(uploadPendingFrameSession(pending, { isAuthenticated: false })).rejects.toThrow("offline");
    expect(chunkIndexes[0]).toBe(chunkIndexes[1]);

    await expect(uploadPendingFrameSession(
      { ...pending, sessionToken: undefined },
      { isAuthenticated: false },
    )).rejects.toThrow("Kamera-Sitzung fehlt");
  });
});
