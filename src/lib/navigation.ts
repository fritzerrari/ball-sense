import { FlaskConical, Home, Swords, Users, Trophy, Settings, type LucideIcon } from "lucide-react";

// Fünf Bereiche für den Kernablauf plus „Labs“ für Funktionen, die noch reifen. Jeder Bereich
// hat eine Startseite und wenige Unterseiten; Detailseiten (z. B. ein Spielbericht) gehören zum Bereich.

export interface NavItem {
  label: string;
  href: string;
  adminOnly?: boolean;
}

export interface NavArea {
  key: "start" | "spiele" | "team" | "saison" | "verein" | "labs";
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
    // Hinweise stehen auf der Startseite (/inbox leitet dorthin).
    prefixes: ["/dashboard", "/inbox"],
    items: [{ label: "Übersicht", href: "/dashboard" }],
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
    items: [{ label: "Saison", href: "/season" }],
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
  {
    key: "labs",
    label: "Labs",
    icon: FlaskConical,
    href: "/labs",
    prefixes: ["/labs", "/assistant", "/season/wrapped"],
    items: [
      { label: "Übersicht", href: "/labs" },
      { label: "Co-Trainer", href: "/assistant" },
      { label: "Rückblick", href: "/season/wrapped" },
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

/** Der längste passende Pfad gewinnt: /season/wrapped gehört zu Labs, nicht zur Saison. */
export function areaForPath(pathname: string): NavArea | null {
  let best: { area: NavArea; length: number } | null = null;
  for (const area of NAV_AREAS) {
    for (const prefix of area.prefixes) {
      if (matchesPrefix(pathname, prefix) && (!best || prefix.length > best.length)) best = { area, length: prefix.length };
    }
  }
  return best?.area ?? null;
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
