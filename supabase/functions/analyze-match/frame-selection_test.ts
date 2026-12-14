import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { selectAnalysisFrames, type FrameMeta } from "./frame-selection.ts";
import { detectSyncBursts } from "./frame-loader.ts";

function recording(cameras: number, moments = 180) {
  const frames: string[] = [];
  const meta: FrameMeta[] = [];
  for (let moment = 0; moment < moments; moment++) {
    for (let cam = 0; cam < cameras; cam++) {
      frames.push(`${moment}:${cam}`);
      meta.push({ cam, ts: moment * 30_000 });
    }
  }
  return { frames, meta };
}

function assertAligned(source: ReturnType<typeof recording>, selected: ReturnType<typeof selectAnalysisFrames>) {
  assert(selected.frames.length <= 20);
  assertEquals(new Set(selected.frames).size, selected.frames.length);
  assertEquals(selected.frames.length, selected.meta.length);
  selected.frames.forEach((frame, index) => {
    assertEquals(selected.meta[index], source.meta[source.frames.indexOf(frame)]);
  });
}

Deno.test("360 Frames: alte Auswahl verliert cam1; neue Auswahl liefert 10 Paare von Anfang bis Ende", () => {
  const source = recording(2);
  const oldIndices = Array.from({ length: 20 }, (_, index) => Math.floor(index * 360 / 20));
  const oldMeta = oldIndices.map((index) => source.meta[index]);
  assertEquals(new Set(oldMeta.map((entry) => entry.cam)), new Set([0]));
  assertEquals(detectSyncBursts(oldMeta).burstCount, 0);
  const selected = selectAnalysisFrames(source.frames, source.meta);
  assertAligned(source, selected);
  assertEquals(selected.frames.length, 20);
  assertEquals(selected.meta[0].ts, 0);
  assertEquals(selected.meta[19].ts, 179 * 30_000);
  assertEquals(selected.meta.filter((entry) => entry.cam === 0).length, 10);
  assertEquals(selected.meta.filter((entry) => entry.cam === 1).length, 10);
  assertEquals(detectSyncBursts(selected.meta).burstCount, 10);
  for (let index = 0; index < 20; index += 2) {
    assertEquals(selected.meta[index].ts, selected.meta[index + 1].ts);
    assert(selected.meta[index].cam !== selected.meta[index + 1].cam);
  }
});

for (const cameras of [3, 4]) {
  Deno.test(`${cameras} Kameras: 10 synchrone Paare, faire Verteilung und volle Zeitabdeckung`, () => {
    const source = recording(cameras);
    const selected = selectAnalysisFrames(source.frames, source.meta);
    assertAligned(source, selected);
    assertEquals(selected.frames.length, 20);
    assertEquals(detectSyncBursts(selected.meta).burstCount, 10);
    const counts = Array.from({ length: cameras }, (_, cam) => selected.meta.filter((entry) => entry.cam === cam).length);
    assert(Math.max(...counts) - Math.min(...counts) <= 1);
    assertEquals(selected.meta[0].ts, 0);
    assertEquals(selected.meta[19].ts, 179 * 30_000);
  });
}

Deno.test("Gemischte Aufnahmen: einzelne Randbilder behalten, asynchrone Kameras nicht als Paare ausgeben", () => {
  const source = recording(2, 20);
  source.frames.unshift("start-single");
  source.meta.unshift({ cam: 0, ts: -30_000 });
  source.frames.push("end-single");
  source.meta.push({ cam: 1, ts: 630_000 });
  // Every other cam1 frame is outside the 5s sync window.
  source.meta.forEach((entry, index) => {
    if (entry.cam === 1 && index % 4 === 0) entry.ts += 6000;
  });
  const selected = selectAnalysisFrames(source.frames, source.meta);
  assertAligned(source, selected);
  assertEquals(selected.frames.length, 20);
  assertEquals(selected.frames[0], "start-single");
  assertEquals(selected.frames[19], "end-single");
  assertEquals(detectSyncBursts(selected.meta).burstCount, 9);
});

Deno.test("Versetzte Aufnahmen bis einschließlich 5s behalten synchrone Paare", () => {
  const source = recording(2);
  source.meta.forEach((entry) => { if (entry.cam === 1) entry.ts += 5000; });
  const selected = selectAnalysisFrames(source.frames, source.meta);
  assertAligned(source, selected);
  assertEquals(detectSyncBursts(selected.meta).burstCount, 10);
  for (let index = 0; index < 20; index += 2) {
    assertEquals(selected.meta[index + 1].ts - selected.meta[index].ts, 5000);
  }
});

Deno.test("Vier versetzte Kameras behalten den echten ersten und letzten Zeitstempel", () => {
  const source = recording(4);
  source.meta.forEach((entry) => { entry.ts += entry.cam * 1000; });
  const before = JSON.stringify(source);
  const selected = selectAnalysisFrames(source.frames, source.meta);
  assertAligned(source, selected);
  assertEquals(selected.meta[0].ts, 0);
  assertEquals(selected.meta[19].ts, 179 * 30_000 + 3000);
  assertEquals(detectSyncBursts(selected.meta).burstCount, 10);
  assertEquals(JSON.stringify(source), before);
});

Deno.test("Kameras ohne Synchronität erzeugen keine falschen Paare; harte Obergrenze bleibt 20", () => {
  const source = recording(2);
  source.meta.forEach((entry) => { if (entry.cam === 1) entry.ts += 6000; });
  const selected = selectAnalysisFrames(source.frames, source.meta, 100);
  assertAligned(source, selected);
  assertEquals(selected.frames.length, 20);
  assertEquals(selected.meta[0].ts, 0);
  assertEquals(selected.meta[19].ts, 179 * 30_000 + 6000);
  assertEquals(detectSyncBursts(selected.meta).burstCount, 0);
});

for (const cam of [-1, 0]) {
  Deno.test(`Einzel-/Legacy-Kamera ${cam}: bisherige gleichmäßige Auswahl unverändert`, () => {
    const source = recording(1);
    source.meta.forEach((entry) => { entry.cam = cam; });
    const selected = selectAnalysisFrames(source.frames, cam < 0 ? undefined : source.meta);
    assertEquals(selected.frames, Array.from({ length: 20 }, (_, index) => source.frames[index * 9]));
    assertEquals(selected.meta, Array.from({ length: 20 }, (_, index) => ({ cam, ts: index * 9 * 30_000 })));
    assertEquals(detectSyncBursts(selected.meta).burstCount, 0);
  });
}

Deno.test("Kurze und leere Aufnahmen bleiben vollständig, kleine Budgets überschreiten das Limit nicht", () => {
  const short = recording(2, 3);
  assertEquals(selectAnalysisFrames(short.frames, short.meta), short);
  assertEquals(selectAnalysisFrames([], undefined), { frames: [], meta: [] });
  const source = recording(2);
  for (const limit of [0, 1, 5, 19, 20]) {
    const selected = selectAnalysisFrames(source.frames, source.meta, limit);
    assertAligned(source, selected);
    assertEquals(selected.frames.length, limit);
  }
});