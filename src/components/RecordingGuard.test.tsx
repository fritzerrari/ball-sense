import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RecordingGuard from "./RecordingGuard";

class FakeWakeLockSentinel {
  released = false;
  private listeners = new Set<() => void>();

  addEventListener(type: string, listener: () => void) {
    if (type === "release") this.listeners.add(listener);
  }

  async release() {
    if (this.released) return;
    this.released = true;
    this.listeners.forEach((listener) => listener());
  }
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  Object.defineProperty(document, "visibilityState", { configurable: true, value: hidden ? "hidden" : "visible" });
}

afterEach(() => {
  vi.restoreAllMocks();
  setHidden(false);
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: undefined });
});

describe("RecordingGuard Wake Lock", () => {
  it("fordert die Wachhaltung nach Rückkehr in den Vordergrund erneut an", async () => {
    const first = new FakeWakeLockSentinel();
    const second = new FakeWakeLockSentinel();
    const request = vi.fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });

    render(<RecordingGuard isRecording frameCount={1} />);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

    setHidden(true);
    await act(async () => { await first.release(); });
    expect(request).toHaveBeenCalledTimes(1);

    setHidden(false);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(second.released).toBe(false);
  });

  it("aktiviert eine verspätete Wake-Lock-Antwort nach dem Stopp nicht", async () => {
    let resolveRequest!: (sentinel: FakeWakeLockSentinel) => void;
    const lateSentinel = new FakeWakeLockSentinel();
    const release = vi.spyOn(lateSentinel, "release");
    const request = vi.fn(() => new Promise<FakeWakeLockSentinel>((resolve) => { resolveRequest = resolve; }));
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });

    const { rerender } = render(<RecordingGuard isRecording frameCount={1} />);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    rerender(<RecordingGuard isRecording={false} frameCount={1} />);

    await act(async () => { resolveRequest(lateSentinel); });
    await waitFor(() => expect(release).toHaveBeenCalledTimes(1));
    expect(request).toHaveBeenCalledTimes(1);
  });
});
