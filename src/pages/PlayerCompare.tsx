import { useId, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppLayout from "@/components/AppLayout";
import { usePlayers } from "@/hooks/use-players";
import { usePlayerSeason } from "@/hooks/use-player-season";
import { ShirtNumber } from "@/components/matchday/primitives";
import type { PlayerSeason } from "@/lib/player-season";
import { formatGrade } from "@/lib/match-result";
import { cn } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Zeilen aus usePlayers (Supabase-Typen)
type PlayerRow = any;

type Line = { label: string; a: number | null; b: number | null; format?: (v: number) => string };

function lines(a: PlayerSeason | null, b: PlayerSeason | null): Line[] {
  const rows: Line[] = [
    { label: "Spiele im Kader", a: a?.appearances ?? null, b: b?.appearances ?? null },
    { label: "Startelf", a: a?.starts ?? null, b: b?.starts ?? null },
    { label: "Tore", a: a?.goals ?? null, b: b?.goals ?? null },
    { label: "Vorlagen", a: a?.assists ?? null, b: b?.assists ?? null },
    { label: "Gelbe Karten", a: a?.yellow ?? null, b: b?.yellow ?? null },
    { label: "Platzverweise", a: a?.red ?? null, b: b?.red ?? null },
  ];
  // Gemessene Werte (z. B. aus einem Import) nur, wenn beide sie haben – sonst wäre der Vergleich schief.
  const pair = (key: "passAccuracy" | "duelRate" | "rating", label: string, format: (v: number) => string) => {
    const va = a?.measured[key] ?? null;
    const vb = b?.measured[key] ?? null;
    if (va !== null && vb !== null) rows.push({ label, a: va, b: vb, format });
  };
  pair("passAccuracy", "Angekommene Pässe", (v) => `${Math.round(v)} %`);
  pair("duelRate", "Gewonnene Zweikämpfe", (v) => `${Math.round(v)} %`);
  pair("rating", "Ø Note", (v) => formatGrade(v) ?? "–");
  return rows;
}

function PlayerPicker({ label, value, onChange, players, exclude }: { label: string; value: string; onChange: (id: string) => void; players: PlayerRow[]; exclude?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="">Spieler wählen</option>
        {players.filter((p) => p.id !== exclude).map((p) => (
          <option key={p.id} value={p.id}>{typeof p.number === "number" ? `${p.number}  ` : ""}{p.name}</option>
        ))}
      </select>
    </div>
  );
}

export default function PlayerCompare() {
  const [params, setParams] = useSearchParams();
  const p1 = params.get("p1") ?? "";
  const p2 = params.get("p2") ?? "";
  const { data: players } = usePlayers();
  const active = useMemo(() => (players ?? []).filter((p: PlayerRow) => p.active !== false), [players]);
  const playerA = active.find((p: PlayerRow) => p.id === p1) ?? (players ?? []).find((p: PlayerRow) => p.id === p1) ?? null;
  const playerB = active.find((p: PlayerRow) => p.id === p2) ?? (players ?? []).find((p: PlayerRow) => p.id === p2) ?? null;
  const { season: seasonA, isLoading: loadingA } = usePlayerSeason(playerA);
  const { season: seasonB, isLoading: loadingB } = usePlayerSeason(playerB);

  const setPlayer = (key: "p1" | "p2", id: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set(key, id);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const shared = useMemo(() => {
    if (!seasonA || !seasonB) return 0;
    const inA = new Set(seasonA.matches.filter((m) => m.role !== null).map((m) => m.matchId));
    return seasonB.matches.filter((m) => m.role !== null && inA.has(m.matchId)).length;
  }, [seasonA, seasonB]);

  const ready = playerA && playerB && seasonA && seasonB && !loadingA && !loadingB;

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="font-display text-4xl font-bold leading-none">Vergleich</h1>

        <div className="grid gap-3 sm:grid-cols-2">
          <PlayerPicker label="Spieler links" value={p1} onChange={(id) => setPlayer("p1", id)} players={active} exclude={p2} />
          <PlayerPicker label="Spieler rechts" value={p2} onChange={(id) => setPlayer("p2", id)} players={active} exclude={p1} />
        </div>

        {!playerA || !playerB ? (
          <div className="rounded-md border border-dashed border-border p-8 text-center">
            <p className="font-display text-2xl font-semibold">Zwei Spieler wählen</p>
            <p className="mx-auto mt-2 max-w-sm text-[15px] text-muted-foreground">
              Verglichen wird, was ihr eingetragen habt: Aufstellungen, Tore, Vorlagen und Karten.
            </p>
          </div>
        ) : !ready ? (
          <div className="h-64 animate-pulse rounded-md bg-muted" />
        ) : (
          <>
            <div className="overflow-hidden rounded-md border border-border bg-card">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border p-4">
                <Link to={`/players/${playerA.id}`} className="flex min-w-0 flex-col items-start gap-2 hover:underline sm:flex-row sm:items-center sm:gap-3">
                  <ShirtNumber number={playerA.number} />
                  <span className="min-w-0 break-words font-display text-xl font-semibold leading-tight">{playerA.name}</span>
                </Link>
                <span className="text-sm text-muted-foreground">gegen</span>
                <Link to={`/players/${playerB.id}`} className="flex min-w-0 flex-col items-end gap-2 text-right hover:underline sm:flex-row-reverse sm:items-center sm:gap-3">
                  <ShirtNumber number={playerB.number} />
                  <span className="min-w-0 break-words font-display text-xl font-semibold leading-tight">{playerB.name}</span>
                </Link>
              </div>
              <table className="w-full">
                <caption className="sr-only">Saisonbilanz von {playerA.name} und {playerB.name}</caption>
                <thead className="sr-only">
                  <tr>
                    <th scope="col">{playerA.name}</th>
                    <th scope="col">Wert</th>
                    <th scope="col">{playerB.name}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lines(seasonA, seasonB).map((line) => {
                    const fmt = line.format ?? ((v: number) => String(v));
                    const lead = line.a !== null && line.b !== null && line.a !== line.b ? (line.a > line.b ? "a" : "b") : null;
                    // Bei Karten ist weniger besser – nicht hervorheben.
                    const neutral = line.label === "Gelbe Karten" || line.label === "Platzverweise";
                    return (
                      <tr key={line.label}>
                        <td className={cn("w-1/3 px-4 py-3 font-display text-2xl font-bold tabular-nums", !neutral && lead === "b" && "text-muted-foreground")}>
                          {line.a === null ? "–" : fmt(line.a)}
                        </td>
                        <th scope="row" className="px-2 py-3 text-center text-sm font-normal text-muted-foreground">{line.label}</th>
                        <td className={cn("w-1/3 px-4 py-3 text-right font-display text-2xl font-bold tabular-nums", !neutral && lead === "a" && "text-muted-foreground")}>
                          {line.b === null ? "–" : fmt(line.b)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-muted-foreground">
              {shared > 0 ? `${shared === 1 ? "1 Spiel" : `${shared} Spiele`} standen beide gemeinsam im Kader. ` : ""}
              Laufwerte vergleichen wir hier nicht: Sie sind aus den Spielfotos nur grob geschätzt.
            </p>
          </>
        )}
      </div>
    </AppLayout>
  );
}
