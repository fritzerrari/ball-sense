---
name: Match Engine (event-based numbers)
description: Pure TypeScript engine in src/lib/engine/match-engine.ts computes shots, xG estimate, set pieces, duels, phases, momentum, comparisons and cross-match patterns from match_events; every value carries evidence and reliability.
type: feature
---

- Sides: `team = "home"` is always our club (matches.home_club_id), `"away"` the opponent. Own goals count for the other side; `conceded_goal` and an away `goal` in the same minute are one goal.
- xG is an openly documented estimate by zone and type (`XG_MODEL`); always label it as "Schätzung" in the UI.
- Every number shows its evidence (`describeEvidence`: how many events, manual vs AI) and reliability (`belastbar` / `vorläufig` / `unsicher`). Without events show no number (empty state), never placeholders like 50 %.
- UI: report section `MatchNumbersBoard` ("Spiel in Zahlen"), flow strip prefers event momentum over the AI estimate, Trends page shows real results (`ResultsTrends`) above the AI assessment.
- Data hook: `src/hooks/use-match-engine.ts` (`useClubHistory` loads last done matches + their events in two queries).
- Tests: `src/lib/engine/match-engine.test.ts` – keep them green when changing the engine.
