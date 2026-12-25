// T-SEC01-01 — AC-37 session cookies on real route responses (REQ-SEC-01; ADR-008 §1).
// The real auth routes and middleware run with the real @supabase/ssr server client against a fake Supabase Auth
// (tests/api/_harness.ts): every Set-Cookie of sign-in, callback, sign-out and a refresh-token (session refresh) response
// must be HttpOnly, SameSite=Lax, Path=/, carry a bounded Max-Age (≤ 7 days; 0 for a removal) and be Secure on every
// origin but localhost (localhost without Secure passes). A cookie written without HttpOnly fails the same check.
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { stringFromBase64URL, stringToBase64URL } from "@supabase/ssr";
import { AUTH_COOKIE, FakeAuth, authEnv, cookieHeader, sessionCookie, type TestSession } from "./_harness";
import { assertSessionCookie } from "./_cookies";
import { LAST_USE_COOKIE, sessionCookieOptions, signLastUse } from "@/db/server";
import { GET as signin } from "@/app/auth/signin/route";
import { GET as callback } from "@/app/auth/callback/route";
import { POST as signout } from "@/app/auth/signout/route";
import { middleware } from "@/middleware";

const ORIGINS = ["http://localhost:3000", "https://cyberos.cyberskill.world"] as const;
const DEMO = "00000000-0000-4000-8000-000000000002";
let auth: FakeAuth;
beforeAll(() => authEnv());
afterEach(() => vi.unstubAllGlobals());
const fresh = () => { auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch); };

const setCookies = (res: Response) => res.headers.getSetCookie();
const checkAll = (res: Response, origin: string) => { const lines = setCookies(res); expect(lines.length).toBeGreaterThan(0); return lines.map((l) => assertSessionCookie(l, origin)); };

describe("AC-37 the check itself", () => {
  it("a cookie written without httpOnly (seeded) fails the check; Secure missing off localhost fails; unbounded lifetime fails", () => {
    for (const origin of ORIGINS) {
      const ok = NextResponse.next(); ok.cookies.set("x", "v", sessionCookieOptions(origin));
      expect(() => assertSessionCookie(ok.headers.getSetCookie()[0], origin)).not.toThrow();
      const seeded = NextResponse.next(); seeded.cookies.set("x", "v", { ...sessionCookieOptions(origin), httpOnly: false });
      expect(() => assertSessionCookie(seeded.headers.getSetCookie()[0], origin)).toThrow(/not HttpOnly/);
      const long = NextResponse.next(); long.cookies.set("x", "v", { ...sessionCookieOptions(origin), maxAge: 400 * 86400 });
      expect(() => assertSessionCookie(long.headers.getSetCookie()[0], origin)).toThrow(/not bounded/);
    }
    const insecure = NextResponse.next(); insecure.cookies.set("x", "v", { ...sessionCookieOptions(ORIGINS[1]), secure: false });
    expect(() => assertSessionCookie(insecure.headers.getSetCookie()[0], ORIGINS[1])).toThrow(/not Secure/);
  });
});

