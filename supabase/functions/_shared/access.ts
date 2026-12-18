// Zentrale Zugriffsprüfung für Edge Functions.
//
// Viele Functions arbeiten mit dem Service-Role-Key und umgehen damit RLS.
// Bevor sie Daten lesen oder KI-Läufe starten, MÜSSEN sie hier prüfen,
// wer anfragt und ob der Aufrufer zu dem Spiel / Verein gehört:
//
//   - "internal":  Server-zu-Server-Aufruf mit dem Service-Role-Key
//                  (z. B. camera-ops → analyze-match → generate-insights)
//   - "user":      eingeloggter Nutzer; Vereinszugehörigkeit kommt aus
//                  get_user_club_id() – exakt wie in den RLS-Policies
//   - "anonymous": kein oder ungültiges Token (Publishable-/Anon-Key)
//
// Helfer-Handys ohne Login weisen sich über ihren Kamera-Session-Token aus
// (gleiche Prüfung wie in camera-ops).
//
// Das Modul ist absichtlich frei von Seiteneffekten und importiert keinen
// Supabase-Client, damit es ohne Server in Deno-Tests geprüft werden kann.

// deno-lint-ignore-file no-explicit-any

/** Minimaler Ausschnitt des Supabase-Clients, den die Prüfung braucht. */
export interface AccessClient {
  auth: {
    getUser(jwt?: string): Promise<{ data: { user: { id: string } | null } | null; error: unknown }>;
  };
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
  // Query-Builder bewusst offen typisiert: Tests reichen Fakes, Produktion den echten Client.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from(table: string): any;
}

export class AccessError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404, message: string) {
    super(message);
    this.name = "AccessError";
  }
}

export type Caller =
  | { kind: "internal" }
  | { kind: "user"; userId: string; clubId: string | null; isPlatformAdmin: boolean }
  | { kind: "anonymous" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function bearerToken(req: Request): string | null {
  const header = req.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header.trim());
  return match ? match[1] : null;
}

/** Vergleich in konstanter Zeit, damit der Server-Key nicht per Timing erraten wird. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function serviceRoleKey(override?: string): string {
  if (override !== undefined) return override;
  try {
    return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  } catch {
    return "";
  }
}

/** Ermittelt, wer die Anfrage stellt. Wirft nie wegen fehlender Rechte. */
export async function resolveCaller(
  req: Request,
  admin: AccessClient,
  serviceKeyOverride?: string,
): Promise<Caller> {
  const key = serviceRoleKey(serviceKeyOverride);
  const token = bearerToken(req);
  const apiKeyHeader = req.headers.get("apikey") ?? "";

  if (key && ((token && constantTimeEqual(token, key)) || (apiKeyHeader && constantTimeEqual(apiKeyHeader, key)))) {
    return { kind: "internal" };
  }
  // Nur echte Nutzer-JWTs (drei Teile) prüfen; Publishable-Keys sind keine Nutzer.
  if (!token || token.split(".").length !== 3) return { kind: "anonymous" };

  const { data, error } = await admin.auth.getUser(token);
  const userId = data?.user?.id;
  if (error || !userId) return { kind: "anonymous" };

  const [club, superAdmin, roleAdmin] = await Promise.all([
    admin.rpc("get_user_club_id", { _user_id: userId }),
    admin.rpc("is_super_admin", { _user_id: userId }),
    admin.rpc("has_role", { _user_id: userId, _role: "admin" }),
  ]);

  return {
    kind: "user",
    userId,
    clubId: typeof club?.data === "string" ? club.data : null,
    isPlatformAdmin: superAdmin?.data === true || roleAdmin?.data === true,
  };
}

/** Eingeloggter Nutzer oder interner Aufruf. */
export async function requireUser(req: Request, admin: AccessClient, serviceKeyOverride?: string) {
  const caller = await resolveCaller(req, admin, serviceKeyOverride);
  if (caller.kind === "anonymous") throw new AccessError(401, "Anmeldung erforderlich");
  return caller;
}

/** Nur Server-zu-Server-Aufrufe mit dem Service-Role-Key. */
export function requireInternal(req: Request, serviceKeyOverride?: string): void {
  const key = serviceRoleKey(serviceKeyOverride);
  const token = bearerToken(req);
  const apiKeyHeader = req.headers.get("apikey") ?? "";
  const ok = !!key && ((!!token && constantTimeEqual(token, key)) || (!!apiKeyHeader && constantTimeEqual(apiKeyHeader, key)));
  if (!ok) throw new AccessError(403, "Nur für interne Aufrufe");
}

