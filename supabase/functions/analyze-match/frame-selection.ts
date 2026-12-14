export interface FrameMeta {
  cam: number;
  ts: number;
}

/** Select by source index, with a per-camera quota to avoid periodic sampling
 * accidentally retaining only one angle of simultaneous recordings. */
export function selectAnalysisFrames(frames: string[], meta: FrameMeta[] | undefined, limit = 20) {
  const alignedMeta = frames.map((_, index) => meta?.[index] ?? { cam: -1, ts: index * 30_000 });
  if (frames.length <= limit) return { frames, meta: alignedMeta };
  const groups = new Map<number, number[]>();
  alignedMeta.forEach((entry, index) => {
    const group = groups.get(entry.cam) ?? [];
    group.push(index);
    groups.set(entry.cam, group);
  });
  const cameras = [...groups.values()];
  const quotas = cameras.map(() => 0);
  for (let remaining = limit; remaining > 0;) {
    for (let camera = 0; camera < cameras.length && remaining > 0; camera++) {
      if (quotas[camera] < cameras[camera].length) {
        quotas[camera]++;
        remaining--;
      }
    }
  }
  const indices = cameras.flatMap((group, camera) =>
    Array.from({ length: quotas[camera] }, (_, index) =>
      group[Math.floor(index * group.length / quotas[camera])],
    ),
  ).sort((a, b) => a - b);
  return { frames: indices.map((index) => frames[index]), meta: indices.map((index) => alignedMeta[index]) };
}

export function shouldSimulateSecondHalf(phase: unknown, jobKind: unknown, hasH2Recording: boolean): boolean {
  return phase !== "h1" && phase !== "live_partial"
    && jobKind !== "h1_intermediate" && jobKind !== "live_partial"
    && !hasH2Recording;
}