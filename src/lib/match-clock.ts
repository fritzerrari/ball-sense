/**
 * Spieluhr für Helfer: Die Spielminute richtet sich nach dem Anpfiff des Spiels,
 * nicht nach dem Moment, in dem der Helfer seine Kamera gestartet hat.
 * Vorher bekam ein Tor in der 23. Minute von einem Helfer, der in der 20. Minute
 * dazukam, die Minute 3.
 */

export interface HelperMatchState {
  event_lead_only?: boolean;
  h1_started_at?: string | null;
  h1_ended_at?: string | null;
  h2_started_at?: string | null;
  h2_ended_at?: string | null;
  recording_ended_at?: string | null;
  away_club_name?: string | null;
  home_club_name?: string | null;
}

export interface MatchClock {
  h1StartMs: number | null;
  h1EndMs: number | null;
  h2StartMs: number | null;
  h2EndMs: number | null;
}

function toMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function clockFromState(state: HelperMatchState | null | undefined): MatchClock {
  return {
    h1StartMs: toMs(state?.h1_started_at),
    h1EndMs: toMs(state?.h1_ended_at),
    h2StartMs: toMs(state?.h2_started_at),
    h2EndMs: toMs(state?.h2_ended_at),
  };
}

/**
 * Spielminute wie im restlichen System: gerundete Minuten seit Anpfiff der
 * Halbzeit (mindestens 1), in der 2. Halbzeit ab 45.
 * Ohne Server-Zeiten zählt der eigene Start des Geräts (bisheriges Verhalten).
 */
export function matchMinute(
  now: number,
  clock: MatchClock | null,
  fallback: { startMs: number; half: number },
): { minute: number; half: 1 | 2 } {
  const elapsed = (start: number) => Math.max(1, Math.round((now - start) / 60_000));
  if (clock?.h2StartMs !== null && clock?.h2StartMs !== undefined && now >= clock.h2StartMs) {
    return { minute: 45 + elapsed(clock.h2StartMs), half: 2 };
  }
  if (clock?.h1StartMs !== null && clock?.h1StartMs !== undefined && now >= clock.h1StartMs) {
    return { minute: elapsed(clock.h1StartMs), half: 1 };
  }
  const half = fallback.half === 2 ? 2 : 1;
  const start = fallback.startMs > 0 ? fallback.startMs : now;
  return { minute: half === 2 ? 45 + elapsed(start) : elapsed(start), half };
}

/** Läuft die 2. Halbzeit laut Server schon? */
export function secondHalfRunning(clock: MatchClock | null, now: number): boolean {
  return !!clock && clock.h2StartMs !== null && now >= clock.h2StartMs && clock.h2EndMs === null;
}
