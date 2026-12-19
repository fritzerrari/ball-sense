/**
 * Befehle vom Trainer an die Helfer-Handys (Antwort des Heartbeats).
 * Neue Server liefern eine Liste mit Zeitstempeln, ältere nur ein Wort.
 * Jeder Befehl wird genau einmal ausgeführt, auch wenn er doppelt ankommt.
 */

export type HelperCommand = "start" | "halftime" | "stop" | "ping";
export interface QueuedCommand {
  c: HelperCommand;
  at: number;
}

const COMMANDS = new Set<HelperCommand>(["start", "halftime", "stop", "ping"]);

function isCommand(value: unknown): value is HelperCommand {
  return typeof value === "string" && COMMANDS.has(value as HelperCommand);
}

export function extractCommands(response: unknown, now = Date.now()): QueuedCommand[] {
  if (!response || typeof response !== "object") return [];
  const r = response as Record<string, unknown>;
  if (Array.isArray(r.commands)) {
    return r.commands
      .filter((entry): entry is QueuedCommand =>
        !!entry && typeof entry === "object" && isCommand((entry as QueuedCommand).c)
        && Number.isFinite((entry as QueuedCommand).at))
      .map((entry) => ({ c: entry.c, at: entry.at }))
      .sort((a, b) => a.at - b.at);
  }
  return isCommand(r.command) ? [{ c: r.command, at: now }] : [];
}

/** Nur Befehle, die noch nicht ausgeführt wurden. */
export function takeFresh(commands: QueuedCommand[], lastSeenAt: number): { fresh: QueuedCommand[]; lastSeenAt: number } {
  const fresh = commands.filter((entry) => entry.at > lastSeenAt);
  const newest = fresh.reduce((max, entry) => Math.max(max, entry.at), lastSeenAt);
  return { fresh, lastSeenAt: newest };
}
