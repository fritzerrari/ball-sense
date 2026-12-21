import { lazy, Suspense, useState, type ReactNode } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";

// Erst beim Aufklappen laden: Die Werkzeuge rufen teils die KI auf und gehören nicht ins Bericht-Paket.
const LiveCoachingPanel = lazy(() => import("@/components/LiveCoachingPanel"));
const AutoPatternClips = lazy(() => import("@/components/AutoPatternClips"));
const WhatIfBoard = lazy(() => import("@/components/WhatIfBoard"));
const HighlightReelGenerator = lazy(() => import("@/components/HighlightReelGenerator"));
const FoulProbabilityPanel = lazy(() => import("@/components/FoulProbabilityPanel"));
const CoachingCockpit = lazy(() => import("@/components/CoachingCockpit"));
const TacticalAIChat = lazy(() => import("@/components/TacticalAIChat"));
const HighlightStory = lazy(() => import("@/components/HighlightStory"));

function Tool({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ErrorBoundary variant="section" label={label}>
      <Suspense fallback={<div className="h-24 animate-pulse rounded-md bg-muted" />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

/** Labs im Spielbericht: KI-Werkzeuge in Erprobung, eingeklappt. */
export function LabsToolsSection({ matchId, finished = true }: { matchId: string; finished?: boolean }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="group rounded-md border border-border bg-card" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span>
          <span className="block font-medium">Labs: weitere KI-Werkzeuge</span>
          <span className="block text-sm text-muted-foreground">Kabinenansprache, Fragen zum Spiel, Social-Media-Texte und mehr. In Erprobung, Ergebnisse mit eigenem Blick prüfen.</span>
        </span>
        <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      {opened && (
        <div className="space-y-4 border-t border-border p-4">
          <Tool label="Kabinenansprache">
            <CoachingCockpit matchId={matchId} defaultMoment={finished ? "fulltime" : "halftime"} />
          </Tool>
          <Tool label="Fragen zu diesem Spiel">
            <TacticalAIChat matchId={matchId} />
          </Tool>
          <Tool label="Muster">
            <AutoPatternClips matchId={matchId} />
          </Tool>
          <Tool label="Was-wäre-wenn">
            <WhatIfBoard matchId={matchId} />
          </Tool>
          <Tool label="Coaching-Tipps">
            <LiveCoachingPanel matchId={matchId} currentMinute={90} half={2} />
          </Tool>
          <Tool label="Social-Media-Text">
            <HighlightStory matchId={matchId} />
          </Tool>
          <Tool label="Social-Media-Drehbuch">
            <HighlightReelGenerator matchId={matchId} />
          </Tool>
          <Tool label="Foul-Analyse">
            <FoulProbabilityPanel matchId={matchId} />
          </Tool>
        </div>
      )}
    </details>
  );
}
