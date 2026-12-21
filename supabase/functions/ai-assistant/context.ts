/**
 * Vereinskontext für den KI Co-Trainer, ohne Seiteneffekte (testbar).
 *
 * Grundsatz: Die App macht Einzelfotos im Abstand von 15–60 Sekunden. Laufstrecken, Sprints,
 * Tempo, Pässe oder Zweikämpfe lassen sich daraus nicht messen; solche Werte gehen deshalb
 * nicht in den Kontext. Verlässlich sind Ergebnisse, Aufstellungen und die eingetragenen Ereignisse.
 * "home" ist immer der eigene Verein (matches.home_club_id).
 */

export type CtxPlayer = { id: string; name: string; number: number | null; position: string | null; active: boolean | null };
export type CtxMatch = {
  id: string;
  date: string | null;
  status: string | null;
  away_club_name: string | null;
  home_score: number | null;
  away_score: number | null;
  home_formation: string | null;
  away_formation: string | null;
};
export type CtxEvent = {
  match_id: string;
  minute: number | null;
  event_type: string;
  team: string | null;
  player_name: string | null;
  related_player_name: string | null;
};
export type CtxLineup = {
  team: string | null;
  starting: boolean | null;
  shirt_number: number | null;
  player_name: string | null;
  players?: { name: string | null; number: number | null; position: string | null } | null;
};
export type CtxTeamStat = { team: string | null; possession_pct: number | null };

const LABEL: Record<string, string> = {
  goal: "Tor",
  own_goal: "Eigentor",
  conceded_goal: "Gegentor",
  assist: "Vorlage",
  shot: "Schuss",
  shot_on_target: "Schuss aufs Tor",
  blocked_shot: "geblockter Schuss",
  save: "Parade",
  corner: "Ecke",
  free_kick: "Freistoß",
  penalty: "Elfmeter",
  foul: "Foul",
  yellow_card: "Gelbe Karte",
  yellow_red_card: "Gelb-Rot",
  red_card: "Rote Karte",
  offside: "Abseits",
  substitution: "Wechsel",
  injury: "Verletzung",
  counter_attack: "Konter",
  set_piece: "Standard",
  throw_in: "Einwurf",
  handball: "Handspiel",
  clearance: "Klärung",
  bad_pass: "Fehlpass",
  lost_duel: "Zweikampf verloren",
  won_duel: "Zweikampf gewonnen",
  dribble: "Dribbling",
  cross: "Flanke",
  drink_break: "Trinkpause",
  player_deactivated: "Spieler raus",
};

/** Zähler je Spiel, in dieser Reihenfolge. */
const COUNTED: [string, string][] = [
  ["shot", "Schüsse"],
  ["shot_on_target", "aufs Tor"],
  ["corner", "Ecken"],
  ["foul", "Fouls"],
  ["yellow_card", "Gelbe Karten"],
  ["red_card", "Rote Karten"],
];

const side = (team: string | null) => (team === "home" ? "wir" : team === "away" ? "Gegner" : "?");
const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function resultLetter(us: number, them: number) {
  return us > them ? "Sieg" : us < them ? "Niederlage" : "Unentschieden";
}

function matchLine(m: CtxMatch, events: CtxEvent[]): string {
  const parts = [`- ${m.date ?? "?"} gegen ${clean(m.away_club_name) || "Gegner"}`];
  if (typeof m.home_score === "number" && typeof m.away_score === "number") {
    parts.push(`${m.home_score}:${m.away_score} (${resultLetter(m.home_score, m.away_score)})`);
  } else {
    parts.push(m.status === "done" ? "ohne eingetragenes Ergebnis" : `Status ${m.status ?? "?"}`);
  }
  if (m.home_formation) parts.push(`Grundordnung laut Fotoanalyse ${m.home_formation}`);
  const counts = COUNTED.map(([type, label]) => {
    const us = events.filter((e) => e.event_type === type && e.team === "home").length;
    const them = events.filter((e) => e.event_type === type && e.team === "away").length;
    return us + them > 0 ? `${label} ${us}:${them}` : null;
  }).filter(Boolean);
  if (counts.length) parts.push(`eingetragen: ${counts.join(", ")}`);
  return parts.join(", ");
}

/** Tore, Vorlagen und Karten je Spieler aus den eingetragenen Ereignissen. */
export function playerTallies(events: CtxEvent[]): string[] {
  const tally = new Map<string, { goals: number; assists: number; yellow: number; red: number }>();
  const get = (name: string) => {
    const key = clean(name);
    const entry = tally.get(key) ?? { goals: 0, assists: 0, yellow: 0, red: 0 };
    tally.set(key, entry);
    return entry;
  };
  const ours = events.filter((e) => e.team === "home");
  for (const e of ours) {
    const name = clean(e.player_name);
    if (e.event_type === "goal") {
      if (name) get(name).goals += 1;
      const helper = clean(e.related_player_name);
      if (helper && helper !== name) get(helper).assists += 1;
    } else if (e.event_type === "assist" && name) {
      // Dieselbe Vorlage kann am Tor und als eigenes Ereignis stehen: nur einmal zählen.
      const duplicate = ours.some(
        (g) =>
          g.event_type === "goal" &&
          g.match_id === e.match_id &&
          clean(g.related_player_name) === name &&
          Math.abs((g.minute ?? 0) - (e.minute ?? 0)) <= 1,
      );
      if (!duplicate) get(name).assists += 1;
    } else if (e.event_type === "yellow_card" && name) get(name).yellow += 1;
    else if ((e.event_type === "red_card" || e.event_type === "yellow_red_card") && name) get(name).red += 1;
  }
  return [...tally.entries()]
    .filter(([, t]) => t.goals + t.assists + t.yellow + t.red > 0)
    .sort((a, b) => b[1].goals - a[1].goals || b[1].assists - a[1].assists || a[0].localeCompare(b[0], "de"))
    .map(([name, t]) => {
      const parts = [`${t.goals} ${t.goals === 1 ? "Tor" : "Tore"}`, `${t.assists} ${t.assists === 1 ? "Vorlage" : "Vorlagen"}`];
      if (t.yellow) parts.push(`${t.yellow}× Gelb`);
      if (t.red) parts.push(`${t.red}× Rot`);
      return `- ${name}: ${parts.join(", ")}`;
    });
}

