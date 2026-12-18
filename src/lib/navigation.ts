import { Home, Swords, Users, Trophy, Settings, type LucideIcon } from "lucide-react";

// Fünf Bereiche statt 13 gleichrangiger Menüpunkte. Jeder Bereich hat eine Startseite
// und wenige Unterseiten; Detailseiten (z. B. ein Spielbericht) gehören zum Bereich.

export interface NavItem {
  label: string;
  href: string;
  adminOnly?: boolean;
}

export interface NavArea {
  key: "start" | "spiele" | "team" | "saison" | "verein";
  label: string;
  icon: LucideIcon;
  href: string;
  /** Pfad-Anfänge, die zu diesem Bereich gehören. */
  prefixes: string[];
  items: NavItem[];
}

export const NAV_AREAS: NavArea[] = [
  {
    key: "start",
    label: "Start",
    icon: Home,
    href: "/dashboard",
    prefixes: ["/dashboard", "/inbox", "/assistant"],
    items: [
      { label: "Übersicht", href: "/dashboard" },
      { label: "Hinweise", href: "/inbox" },
      { label: "Co-Trainer fragen", href: "/assistant" },
    ],
  },
  {
    key: "spiele",
    label: "Spiele",
    icon: Swords,
    href: "/matches",
    prefixes: ["/matches", "/match-prep"],
    items: [
      { label: "Alle Spiele", href: "/matches" },
      { label: "Vorbereitung", href: "/match-prep" },
    ],
  },
  {
    key: "team",
    label: "Team",
    icon: Users,
    href: "/players",
    prefixes: ["/players"],
    items: [
      { label: "Kader", href: "/players" },
      { label: "Vergleich", href: "/players/compare" },
    ],
  },
  {
    key: "saison",
    label: "Saison",
    icon: Trophy,
    href: "/season",
    prefixes: ["/season", "/trends"],
    items: [
      { label: "Übersicht", href: "/season" },
      { label: "Trends", href: "/trends" },
      { label: "Rückblick", href: "/season/wrapped" },
    ],
  },
  {
    key: "verein",
    label: "Verein",
    icon: Settings,
    href: "/settings",
    prefixes: ["/settings", "/fields", "/admin"],
    items: [
      { label: "Einstellungen", href: "/settings" },
      { label: "Plätze", href: "/fields" },
      { label: "Admin", href: "/admin", adminOnly: true },
    ],
  },
];

/** Hilfe-Seiten liegen außerhalb des App-Rahmens (auch ohne Login erreichbar). */
export const HELP_LINKS: NavItem[] = [
  { label: "App installieren", href: "/install" },
  { label: "Anleitung", href: "/tutorial" },
];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function areaForPath(pathname: string): NavArea | null {
  return NAV_AREAS.find((area) => area.prefixes.some((p) => matchesPrefix(pathname, p))) ?? null;
}

/** Aktiver Unterpunkt: der längste passende Pfad gewinnt (/season/wrapped vor /season). */
export function activeItem(area: NavArea, pathname: string): NavItem | null {
  const candidates = area.items.filter((item) => matchesPrefix(pathname, item.href));
  if (candidates.length === 0) return null;
  return candidates.reduce((best, item) => (item.href.length > best.href.length ? item : best));
}

export function visibleItems(area: NavArea, isAdmin: boolean): NavItem[] {
  return area.items.filter((item) => !item.adminOnly || isAdmin);
}

/** Unterreiter oben auf der Seite: nur auf den Bereichsseiten selbst, nicht auf Detailseiten. */
export function showsAreaTabs(area: NavArea, pathname: string, isAdmin: boolean): boolean {
  const items = visibleItems(area, isAdmin);
  return items.length > 1 && items.some((item) => item.href === pathname);
}
