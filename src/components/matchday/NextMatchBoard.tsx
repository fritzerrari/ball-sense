import { Link } from "react-router-dom";
import { CalendarPlus, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { calendarDaysUntil } from "@/lib/dates";
import { ClubCrest, ClubStripe, PitchLines } from "./primitives";

export interface FixtureLike {
  match_date: string;
  kickoff_time?: string | null;
  is_home?: boolean | null;
  home_team_name?: string | null;
  away_team_name?: string | null;
  competition?: string | null;
}

function countdownLabel(days: number | null): string | null {
  if (days === null || days < 0) return null;
  if (days === 0) return "Heute";
  if (days === 1) return "Morgen";
  return `In ${days} Tagen`;
}

function fixtureDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
}

function TeamRow({ name, ours, logoUrl, side }: { name: string; ours: boolean; logoUrl?: string | null; side: string }) {
  return (
    <div className="flex items-center gap-3">
      <ClubCrest name={name} logoUrl={ours ? logoUrl : null} opponent={!ours} />
      <div className="min-w-0">
        <p className={`truncate font-display text-2xl font-semibold leading-tight md:text-[1.75rem] ${ours ? "text-foreground" : "text-foreground/85"}`}>
          {name}
        </p>
        <p className="text-xs text-muted-foreground">{side}</p>
      </div>
    </div>
  );
}

/** Spieltagstafel: das nächste Spiel als wichtigstes Element der Startseite. */
export function NextMatchBoard({
  fixture,
  hasTeam,
  clubLogoUrl,
  loading,
  onConnectTeam,
}: {
  fixture: FixtureLike | null | undefined;
  hasTeam: boolean;
  clubLogoUrl?: string | null;
  loading?: boolean;
  /** Öffnet die Verknüpfung direkt; ohne diese Angabe führt der Knopf in die Einstellungen. */
  onConnectTeam?: () => void;
}) {
  const days = fixture ? calendarDaysUntil(fixture.match_date) : null;
  const countdown = countdownLabel(days);
  const opponent = fixture ? (fixture.is_home ? fixture.away_team_name : fixture.home_team_name)?.trim() : undefined;

  return (
    <section aria-labelledby="next-match-heading" className="dark stadium-board relative overflow-hidden rounded-2xl border border-border">
      <ClubStripe />
      <PitchLines />
      <div className="relative space-y-6 p-5 md:p-7">
        <div>
          <h2 id="next-match-heading" className="text-sm font-medium text-muted-foreground">Nächstes Spiel</h2>
          {loading ? (
            <div className="mt-2 h-10 w-40 animate-pulse rounded bg-muted" />
          ) : fixture && countdown ? (
            <p className="mt-1 font-display text-6xl font-bold leading-[0.95] text-foreground md:text-8xl">{countdown}</p>
          ) : (
            <p className="mt-1 font-display text-3xl font-bold leading-tight text-foreground">
              {hasTeam ? "Kein Termin im Spielplan" : "Spielplan noch nicht verbunden"}
            </p>
          )}
        </div>

        {fixture && countdown ? (
          <>
            <div className="space-y-3">
              <TeamRow
                name={fixture.home_team_name ?? "Heim"}
                ours={!!fixture.is_home}
                logoUrl={clubLogoUrl}
                side="Heim"
              />
              <TeamRow
                name={fixture.away_team_name ?? "Gast"}
                ours={!fixture.is_home}
                logoUrl={clubLogoUrl}
                side="Gast"
              />
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Datum</dt>
                <dd className="font-medium text-foreground">{fixtureDate(fixture.match_date)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Anstoß</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {fixture.kickoff_time ? `${fixture.kickoff_time.slice(0, 5)} Uhr` : "noch offen"}
                </dd>
              </div>
              {fixture.competition && (
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-muted-foreground">Wettbewerb</dt>
                  <dd className="font-medium text-foreground">{fixture.competition}</dd>
                </div>
              )}
            </dl>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild size="lg" className="h-12 text-base font-semibold">
                <Link to="/matches/new">
                  <span className="mr-2 h-3 w-3 rounded-full bg-primary-foreground" aria-hidden="true" />
                  Aufnahme vorbereiten
                </Link>
              </Button>
              <Button asChild size="lg" variant="ghost" className="h-12 text-base">
                <Link to={opponent ? `/match-prep?opponent=${encodeURIComponent(opponent)}` : "/match-prep"}>
                  <ClipboardList className="mr-2 h-5 w-5" aria-hidden="true" />
                  Matchplan ansehen
                </Link>
              </Button>
            </div>
          </>
        ) : !loading ? (
          <div className="space-y-4">
            <p className="max-w-prose text-[15px] text-muted-foreground">
              {hasTeam
                ? "Sobald fussball.de einen Termin für deine Mannschaft hat, erscheint er hier. Ein Spiel kannst du jederzeit selbst anlegen."
                : "Verknüpfe deine Mannschaft mit fussball.de. Danach stehen Termine, Tabelle und Form automatisch hier."}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild size="lg" className="h-12 text-base font-semibold">
                <Link to="/matches/new">
                  <CalendarPlus className="mr-2 h-5 w-5" aria-hidden="true" />
                  Spiel anlegen
                </Link>
              </Button>
              {!hasTeam && (onConnectTeam ? (
                <Button type="button" size="lg" variant="ghost" className="h-12 text-base" onClick={onConnectTeam}>
                  Mannschaft verknüpfen
                </Button>
              ) : (
                <Button asChild size="lg" variant="ghost" className="h-12 text-base">
                  <Link to="/settings">Mannschaft verknüpfen</Link>
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
