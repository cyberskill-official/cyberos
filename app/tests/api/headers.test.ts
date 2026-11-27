// T-SEC01-02 — AC-38 security headers asserted on REAL responses of the BUILT app (REQ-SEC-02; ADR-008 §2).
// beforeAll builds the app (`next build`) and serves it (`next start`) on a free localhost port; every route class is
// requested over HTTP — HTML page, API, attachment download, error, redirect — plus a static asset, and each header is
// compared with the policy module src/security/headers.ts (the same text the middleware sends). HSTS: absent for a
// localhost Host, present when the same server is addressed by a deployed host name. The check on a real deployed
// origin (preview or production build) is a separate check row once the first deployment exists (milestone F):
// run this file with HEADERS_TEST_BASE_URL=https://<origin> and NEXT_PUBLIC_SUPABASE_URL=<that deployment's project URL>
// (no build, no local server). The connection origins are the installation's configured ones only (T-DIST01-01): the built
// app runs with a fictitious installation configuration, and a deployed run reads the deployment's from the environment.
// HEADERS_TEST_NO_BUILD=1 reuses an existing .next build.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { request as httpsRequest } from "node:https";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { HSTS, NO_STORE, NOSNIFF, REFERRER_POLICY, ROBOTS, STATIC_CSP, contentSecurityPolicy, declaredConnectOrigins } from "@/security/headers";
import { FakeAuth, authEnv, cookieHeader, sessionCookie } from "./_harness";
import { middleware } from "@/middleware";
import { LAST_USE_COOKIE, signLastUse } from "@/db/server";

const APP = join(__dirname, "..", "..");
const NEXT = join(APP, "node_modules", "next", "dist", "bin", "next");
const ENV = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-for-tests",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key-for-tests",
  GOOGLE_WORKSPACE_DOMAIN: "example.org",
  ORGANIZATION_NAME: "Example Organization",
  NEXT_TELEMETRY_DISABLED: "1",
};
const REMOTE = process.env.HEADERS_TEST_BASE_URL;
const DEPLOYED_HOST = "sdd.example.org";
let base = ""; let server: ChildProcess | null = null;

const freePort = () => new Promise<number>((resolve, reject) => {
  const s = createServer(); s.unref(); s.on("error", reject);
  s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => resolve(p)); });
});
function run(args: string[], env: Record<string, string>): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [NEXT, ...args], { cwd: APP, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let out = ""; p.stdout!.on("data", (d) => (out += d)); p.stderr!.on("data", (d) => (out += d));
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`next ${args.join(" ")} exited ${code}\n${out.slice(-4000)}`))));
  });
}
async function waitUp(url: string, ms: number) {
  const until = Date.now() + ms;
  for (;;) {
    try { await get("/favicon.ico", {}, url); return; } catch (e) { if (Date.now() > until) throw e; await new Promise((r) => setTimeout(r, 300)); }
  }
}

type Res = { status: number; headers: IncomingHttpHeaders; body: string };
function get(path: string, opts: { method?: string; host?: string; body?: string } = {}, root = base): Promise<Res> {
  const u = new URL(path, root);
  const req = (u.protocol === "https:" ? httpsRequest : httpRequest)(u, {
    method: opts.method ?? "GET",
    headers: { ...(opts.host ? { host: opts.host } : {}), ...(opts.body ? { "content-type": "application/json" } : {}) },
  });
  return new Promise((resolve, reject) => {
    req.on("response", (r) => { let body = ""; r.setEncoding("utf8"); r.on("data", (d) => (body += d)); r.on("end", () => resolve({ status: r.statusCode ?? 0, headers: r.headers, body })); });
    req.on("error", reject); req.setTimeout(30_000, () => req.destroy(new Error(`timeout ${path}`)));
    req.end(opts.body);
  });
}

