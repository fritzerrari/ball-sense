import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it("lässt Pfade innerhalb der App durch", () => {
    expect(safeRedirectPath("/matches/123?tab=bericht#top")).toBe("/matches/123?tab=bericht#top");
    expect(safeRedirectPath("/player-portal")).toBe("/player-portal");
  });

  it("fällt ohne Ziel auf das Dashboard zurück", () => {
    expect(safeRedirectPath(null)).toBe("/dashboard");
    expect(safeRedirectPath("")).toBe("/dashboard");
    expect(safeRedirectPath(undefined, "/start")).toBe("/start");
  });

  it("blockt fremde Seiten", () => {
    expect(safeRedirectPath("//evil.example/login")).toBe("/dashboard");
    expect(safeRedirectPath("/\\evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("https://evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/dashboard");
    expect(safeRedirectPath("/\t/evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("/\n/evil.example")).toBe("/dashboard");
  });

  it("verhindert die Schleife zurück auf /login", () => {
    expect(safeRedirectPath("/login")).toBe("/dashboard");
    expect(safeRedirectPath("/login?redirect=/x")).toBe("/dashboard");
    expect(safeRedirectPath("/loginhilfe")).toBe("/loginhilfe");
  });
});
