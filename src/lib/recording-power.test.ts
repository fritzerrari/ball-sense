import { describe, expect, it } from "vitest";
import { recordingCameraConstraints, RECORDING_DIM_AFTER_MS } from "./recording-power";

describe("Aufnahmelast", () => {
  it("begrenzt die Kamerabildrate auf 15 fps bei gleichbleibender Zielauflösung", () => {
    expect(recordingCameraConstraints()).toEqual({ width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 15, max: 15 } });
  });
  it("wechselt nach 60 Sekunden in den Dunkelmodus", () => {
    expect(RECORDING_DIM_AFTER_MS).toBe(60_000);
  });
});
