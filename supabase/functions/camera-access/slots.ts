/**
 * Plätze für Helfer-Kameras eines Spiels (reine Logik, testbar).
 *
 * - Kamera 0 gehört dem Trainer-Handy. Helfer bekommen 1, 2 oder 3
 *   (Analyse und Zusammenführung kennen genau die Kameras 0–3).
 *   Vorher bekam der erste Helfer die 0 und landete in der Datei des Trainers.
 * - Mehrere Eltern dürfen denselben Code nutzen: Ein Handy wird über seine
 *   Geräte-Kennung wiedererkannt. Vorher warf der zweite Elternteil mit demselben
 *   Code den ersten hinaus (dessen Sitzung wurde ungültig).
 */

export const HELPER_SLOTS = [1, 2, 3] as const;

export interface ActiveSession {
  id: string;
  code_id: string;
  camera_index: number | null;
  status_data?: unknown;
  created_at?: string;
}

export type SlotDecision =
  | { kind: "reuse"; session: ActiveSession }
  | { kind: "new"; cameraIndex: number }
  | { kind: "full" };

function statusOf(session: ActiveSession): Record<string, unknown> {
  return session.status_data && typeof session.status_data === "object" ? session.status_data as Record<string, unknown> : {};
}

export function normalizeDeviceId(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9-]{8,64}$/.test(value) ? value : null;
}

export function pickHelperSlot(sessions: ActiveSession[], codeId: string, deviceId: string | null): SlotDecision {
  const sorted = [...sessions].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  if (deviceId) {
    const own = sorted.find((s) => statusOf(s).device_id === deviceId);
    if (own) return { kind: "reuse", session: own };
  } else {
    // Ältere App ohne Geräte-Kennung: bisheriges Verhalten (eine Sitzung je Code).
    const sameCode = sorted.find((s) => s.code_id === codeId);
    if (sameCode) return { kind: "reuse", session: sameCode };
  }

  const busy = new Set<number>();
  const leftOnly = new Map<number, boolean>();
  for (const s of sorted) {
    const index = s.camera_index;
    if (typeof index !== "number") continue;
    const left = statusOf(s).phase === "left";
    if (!left) busy.add(index);
    leftOnly.set(index, (leftOnly.get(index) ?? true) && left);
  }
  const free = HELPER_SLOTS.find((slot) => !busy.has(slot) && !leftOnly.has(slot));
  if (free !== undefined) return { kind: "new", cameraIndex: free };
  // Alle Plätze vergeben: einen Platz übernehmen, dessen Helfer gegangen ist.
  const fromLeft = HELPER_SLOTS.find((slot) => !busy.has(slot));
  if (fromLeft !== undefined) return { kind: "new", cameraIndex: fromLeft };
  return { kind: "full" };
}