beforeAll(async () => {
  if (REMOTE) { base = REMOTE; return; }
  if (process.env.HEADERS_TEST_NO_BUILD !== "1") await run(["build"], ENV);
  const port = await freePort();
  server = spawn(process.execPath, [NEXT, "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: APP, env: { ...process.env, ...ENV }, stdio: "ignore" });
  base = `http://127.0.0.1:${port}`;
  await waitUp(base, 60_000);
}, 600_000);
afterAll(() => { server?.kill(); });

const nonceOf = (csp: string) => /'nonce-([A-Za-z0-9+/=]+)'/.exec(csp)?.[1] ?? "";
const localHost = () => (REMOTE ? undefined : new URL(base).host);
/** AC-38 for one response: every header equal to the policy module's text for that response's nonce. */
function assertHeaders(r: Res, deployed: boolean) {
  const csp = String(r.headers["content-security-policy"] ?? "");
  const nonce = nonceOf(csp);
  expect(nonce.length).toBeGreaterThanOrEqual(16);
  const connect = REMOTE ? declaredConnectOrigins() : [new URL(ENV.NEXT_PUBLIC_SUPABASE_URL).origin];
  expect(connect.length).toBe(1);
  expect(csp).toBe(contentSecurityPolicy(nonce, { connect }));
  const script = csp.split("; ").find((d) => d.startsWith("script-src "))!;
  expect(script).toBe(`script-src 'self' 'nonce-${nonce}'`);                 // own origin; inline only by nonce
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp.split("; ").find((d) => d.startsWith("connect-src "))).toBe(`connect-src 'self' ${connect[0]}`);   // declared origins only
  expect(r.headers["x-content-type-options"]).toBe(NOSNIFF);
  expect(r.headers["referrer-policy"]).toBe(REFERRER_POLICY);
  expect(r.headers["x-robots-tag"]).toBe("noindex, nofollow");   // T-PILOT01-10, DEC-158: nothing is indexed
  if (deployed) expect(r.headers["strict-transport-security"]).toBe(HSTS);
  else expect(r.headers["strict-transport-security"]).toBeUndefined();
  return nonce;
}

const SHA = "9".repeat(64);
const routeClasses: Array<[string, () => Promise<Res>, (r: Res) => void]> = [
  ["HTML page /", () => get("/", { host: localHost() }), (r) => { expect(r.status).toBe(200); expect(r.headers["content-type"]).toMatch(/text\/html/);
    if (!REMOTE) expect(r.body).toContain(`Sign in with your <!-- -->${ENV.ORGANIZATION_NAME}<!-- --> Google account`); }],   // configured name, no other
  ["HTML page /projects/:id", () => get("/projects/00000000-0000-4000-8000-000000000099", { host: localHost() }), (r) => expect(r.status).toBe(200)],
  ["API GET /api/v1/projects (401)", () => get("/api/v1/projects", { host: localHost() }), (r) => { expect(r.status).toBe(401); expect(r.headers["content-type"]).toMatch(/json/); }],
  ["attachment download POST /api/v1/objects/:sha/access", () => get(`/api/v1/objects/${SHA}/access`, { method: "POST", host: localHost(), body: JSON.stringify({ projectId: "00000000-0000-4000-8000-000000000099" }) }), (r) => expect(r.status).toBe(401)],
  ["error: unknown page (404)", () => get("/no-such-page", { host: localHost() }), (r) => expect(r.status).toBe(404)],
  ["redirect: /auth/callback without code", () => get("/auth/callback", { host: localHost() }), (r) => { expect([302, 303, 307, 308]).toContain(r.status); expect(r.headers.location).toMatch(/\?signin=missing-code$/); }],
  ["redirect: POST /auth/signout", () => get("/auth/signout", { method: "POST", host: localHost() }), (r) => expect([302, 303, 307, 308]).toContain(r.status)],
];

describe(`AC-38 security headers on real responses (${REMOTE ? `deployed origin ${REMOTE}` : "built app on localhost"})`, () => {
  for (const [label, fetchIt, statusCheck] of routeClasses) {
    it(`${label}: CSP, nosniff, Referrer-Policy, X-Robots-Tag; HSTS ${REMOTE ? "present (deployed)" : "absent on localhost"}`, async () => {
      const r = await fetchIt(); statusCheck(r);
      assertHeaders(r, !!REMOTE && !REMOTE.includes("localhost"));
    });
  }

  it("the HTML page's inline scripts all carry the response's nonce; external scripts are same-origin; nonces differ per response", async () => {
    const r = await get("/", { host: localHost() });
    const nonce = assertHeaders(r, !!REMOTE && !REMOTE.includes("localhost"));
    const scripts = [...r.body.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const attrs of scripts) {
      const src = /\bsrc="([^"]+)"/.exec(attrs)?.[1];
      if (src) expect(src.startsWith("/") && !src.startsWith("//")).toBe(true);
      else expect(/\bnonce="([^"]+)"/.exec(attrs)?.[1]).toBe(nonce);
    }
    expect(nonceOf(String((await get("/", { host: localHost() })).headers["content-security-policy"]))).not.toBe(nonce);
  });

  it("a static asset carries nosniff, Referrer-Policy, X-Robots-Tag and the static CSP (next.config rules from the same module)", async () => {
    const html = (await get("/", { host: localHost() })).body;
    const asset = /<script\b[^>]*\bsrc="(\/_next\/static\/[^"]+)"/.exec(html)?.[1];
    expect(asset).toBeTruthy();
    const r = await get(asset!, { host: localHost() });
    expect(r.status).toBe(200);
    expect(r.headers["content-security-policy"]).toBe(STATIC_CSP);
    expect(r.headers["x-content-type-options"]).toBe(NOSNIFF);
    expect(r.headers["referrer-policy"]).toBe(REFERRER_POLICY);
    expect(r.headers["x-robots-tag"]).toBe(ROBOTS);
    if (!REMOTE) expect(r.headers["strict-transport-security"]).toBeUndefined();
  });

  it.skipIf(!!REMOTE)("HSTS is sent when the same server is addressed by a deployed host name (pages, API, redirects, static assets)", async () => {
    for (const path of ["/", "/api/v1/projects", "/auth/callback", "/no-such-page"]) {
      const r = await get(path, { host: DEPLOYED_HOST });
      assertHeaders(r, true);
    }
    const html = (await get("/", { host: DEPLOYED_HOST })).body;
    const asset = /<script\b[^>]*\bsrc="(\/_next\/static\/[^"]+)"/.exec(html)![1];
    expect((await get(asset, { host: DEPLOYED_HOST })).headers["strict-transport-security"]).toBe(HSTS);
    expect((await get(asset, { host: localHost() })).headers["strict-transport-security"]).toBeUndefined();
  });
});

