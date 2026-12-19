---
name: Club Brand Theming
description: Logo-derived primary/secondary colors are stored on clubs and applied at runtime as identity stripes (--club, --club-2) via AuthProvider → applyClubTheme. Since the Matchday design (Dec 2026) club colors NO LONGER override --primary/--accent/--ring.
type: feature
---

- DB: `clubs.primary_color` and `clubs.secondary_color` (text, hex).
- Onboarding extracts dominant logo colors client-side (`src/lib/extract-logo-colors.ts`, no library) and lets the user assign Primary/Secondary.
- `src/lib/club-theme.ts` exposes `applyClubTheme(primary, secondary)`; converts hex → HSL triplet and sets `--club` and `--club-2` (plus legacy `--brand-primary`/`--brand-accent`).
- Club colors appear only as identity stripes (`ClubStripe`, crest tile, active-nav bar), never as button or text colors. Reason: arbitrary club colors (e.g. dark blue, green) were unreadable as `--primary` on the pitch-green dark theme.
- Do NOT reintroduce overriding `--primary`, `--accent`, `--ring` or sidebar tokens with club colors; buttons stay chalk (dark theme) / pitch green (light theme).
- Design tokens live in `src/index.css` (Matchday palette: pitch green, chalk, yellow/red card colors) and `tailwind.config.ts` (`club`, `chalk`, `ink`, `yellow-card`, `red-card`, `win`).
