import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { mirrorSecondHalfFrames } from "./side-swap.ts";

const H2 = Date.parse("2026-12-19T11:00:00.000Z");

Deno.test("Seitenwechsel: nur Bilder der 2. Halbzeit werden gespiegelt", () => {
  const frames = [
    { frame_ts: H2 - 60_000, players: [{ x: 20 }], ball: { x: 30 } },
    { frame_ts: H2 + 60_000, players: [{ x: 20 }], ball: { x: 30 } },
  ];
  assertEquals(mirrorSecondHalfFrames(frames, H2), 1);
  assertEquals(frames[0].players[0].x, 20);
  assertEquals(frames[0].ball.x, 30);
  assertEquals(frames[1].players[0].x, 80);
  assertEquals(frames[1].ball.x, 70);
});

Deno.test("Seitenwechsel: ohne Zeiten wie bisher alles spiegeln", () => {
  const frames = [{ players: [{ x: 10 }], ball: { x: 40 } }, { frame_ts: 30_000, players: [{ x: 10 }] }];
  assertEquals(mirrorSecondHalfFrames(frames, NaN), 2);
  assertEquals(frames[0].players[0].x, 90);
  assertEquals(mirrorSecondHalfFrames(frames, H2), 2); // künstliche Zeitstempel → keine Zeitinfo
});
