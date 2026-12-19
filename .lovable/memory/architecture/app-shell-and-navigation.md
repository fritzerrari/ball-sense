---
name: App Shell and Navigation
description: One persistent app shell (layout route) for all protected pages; navigation model with five areas in src/lib/navigation.ts.
type: architecture
---

- `PersistentAppShell` (in `src/components/AppLayout.tsx`) is rendered once as a layout route in `src/App.tsx`; all protected pages are child routes. Pages still wrap themselves in `<AppLayout>`, which only passes children through inside the shell (context `InShellContext`). Do not wrap protected routes in their own `ProtectedRoute` again.
- Navigation model: `src/lib/navigation.ts` (`NAV_AREAS`): Start, Spiele, Team, Saison, Verein. Desktop sidebar shows the five areas and expands sub-items of the active area; mobile shows area sub-pages as pill tabs below the header and a bottom bar (Start, Spiele, central record button → /matches/new, Team, Mehr).
- New pages: add them to the matching area in `NAV_AREAS` instead of adding new top-level sidebar entries.
- Page errors are caught by an ErrorBoundary inside the shell; the navigation stays usable.
- Mobile rules: min font size 12px (no text-[9px]/[10px]/[11px]); touch targets ≥44px on mobile (ui/button sizes are h-11 on mobile, compact from md); toasts sit above the bottom bar.
