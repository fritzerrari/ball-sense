import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { Camera, MoreVertical, Pencil, Plus, Search, ShieldCheck, Trash2, UserCheck, UserX, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { usePlayers, useUpdatePlayer, useDeletePlayer, useBulkCreatePlayers } from "@/hooks/use-players";
import { POSITION_LABELS } from "@/lib/constants";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SkeletonTable } from "@/components/SkeletonCard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { RosterImportDialog } from "@/components/RosterImportDialog";
import { ConsentMark } from "@/components/ConsentStatusBadge";
import { PlayerConsentDialog, PlayerFormDialog } from "@/components/PlayerDialogs";
import { ShirtNumber } from "@/components/matchday/primitives";
import { useAuth } from "@/components/AuthProvider";
import { buildSquadGroups, LINE_LABEL, squadCounts, type SquadFilter, type SquadSort } from "@/lib/squad";
import { cn } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Zeilen aus usePlayers (Supabase-Typen)
type PlayerRow = any;

const FILTERS: { key: SquadFilter; label: string; hideWhenEmpty?: boolean }[] = [
  { key: "all", label: "Alle" },
  { key: "tor", label: LINE_LABEL.tor },
  { key: "abwehr", label: LINE_LABEL.abwehr },
  { key: "mittelfeld", label: LINE_LABEL.mittelfeld },
  { key: "sturm", label: LINE_LABEL.sturm },
  { key: "consent", label: "Einwilligung offen", hideWhenEmpty: true },
  { key: "inactive", label: "Nicht aktiv", hideWhenEmpty: true },
];

function positionText(position: string | null | undefined) {
  if (!position) return "Ohne Position";
  return POSITION_LABELS[position] ?? position;
}

