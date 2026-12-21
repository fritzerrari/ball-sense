import { describe, expect, it } from "vitest";
import { normalizeHexColor } from "./club-theme";

describe("normalizeHexColor", () => {
  it("vereinheitlicht gültige Hex-Farben", () => {
    expect(normalizeHexColor("#ABC")).toBe("#aabbcc");
    expect(normalizeHexColor(" 1F6F43 ")).toBe("#1f6f43");
  });
  it("lehnt alles andere ab", () => {
    expect(normalizeHexColor("#auto")).toBeNull();
    expect(normalizeHexColor("red; background:url(x)")).toBeNull();
    expect(normalizeHexColor("")).toBeNull();
    expect(normalizeHexColor(null)).toBeNull();
  });
});
