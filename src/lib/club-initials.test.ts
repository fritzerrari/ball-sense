import { describe, expect, it } from "vitest";
import { clubInitials } from "./club-initials";

describe("clubInitials", () => {
  it("überspringt Vereinsformen und Altersklassen", () => {
    expect(clubInitials("SV Viktoria Aschaffenburg")).toBe("VA");
    expect(clubInitials("Kickers Offenbach U19")).toBe("KO");
    expect(clubInitials("1. FC Köln")).toBe("K");
    expect(clubInitials("Eintracht Frankfurt U19")).toBe("EF");
  });

  it("fällt auf alle Wörter zurück, wenn nur Vereinsformen übrig sind", () => {
    expect(clubInitials("FC")).toBe("F");
  });

  it("liefert ein Fragezeichen ohne Namen", () => {
    expect(clubInitials(null)).toBe("?");
    expect(clubInitials("")).toBe("?");
  });
});
