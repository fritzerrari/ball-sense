/**
 * Rollen für Handys beim Spiel. Der Helfer wählt beim Beitritt, was er heute macht;
 * Analyse und Trainer-Übersicht richten sich danach.
 */

export type CameraRole = "overview" | "scenes" | "events";

export interface RoleCopy {
  role: CameraRole;
  title: string;
  short: string;
  description: string;
  /** Drei Schritte, in 20 Sekunden lesbar. */
  steps: [string, string, string];
}

export const ROLE_COPY: Record<CameraRole, RoleCopy> = {
  overview: {
    role: "overview",
    title: "Ganzes Feld filmen",
    short: "Hauptkamera",
    description: "Handy fest an Zaun, Stativ oder Tribüne. Daraus entstehen Taktik und Positionen.",
    steps: [
      "Querformat, so hoch wie möglich, etwa auf Höhe der Mittellinie.",
      "Beide Tore müssen ins Bild. Wenn möglich 0,5× Weitwinkel einschalten.",
      "Danach nicht mehr bewegen. Zoomen und Schwenken verfälscht die Taktik.",
    ],
  },
  scenes: {
    role: "scenes",
    title: "Mein Kind und Szenen",
    short: "Eltern-Kamera",
    description: "Du darfst schwenken und zoomen. Deine Bilder zählen für Szenen, nicht für die Taktik.",
    steps: [
      "Querformat und ruhig halten. Lieber langsam schwenken als hektisch.",
      "Kurz weg? Handy einfach einstecken: Die Aufnahme pausiert von selbst und läuft weiter, sobald du wieder filmst.",
      "Zur 2. Halbzeit vibriert dein Handy. Dann einmal tippen.",
    ],
  },
  events: {
    role: "events",
    title: "Statistik führen",
    short: "Statistik-Platz",
    description: "Kein Filmen. Du tippst Tore, Ecken, Fouls, Karten und Wechsel und bestätigst, was andere melden.",
    steps: [
      "Den Bildschirm anlassen. Die Spielminute kommt vom Trainer.",
      "Erst Mannschaft, dann Ereignis tippen. Ohne Netz wird es gemerkt und später gesendet.",
      "Falsch getippt? In der Liste löschen. Meldungen anderer Handys mit dem Haken bestätigen.",
    ],
  },
};

export const ROLE_ORDER: CameraRole[] = ["overview", "scenes", "events"];

export function isCameraRole(value: unknown): value is CameraRole {
  return value === "overview" || value === "scenes" || value === "events";
}

export function roleLabel(role: CameraRole | null | undefined, fallback = "Helfer-Kamera"): string {
  return role ? ROLE_COPY[role].short : fallback;
}

/**
 * Datenschutz-Hinweis für Helfer. Beschreibt nur, was das System heute wirklich
 * tut (Standbilder, kein Ton, kein Video vom Helfer-Handy).
 */
export const HELPER_PRIVACY_NOTE =
  "Dein Handy schickt nur Standbilder für die Spielanalyse, kein Video und keinen Ton. " +
  "Die Bilder sieht das Trainerteam des Vereins. Nichts davon wird an andere Eltern weitergegeben.";
