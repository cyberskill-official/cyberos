// T-CH01-06 (audit CH-3; spec AC-CH-02, REQ-CH-08; ADR-017 points 5 and 6): a person who is not signed in opens the address of a
// pairing, signs in and comes back to the same request. The real routes and the real middleware run against the harness's fake of
// Supabase Auth. Only the two pages can be the target, whatever the address or the cookie says. No log line holds a value of the
// request. Security-sensitive (sign-in, a redirect): reviewed at high effort.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { NextRequest } from "next/server";
import { AUTH_COOKIE, FakeAuth, authEnv, cookieHeader, sessionCookie, type TestSession } from "./_harness";
import { LAST_USE_COOKIE, signLastUse } from "@/db/server";
import { GET as signin } from "@/app/auth/signin/route";
import { GET as callback } from "@/app/auth/callback/route";
import { middleware } from "@/middleware";
import { CONNECT_RETURN_COOKIE, connectReturnPath, connectReturnValue, isConnectPage, type ConnectPageName } from "@/domain/connectReturn";
import { SHELL_CHALLENGE_COOKIE } from "@/domain/shellHandover";
import { flowParamsOf, pairingRequestOf } from "@/domain/pairing";
import { SignInScreen } from "@/ui/Shell";
import { assertSessionCookie, parseSetCookie } from "./_cookies";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const ORIGIN = "https://cyberos.example.test";
const REQUEST = { client_id: "cyberos-cli", redirect_uri: "http://127.0.0.1:53682/callback", code_challenge: "C".repeat(43), code_challenge_method: "S256", state: "st&te=1", device: "Máy của Thảo" };
const params = (over: Record<string, string | string[] | undefined> = {}) => ({ ...REQUEST, ...over });
/** The address of the sign-in link, as the page renders it. */
const signInWith = (page: ConnectPageName, p: Parameters<typeof connectReturnValue>[1]) => { const v = connectReturnValue(page, p); return v === null ? null : `/auth/signin?connect=${v}`; };
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
/** Values that name no request of the two pages. */
const BAD = ["", "x", "%%%", b64("https://evil.example/?client_id=a"), b64("//evil.example?client_id=a"), b64("/admin?client_id=a"), b64("__proto__?client_id=a"), b64("cli"), b64("cli?"), b64("cli?next=//evil.example"),
  b64("cli?client_id=a&client_id=b"), Buffer.from([0xff, 0x3f]).toString("base64url")];
const lines: string[] = [];
let auth: FakeAuth;
beforeAll(() => authEnv());
beforeEach(() => {
  auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch); lines.length = 0;
  for (const l of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, l).mockImplementation((...a) => { lines.push(a.map(String).join(" ")); });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const cookiesOf = (r: Response) => r.headers.getSetCookie().map(parseSetCookie);
/** The sign-in from `address`, then Google's return, with `more` cookies of the browser. */
async function roundTrip(address: string, more: { name: string; value: string }[] = []) {
  const start = await signin(new NextRequest(`${ORIGIN}${address}`));   // as Next.js gives it: a NextRequest writes localhost for a plain 127.0.0.1
  const jar = cookiesOf(start).filter((c) => c.value).map(({ name, value }) => ({ name, value }));
  const back = await callback(new Request(`${ORIGIN}/auth/callback?code=google-code`, { headers: { cookie: cookieHeader([...jar, ...more]) } }));
  return { start, jar, back, location: back.headers.get("location")! };
}

describe("the request survives the sign-in (AC-CH-02 begins with a person who is not signed in)", () => {
  it.each(["cli", "mcp"] as const)("/connect/%s: the callback goes back to the page with each value, and the cookie ends", async (page) => {
    const address = signInWith(page, page === "mcp" ? params({ device: undefined, response_type: "code", resource: `${ORIGIN}/api/v1/mcp` }) : params());
    const { start, back, location } = await roundTrip(address!);
    const kept = start.headers.getSetCookie().find((l) => l.startsWith(`${CONNECT_RETURN_COOKIE}=`))!;
    assertSessionCookie(kept, ORIGIN);
    expect(parseSetCookie(kept).attrs.get("max-age")).toBe("600");
    const to = new URL(location);
    expect([to.origin, to.pathname]).toEqual([ORIGIN, `/connect/${page}`]);
    expect(Object.fromEntries(to.searchParams)).toEqual(page === "mcp" ? { ...REQUEST, device: undefined, response_type: "code", resource: `${ORIGIN}/api/v1/mcp` } : REQUEST);
    if (page === "cli") expect(pairingRequestOf(flowParamsOf(to.searchParams))).toMatchObject({ deviceLabel: REQUEST.device, state: REQUEST.state });
    const end = back.headers.getSetCookie().find((l) => l.startsWith(`${CONNECT_RETURN_COOKIE}=`))!;
    assertSessionCookie(end, ORIGIN); expect(parseSetCookie(end)).toMatchObject({ value: "" });
    for (const v of [REQUEST.state, REQUEST.code_challenge, REQUEST.redirect_uri]) expect(lines.join("\n")).not.toContain(v);
  });
  it("a sign-in that did not start on the two pages keeps nothing and lands as before", async () => {
    const { start, back, location } = await roundTrip("/auth/signin");
    expect(location).toBe(`${ORIGIN}/`);
    for (const r of [start, back]) expect(r.headers.getSetCookie().join()).not.toContain(CONNECT_RETURN_COOKIE);
  });
  it("a sign-in with the wrong account keeps the request for the next try", async () => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const r = await auth.fetch(input, init);
      if (auth.calls.at(-1) !== "POST /auth/v1/token?grant_type=pkce" || !r.ok) return r;
      const s = await r.json() as TestSession;
      return Response.json({ ...s, user: { ...s.user, email: "someone@elsewhere.test" } });
    });
    const { back, location } = await roundTrip(signInWith("cli", params())!);
    expect(location).toBe(`${ORIGIN}/?signin=wrong-domain`);
    expect(back.headers.getSetCookie().join()).not.toContain(CONNECT_RETURN_COOKIE);
  });
  it("the sign-in of an application shell comes first", async () => {
    const { location } = await roundTrip(signInWith("cli", params())!, [{ name: SHELL_CHALLENGE_COOKIE, value: "v".repeat(43) }]);
    expect(location).toBe(`${ORIGIN}/auth/shell/finish`);
  });
});

