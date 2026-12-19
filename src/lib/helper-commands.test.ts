import { describe, expect, it } from "vitest";
import { extractCommands, takeFresh } from "./helper-commands";

describe("Helfer-Befehle", () => {
  it("liest neue Listen und alte Einzelwörter", () => {
    expect(extractCommands({ commands: [{ c: "ping", at: 5 }, { c: "start", at: 3 }, { c: "hack", at: 9 }] }))
      .toEqual([{ c: "start", at: 3 }, { c: "ping", at: 5 }]);
    expect(extractCommands({ command: "stop" }, 42)).toEqual([{ c: "stop", at: 42 }]);
    expect(extractCommands({ command: "rm -rf" })).toEqual([]);
    expect(extractCommands(null)).toEqual([]);
  });

  it("führt jeden Befehl nur einmal aus", () => {
    const first = takeFresh([{ c: "halftime", at: 10 }, { c: "start", at: 11 }], 0);
    expect(first.fresh.map((e) => e.c)).toEqual(["halftime", "start"]);
    const again = takeFresh([{ c: "halftime", at: 10 }, { c: "start", at: 11 }, { c: "ping", at: 12 }], first.lastSeenAt);
    expect(again.fresh.map((e) => e.c)).toEqual(["ping"]);
    expect(again.lastSeenAt).toBe(12);
  });
});
