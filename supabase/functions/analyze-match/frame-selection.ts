export interface FrameMeta {
  cam: number;
  ts: number;
}

/** Sample synchronous two-camera pairs over the whole recording, then fill
 * remaining slots. All output arrays share source indices; single/legacy
 * recordings retain the previous uniform sampling. */
export function selectAnalysisFrames(frames: string[], meta: FrameMeta[] | undefined, limit = 20) {
  const alignedMeta = frames.map((_, index) => meta?.[index] ?? { cam: -1, ts: index * 30_000 });
  const budget = Number.isFinite(limit) ? Math.max(0, Math.min(20, Math.floor(limit))) : 20;
  const output = (indices: number[]) => ({
    frames: indices.map((index) => frames[index]),
    meta: indices.map((index) => alignedMeta[index]),
  });
  if (budget === 0) return output([]);
  if (frames.length <= budget) return { frames, meta: alignedMeta };
  const realCameras = new Set(alignedMeta.filter((entry) => entry.cam >= 0).map((entry) => entry.cam));
  if (realCameras.size <= 1) {
    return output(Array.from({ length: budget }, (_, index) => Math.floor(index * frames.length / budget)));
  }

  const ordered = frames.map((_, index) => index).sort((a, b) => alignedMeta[a].ts - alignedMeta[b].ts || a - b);
  const groups: number[][] = [];
  for (let position = 0; position < ordered.length;) {
    const start = position++;
    while (position < ordered.length && alignedMeta[ordered[position]].ts - alignedMeta[ordered[start]].ts <= 5000) position++;
    groups.push(ordered.slice(start, position));
  }
  const pairedGroups = groups.filter((group) =>
    new Set(group.filter((index) => alignedMeta[index].cam >= 0).map((index) => alignedMeta[index].cam)).size >= 2,
  );

  /** Time targets include both ends; restrict the search so indices stay unique. */
  const acrossTime = (items: number[][], count: number): number[][] => {
    if (count >= items.length) return items;
    if (count === 0) return [];
    const firstTs = alignedMeta[items[0][0]].ts;
    const lastTs = alignedMeta[items[items.length - 1][0]].ts;
    const picked: number[][] = [];
    let previous = -1;
    for (let slot = 0; slot < count; slot++) {
      const target = count === 1 ? firstTs : firstTs + (lastTs - firstTs) * slot / (count - 1);
      let best = previous + 1;
      for (let index = best + 1; index <= items.length - (count - slot); index++) {
        if (Math.abs(alignedMeta[items[index][0]].ts - target) < Math.abs(alignedMeta[items[best][0]].ts - target)) best = index;
      }
      picked.push(items[best]);
      previous = best;
    }
    return picked;
  };

  const selected = new Set<number>();
  // Unpaired recording endpoints must not disappear in a burst-only preview.
  if (!pairedGroups.includes(groups[0])) selected.add(ordered[0]);
  if (selected.size < budget && !pairedGroups.includes(groups[groups.length - 1])) selected.add(ordered[ordered.length - 1]);
  const usage = new Map<number, number>();
  const pairCount = Math.min(pairedGroups.length, Math.floor((budget - selected.size) / 2));
  for (const group of acrossTime(pairedGroups, pairCount)) {
    const byCamera = new Map<number, number>();
    for (const index of group) {
      const cam = alignedMeta[index].cam;
      if (cam >= 0 && !byCamera.has(cam)) byCamera.set(cam, index);
    }
    const endpoints = [ordered[0], ordered[ordered.length - 1]]
      .filter((index) => group.includes(index) && alignedMeta[index].cam >= 0);
    for (const index of endpoints) byCamera.set(alignedMeta[index].cam, index);
    const candidates = [...byCamera.values()];
    candidates.sort((a, b) => (usage.get(alignedMeta[a].cam) ?? 0) - (usage.get(alignedMeta[b].cam) ?? 0)
      || alignedMeta[a].cam - alignedMeta[b].cam);
    const pair = [...new Map([...endpoints, ...candidates]
      .map((index) => [alignedMeta[index].cam, index])).values()].slice(0, 2);
    for (const index of pair) {
      selected.add(index);
      usage.set(alignedMeta[index].cam, (usage.get(alignedMeta[index].cam) ?? 0) + 1);
    }
  }
  const remaining = ordered.filter((index) => !selected.has(index)).map((index) => [index]);
  for (const [index] of acrossTime(remaining, budget - selected.size)) selected.add(index);
  return output(ordered.filter((index) => selected.has(index)));
}

/**
 * Fehlt einer Abschlussanalyse die 2. Halbzeit? (Früher wurde sie dann simuliert; jetzt steht sie
 * als „nicht aufgezeichnet“ im Bericht.) Halbzeit-Zwischenstände und Live-Vorschauen zählen nie.
 */
export function isSecondHalfMissing(phase: unknown, jobKind: unknown, hasH2Recording: boolean): boolean {
  return phase !== "h1" && phase !== "live_partial"
    && jobKind !== "h1_intermediate" && jobKind !== "live_partial"
    && !hasH2Recording;
}