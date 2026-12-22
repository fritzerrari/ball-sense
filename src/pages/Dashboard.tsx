import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/components/AuthProvider";
import { useMatches } from "@/hooks/use-matches";
import { useDefaultTeam, useLatestTrainingRecs, useNextFixture, useRecentForm } from "@/hooks/use-matchday";
import { SkeletonCard } from "@/components/SkeletonCard";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { useState } from "react";
import { FirstSteps } from "@/components/matchday/FirstSteps";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { NextMatchBoard } from "@/components/matchday/NextMatchBoard";
import { LastMatchBoard } from "@/components/matchday/LastMatchBoard";
import { AnalysisRunningRow, SeasonStrip, TrainingFocus } from "@/components/matchday/DashboardExtras";
import { CoachHints } from "@/components/matchday/CoachHints";

/**
 * Startseite im Matchday-Design: zuerst das nächste Spiel (Spieltagstafel),
 * daneben das letzte Ergebnis mit den dringendsten Baustellen.
 */
export default function Dashboard() {
  const { clubName, clubLogoUrl, clubId } = useAuth();
  const { data: matches, isLoading: matchesLoading } = useMatches();
  const { data: team, isLoading: teamLoading } = useDefaultTeam(clubId);
  const { data: fixture, isLoading: fixtureLoading } = useNextFixture(team?.id);
  const { data: form } = useRecentForm(team?.id);
  const { data: recs } = useLatestTrainingRecs(clubId, 3);

  const [connectOpen, setConnectOpen] = useState(false);

  const processing = (matches ?? []).filter((m) => m.status === "processing");
  const lastDone = (matches ?? []).find((m) => m.status === "done") ?? null;

  const firstStepsCard = teamLoading ? null : (
    <FirstSteps
      hasTeam={!!team}
      matchStatuses={(matches ?? []).map((m) => m.status)}
      reportHref={lastDone ? `/matches/${lastDone.id}` : "/matches"}
      onConnectTeam={() => setConnectOpen(true)}
    />
  );

  if (matchesLoading) {
    return <AppLayout><div className="mx-auto max-w-6xl"><SkeletonCard count={3} /></div></AppLayout>;
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-5 md:space-y-6">
        <h1 className="sr-only">Start</h1>
        <OnboardingWizard open={connectOpen} onOpenChange={setConnectOpen} />
        <PwaInstallPrompt />

        {processing.map((m) => (
          <AnalysisRunningRow key={m.id} match={m} />
        ))}

        <div className="grid gap-5 md:gap-6 lg:grid-cols-12 lg:grid-rows-[auto_1fr]">
          <div className="lg:col-span-7">
            <NextMatchBoard
              fixture={fixture}
              hasTeam={!!team}
              clubLogoUrl={clubLogoUrl}
              loading={teamLoading || (!!team && fixtureLoading)}
              onConnectTeam={() => setConnectOpen(true)}
            />
          </div>
          <div className="space-y-5 md:space-y-6 lg:col-span-5 lg:row-span-2">
            {!lastDone && firstStepsCard}
            <LastMatchBoard match={lastDone} clubName={clubName} clubLogoUrl={clubLogoUrl} />
            {lastDone && firstStepsCard}
          </div>
          <div className="space-y-5 md:space-y-6 lg:col-span-7">
            <SeasonStrip team={team} form={form} matches={matches ?? []} />
            <TrainingFocus recs={recs} />
            <CoachHints />
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
