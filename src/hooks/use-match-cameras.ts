import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { CameraSessionRow } from "@/lib/camera-fleet";

/**
 * Helfer-Sitzungen eines Spiels für den Trainer: Echtzeit-Updates plus
 * Abfrage alle 15 Sekunden als Rückfall (falls Realtime hängt oder fehlt).
 */
export function useMatchCameras(matchId: string | null, enabled = true) {
  const [rows, setRows] = useState<CameraSessionRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const mountedRef = useRef(true);

  const load = useCallback(async () => {
    if (!matchId) return;
    const { data, error } = await supabase
      .from("camera_access_sessions")
      .select("id, camera_index, created_at, last_used_at, transfer_authorized, status_data")
      .eq("match_id", matchId)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: true });
    if (!mountedRef.current) return;
    if (!error) setRows((data as unknown as CameraSessionRow[]) ?? []);
    setLoaded(true);
  }, [matchId]);

  useEffect(() => {
    mountedRef.current = true;
    if (!matchId || !enabled) return () => { mountedRef.current = false; };
    void load();
    const channel = supabase
      .channel(`match-cameras-${matchId}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "camera_access_sessions", filter: `match_id=eq.${matchId}` },
        () => { void load(); },
      )
      .subscribe();
    const poll = setInterval(() => { void load(); }, 15_000);
    return () => {
      mountedRef.current = false;
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [matchId, enabled, load]);

  return { rows, loaded, reload: load };
}

async function cameraOps(body: Record<string, unknown>): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { ok: false, error: "Nicht eingeloggt" };
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/camera-ops`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error ?? `Fehler ${res.status}` };
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Keine Verbindung" };
  }
}

/** Befehl an ein Helfer-Handy (start, halftime, stop, ping). */
export function sendCameraCommand(sessionId: string, command: "start" | "halftime" | "stop" | "ping") {
  return cameraOps({ action: "send-command", session_id: sessionId, command });
}

/** Befehl an alle Helfer-Handys eines Spiels, optional nur in bestimmten Phasen. */
export function broadcastCameraCommand(matchId: string, command: "start" | "halftime" | "stop", phases?: string[]) {
  return cameraOps({ action: "broadcast-command", match_id: matchId, command, ...(phases ? { phases } : {}) });
}

/** Datenübertragung für ein Helfer-Handy freigeben oder sperren. */
export function authorizeCamera(sessionId: string, authorized: boolean) {
  return cameraOps({ action: "authorize-transfer", session_id: sessionId, authorized });
}
