/**
 * Kader-Ansicht: Spieler nach Mannschaftsteil gruppieren, suchen, sortieren.
 * Reine Funktionen, damit die Logik ohne Oberfläche getestet werden kann.
 */

export type SquadLine = "tor" | "abwehr" | "mittelfeld" | "sturm" | "offen";
export type SquadFilter = "all" | SquadLine | "consent" | "inactive";
export type SquadSort = "number" | "name";
export type ConsentKey = "granted" | "denied" | "unknown";

export const LINE_ORDER: SquadLine[] = ["tor", "abwehr", "mittelfeld", "sturm", "offen"];

export const LINE_LABEL: Record<SquadLine, string> = {
  tor: "Tor",
  abwehr: "Abwehr",
  mittelfeld: "Mittelfeld",
  sturm: "Sturm",
  offen: "Ohne Position",
};

// Deutsche Kürzel aus dem Formular plus englische aus älteren Importen.
const LINE_BY_POSITION: Record<string, SquadLine> = {
  TW: "tor", GK: "tor",
  IV: "abwehr", LV: "abwehr", RV: "abwehr", LIV: "abwehr", RIV: "abwehr",
  DEF: "abwehr", CB: "abwehr", LB: "abwehr", RB: "abwehr",
  ZDM: "mittelfeld", ZM: "mittelfeld", LM: "mittelfeld", RM: "mittelfeld", ZOM: "mittelfeld",
  MID: "mittelfeld", CM: "mittelfeld", DM: "mittelfeld", AM: "mittelfeld",
  LA: "sturm", RA: "sturm", ST: "sturm", HS: "sturm",
  FWD: "sturm", LW: "sturm", RW: "sturm", CF: "sturm",
};

export interface SquadPlayer {
  id: string;
  name: string;
  number: number | null;
  position: string | null;
  active: boolean | null;
  tracking_consent_status?: string | null;
}

export interface SquadGroup<P extends SquadPlayer = SquadPlayer> {
  key: SquadLine | "consent" | "inactive";
  label: string;
  players: P[];
}

export function lineOf(position: string | null | undefined): SquadLine {
  if (!position) return "offen";
  return LINE_BY_POSITION[position.trim().toUpperCase()] ?? "offen";
}

export function consentKey(status: string | null | undefined): ConsentKey {
  return status === "granted" || status === "denied" ? status : "unknown";
}

function fold(text: string): string {
  return text
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Name (ohne Rücksicht auf Umlaute) oder Rückennummer („10“ oder „#10“). */
export function matchesSearch(player: SquadPlayer, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  const digits = q.replace(/^#/, "");
  if (/^\d{1,3}$/.test(digits)) {
    return player.number === Number(digits) || fold(player.name).includes(fold(q));
  }
  return fold(player.name).includes(fold(q));
}

export function sortPlayers<P extends SquadPlayer>(players: P[], by: SquadSort): P[] {
  return [...players].sort((a, b) => {
    if (by === "number") {
      const an = a.number ?? Number.POSITIVE_INFINITY;
      const bn = b.number ?? Number.POSITIVE_INFINITY;
      if (an !== bn) return an - bn;
    }
    return a.name.localeCompare(b.name, "de-DE");
  });
}

const isActive = (p: SquadPlayer) => p.active !== false;

export function squadCounts(players: SquadPlayer[]): Record<SquadFilter, number> {
  const counts: Record<SquadFilter, number> = {
    all: 0, tor: 0, abwehr: 0, mittelfeld: 0, sturm: 0, offen: 0, consent: 0, inactive: 0,
  };
  for (const p of players) {
    if (!isActive(p)) {
      counts.inactive += 1;
      continue;
    }
    counts.all += 1;
    counts[lineOf(p.position)] += 1;
    if (consentKey(p.tracking_consent_status) !== "granted") counts.consent += 1;
  }
  return counts;
}

/**
 * Gruppen für die Liste. „Alle“ zeigt aktive Spieler nach Mannschaftsteil und
 * hängt nicht aktive als eigene Gruppe an. Leere Gruppen fallen weg.
 */
export function buildSquadGroups<P extends SquadPlayer>(
  players: P[],
  { filter, search, sortBy }: { filter: SquadFilter; search: string; sortBy: SquadSort },
): SquadGroup<P>[] {
  const found = players.filter((p) => matchesSearch(p, search));
  const active = found.filter(isActive);
  const inactive = found.filter((p) => !isActive(p));

  const groups: SquadGroup<P>[] = [];
  if (filter === "all") {
    for (const line of LINE_ORDER) {
      const inLine = active.filter((p) => lineOf(p.position) === line);
      if (inLine.length) groups.push({ key: line, label: LINE_LABEL[line], players: sortPlayers(inLine, sortBy) });
    }
    if (inactive.length) groups.push({ key: "inactive", label: "Nicht aktiv", players: sortPlayers(inactive, sortBy) });
  } else if (filter === "consent") {
    const open = active.filter((p) => consentKey(p.tracking_consent_status) !== "granted");
    if (open.length) groups.push({ key: "consent", label: "Einwilligung offen oder abgelehnt", players: sortPlayers(open, sortBy) });
  } else if (filter === "inactive") {
    if (inactive.length) groups.push({ key: "inactive", label: "Nicht aktiv", players: sortPlayers(inactive, sortBy) });
  } else {
    const inLine = active.filter((p) => lineOf(p.position) === filter);
    if (inLine.length) groups.push({ key: filter, label: LINE_LABEL[filter], players: sortPlayers(inLine, sortBy) });
  }
  return groups;
}

/** Wer trägt die Nummer schon? (für den Hinweis im Formular) */
export function numberTakenBy<P extends SquadPlayer>(players: P[], number: number | null, exceptId?: string | null): P | undefined {
  if (number === null || !Number.isFinite(number)) return undefined;
  return players.find((p) => p.number === number && p.id !== exceptId && isActive(p));
}