/** Zugriff auf ein Spiel: intern, Plattform-Admin oder Mitglied des Heimvereins (wie RLS). */
export async function requireMatchAccess(
  req: Request,
  admin: AccessClient,
  matchId: unknown,
  serviceKeyOverride?: string,
): Promise<{ caller: Caller; homeClubId: string | null }> {
  if (!isUuid(matchId)) throw new AccessError(400, "Ungültige match_id");
  const caller = await resolveCaller(req, admin, serviceKeyOverride);
  if (caller.kind === "anonymous") throw new AccessError(401, "Anmeldung erforderlich");

  const { data: match, error } = await admin.from("matches").select("id, home_club_id").eq("id", matchId).maybeSingle();
  if (error) throw error;
  // Gleiche Antwort für "gibt es nicht" und "gehört dir nicht" – verrät keine fremden Spiele.
  if (!match) throw new AccessError(404, "Spiel nicht gefunden");

  const homeClubId: string | null = match.home_club_id ?? null;
  if (caller.kind === "internal") return { caller, homeClubId };
  if (caller.kind === "user" && (caller.isPlatformAdmin || (!!caller.clubId && caller.clubId === homeClubId))) {
    return { caller, homeClubId };
  }
  throw new AccessError(404, "Spiel nicht gefunden");
}

/** Zugriff auf einen Verein: intern, Plattform-Admin oder eigener Verein. */
export async function requireClubAccess(
  req: Request,
  admin: AccessClient,
  clubId: unknown,
  serviceKeyOverride?: string,
): Promise<Caller> {
  if (!isUuid(clubId)) throw new AccessError(400, "Ungültige club_id");
  const caller = await resolveCaller(req, admin, serviceKeyOverride);
  if (caller.kind === "anonymous") throw new AccessError(401, "Anmeldung erforderlich");
  if (caller.kind === "internal") return caller;
  if (caller.isPlatformAdmin || caller.clubId === clubId) return caller;
  throw new AccessError(403, "Kein Zugriff auf diesen Verein");
}

async function sha256Hex(value: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Gültige Kamera-Session eines Helfer-Handys für genau dieses Spiel (wie camera-ops). */
export async function hasValidHelperSession(
  admin: AccessClient,
  sessionToken: unknown,
  matchId: unknown,
): Promise<boolean> {
  if (typeof sessionToken !== "string" || sessionToken.length < 8 || !isUuid(matchId)) return false;
  const tokenHash = await sha256Hex(sessionToken);
  const { data, error } = await admin
    .from("camera_access_sessions")
    .select("id, expires_at")
    .eq("session_token_hash", tokenHash)
    .eq("match_id", matchId)
    .maybeSingle();
  if (error || !data) return false;
  return new Date(data.expires_at).getTime() > Date.now();
}

/** Spielzugriff für Trainer ODER Helfer mit gültiger Kamera-Session. */
export async function requireMatchAccessOrHelper(
  req: Request,
  admin: AccessClient,
  matchId: unknown,
  sessionToken: unknown,
  serviceKeyOverride?: string,
): Promise<{ via: "helper" | "caller" }> {
  if (await hasValidHelperSession(admin, sessionToken, matchId)) return { via: "helper" };
  await requireMatchAccess(req, admin, matchId, serviceKeyOverride);
  return { via: "caller" };
}

/** Wandelt AccessError in eine JSON-Antwort um; andere Fehler gibt es unverändert weiter. */
export function accessErrorResponse(err: unknown, corsHeaders: Record<string, string>): Response | null {
  if (!(err instanceof AccessError)) return null;
  return new Response(JSON.stringify({ error: err.message }), {
    status: err.status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Bequemer Wächter für den Anfang eines Handlers:
 *   const denied = await guard(() => requireMatchAccess(req, supabase, match_id), corsHeaders);
 *   if (denied) return denied;
 */
export async function guard(check: () => unknown | Promise<unknown>, corsHeaders: Record<string, string>): Promise<Response | null> {
  try {
    await check();
    return null;
  } catch (err) {
    const response = accessErrorResponse(err, corsHeaders);
    if (response) return response;
    throw err;
  }
}
