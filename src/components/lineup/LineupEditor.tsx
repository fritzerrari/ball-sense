import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, History, Loader2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { ShirtNumber } from "@/components/matchday/primitives";
import { usePlayers } from "@/hooks/use-players";
import { useHomeLineup, usePreviousLineup, useSaveLineup } from "@/hooks/use-lineup";
import { countRoles, selectionFromRows, setRole, SQUAD_SIZES, togglePlayer, type Selection } from "@/lib/lineup";
import { buildSquadGroups, type SquadPlayer } from "@/lib/squad";
import { cn } from "@/lib/utils";

const SIZE_KEY = "fieldiq_squad_size";

function storedSize(): number {
  try {
    const value = Number(localStorage.getItem(SIZE_KEY));
    return (SQUAD_SIZES as readonly number[]).includes(value) ? value : 11;
  } catch {
    return 11;
  }
}

/** „Wer ist dabei?“ – antippen genügt, die ersten füllen die Startelf. */
export function LineupEditor({ matchId, onDone, doneLabel = "Aufstellung speichern" }: { matchId: string; onDone: () => void; doneLabel?: string }) {
  const { clubId } = useAuth();
  const playersQuery = usePlayers();
  const lineupQuery = useHomeLineup(matchId);
  const { data: previous } = usePreviousLineup(clubId, matchId);
  const save = useSaveLineup(matchId);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [size, setSize] = useState(storedSize);

  const players = useMemo(
    () => ((playersQuery.data ?? []) as unknown as SquadPlayer[]).filter((p) => p.active !== false),
    [playersQuery.data],
  );
  const playerIds = useMemo(() => new Set(players.map((p) => p.id)), [players]);
  const groups = useMemo(() => buildSquadGroups(players, { filter: "all", search: "", sortBy: "number" }), [players]);

  // Gespeicherten Stand einmal übernehmen; spätere Nachladungen überschreiben keine Eingaben.
  useEffect(() => {
    if (selection === null && lineupQuery.data && playersQuery.data) {
      setSelection(selectionFromRows(lineupQuery.data, playerIds));
    }
  }, [selection, lineupQuery.data, playersQuery.data, playerIds]);

  if (playersQuery.isError || lineupQuery.isError) {
    return (
      <div className="space-y-3 py-6 text-center">
        <p className="text-[15px]">Die Aufstellung konnte nicht geladen werden. Prüfe deine Verbindung.</p>
        <Button variant="outline" onClick={() => { void playersQuery.refetch(); void lineupQuery.refetch(); }}>Erneut laden</Button>
      </div>
    );
  }
  if (selection === null) {
    return <div className="flex justify-center py-10" role="status" aria-label="Kader wird geladen"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  if (players.length === 0) {
    return (
      <div className="space-y-4 py-8 text-center">
        <UsersRound className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
        <p className="font-display text-2xl font-semibold">Noch keine Spieler im Kader</p>
        <p className="mx-auto max-w-sm text-[15px] text-muted-foreground">Lege sie einmal an, danach wählst du vor jedem Spiel nur noch aus.</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild><Link to="/players">Kader anlegen</Link></Button>
          <Button variant="ghost" onClick={onDone}>Später</Button>
        </div>
      </div>
    );
  }

  const counts = countRoles(selection);
  const lastTime = selectionFromRows(previous ?? [], playerIds);

  const chooseSize = (value: number) => {
    setSize(value);
    try { localStorage.setItem(SIZE_KEY, String(value)); } catch { /* privater Modus */ }
  };

  const submit = () => {
    save.mutate(
      { selection, players },
      {
        onSuccess: () => { toast.success("Aufstellung gespeichert"); onDone(); },
        onError: () => toast.error("Nicht gespeichert. Bitte Verbindung prüfen und noch einmal tippen."),
      },
    );
  };

  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted-foreground">Tippe alle an, die dabei sind. Die ersten {size} stehen in der Startelf, der Rest auf der Bank.</p>

      <div className="flex flex-wrap items-center gap-2">
        {Object.keys(lastTime).length > 0 && (
          <Button type="button" variant="secondary" size="sm" className="gap-2" onClick={() => setSelection(lastTime)}>
            <History className="h-4 w-4" aria-hidden="true" /> Wie beim letzten Mal
          </Button>
        )}
        {counts.start + counts.bench > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setSelection({})}>Leeren</Button>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          Spielform
          <select value={size} onChange={(e) => chooseSize(Number(e.target.value))} className="h-11 rounded-md border border-input bg-card px-2 text-foreground">
            {SQUAD_SIZES.map((s) => <option key={s} value={s}>{s} gegen {s}</option>)}
          </select>
        </label>
      </div>

      {groups.map((group) => (
        <section key={group.key} aria-label={group.label}>
          <h3 className="mb-1.5 font-display text-lg font-semibold text-muted-foreground">{group.label}</h3>
          <ul className="space-y-1.5">
            {group.players.map((player) => {
              const role = selection[player.id];
              return (
                <li key={player.id} className={cn("flex items-center gap-2 rounded-lg border p-1.5 transition-colors", role ? "border-primary/60 bg-primary/10" : "border-border bg-card")}>
                  <button type="button" aria-pressed={!!role} onClick={() => setSelection(togglePlayer(selection, player.id, size))} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left">
                    <ShirtNumber number={player.number} muted={!role} />
                    <span className="min-w-0 flex-1 truncate text-base font-semibold">{player.name}</span>
                    {!role && <span className="pr-2 text-sm text-muted-foreground">nicht dabei</span>}
                  </button>
                  {role && (
                    <div role="group" aria-label={`Rolle von ${player.name}`} className="flex shrink-0 rounded-md bg-background p-0.5">
                      {(["start", "bench"] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          aria-pressed={role === r}
                          onClick={() => setSelection(setRole(selection, player.id, r))}
                          className={cn("h-11 rounded px-3 text-sm font-semibold", role === r ? "bg-foreground text-background" : "text-muted-foreground")}
                        >
                          {r === "start" ? "Start" : "Bank"}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="sticky bottom-0 -mx-1 space-y-2 border-t border-border bg-background px-1 py-3">
        <p aria-live="polite" className={cn("text-sm", counts.start > size ? "font-semibold text-warning" : "text-muted-foreground")}>
          {counts.start} von {size} in der Startelf, {counts.bench} auf der Bank
          {counts.start > size ? " – bitte jemanden auf die Bank setzen" : ""}
        </p>
        <Button type="button" className="h-12 w-full text-base font-semibold" disabled={save.isPending} onClick={submit}>
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-5 w-5" aria-hidden="true" />}
          {doneLabel}
        </Button>
      </div>
    </div>
  );
}
