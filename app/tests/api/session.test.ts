// T-SEC01-01 — AC-37 server-side session limits (REQ-SEC-01; DEC-072; ADR-008 §1).
// 1. Idle bound: a request on a session whose last use is backdated past 7 days is refused by the server — the middleware
//    revokes it and sends a page to sign-in (an API call gets 401), and the server-side identity (currentUserId, used by
//    every route and page loader) is null — while the browser still holds the cookie and Supabase Auth still accepts the
//    token: refusal does not depend on the cookie's Max-Age.
// 2. A member removed while holding a live cookie is denied on the next protected request: page (the page loader every
//    project page uses), API and attachment download.
// The real @/db/server identity code runs (next/headers is backed by a test cookie jar, Supabase Auth is faked);
// only the service-role transition client is replaced by the PGlite-backed one of the route harness.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { AUTH_COOKIE, FakeAuth, authEnv, boot, cookieHeader, ctx, req, res, serverMock, sessionCookie, state } from "./_harness";
import { U } from "../db";

const jar: { cookies: Array<{ name: string; value: string }>; host: string } = { cookies: [], host: "cyberos.cyberskill.world" };
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => jar.cookies, get: (n: string) => jar.cookies.find((c) => c.name === n), set: () => { /* read-only here */ } }),
  headers: async () => new Headers({ host: jar.host }),
}));
vi.mock("@/db/server", async (orig) => ({ ...(await orig<typeof import("@/db/server")>()), transitionClient: () => serverMock().transitionClient() }));

import { LAST_USE_COOKIE, SESSION_IDLE_SECONDS, currentUserId, signLastUse } from "@/db/server";
import { middleware } from "@/middleware";
import { loadView } from "@/ui/load";
import { GET as draftsGet } from "@/app/api/v1/projects/[projectId]/drafts/route";
import { POST as objectAccess } from "@/app/api/v1/objects/[sha]/access/route";

const ORIGIN = "https://cyberos.cyberskill.world";
const DAY = 86_400_000;
let auth: FakeAuth;
beforeAll(() => authEnv());
beforeEach(() => { auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch); });
afterAll(() => vi.unstubAllGlobals());

async function signedIn(userId: string, lastUseAgoMs: number | null, opts: { markerSid?: string; tamper?: boolean } = {}) {
  const sid = randomUUID();
  const s = auth.issue(userId, sid);
  const cookies = [sessionCookie(s)];
  if (lastUseAgoMs !== null) {
    let v = await signLastUse(opts.markerSid ?? sid, Date.now() - lastUseAgoMs);
    if (opts.tamper) v = v.replace(/\.(\d+)\./, `.${Date.now()}.`);   // move the time forward, keep the old signature
    cookies.push({ name: LAST_USE_COOKIE, value: v });
  }
  return { sid, session: s, cookies };
}
const mw = (path: string, cookies: Array<{ name: string; value: string }>) => middleware(new NextRequest(`${ORIGIN}${path}`, { headers: { cookie: cookieHeader(cookies) } }));
const setCookie = (r: Response, name: string) => r.headers.getSetCookie().find((l) => l.startsWith(`${name}=`));

