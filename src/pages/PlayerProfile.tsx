import AppLayout from "@/components/AppLayout";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Bell, Mail, MoreVertical, Pencil, ShieldCheck, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { usePlayer, usePlayers } from "@/hooks/use-players";
import { usePlayerSeason } from "@/hooks/use-player-season";
import { HeatmapField } from "@/components/HeatmapField";
import { PerformanceAnalysis } from "@/components/PerformanceAnalysis";
import { SkeletonCard } from "@/components/SkeletonCard";
import { POSITION_LABELS } from "@/lib/constants";
import { mergeHeatmaps } from "@/lib/stats";
import { formatGrade } from "@/lib/match-result";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConsentMark, getConsentHint } from "@/components/ConsentStatusBadge";
import { useAuth } from "@/components/AuthProvider";
import PlayerPortalInviteDialog from "@/components/PlayerPortalInviteDialog";
import ParentSubscribeDialog from "@/components/ParentSubscribeDialog";
import { PlayerConsentDialog, PlayerFormDialog } from "@/components/PlayerDialogs";
import { BoardHeading, ResultMark, ShirtNumber } from "@/components/matchday/primitives";
import type { PlayerSeason, SeasonMatchRow } from "@/lib/player-season";
import { cn } from "@/lib/utils";

const de = (value: number, digits = 1) => value.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });

function roleText(row: SeasonMatchRow) {
  if (row.role === "start") return "Startelf";
  if (row.role === "sub") return row.subbedInMin !== null ? `Eingewechselt, ${row.subbedInMin}.` : "Eingewechselt";
  if (row.role === "squad") return "Im Kader";
  return "Ohne Aufstellung erfasst";
}

function contributionText(row: SeasonMatchRow) {
  const parts: string[] = [];
  if (row.goals) parts.push(row.goals === 1 ? "1 Tor" : `${row.goals} Tore`);
  if (row.assists) parts.push(row.assists === 1 ? "1 Vorlage" : `${row.assists} Vorlagen`);
  return parts.join(", ");
}

function CardCount({ level, count }: { level: "yellow" | "red"; count: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={cn("inline-block h-6 w-[1.125rem] -rotate-6 rounded-[2px]", level === "red" ? "bg-red-card" : "bg-yellow-card")} />
      <span className="tabular-nums">{count}</span>
      <span className="sr-only">{level === "red" ? (count === 1 ? "Platzverweis" : "Platzverweise") : count === 1 ? "Gelbe Karte" : "Gelbe Karten"}</span>
    </span>
  );
}

