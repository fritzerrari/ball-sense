import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportBlock } from "@/components/report/ReportBlock";
import { supabase } from "@/integrations/supabase/client";

interface PlayerCard {
  player_id?: string;
  player_name: string;
  position?: string | null;
  strengths: { text: string; evidence_minute?: number }[];
  development_areas: { text: string; situation?: string }[];
  recommended_drill: string;
}

interface CardsResult {
  players: PlayerCard[];
  withoutConsent: number;
  reason?: "no_consent" | "no_data";
}

/** Pro Besuch nur ein KI-Aufruf je Spiel, auch wenn der Reiter mehrfach geöffnet wird. */
const cache = new Map<string, CardsResult>();

const asList = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

function toResult(data: unknown): CardsResult {
  const d = (data ?? {}) as { players?: unknown; without_consent?: unknown; reason?: unknown };
  const players = asList<PlayerCard>(d.players)
    .filter((p) => p && typeof p.player_name === "string")
    .map((p) => ({
      ...p,
      strengths: asList<PlayerCard["strengths"][number]>(p.strengths).filter((s) => s && typeof s.text === "string"),
      development_areas: asList<PlayerCard["development_areas"][number]>(p.development_areas).filter((s) => s && typeof s.text === "string"),
      recommended_drill: typeof p.recommended_drill === "string" ? p.recommended_drill : "",
    }));
  return {
    players,
    withoutConsent: typeof d.without_consent === "number" ? d.without_consent : 0,
    reason: d.reason === "no_consent" || d.reason === "no_data" ? d.reason : undefined,
  };
}

/** Spielerkarten der KI: Stärken, nächste Schritte und eine Übung. Nur für Spieler mit Einwilligung. */
export default function PlayerDevelopmentCards({ matchId }: { matchId: string }) {
  const [result, setResult] = useState<CardsResult | null>(() => cache.get(matchId) ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("player-development", { body: { match_id: matchId } });
      if (fnError) throw fnError;
      const next = toResult(data);
      cache.set(matchId, next);
      setResult(next);
    } catch (err) {
      console.error(err);
      setError("Die Spielerkarten konnten gerade nicht erstellt werden. Versuch es gleich noch einmal.");
    } finally {
      setBusy(false);
    }
  }, [matchId]);

  useEffect(() => {
    const cached = cache.get(matchId);
    if (cached) setResult(cached);
    else void load();
  }, [matchId, load]);

  const action = result && result.players.length > 0 && (
    <Button variant="outline" onClick={() => void load()} disabled={busy} className="h-11 gap-2">
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      Neu erstellen
    </Button>
  );

  return (
    <ReportBlock
      title="Spielerkarten"
      note="Vorschlag der KI aus euren Einträgen und den Spielfotos. Nur für Spieler mit Einwilligung."
      action={action || undefined}
    >
      {!result && busy && (
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Spielerkarten werden erstellt">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-44 w-full rounded-md" />
          ))}
        </div>
      )}

      {error && (
        <div className="space-y-3 rounded-md border border-border bg-card p-4">
          <p className="text-[15px]">{error}</p>
          <Button variant="outline" onClick={() => void load()} disabled={busy} className="h-11">
            Noch einmal versuchen
          </Button>
        </div>
      )}

      {result && result.players.length === 0 && !error && (
        <div className="space-y-3 rounded-md border border-dashed border-border p-4">
          <p className="text-[15px] text-muted-foreground">
            {result.reason === "no_consent"
              ? "Für keinen Spieler dieses Spiels liegt eine Einwilligung vor. Ohne Einwilligung gibt es keine Einzelbewertung."
              : result.reason === "no_data"
                ? "Für dieses Spiel fehlen Werte je Spieler. Trag Tore, Vorlagen und Wechsel ein oder warte, bis die Auswertung fertig ist."
                : "Für dieses Spiel gibt es noch keine Spielerkarten."}
          </p>
          {result.reason === "no_consent" ? (
            <Button asChild variant="outline" className="h-11">
              <Link to="/players">Einwilligungen im Kader pflegen</Link>
            </Button>
          ) : (
            <Button variant="outline" onClick={() => void load()} disabled={busy} className="h-11 gap-2">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Spielerkarten erstellen
            </Button>
          )}
        </div>
      )}

      {result && result.players.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {result.players.map((p, idx) => (
              <article key={(p.player_id ?? p.player_name) + idx} className="rounded-md border border-border bg-card p-4">
                <h4 className="font-display text-xl font-semibold leading-tight">{p.player_name}</h4>
                {p.position && <p className="text-sm text-muted-foreground">{p.position}</p>}

                {p.strengths.length > 0 && (
                  <>
                    <p className="mt-3 text-sm text-muted-foreground">Gut gemacht</p>
                    <ul className="mt-1 space-y-1.5">
                      {p.strengths.map((s, i) => (
                        <li key={i} className="flex gap-3 text-[15px] leading-snug">
                          <span aria-hidden="true" className="mt-2 h-1.5 w-3 shrink-0 rounded-full bg-win" />
                          <span>
                            {s.text}
                            {typeof s.evidence_minute === "number" && <span className="text-muted-foreground"> (Minute {s.evidence_minute})</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}

                {p.development_areas.length > 0 && (
                  <>
                    <p className="mt-3 text-sm text-muted-foreground">Als Nächstes</p>
                    <ul className="mt-1 space-y-1.5">
                      {p.development_areas.map((d, i) => (
                        <li key={i} className="flex gap-3 text-[15px] leading-snug">
                          <span aria-hidden="true" className="mt-2 h-1.5 w-3 shrink-0 rounded-full bg-foreground/60" />
                          <span>
                            {d.text}
                            {d.situation && <span className="block text-sm text-muted-foreground">{d.situation}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}

                {p.recommended_drill && (
                  <p className="mt-3 border-t border-border pt-3 text-[15px]">
                    <span className="font-semibold">Übung: </span>
                    {p.recommended_drill}
                  </p>
                )}
              </article>
            ))}
          </div>
          {result.withoutConsent > 0 && (
            <p className="text-sm text-muted-foreground">
              {result.withoutConsent === 1
                ? "1 Spieler im Aufgebot hat keine Einwilligung und bekommt deshalb keine Karte."
                : `${result.withoutConsent} Spieler im Aufgebot haben keine Einwilligung und bekommen deshalb keine Karte.`}
            </p>
          )}
        </>
      )}
    </ReportBlock>
  );
}