describe("AC-37 idle bound: 7 days without use (DEC-072)", () => {
  it("a page request on a session last used 8 days ago is refused: revoked at Auth, cookies cleared, sent to sign-in", async () => {
    const { sid, cookies } = await signedIn(U.demo, 8 * DAY);
    const r = await mw("/projects/x", cookies);
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe(`${ORIGIN}/?signin=expired`);
    expect(setCookie(r, AUTH_COOKIE)).toMatch(/Max-Age=0/);
    expect(setCookie(r, LAST_USE_COOKIE)).toMatch(/Max-Age=0/);
    expect(auth.calls).toContain("POST /auth/v1/logout");
    expect(auth.revoked.has(sid)).toBe(true);
  });
  it("an API request on the same kind of session gets 401 UNAUTHENTICATED", async () => {
    const { cookies } = await signedIn(U.demo, 8 * DAY);
    const r = await mw("/api/v1/projects", cookies);
    expect(r.status).toBe(401);
    expect((await r.json()).error).toBe("UNAUTHENTICATED");
  });
  it("within the bound (6 days 23 h) the request passes and the last-use marker is renewed", async () => {
    const { sid, cookies } = await signedIn(U.demo, 7 * DAY - 3600_000);
    const r = await mw("/projects/x", cookies);
    expect(r.headers.get("x-middleware-next")).toBe("1");
    const renewed = /=v1\.([^.]+)\.(\d+)\./.exec(setCookie(r, LAST_USE_COOKIE) ?? "");
    expect(renewed?.[1]).toBe(sid);
    expect(Date.now() - Number(renewed?.[2])).toBeLessThan(60_000);
  });
  it("a missing, forged, foreign or future-dated marker is refused like an expired one", async () => {
    const cases = [
      await signedIn(U.demo, null),                                   // no marker at all
      await signedIn(U.demo, 8 * DAY, { tamper: true }),              // time moved forward, signature kept
      await signedIn(U.demo, 0, { markerSid: randomUUID() }),         // fresh marker of another session
      await signedIn(U.demo, -2 * DAY),                               // signed for the future
    ];
    for (const c of cases) expect((await mw("/projects/x", c.cookies)).status).toBe(307);
  });
  it("only a marker past the bound or dated in the future says 'expired'; a missing or invalid one says the session ended (REC-AUDIT-005 domain-1#6)", async () => {
    const where = async (c: { cookies: Array<{ name: string; value: string }> }) => (await mw("/projects/x", c.cookies)).headers.get("location");
    expect(await where(await signedIn(U.demo, null))).toBe(`${ORIGIN}/?signin=ended`);                              // no marker at all
    expect(await where(await signedIn(U.demo, 8 * DAY, { tamper: true }))).toBe(`${ORIGIN}/?signin=ended`);         // forged
    expect(await where(await signedIn(U.demo, 0, { markerSid: randomUUID() }))).toBe(`${ORIGIN}/?signin=ended`);    // another session's
    expect(await where(await signedIn(U.demo, -2 * DAY))).toBe(`${ORIGIN}/?signin=expired`);                         // future-dated
    const api = await mw("/api/v1/projects", (await signedIn(U.demo, null)).cookies);
    expect(api.status).toBe(401); expect(await api.json()).toMatchObject({ error: "UNAUTHENTICATED", message: "session ended; sign in again" });
  });
  it("the idle bound ends this browser's session only, not the person's sessions on other devices (REC-AUDIT-005 domain-1#7)", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", (i: RequestInfo | URL, init?: RequestInit) => { urls.push(typeof i === "string" ? i : i instanceof URL ? i.href : i.url); return auth.fetch(i, init); });
    const { sid, cookies } = await signedIn(U.demo, 8 * DAY);
    await mw("/projects/x", cookies);
    const logout = urls.filter((u) => new URL(u).pathname === "/auth/v1/logout");
    expect(logout).toHaveLength(1); expect(new URL(logout[0]).searchParams.get("scope")).toBe("local");
    expect(auth.revoked.has(sid)).toBe(true);
  });
  it("the server-side identity is null for a session past the bound even though Auth still accepts its token (not only Max-Age)", async () => {
    await boot();
    const stale = await signedIn(U.demo, SESSION_IDLE_SECONDS * 1000 + 60_000);
    jar.cookies = stale.cookies;
    expect(await currentUserId()).toBeNull();
    expect((await res(draftsGet(req("GET"), ctx({ projectId: state.project })))).status).toBe(401);
    expect(await loadView("project_view", { p_project: state.project })).toEqual({ actorId: null });   // page → sign-in gate
    jar.cookies = (await signedIn(U.demo, 60_000)).cookies;                                      // same user, used a minute ago
    expect(await currentUserId()).toBe(U.demo);
  });
});

describe("AC-37 a removed member holding a live cookie is denied on the next protected request", () => {
  it("page, API and attachment download: allowed while a member, denied right after removal with the same cookie", async () => {
    await boot();
    const SHA = "7".repeat(64);
    await state.db!.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 5, 'text/plain', $2, $3)`, [SHA, `evidence/${state.project}/${SHA}`, U.stephen]);
    await state.db!.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [SHA, state.project, U.stephen]);
    jar.cookies = (await signedIn(U.demo, 60_000)).cookies;
    const page = () => loadView("project_view", { p_project: state.project });
    const api = async () => (await res(draftsGet(req("GET"), ctx({ projectId: state.project })))).status;
    const download = async () => (await res(objectAccess(req("POST", { projectId: state.project }), ctx({ sha: SHA })))).status;
    expect(await page()).toHaveProperty("data");
    expect(await api()).toBe(200);
    expect(await download()).toBe(200);

    await state.db!.query(`with u as (insert into users (id, email, admitted_at) values (gen_random_uuid(), 'extra.member@example.test', now()) returning id) insert into memberships (project_id, user_id, created_by) select $1, id, $2 from u`, [state.project, U.stephen]);   // a fourth current member: the removal below does not lower the case (REQ-TEAM-08)
    await state.db!.query(`select remove_member($1, $2, $3, $4)`, [state.project, U.demo, U.stephen, randomUUID()]);
    expect(await currentUserId()).toBe(U.demo);          // the cookie is still live …
    expect(await page()).toEqual({ actorId: U.demo, error: "NOT_FOUND" });   // … but grants nothing
    expect(await api()).toBe(404);
    expect(await download()).toBe(404);
  });
});