function SeasonBoard({ season }: { season: PlayerSeason }) {
  const tiles = [
    { label: "Spiele im Kader", value: <span className="tabular-nums">{season.appearances}</span>, sub: season.starts ? `${season.starts}× Startelf` : null },
    { label: "Tore", value: <span className="tabular-nums">{season.goals}</span>, sub: null },
    { label: "Vorlagen", value: <span className="tabular-nums">{season.assists}</span>, sub: null },
    {
      label: "Karten",
      value: (
        <span className="flex items-center gap-4">
          <CardCount level="yellow" count={season.yellow} />
          <CardCount level="red" count={season.red} />
        </span>
      ),
      sub: null,
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="flex flex-col-reverse justify-end gap-1 bg-card p-4">
          <dt className="text-sm text-muted-foreground">
            {tile.label}
            {tile.sub && <span className="block text-xs">{tile.sub}</span>}
          </dt>
          <dd className="font-display text-4xl font-bold leading-none">{tile.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function MatchRow({ row }: { row: SeasonMatchRow }) {
  const date = row.date ? new Date(`${row.date}T12:00:00`) : null;
  const contribution = contributionText(row);
  return (
    <li>
      <Link to={`/matches/${row.matchId}`} className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3 hover:bg-raised">
        <span className="flex w-10 shrink-0 flex-col items-center leading-none">
          <span className="font-display text-2xl font-bold tabular-nums">{date ? date.getDate() : "–"}</span>
          <span className="mt-1 text-xs text-muted-foreground">{date ? date.toLocaleDateString("de-DE", { month: "short" }) : ""}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-xl font-semibold leading-tight">{row.opponent}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            <span>{roleText(row)}</span>
            {contribution && <span className="font-medium text-foreground">{contribution}</span>}
            {row.yellow > 0 && (
              <span className="inline-flex items-center gap-1 text-foreground">
                <span aria-hidden="true" className="inline-block h-4 w-3 -rotate-6 rounded-[2px] bg-yellow-card" />
                <span className="sr-only">Gelbe Karte</span>
              </span>
            )}
            {row.red > 0 && (
              <span className="inline-flex items-center gap-1 text-foreground">
                <span aria-hidden="true" className="inline-block h-4 w-3 -rotate-6 rounded-[2px] bg-red-card" />
                <span className="sr-only">Platzverweis</span>
              </span>
            )}
          </span>
        </span>
        {row.homeScore !== null && row.awayScore !== null && (
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="flex items-center gap-0.5" aria-label={`Ergebnis ${row.homeScore} zu ${row.awayScore}`}>
              <span className="flex h-8 w-7 items-center justify-center rounded-[3px] bg-ink font-display text-xl font-bold tabular-nums text-chalk">{row.homeScore}</span>
              <span className="flex h-8 w-7 items-center justify-center rounded-[3px] bg-ink font-display text-xl font-bold tabular-nums text-chalk">{row.awayScore}</span>
            </span>
            {row.result && <ResultMark result={row.result} />}
          </span>
        )}
      </Link>
    </li>
  );
}

export default function PlayerProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: player, isLoading } = usePlayer(id);
  const { data: squad } = usePlayers();
  const { season, isLoading: seasonLoading, isError: seasonError } = usePlayerSeason(player ?? null);
  const { isAdmin, isSuperAdmin } = useAuth();
  const canManageConsent = isAdmin || isSuperAdmin;

  const [editOpen, setEditOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [parentOpen, setParentOpen] = useState(false);

  const heatmap = useMemo(() => (season?.heatmap ? mergeHeatmaps(season.heatmap.grids) : null), [season?.heatmap]);

  if (isLoading) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-3xl"><SkeletonCard count={3} /></div>
      </AppLayout>
    );
  }

  if (!player) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-md py-16 text-center">
          <p className="font-display text-3xl font-bold">Spieler nicht gefunden</p>
          <p className="mt-2 text-[15px] text-muted-foreground">Vielleicht wurde er gelöscht oder gehört zu einem anderen Verein.</p>
          <Button asChild className="mt-6 h-11"><Link to="/players">Zum Kader</Link></Button>
        </div>
      </AppLayout>
    );
  }

  const inactive = player.active === false;
  const firstName = player.name.trim().split(/\s+/)[0] || player.name;
  const position = player.position ? POSITION_LABELS[player.position] ?? player.position : "Ohne Position";
  const measured = season?.measured;
  const hasMeasured = !!measured && (measured.passAccuracy !== null || measured.duelRate !== null || measured.rating !== null);

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-7">
        <Link to="/players" className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kader
        </Link>

        <header className="flex items-start gap-4">
          <ShirtNumber number={player.number} size="lg" muted={inactive} />
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-display text-4xl font-bold leading-[0.95]">
              {typeof player.number === "number" && <span className="sr-only">Nummer {player.number}, </span>}
              {player.name}
            </h1>
            <p className="mt-2 text-[15px] text-muted-foreground">
              {position}
              {inactive ? ", nicht aktiv" : ""}
            </p>
            <ConsentMark status={player.tracking_consent_status} showGranted className="mt-2" />
            {player.tracking_consent_status !== "granted" && (
              <p className="mt-1 max-w-md text-sm text-muted-foreground">{player.tracking_consent_notes?.trim() || getConsentHint(player.tracking_consent_status)}</p>
            )}
          </div>
        </header>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-11" onClick={() => setEditOpen(true)}>
            <Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" /> Bearbeiten
          </Button>
          {canManageConsent && (
            <Button variant="outline" className="h-11" onClick={() => setConsentOpen(true)}>
              <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" /> Einwilligung
            </Button>
          )}
          <Button variant="outline" className="h-11" onClick={() => navigate(`/players/compare?p1=${player.id}`)}>
            <Users className="mr-1.5 h-4 w-4" aria-hidden="true" /> Vergleichen
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-11 w-11 px-0" aria-label={`Weitere Aktionen für ${player.name}`}>
                <MoreVertical className="h-5 w-5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-60">
              <DropdownMenuItem className="min-h-11" onSelect={() => setPortalOpen(true)}>
                <Mail className="mr-2 h-4 w-4" aria-hidden="true" /> Zugang für Spieler oder Eltern
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-11" onSelect={() => setParentOpen(true)}>
                <Bell className="mr-2 h-4 w-4" aria-hidden="true" /> Eltern-Benachrichtigung
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <section aria-labelledby="season-heading" className="space-y-3">
          <BoardHeading id="season-heading">Saison</BoardHeading>
          {seasonLoading || !season ? (
            <div className="h-28 animate-pulse rounded-md bg-muted" />
          ) : (
            <>
              <SeasonBoard season={season} />
              <p className="text-sm text-muted-foreground">
                {seasonError
                  ? "Ein Teil der Einträge konnte gerade nicht geladen werden. Die Zahlen sind deshalb vielleicht unvollständig."
                  : "Gezählt aus den Aufstellungen und den Ereignissen, die ihr beim Spiel oder danach eingetragen habt."}
              </p>
            </>
          )}
        </section>

        <section aria-labelledby="matches-heading" className="space-y-3">
          <BoardHeading id="matches-heading">Letzte Spiele</BoardHeading>
          {season && season.matches.length > 0 ? (
            <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
              {season.matches.slice(0, 10).map((row) => <MatchRow key={row.matchId} row={row} />)}
            </ul>
          ) : (
            !seasonLoading && (
              <div className="rounded-md border border-dashed border-border p-6 text-center">
                <p className="font-display text-xl font-semibold">Noch kein Spiel</p>
                <p className="mx-auto mt-1 max-w-sm text-[15px] text-muted-foreground">
                  Sobald {firstName} in einer Aufstellung steht und das Spiel vorbei ist, erscheint es hier.
                </p>
              </div>
            )
          )}
        </section>

        {heatmap && season?.heatmap && (
          <section aria-labelledby="zones-heading" className="space-y-3">
            <BoardHeading id="zones-heading">Wo {firstName} meistens stand</BoardHeading>
            <HeatmapField grid={heatmap} />
            <p className="text-sm text-muted-foreground">
              Aus {season.heatmap.photos > 0 ? `${season.heatmap.photos} Spielfotos` : "den Spielfotos"} zusammengesetzt. Zeigt grobe Zonen, keine Laufwege.
            </p>
          </section>
        )}

        {hasMeasured && measured && (
          <section aria-labelledby="measured-heading" className="space-y-3">
            <BoardHeading id="measured-heading">Weitere Werte</BoardHeading>
            <dl className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
              {measured.passAccuracy !== null && (
                <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                  <dt className="text-[15px]">Angekommene Pässe</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums">{Math.round(measured.passAccuracy)} %</dd>
                </div>
              )}
              {measured.duelRate !== null && (
                <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                  <dt className="text-[15px]">Gewonnene Zweikämpfe</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums">{Math.round(measured.duelRate)} %</dd>
                </div>
              )}
              {measured.rating !== null && (
                <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                  <dt className="text-[15px]">Ø Note</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums">{formatGrade(measured.rating)}</dd>
                </div>
              )}
            </dl>
          </section>
        )}

        {season?.estimates && (
          <details className="group rounded-md border border-border bg-card">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="font-display text-lg font-semibold">Laufwerte, grob geschätzt</span>
              <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90">›</span>
            </summary>
            <div className="space-y-3 border-t border-border px-4 py-4">
              <p className="text-sm text-muted-foreground">
                Die Kamera macht alle 15 bis 60 Sekunden ein Foto. Laufstrecke, Tempo und Sprints dazwischen lassen sich so nicht messen,
                nur grob schätzen. Nimm die Werte höchstens als Vergleich zwischen Spielen, nicht als Leistungsnachweis.
              </p>
              <dl className="grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Ø pro Spiel</dt>
                  <dd className="font-display text-xl font-bold tabular-nums">{season.estimates.avgKm !== null ? `${de(season.estimates.avgKm)} km` : "–"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Höchstes Tempo</dt>
                  <dd className="font-display text-xl font-bold tabular-nums">{season.estimates.topSpeedKmh !== null ? `${de(season.estimates.topSpeedKmh)} km/h` : "–"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Sprints</dt>
                  <dd className="font-display text-xl font-bold tabular-nums">{season.estimates.sprints ?? "–"}</dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">Aus {season.estimates.matches === 1 ? "1 Spiel" : `${season.estimates.matches} Spielen`}.</p>
            </div>
          </details>
        )}

        <section aria-labelledby="ai-heading" className="space-y-3">
          <BoardHeading id="ai-heading">Einschätzung der KI</BoardHeading>
          <p className="text-sm text-muted-foreground">
            Fasst zusammen, was zu {firstName} erfasst ist. Je mehr Spiele mit Aufstellung und Ereignissen vorliegen, desto belastbarer.
          </p>
          <PerformanceAnalysis type="player" playerId={id} playerName={player.name} />
        </section>
      </div>

      <PlayerFormDialog open={editOpen} onOpenChange={setEditOpen} player={player} squad={squad ?? []} />
      <PlayerConsentDialog player={consentOpen ? player : null} onClose={() => setConsentOpen(false)} />
      <PlayerPortalInviteDialog playerId={player.id} playerName={player.name} open={portalOpen} onOpenChange={setPortalOpen} />
      <ParentSubscribeDialog playerId={player.id} clubId={player.club_id} playerName={player.name} open={parentOpen} onOpenChange={setParentOpen} />
    </AppLayout>
  );
}
