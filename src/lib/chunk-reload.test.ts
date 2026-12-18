import { describe, expect, it } from "vitest";
import { isChunkLoadError, reloadOnceForChunkError } from "./chunk-reload";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe("chunk-reload", () => {
  it("erkennt Ladefehler von Code-Teilen in Chrome, Safari und Firefox", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/a.js"))).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new Error("error loading dynamically imported module"))).toBe(true);
    expect(isChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
  });

  it("lädt höchstens einmal pro Minute neu", () => {
    const storage = memoryStorage();
    expect(reloadOnceForChunkError(1_000_000, storage)).toBe(true);
    expect(reloadOnceForChunkError(1_030_000, storage)).toBe(false);
    expect(reloadOnceForChunkError(1_070_000, storage)).toBe(true);
    expect(reloadOnceForChunkError(1_000_000, null)).toBe(false);
  });
});