for (const origin of ORIGINS) {
  describe(`AC-37 Set-Cookie on ${origin}`, () => {
    let verifier: { name: string; value: string };
    it("sign-in: the PKCE code-verifier cookie", async () => {
      fresh();
      const res = await signin(new Request(`${origin}/auth/signin`));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toMatch(new RegExp(`^${SUPA_AUTHORIZE}`));
      const cs = checkAll(res, origin);
      const v = cs.find((c) => c.name === `${AUTH_COOKIE}-code-verifier`);
      expect(v?.value).toBeTruthy();
      verifier = { name: v!.name, value: v!.value };
    });
    it("callback: the session cookie, the verifier removal and the last-use marker", async () => {
      fresh();
      const res = await callback(new Request(`${origin}/auth/callback?code=test-code`, { headers: { cookie: cookieHeader([verifier]) } }));
      expect(res.status).toBe(307); expect(res.headers.get("location")).toBe(`${origin}/`);
      expect(auth.calls).toContain("POST /auth/v1/token?grant_type=pkce");
      const cs = checkAll(res, origin);
      const session = cs.find((c) => c.name === AUTH_COOKIE || c.name === `${AUTH_COOKIE}.0`);
      expect(session && JSON.parse(stringFromBase64URL(session.value.replace(/^base64-/, ""))).user.id).toBe(DEMO);
      expect(cs.find((c) => c.name === `${AUTH_COOKIE}-code-verifier`)?.attrs.get("max-age")).toBe("0");
      expect(cs.find((c) => c.name === LAST_USE_COOKIE)?.value).toMatch(/^v1\./);
    });
    it("callback: a failed users row signs the browser out, so the home page names that and not an expired session", async () => {
      fresh(); auth.usersFail = true;
      const res = await callback(new Request(`${origin}/auth/callback?code=test-code`, { headers: { cookie: cookieHeader([verifier]) } }));
      expect(res.headers.get("location")).toBe(`${origin}/?signin=users-row-failed`);
      expect(auth.calls).toContain("POST /auth/v1/logout");
      const cs = checkAll(res, origin);
      expect(cs.find((c) => c.name === LAST_USE_COOKIE)?.value ?? "").not.toMatch(/^v1\./);
      // W2 (DEC-202): the session cookie itself is removed too; a cookie left behind reads as "expired" on the next page
      const session = cs.filter((c) => c.name === AUTH_COOKIE || c.name.startsWith(`${AUTH_COOKIE}.`));
      expect(session.length).toBeGreaterThan(0);
      for (const c of session) expect(c.attrs.get("max-age")).toBe("0");
    });
    // PR #425 review low 1: the other sign-out branches of the callback remove the session cookie the same way
    for (const [why, reshape, landing] of [
      ["a session with no session_id, sub or user id", (s: TestSession) => ({ ...s, access_token: `${s.access_token.split(".")[0]}.${stringToBase64URL(JSON.stringify({ aud: "authenticated" }))}.sig`, user: { ...s.user, id: undefined } }), "failed"],
      ["an email outside the sign-in domain", (s: TestSession) => ({ ...s, user: { ...s.user, email: "someone@elsewhere.test" } }), "wrong-domain"],
    ] as const) {
      it(`callback: ${why} signs the browser out and removes every session cookie chunk`, async () => {
        fresh();
        vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
          const r = await auth.fetch(input, init);
          return auth.calls.at(-1) === "POST /auth/v1/token?grant_type=pkce" && r.ok ? Response.json(reshape(await r.json())) : r;
        });
        const res = await callback(new Request(`${origin}/auth/callback?code=test-code`, { headers: { cookie: cookieHeader([verifier]) } }));
        expect(res.headers.get("location")).toBe(`${origin}/?signin=${landing}`);
        expect(auth.calls).toContain("POST /auth/v1/logout");
        const cs = checkAll(res, origin);
        const session = cs.filter((c) => c.name === AUTH_COOKIE || c.name.startsWith(`${AUTH_COOKIE}.`));
        expect(session.length).toBeGreaterThan(0);
        for (const c of session) expect(c.attrs.get("max-age")).toBe("0");
      });
    }
    it("sign-out: removals of the session cookie and the marker", async () => {
      fresh();
      const s = auth.issue(DEMO, "22222222-2222-4222-8222-222222222222");
      const marker = { name: LAST_USE_COOKIE, value: await signLastUse("22222222-2222-4222-8222-222222222222", Date.now()) };
      const res = await signout(new Request(`${origin}/auth/signout`, { method: "POST", headers: { cookie: cookieHeader([sessionCookie(s), marker]) } }));
      expect(res.status).toBe(303);
      expect(auth.calls).toContain("POST /auth/v1/logout");
      const cs = checkAll(res, origin);
      for (const name of [AUTH_COOKIE, LAST_USE_COOKIE]) expect(cs.find((c) => c.name === name)?.attrs.get("max-age")).toBe("0");
    });
    it("session refresh (middleware): an expired access token is exchanged with the refresh token; new cookies follow the same options", async () => {
      fresh();
      const sid = "33333333-3333-4333-8333-333333333333";
      const s = auth.issue(DEMO, sid, -60);   // access token expired a minute ago
      const marker = { name: LAST_USE_COOKIE, value: await signLastUse(sid, Date.now() - 3600_000) };
      const res = await middleware(new NextRequest(`${origin}/projects/x`, { headers: { cookie: cookieHeader([sessionCookie(s), marker]) } }));
      expect(res.headers.get("x-middleware-next")).toBe("1");
      expect(auth.calls).toContain("POST /auth/v1/token?grant_type=refresh_token");
      const cs = checkAll(res, origin);
      const session = cs.find((c) => c.name === AUTH_COOKIE || c.name === `${AUTH_COOKIE}.0`)!;
      expect(JSON.parse(stringFromBase64URL(session.value.replace(/^base64-/, ""))).access_token).not.toBe(s.access_token);
      expect(cs.find((c) => c.name === LAST_USE_COOKIE)?.value).toMatch(new RegExp(`^v1\\.${sid}\\.`));
    });
  });
}
const SUPA_AUTHORIZE = "https://abcdefghijklmnopqrst\\.supabase\\.co/auth/v1/authorize\\?provider=google";
