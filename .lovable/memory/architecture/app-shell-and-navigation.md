---
name: App Shell and Navigation
description: One persistent app shell (layout route) for all protected pages; navigation model with five areas in src/lib/navigation.ts.
type: architecture
---

- `PersistentAppShell` (in `src/components/AppLayout.tsx`) is rendered once as a layout route in `src/App.tsx`; all protected pages are child routes. Pages still wrap themselves in `<AppLayout>`, which only passes children through inside the shell (context `InShellContext`). Do not wrap protected routes in their own `ProtectedRoute` again.
- Navigation model: `src/lib/navigation.ts` (`NAV_AREAS`): Start, Spiele, Team, Saison, Verein plus Labs (Funktionen in Erprobung: Co-Trainer `/assistant`, Saison-Rückblick `/season/wrapped`). `areaForPath` nimmt den längsten passenden Pfad (`/season/wrapped` gehört zu Labs, nicht zur Saison). Desktop sidebar shows the areas and expands sub-items of the active area; mobile shows area sub-pages as pill tabs below the header and a bottom bar (Start, Spiele, central record button → /matches/new, Team, Mehr mit Saison, Verein, Labs).
- Zusammengelegt (phase-4b): Saison = eigene Spiele (`TrendsView`) + Liga (`LeagueView`, `?ansicht=liga`) auf `/season`; `/trends` leitet dorthin. Hinweise der KI stehen auf der Startseite (`CoachHints`, Anker `#hinweise`); `/inbox` leitet nach `/dashboard#hinweise`. Die Kurz-Anleitung `/tutorial` leitet auf die eine Anleitung `/guide`.
- Öffentliche Seiten (Anleitung, Installieren, Rechtliches, 404) nutzen `PublicShell` (`src/components/landing/PublicShell.tsx`) ohne Supabase; die 404 liegt im Start-Paket.
- Fließtext aus der KI oder der Datenbank: Tailwind-Typografie (`prose`) ist eingebunden und nutzt die App-Farben in Hell und Dunkel; `prose-invert` ist dadurch unschädlich, aber nicht nötig.
- New pages: add them to the matching area in `NAV_AREAS` instead of adding new top-level sidebar entries.
- Page errors are caught by an ErrorBoundary inside the shell; the navigation stays usable.
- Mobile rules: min font size 12px (no text-[9px]/[10px]/[11px]); touch targets ≥44px on mobile (ui/button sizes are h-11 on mobile, compact from md); toasts sit above the bottom bar.