export default function Players() {
  const { data: players, isLoading } = usePlayers();
  const bulkCreate = useBulkCreatePlayers();
  const updatePlayer = useUpdatePlayer();
  const deletePlayer = useDeletePlayer();
  const { isAdmin, isSuperAdmin } = useAuth();
  const canManageConsent = isAdmin || isSuperAdmin;

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<SquadFilter>("all");
  const [sortBy, setSortBy] = useState<SquadSort>("number");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PlayerRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlayerRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [consentPlayer, setConsentPlayer] = useState<PlayerRow | null>(null);

  const list: PlayerRow[] = useMemo(() => players ?? [], [players]);
  const counts = useMemo(() => squadCounts(list), [list]);
  const groups = useMemo(() => buildSquadGroups(list, { filter, search, sortBy }), [list, filter, search, sortBy]);
  const shown = groups.reduce((n, g) => n + g.players.length, 0);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (player: PlayerRow) => {
    setEditing(player);
    setFormOpen(true);
  };

  const handleBulkImport = async (importPlayers: { name: string; number: number | null; position: string | null }[]) => {
    await bulkCreate.mutateAsync(importPlayers);
  };

  const existingNumbers = list.map((p) => p.number).filter((n): n is number => typeof n === "number");
  const isEmpty = !isLoading && list.length === 0;

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-4xl font-bold leading-none">Kader</h1>
            {!isLoading && list.length > 0 && (
              <p className="mt-2 text-sm text-muted-foreground">
                {counts.all === 1 ? "1 aktiver Spieler" : `${counts.all} aktive Spieler`}
                {counts.inactive > 0 ? `, ${counts.inactive} nicht aktiv` : ""}
              </p>
            )}
          </div>
          {!isEmpty && (
            <div className="flex shrink-0 gap-2">
              <Button variant="outline" className="h-11 min-w-11 px-3" onClick={() => setImportOpen(true)}>
                <Camera className="h-5 w-5 sm:mr-1.5" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Liste fotografieren</span>
              </Button>
              <Button className="h-11" onClick={openCreate}>
                <Plus className="mr-1.5 h-5 w-5" aria-hidden="true" /> Spieler
              </Button>
            </div>
          )}
        </div>

        {isLoading ? (
          <SkeletonTable rows={6} cols={3} />
        ) : isEmpty ? (
          <EmptySquad onCreate={openCreate} onImport={() => setImportOpen(true)} />
        ) : (
          <>
            <div className="space-y-3">
              <label className="relative block">
                <span className="sr-only">Kader durchsuchen</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name oder Rückennummer"
                  className="h-12 w-full rounded-md border border-input bg-card pl-10 pr-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <div role="group" aria-label="Kader filtern" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
                {FILTERS.filter((f) => !f.hideWhenEmpty || counts[f.key] > 0 || filter === f.key).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={filter === f.key}
                    onClick={() => setFilter(f.key)}
                    className={cn(
                      "flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors",
                      filter === f.key
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {f.key === "consent" && <span aria-hidden="true" className="inline-block h-3.5 w-2.5 -rotate-6 rounded-[2px] bg-yellow-card" />}
                    {f.label}
                    <span className={cn("tabular-nums", filter === f.key ? "text-background/70" : "text-muted-foreground")}>{counts[f.key]}</span>
                  </button>
                ))}
              </div>
            </div>

            {counts.consent > 0 && filter !== "consent" && (
              <aside className="flex items-start gap-3 rounded-md border border-border bg-raised p-4">
                <span aria-hidden="true" className="mt-0.5 inline-block h-5 w-3.5 shrink-0 -rotate-6 rounded-[2px] bg-yellow-card" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">
                    {counts.consent === 1 ? "1 Spieler ohne geklärte Einwilligung" : `${counts.consent} Spieler ohne geklärte Einwilligung`}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Bis zur Einwilligung bekommen sie keine Einzelwerte aus den Spielfotos.
                    {!canManageConsent && " Eintragen kann das ein Vereins-Admin."}
                  </p>
                </div>
                <Button variant="outline" className="h-11 shrink-0" onClick={() => setFilter("consent")}>Zeigen</Button>
              </aside>
            )}

            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {shown === 1 ? "1 Spieler" : `${shown} Spieler`}
                {search.trim() ? ` für „${search.trim()}“` : ""}
              </p>
              <div role="group" aria-label="Sortierung" className="flex overflow-hidden rounded-md border border-border bg-card">
                {(["number", "name"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={sortBy === key}
                    onClick={() => setSortBy(key)}
                    className={cn(
                      "h-11 px-3.5 text-sm font-medium transition-colors",
                      sortBy === key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {key === "number" ? "Nummer" : "Name"}
                  </button>
                ))}
              </div>
            </div>

            {groups.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-8 text-center">
                <p className="font-display text-2xl font-semibold">Niemand gefunden</p>
                <p className="mx-auto mt-2 max-w-sm text-[15px] text-muted-foreground">Ändere die Suche oder den Filter.</p>
                <Button variant="outline" className="mt-5 h-11" onClick={() => { setSearch(""); setFilter("all"); }}>
                  Alle Spieler zeigen
                </Button>
              </div>
            ) : (
              <div className="space-y-6">
                {groups.map((group) => {
                  const rows = (
                    <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                      {group.players.map((player: PlayerRow) => (
                        <PlayerListRow
                          key={player.id}
                          player={player}
                          canManageConsent={canManageConsent}
                          onEdit={() => openEdit(player)}
                          onConsent={() => setConsentPlayer(player)}
                          onToggleActive={() => updatePlayer.mutate({ id: player.id, active: player.active === false })}
                          onDelete={() => setDeleteTarget(player)}
                        />
                      ))}
                    </ul>
                  );
                  // Nicht aktive Spieler in der Gesamtansicht eingeklappt (bei Suche offen).
                  if (group.key === "inactive" && filter === "all") {
                    return (
                      <details key={`${group.key}-${search ? "open" : "closed"}`} open={!!search.trim()} className="group">
                        <summary className="mb-2 flex min-h-11 cursor-pointer list-none items-center gap-2 font-display text-lg font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
                          <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">›</span>
                          {group.label}
                          <span className="tabular-nums">{group.players.length}</span>
                        </summary>
                        {rows}
                      </details>
                    );
                  }
                  return (
                    <section key={group.key} aria-labelledby={`squad-${group.key}`}>
                      <h2 id={`squad-${group.key}`} className="mb-2 flex items-baseline gap-2 font-display text-lg font-semibold text-muted-foreground">
                        {group.label}
                        <span className="tabular-nums">{group.players.length}</span>
                      </h2>
                      {rows}
                    </section>
                  );
                })}
              </div>
            )}

          </>
        )}
      </div>

      <PlayerFormDialog open={formOpen} onOpenChange={setFormOpen} player={editing} squad={list} />
      <PlayerConsentDialog player={consentPlayer} onClose={() => setConsentPlayer(null)} />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={`${deleteTarget?.name ?? "Spieler"} löschen?`}
        description="Vergangene Spiele behalten ihre Einträge, aber ohne Namen. Wer nur nicht mehr spielt, setzt du besser auf „nicht aktiv“: dann bleibt alles erhalten."
        confirmLabel="Endgültig löschen"
        onConfirm={async () => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          try {
            await deletePlayer.mutateAsync(id);
          } catch {
            // Meldung kommt aus dem Hook.
          }
        }}
        destructive
      />
      <RosterImportDialog open={importOpen} onOpenChange={setImportOpen} existingNumbers={existingNumbers} onImport={handleBulkImport} />
    </AppLayout>
  );
}

