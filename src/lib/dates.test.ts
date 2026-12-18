import { describe, expect, it } from "vitest";
import { calendarDaysUntil, localDateString } from "./dates";

describe("dates", () => {
  it("nutzt das lokale Datum statt UTC", () => {
    // 00:30 Uhr lokale Zeit am 19.12. – in UTC wäre das je nach Zone noch der 18.12.
    const justAfterMidnight = new Date(2026, 11, 19, 0, 30);
    expect(localDateString(justAfterMidnight)).toBe("2026-12-19");
  });

  it("zählt Kalendertage unabhängig von der Uhrzeit", () => {
    const evening = new Date(2026, 11, 18, 23, 50);
    expect(calendarDaysUntil("2026-12-18", evening)).toBe(0);
    expect(calendarDaysUntil("2026-12-19", evening)).toBe(1);
    expect(calendarDaysUntil("2026-12-17", evening)).toBe(-1);
    expect(calendarDaysUntil("2027-01-01", evening)).toBe(14);
  });

  it("liefert null bei ungültigem Datum", () => {
    expect(calendarDaysUntil("bald")).toBeNull();
  });
});
