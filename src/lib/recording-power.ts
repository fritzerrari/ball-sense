/** Reduce sensor/decoder work without reducing captured still-image resolution. */
export const RECORDING_DIM_AFTER_MS = 60_000;
export function recordingCameraConstraints(): MediaTrackConstraints {
  return { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 15, max: 15 } };
}
