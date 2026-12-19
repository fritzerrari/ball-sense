/**
 * Prüft das Analyse-Ergebnis „coverage“ (aus analyze-match/coverage.ts), bevor
 * der Bericht es zeigt. Fehlerhafte oder alte Daten führen zu `null` statt zu
 * einem abgestürzten Spielbericht.
 */

export interface CoverageWindowView {
  half: 0 | 1 | 2;
  from_min: number;
  to_min: number;
  nominal_end: number | null;
  status: "overview" | "partial" | "patchy" | "none";
  note: string;
}

export interface CoverageView {
  windows: CoverageWindowView[];
  cameras: Array<{ cam: number; role: string; label: string | null; frames: number; minutes: number }>;
  summary: {
    total_min: number;
    overview_min: number;
    tactics: "belastbar" | "vorläufig" | "unsicher";
    positions_basis?: "overview" | "partial" | "none";
    text: string;
  };
}

const STATUSES = new Set(["overview", "partial", "patchy", "none"]);
const TACTICS = new Set(["belastbar", "vorläufig", "unsicher"]);

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function normalizeCoverageResult(raw: unknown): CoverageView | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.windows)) return null;
  const windows: CoverageWindowView[] = [];
  for (const entry of r.windows) {
    if (!entry || typeof entry !== "object") continue;
    const w = entry as Record<string, unknown>;
    const from = num(w.from_min);
    const to = num(w.to_min);
    const half = w.half === 1 || w.half === 2 ? w.half : 0;
    if (from === null || to === null || to <= from || typeof w.status !== "string" || !STATUSES.has(w.status)) continue;
    windows.push({
      half,
      from_min: from,
      to_min: to,
      nominal_end: num(w.nominal_end),
      status: w.status as CoverageWindowView["status"],
      note: typeof w.note === "string" ? w.note.slice(0, 200) : "",
    });
  }
  const s = (r.summary && typeof r.summary === "object" ? r.summary : {}) as Record<string, unknown>;
  const tactics = typeof s.tactics === "string" && TACTICS.has(s.tactics) ? s.tactics as CoverageView["summary"]["tactics"] : "unsicher";
  const cameras = (Array.isArray(r.cameras) ? r.cameras : [])
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({
      cam: num(c.cam) ?? 0,
      role: typeof c.role === "string" ? c.role : "unknown",
      label: typeof c.label === "string" && c.label.trim() ? c.label.trim().slice(0, 60) : null,
      frames: num(c.frames) ?? 0,
      minutes: num(c.minutes) ?? 0,
    }));
  return {
    windows,
    cameras,
    summary: {
      total_min: num(s.total_min) ?? 0,
      overview_min: num(s.overview_min) ?? 0,
      tactics,
      ...(s.positions_basis === "overview" || s.positions_basis === "partial" || s.positions_basis === "none"
        ? { positions_basis: s.positions_basis }
        : {}),
      text: typeof s.text === "string" ? s.text.slice(0, 200) : "",
    },
  };
}

/** „1.–15.“, „31.–45.+“, „46.–60.“ (Fußball-Zählweise). */
export function windowLabel(w: Pick<CoverageWindowView, "from_min" | "to_min" | "nominal_end">): string {
  const to = w.nominal_end !== null && w.to_min > w.nominal_end ? `${w.nominal_end}.+` : `${w.to_min}.`;
  return `${w.from_min + 1}.–${to}`;
}
