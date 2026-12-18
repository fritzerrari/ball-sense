import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  AccessError,
  bearerToken,
  constantTimeEqual,
  guard,
  hasValidHelperSession,
  isUuid,
  requireClubAccess,
  requireInternal,
  requireMatchAccess,
  requireMatchAccessOrHelper,
  requireUser,
  resolveCaller,
  type AccessClient,
} from "./access.ts";

const SERVICE_KEY = "service-role-secret";
const CLUB_A = "11111111-1111-4111-8111-111111111111";
const CLUB_B = "22222222-2222-4222-8222-222222222222";
const MATCH_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MATCH_MISSING = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_A = "u-a";
const USER_B = "u-b";
const ADMIN = "u-admin";
const JWT_A = "h.userA.s";
const JWT_B = "h.userB.s";
const JWT_ADMIN = "h.admin.s";

async function sha(value: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fakeClient(opts: { sessions?: Array<{ hash: string; match_id: string; expires_at: string }> } = {}): AccessClient {
  const users: Record<string, string> = { [JWT_A]: USER_A, [JWT_B]: USER_B, [JWT_ADMIN]: ADMIN };
  const clubs: Record<string, string | null> = { [USER_A]: CLUB_A, [USER_B]: CLUB_B, [ADMIN]: null };
  const matches = [{ id: MATCH_A, home_club_id: CLUB_A }];
  return {
    auth: {
      getUser(jwt?: string) {
        const id = jwt ? users[jwt] : undefined;
        return Promise.resolve(id ? { data: { user: { id } }, error: null } : { data: { user: null }, error: new Error("bad jwt") });
      },
    },
    rpc(fn: string, args?: Record<string, unknown>) {
      const uid = args?._user_id as string;
      if (fn === "get_user_club_id") return Promise.resolve({ data: clubs[uid] ?? null, error: null });
      if (fn === "is_super_admin") return Promise.resolve({ data: uid === ADMIN, error: null });
      if (fn === "has_role") return Promise.resolve({ data: false, error: null });
      return Promise.resolve({ data: null, error: new Error("unknown rpc") });
    },
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const builder = {
        select() { return builder; },
        eq(col: string, val: unknown) { filters[col] = val; return builder; },
        maybeSingle() {
          if (table === "matches") {
            return Promise.resolve({ data: matches.find((m) => m.id === filters.id) ?? null, error: null });
          }
          if (table === "camera_access_sessions") {
            const s = (opts.sessions ?? []).find((x) => x.hash === filters.session_token_hash && x.match_id === filters.match_id);
            return Promise.resolve({ data: s ? { id: "s1", expires_at: s.expires_at } : null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
      };
      return builder;
    },
  };
}

function req(token?: string, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request("https://x.test/fn", { method: "POST", headers });
}

async function status(p: Promise<unknown>): Promise<number> {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof AccessError) return e.status;
    throw e;
  }
}

Deno.test("Hilfsfunktionen: UUID, Bearer, konstanter Vergleich", () => {
  assert(isUuid(MATCH_A));
  assert(!isUuid("123"));
  assert(!isUuid(undefined));
  assertEquals(bearerToken(req("abc")), "abc");
  assertEquals(bearerToken(new Request("https://x.test", { headers: { Authorization: "Basic abc" } })), null);
  assert(constantTimeEqual("abc", "abc"));
  assert(!constantTimeEqual("abc", "abd"));
  assert(!constantTimeEqual("abc", "abcd"));
});

Deno.test("resolveCaller unterscheidet intern, Nutzer und anonym", async () => {
  const c = fakeClient();
  assertEquals((await resolveCaller(req(SERVICE_KEY), c, SERVICE_KEY)).kind, "internal");
  assertEquals((await resolveCaller(req(undefined, { apikey: SERVICE_KEY }), c, SERVICE_KEY)).kind, "internal");
  assertEquals((await resolveCaller(req(), c, SERVICE_KEY)).kind, "anonymous");
  assertEquals((await resolveCaller(req("sb_publishable_xyz"), c, SERVICE_KEY)).kind, "anonymous");
  assertEquals((await resolveCaller(req("h.unknown.s"), c, SERVICE_KEY)).kind, "anonymous");
  const user = await resolveCaller(req(JWT_A), c, SERVICE_KEY);
  assertEquals(user, { kind: "user", userId: USER_A, clubId: CLUB_A, isPlatformAdmin: false });
});

Deno.test("leerer Service-Key macht niemanden intern", async () => {
  const c = fakeClient();
  assertEquals((await resolveCaller(req(""), c, "")).kind, "anonymous");
  assertEquals(await status(Promise.resolve().then(() => requireInternal(req("x"), ""))), 403);
});

Deno.test("requireMatchAccess: eigener Verein ja, fremder Verein nein", async () => {
  const c = fakeClient();
  assertEquals(await status(requireMatchAccess(req(JWT_A), c, MATCH_A, SERVICE_KEY)), 200);
  assertEquals(await status(requireMatchAccess(req(JWT_B), c, MATCH_A, SERVICE_KEY)), 404);
  assertEquals(await status(requireMatchAccess(req(), c, MATCH_A, SERVICE_KEY)), 401);
  assertEquals(await status(requireMatchAccess(req("sb_publishable_xyz"), c, MATCH_A, SERVICE_KEY)), 401);
  assertEquals(await status(requireMatchAccess(req(SERVICE_KEY), c, MATCH_A, SERVICE_KEY)), 200);
  assertEquals(await status(requireMatchAccess(req(JWT_ADMIN), c, MATCH_A, SERVICE_KEY)), 200);
  assertEquals(await status(requireMatchAccess(req(JWT_A), c, "kein-uuid", SERVICE_KEY)), 400);
  assertEquals(await status(requireMatchAccess(req(JWT_A), c, MATCH_MISSING, SERVICE_KEY)), 404);
});

Deno.test("requireClubAccess und requireUser", async () => {
  const c = fakeClient();
  assertEquals(await status(requireClubAccess(req(JWT_A), c, CLUB_A, SERVICE_KEY)), 200);
  assertEquals(await status(requireClubAccess(req(JWT_A), c, CLUB_B, SERVICE_KEY)), 403);
  assertEquals(await status(requireClubAccess(req(SERVICE_KEY), c, CLUB_B, SERVICE_KEY)), 200);
  assertEquals(await status(requireClubAccess(req(), c, CLUB_A, SERVICE_KEY)), 401);
  assertEquals(await status(requireClubAccess(req(JWT_A), c, "x", SERVICE_KEY)), 400);
  assertEquals(await status(requireUser(req(JWT_B), c, SERVICE_KEY)), 200);
  assertEquals(await status(requireUser(req(), c, SERVICE_KEY)), 401);
});

Deno.test("Helfer-Session: gültig, abgelaufen, falsches Spiel", async () => {
  const future = new Date(Date.now() + 3600_000).toISOString();
  const past = new Date(Date.now() - 1000).toISOString();
  const c = fakeClient({
    sessions: [
      { hash: await sha("helper-token-ok"), match_id: MATCH_A, expires_at: future },
      { hash: await sha("helper-token-old"), match_id: MATCH_A, expires_at: past },
    ],
  });
  assert(await hasValidHelperSession(c, "helper-token-ok", MATCH_A));
  assert(!(await hasValidHelperSession(c, "helper-token-old", MATCH_A)));
  assert(!(await hasValidHelperSession(c, "helper-token-ok", MATCH_MISSING)));
  assert(!(await hasValidHelperSession(c, undefined, MATCH_A)));
  assertEquals((await requireMatchAccessOrHelper(req(), c, MATCH_A, "helper-token-ok", SERVICE_KEY)).via, "helper");
  assertEquals(await status(requireMatchAccessOrHelper(req(), c, MATCH_A, "helper-token-old", SERVICE_KEY)), 401);
  assertEquals((await requireMatchAccessOrHelper(req(JWT_A), c, MATCH_A, undefined, SERVICE_KEY)).via, "caller");
});

Deno.test("guard liefert JSON-Antwort bei AccessError und reicht andere Fehler weiter", async () => {
  const cors = { "Access-Control-Allow-Origin": "*" };
  const denied = await guard(() => { throw new AccessError(404, "Spiel nicht gefunden"); }, cors);
  assert(denied);
  assertEquals(denied!.status, 404);
  assertEquals(await denied!.json(), { error: "Spiel nicht gefunden" });
  assertEquals(await guard(() => undefined, cors), null);
  await assertRejects(() => guard(() => { throw new Error("db down"); }, cors), Error, "db down");
});
