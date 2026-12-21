// Player-Portal — Read-Only-Sicht für Spieler/Eltern (verlinkt via player_portal_invites).
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { SkeletonCard } from "@/components/SkeletonCard";
import { HeatmapField } from "@/components/HeatmapField";
import { mergeHeatmaps } from "@/lib/stats";
import { LogOut, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Navigate } from "react-router-dom";

interface PlayerLike { id: string; name: string; number: number | null; position: string | null }
interface StatLike {
  match_id: string;
  distance_km: number | null;
  top_speed_kmh: number | null;
  heatmap_grid: number[][] | null;
}

export default function PlayerPortal() {
  const { user, loading } = useAuth();
  const [player, setPlayer] = useState<PlayerLike | null>(null);
  const [stats, setStats] = useState<StatLike[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    if (loading || !user) return;
    (async () => {
      const { data: profile } = await supabase.from("profiles").select("player_portal_player_id").eq("user_id", user.id).maybeSingle();
      const playerId = profile?.player_portal_player_id;
      if (!playerId) { setLoadingData(false); return; }
      const [{ data: p }, { data: s }] = await Promise.all([
        supabase.from("players").select("id, name, number, position").eq("id", playerId).maybeSingle(),
        supabase.from("player_match_stats").select("match_id, distance_km, top_speed_kmh, heatmap_grid").eq("player_id", playerId),
      ]);
      setPlayer(p as PlayerLike);
      setStats((s ?? []) as StatLike[]);
      setLoadingData(false);
    })();
  }, [user, loading]);

  // Erst prüfen, ob überhaupt jemand angemeldet ist: sonst bliebe der Ladezustand
  // für immer stehen, weil ohne Nutzer keine Daten geladen werden.
  if (!loading && !user) return <Navigate to={`/login?redirect=${encodeURIComponent("/player-portal")}`} replace />;
  if (loading || loadingData) {
    return <div className="mx-auto max-w-3xl p-6"><SkeletonCard count={3} /></div>;
  }
  if (!player) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="font-display text-4xl font-bold leading-none">Spielerbereich</h1>
        <p className="mt-3 text-[15px] text-muted-foreground">
          Dein Konto ist noch keinem Spieler zugeordnet. Bitte deinen Trainer, dich mit dieser E-Mail-Adresse einzuladen.
        </p>
        <Button variant="outline" className="mt-6 h-11" onClick={() => supabase.auth.signOut()}>
          <LogOut className="mr-2 h-4 w-4" aria-hidden="true" /> Abmelden
        </Button>
      </div>
    );
  }

  const games = new Set(stats.map((x) => x.match_id)).size;
  const kmValues = stats.map((x) => x.distance_km).filter((v): v is number => typeof v === "number" && v > 0 && v < 20);
  const speedValues = stats.map((x) => x.top_speed_kmh).filter((v): v is number => typeof v === "number" && v > 0 && v < 40);
  const avgKm = kmValues.length >= 2 ? kmValues.reduce((sum, v) => sum + v, 0) / kmValues.length : null;
  const maxSpeed = speedValues.length ? Math.max(...speedValues) : null;
  const grids = stats.map((x) => x.heatmap_grid).filter(Boolean) as number[][][];
  const heatmap = grids.length ? mergeHeatmaps(grids) : null;
  const de1 = (v: number) => v.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pb-12 pt-6">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-14 shrink-0 items-center justify-center rounded-[3px] border border-border bg-ink font-display text-3xl font-bold tabular-nums text-chalk" aria-hidden="true">
            {player.number ?? <User className="h-6 w-6" />}
          </span>
          <div>
            <h1 className="font-display text-4xl font-bold leading-none">{player.name}</h1>
            <p className="mt-1 text-[15px] text-muted-foreground">
              {player.position ? `${player.position}, ` : ""}
              {games === 1 ? "1 ausgewertetes Spiel" : `${games} ausgewertete Spiele`}
            </p>
          </div>
        </div>
        <Button variant="ghost" className="h-11" onClick={() => supabase.auth.signOut()}>
          <LogOut className="mr-2 h-4 w-4" aria-hidden="true" /> Abmelden
        </Button>
      </header>

      {games === 0 ? (
        <p className="rounded-md border border-dashed border-border p-4 text-[15px] text-muted-foreground">
          Noch keine Werte. Sie erscheinen nach dem ersten ausgewerteten Spiel, wenn deine Einwilligung eingetragen ist.
        </p>
      ) : (
        <>
          {heatmap && (
            <section aria-labelledby="heatmap-heading" className="space-y-2">
              <h2 id="heatmap-heading" className="font-display text-2xl font-bold">
                Wo du am meisten warst
              </h2>
              <div className="rounded-md border border-border bg-card p-3">
                <HeatmapField grid={heatmap} />
              </div>
              <p className="text-sm text-muted-foreground">Aus den Spielfotos zusammengesetzt. Zeigt grobe Zonen, keine Laufwege.</p>
            </section>
          )}

          {(avgKm !== null || maxSpeed !== null) && (
            <details className="group rounded-md border border-border bg-card">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium">
                Laufwerte, grob geschätzt
                <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90">
                  ›
                </span>
              </summary>
              <div className="space-y-3 border-t border-border px-4 py-4">
                <p className="text-[15px] text-muted-foreground">
                  Aus Einzelbildern im Abstand von 15 bis 60 Sekunden geschätzt. Das ist eine grobe Richtung, kein Messwert.
                </p>
                <dl className="grid grid-cols-2 gap-4">
                  {avgKm !== null && (
                    <div>
                      <dt className="text-sm text-muted-foreground">Laufstrecke pro Spiel</dt>
                      <dd className="font-display text-2xl font-bold tabular-nums">ca. {de1(avgKm)} km</dd>
                    </div>
                  )}
                  {maxSpeed !== null && (
                    <div>
                      <dt className="text-sm text-muted-foreground">Höchstes Tempo</dt>
                      <dd className="font-display text-2xl font-bold tabular-nums">ca. {Math.round(maxSpeed)} km/h</dd>
                    </div>
                  )}
                </dl>
              </div>
            </details>
          )}
        </>
      )}

      <p className="text-sm text-muted-foreground">Nur zum Ansehen. Tore, Vorlagen und den Spielbericht bespricht dein Trainer mit dir.</p>
    </div>
  );
}