function PlayerListRow({
  player,
  canManageConsent,
  onEdit,
  onConsent,
  onToggleActive,
  onDelete,
}: {
  player: PlayerRow;
  canManageConsent: boolean;
  onEdit: () => void;
  onConsent: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
}) {
  const inactive = player.active === false;
  return (
    <li className="flex items-stretch">
      <Link to={`/players/${player.id}`} className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-4 py-3 pl-4 pr-2 hover:bg-raised">
        <ShirtNumber number={player.number} muted={inactive} />
        <span className="min-w-0 flex-1">
          {typeof player.number === "number" && <span className="sr-only">Nummer {player.number}, </span>}
          <span className={cn("block truncate font-display text-xl font-semibold leading-tight", inactive && "text-muted-foreground")}>{player.name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="text-sm text-muted-foreground">{positionText(player.position)}</span>
            {!inactive && <ConsentMark status={player.tracking_consent_status} />}
          </span>
        </span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Aktionen für ${player.name}`}
            className="flex w-12 shrink-0 items-center justify-center text-muted-foreground hover:bg-raised hover:text-foreground"
          >
            <MoreVertical className="h-5 w-5" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem className="min-h-11" onSelect={onEdit}>
            <Pencil className="mr-2 h-4 w-4" aria-hidden="true" /> Bearbeiten
          </DropdownMenuItem>
          {canManageConsent && (
            <DropdownMenuItem className="min-h-11" onSelect={onConsent}>
              <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" /> Einwilligung pflegen
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className="min-h-11" onSelect={onToggleActive}>
            {inactive ? <UserCheck className="mr-2 h-4 w-4" aria-hidden="true" /> : <UserX className="mr-2 h-4 w-4" aria-hidden="true" />}
            {inactive ? "Wieder aktiv setzen" : "Auf nicht aktiv setzen"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11 text-destructive focus:text-destructive" onSelect={onDelete}>
            <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" /> Löschen
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function EmptySquad({ onCreate, onImport }: { onCreate: () => void; onImport: () => void }) {
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-md border border-border bg-card p-6">
        <div className="flex items-center gap-2" aria-hidden="true">
          {[1, 4, 6, 8, 9, 10, 11].map((n) => (
            <ShirtNumber key={n} number={n} muted className="h-10 w-9 text-xl" />
          ))}
        </div>
        <p className="mt-5 font-display text-3xl font-bold leading-tight">Noch kein Kader</p>
        <p className="mt-2 max-w-md text-[15px] text-muted-foreground">
          Mit Kader siehst du nach dem Spiel, wer in der Startelf stand, wer getroffen und wer vorbereitet hat.
          Ohne Kader gibt es die Auswertung für das ganze Team.
        </p>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
        <li>
          <button type="button" onClick={onImport} className="flex min-h-[4.5rem] w-full items-center gap-4 px-4 py-3 text-left hover:bg-raised">
            <Camera className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-xl font-semibold leading-tight">Spielerliste fotografieren</span>
              <span className="block text-sm text-muted-foreground">Die KI liest Namen und Nummern aus, du prüfst vor dem Speichern.</span>
            </span>
          </button>
        </li>
        <li>
          <button type="button" onClick={onCreate} className="flex min-h-[4.5rem] w-full items-center gap-4 px-4 py-3 text-left hover:bg-raised">
            <Plus className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-xl font-semibold leading-tight">Spieler einzeln anlegen</span>
              <span className="block text-sm text-muted-foreground">Name, Nummer und Position.</span>
            </span>
          </button>
        </li>
        <li>
          <Link to="/matches/new" className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3 hover:bg-raised">
            <Users className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-xl font-semibold leading-tight">Erst einmal ohne Kader</span>
              <span className="block text-sm text-muted-foreground">Spiel anlegen, Spieler später nachtragen.</span>
            </span>
          </Link>
        </li>
      </ul>
    </div>
  );
}
