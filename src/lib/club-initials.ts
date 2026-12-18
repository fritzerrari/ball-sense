// Kürzel für Vereine ohne Logo, z. B. "SV Viktoria Aschaffenburg" -> "VA".
// Vereinsformen (SV, FC, TSV …) und Altersklassen (U19) zählen nicht als Namensbestandteil.
const IGNORED = new Set([
  "sv", "fc", "tsv", "sc", "vfb", "vfl", "vfr", "tus", "sg", "fsv", "sv.", "fc.", "ev", "e.v.", "jsg", "spvgg",
  "tsg", "ssv", "djk", "1.", "1", "fk", "bsc", "bc",
]);

export function clubInitials(name: string | null | undefined, max = 2): string {
  const words = (name ?? "")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .filter((w) => !/^u\d{1,2}$/i.test(w) && !/^\d+\.?$/.test(w));
  const meaningful = words.filter((w) => !IGNORED.has(w.toLowerCase()));
  const source = meaningful.length > 0 ? meaningful : words;
  const letters = source.map((w) => w.replace(/[^\p{L}]/gu, "").charAt(0)).filter(Boolean);
  return letters.slice(0, max).join("").toUpperCase() || "?";
}