export function formatClubContext(input: {
  club: { name: string | null; league: string | null } | null;
  players: CtxPlayer[];
  matches: CtxMatch[];
  events: CtxEvent[];
  latest: { match: CtxMatch; lineups: CtxLineup[]; teamStats: CtxTeamStat[] } | null;
}): string {
  const { club, players, matches, events, latest } = input;
  const byMatch = new Map<string, CtxEvent[]>();
  for (const e of events) byMatch.set(e.match_id, [...(byMatch.get(e.match_id) ?? []), e]);

  const lines: string[] = [];
  lines.push("--- VEREINSDATEN ---");
  lines.push(`Verein: ${clean(club?.name) || "unbekannt"}`);
  lines.push(`Liga: ${clean(club?.league) || "nicht angegeben"}`);
  lines.push("");
  lines.push(`KADER (${players.length} Spieler):`);
  lines.push(
    players.length
      ? players.map((p) => `- #${p.number ?? "?"} ${clean(p.name)} (${p.position || "ohne Position"})${p.active === false ? ", inaktiv" : ""}`).join("\n")
      : "Noch kein Kader angelegt.",
  );
  lines.push("");
  lines.push(`LETZTE SPIELE (${matches.length}, neuestes zuerst):`);
  lines.push(matches.length ? matches.map((m) => matchLine(m, byMatch.get(m.id) ?? [])).join("\n") : "Noch keine Spiele.");
  lines.push("");
  lines.push("TORE, VORLAGEN UND KARTEN AUS DEN EINGETRAGENEN EREIGNISSEN (diese Spiele):");
  const tallies = playerTallies(events);
  lines.push(tallies.length ? tallies.join("\n") : "Keine Torschützen oder Karten eingetragen.");

  if (latest) {
    const m = latest.match;
    const ourLineup = latest.lineups.filter((l) => l.team === "home");
    const latestEvents = [...(byMatch.get(m.id) ?? [])].sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0));
    const possession = latest.teamStats.find((t) => t.team === "home")?.possession_pct;
    lines.push("");
    lines.push(`--- LETZTES ABGESCHLOSSENES SPIEL: ${m.date ?? "?"} gegen ${clean(m.away_club_name) || "Gegner"} ---`);
    if (typeof m.home_score === "number" && typeof m.away_score === "number") lines.push(`Ergebnis: ${m.home_score}:${m.away_score}`);
    if (m.home_formation || m.away_formation) {
      lines.push(`Grundordnung laut Fotoanalyse (kann falsch sein): wir ${m.home_formation ?? "?"}, Gegner ${m.away_formation ?? "?"}`);
    }
    if (typeof possession === "number") lines.push(`Ballbesitz, grob aus Fotos geschätzt: ${Math.round(possession)} % für uns`);
    lines.push("Aufstellung:");
    lines.push(
      ourLineup.length
        ? ourLineup
            .map((l) => `- #${l.shirt_number ?? l.players?.number ?? "?"} ${clean(l.players?.name ?? l.player_name) || "?"} (${l.players?.position ?? "?"}), ${l.starting ? "Startelf" : "Bank"}`)
            .join("\n")
        : "Keine Aufstellung eingetragen.",
    );
    lines.push("Ereignisse:");
    lines.push(
      latestEvents.length
        ? latestEvents
            .map((e) => {
              const who = [clean(e.player_name), clean(e.related_player_name)].filter(Boolean).join(" / ");
              return `- ${e.minute ?? "?"}. Min, ${side(e.team)}: ${LABEL[e.event_type] ?? e.event_type}${who ? `, ${who}` : ""}`;
            })
            .join("\n")
        : "Keine Ereignisse eingetragen.",
    );
  }

  lines.push("");
  lines.push("DATENLAGE:");
  lines.push("- Ergebnisse, Aufstellungen und Ereignisse hat der Trainer eingetragen. Sie sind die verlässlichste Grundlage.");
  lines.push("- Grundordnung und Ballbesitz stammen aus einzelnen Fotos im Abstand von 15 bis 60 Sekunden und können falsch sein.");
  lines.push("- Laufstrecken, Sprints und Tempo werden nicht gemessen. Pässe und Zweikämpfe gibt es nur, soweit sie als Ereignis eingetragen sind.");
  lines.push("--- ENDE VEREINSDATEN ---");
  return lines.join("\n");
}