describe("no other place can be the target (no open redirect)", () => {
  it("the sign-in address: a value that names no request of the two pages is not kept", async () => {
    for (const bad of [...BAD.map((v) => `connect=${encodeURIComponent(v)}`), "connect=cli&client_id=a", "connect=/connect/cli", "next=/admin", "connect=https://evil.example"]) {
      const start = await signin(new NextRequest(`${ORIGIN}/auth/signin?${bad}`));
      expect(start.headers.getSetCookie().join(), bad).not.toContain(CONNECT_RETURN_COOKIE);
    }
  });
  it("a cookie that this application did not write leads to one of the two pages or to the ordinary landing, never away", async () => {
    for (const v of BAD) {
      expect(connectReturnPath(v), v).toBeNull();
      expect((await roundTrip("/auth/signin", [{ name: CONNECT_RETURN_COOKIE, value: v }])).location, v).toBe(`${ORIGIN}/`);
    }
    // a value with an address in it stays a value: the page checks it and refuses the request
    const { location } = await roundTrip("/auth/signin", [{ name: CONNECT_RETURN_COOKIE, value: b64("cli?redirect_uri=https://evil.example/&x=1&state=%0d%0aSet-Cookie:a") }]);
    const to = new URL(location);
    expect([to.origin, to.pathname, [...to.searchParams.keys()]]).toEqual([ORIGIN, "/connect/cli", ["redirect_uri", "state"]]);
    expect(pairingRequestOf(flowParamsOf(to.searchParams))).toHaveProperty("invalid");
  });
  it("a request that a cookie cannot hold is not kept, and the screen says so", () => {
    const long = signInWith("mcp", params({ client_id: "m".repeat(3500) }));
    expect(long).toBeNull();
    const kept = signInWith("mcp", params({ client_id: "m".repeat(2000) }));
    expect(new URL(kept!, ORIGIN).searchParams.get("connect")!.length).toBeLessThanOrEqual(3900);
    expect(signInWith("cli", params({ state: ["a", "b"] }))).toBeNull();
    const html = (address: string | null) => renderToStaticMarkup(SignInScreen({ waiting: { connect: address && new URL(address, ORIGIN).searchParams.get("connect") } }));
    expect(html(null)).toContain('data-waiting-request="not-kept"'); expect(html(null)).toContain("start the pairing on the device again"); expect(html(null)).toContain('href="/auth/signin"');
    expect(html(kept)).toContain("you come back to its request"); expect(html(kept)).toContain(`href="${kept}"`);
    expect(renderToStaticMarkup(SignInScreen({}))).not.toContain("data-waiting-request");
  });
});

describe("a session that ended keeps the address of the two pages (middleware)", () => {
  const visit = async (path: string, age: number) => {
    const s = auth.issue("00000000-0000-4000-8000-000000000002", "22222222-2222-4222-8222-222222222222");
    const marker = { name: LAST_USE_COOKIE, value: await signLastUse("22222222-2222-4222-8222-222222222222", Date.now() - age) };
    return middleware(new NextRequest(`${ORIGIN}${path}`, { headers: { cookie: cookieHeader([sessionCookie(s), marker]) } }));
  };
  it("after 7 days with no use: the page runs with no session at the same address, and the session cookies end; every other page goes to /", async () => {
    const q = new URLSearchParams(REQUEST).toString();
    for (const page of ["/connect/cli", "/connect/mcp"]) {
      const r = await visit(`${page}?${q}`, 8 * 86_400_000);
      expect([r.status, r.headers.get("location"), r.headers.get("x-middleware-next")]).toEqual([200, null, "1"]);
      expect(r.headers.get("x-middleware-request-cookie") ?? "").not.toMatch(new RegExp(`${AUTH_COOKIE}|${LAST_USE_COOKIE}`));   // the page sees no session
      const ended = cookiesOf(r).filter((c) => c.attrs.get("max-age") === "0").map((c) => c.name);
      expect(ended).toEqual(expect.arrayContaining([AUTH_COOKIE, LAST_USE_COOKIE]));
      expect(auth.calls).toContain("POST /auth/v1/logout");
    }
    for (const page of ["/connect", "/connect/cli/x", "/admin"]) expect((await visit(`${page}?${q}`, 8 * 86_400_000)).headers.get("location"), page).toBe(`${ORIGIN}/?signin=expired`);
    expect([isConnectPage("/connect/cli"), isConnectPage("/connect"), isConnectPage("https://evil.example/connect/cli")]).toEqual([true, false, false]);
  });
});