describe("AC-38 responses the middleware itself produces (idle-session redirect and 401) carry the same headers", () => {
  it("307 to sign-in and 401 for an API call, on localhost and on a deployed host", async () => {
    authEnv();
    const auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch);
    try {
      for (const [origin, deployed] of [["http://localhost:3000", false], [`https://${DEPLOYED_HOST}`, true]] as const) {
        for (const path of ["/projects/x", "/api/v1/projects"]) {
          const s = auth.issue("00000000-0000-4000-8000-000000000002", "44444444-4444-4444-8444-444444444444");
          const r = await middleware(new NextRequest(`${origin}${path}`, { headers: { cookie: cookieHeader([sessionCookie(s)]), host: new URL(origin).host } }));   // no last-use marker → refused
          expect(r.status).toBe(path.startsWith("/api/") ? 401 : 307);
          const csp = r.headers.get("content-security-policy") ?? "";
          expect(csp).toBe(contentSecurityPolicy(nonceOf(csp), { connect: [new URL(ENV.NEXT_PUBLIC_SUPABASE_URL).origin] }));
          expect(r.headers.get("x-content-type-options")).toBe(NOSNIFF);
          expect(r.headers.get("referrer-policy")).toBe(REFERRER_POLICY);
          expect(r.headers.get("x-robots-tag")).toBe(ROBOTS);
          expect(r.headers.get("strict-transport-security")).toBe(deployed ? HSTS : null);
        }
      }
    } finally { vi.unstubAllGlobals(); }
  });
});

// T-APPS01-01 (REQ-APP-05, ADR-011 points 4 and 5; plan section 6 row 76): every answer to a session within the idle bound carries
// Cache-Control: no-store, from the middleware, and the built app keeps it on its HTML pages; a request with no session is untouched.
// Only the shell's confirmation page lets a form post redirect to the shell's scheme (form-action).
describe("T-APPS01-01 no-store on signed-in answers; form-action of the confirmation page", () => {
  const signed = async (auth: FakeAuth) => {
    const sid = "55555555-5555-4555-8555-555555555555";
    const s = auth.issue("00000000-0000-4000-8000-000000000002", sid);
    return cookieHeader([sessionCookie(s), { name: LAST_USE_COOKIE, value: await signLastUse(sid, Date.now()) }]);
  };
  it("middleware: a session within the idle bound gets no-store on pages and API; no session gets no Cache-Control from it", async () => {
    authEnv();
    const auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch);
    try {
      for (const path of ["/", "/projects/x", "/api/v1/projects"]) {
        const on = await middleware(new NextRequest(`http://localhost:3000${path}`, { headers: { cookie: await signed(auth), host: "localhost:3000" } }));
        expect(on.headers.get("cache-control"), path).toBe(NO_STORE);
        const off = await middleware(new NextRequest(`http://localhost:3000${path}`, { headers: { host: "localhost:3000" } }));
        expect(off.headers.get("cache-control"), path).toBeNull();
      }
    } finally { vi.unstubAllGlobals(); }
  });
  it("form-action names the shell's scheme on /auth/shell/finish only", async () => {
    authEnv();
    const fa = async (path: string) => (await middleware(new NextRequest(`http://localhost:3000${path}`, { headers: { host: "localhost:3000" } }))).headers.get("content-security-policy")!.split("; ").find((d) => d.startsWith("form-action"));
    expect(await fa("/auth/shell/finish")).toBe("form-action 'self' cyberos-sdd:");
    for (const p of ["/", "/auth/shell/start", "/auth/shell/exchange", "/auth/signin"]) expect(await fa(p), p).toBe("form-action 'self'");
  });
  it.skipIf(!!REMOTE)("built app: an HTML page answered to a signed-in session carries no-store", async () => {
    authEnv();   // the same service-role key as the built app's ENV, so the last-use marker verifies there
    const auth = new FakeAuth();
    const cookie = await signed(auth);
    const r = await new Promise<Res>((resolve, reject) => {
      const u = new URL("/", base);
      const rq = httpRequest(u, { headers: { cookie, host: localHost()! } });
      rq.on("response", (x) => { let body = ""; x.on("data", (d) => (body += d)); x.on("end", () => resolve({ status: x.statusCode ?? 0, headers: x.headers, body })); });
      rq.on("error", reject); rq.end();
    });
    expect(r.headers["content-type"]).toMatch(/text\/html/);
    expect(r.headers["cache-control"]).toBe(NO_STORE);
  });
});

