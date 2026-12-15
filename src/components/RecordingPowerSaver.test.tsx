import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RecordingPowerSaver from "./RecordingPowerSaver";

afterEach(() => vi.useRealTimers());
describe("Dunkelmodus", () => {
  it("aktiviert nach 60 Sekunden, lässt die Aufnahme unangetastet und kehrt zurück", () => {
    vi.useFakeTimers();
    const onDimChange = vi.fn();
    const { rerender } = render(<RecordingPowerSaver active confirmed={12} pending={3} error={null} onDimChange={onDimChange} />);
    act(() => { vi.advanceTimersByTime(59_999); });
    expect(onDimChange).toHaveBeenLastCalledWith(false);
    act(() => { vi.advanceTimersByTime(1); });
    expect(onDimChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Vorschau anzeigen" }));
    expect(onDimChange).toHaveBeenLastCalledWith(false);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(onDimChange).toHaveBeenLastCalledWith(true);
    rerender(<RecordingPowerSaver active={false} confirmed={12} pending={3} error={null} onDimChange={onDimChange} />);
    expect(onDimChange).toHaveBeenLastCalledWith(false);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(onDimChange).toHaveBeenLastCalledWith(false);
  });
});
