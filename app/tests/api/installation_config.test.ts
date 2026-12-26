// T-DIST01-01 — no CyberSkill defaults (spec §18 REQ-DIST-05, REQ-DIST-08; ADR-009 point 5; AC-DIST-06 source part).
// Every organization value — application origin, sign-in domain, organization name, first owner's email — and the Supabase
// origin the CSP connects to are read from src/config/installation.ts, which refuses a missing or malformed value by its
// variable name and has no default. The sign-in route sends the configured domain as Google's `hd` and, without one,
// refuses rather than falling back to any domain.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { FakeAuth, SUPA, authEnv } from "./_harness";
import {
  ENV, InstallationConfigError, appOrigin, configuredAppOrigin, firstOwnerEmail, installationConfig, organizationName, requestConfig, serviceRoleKey, signInDomain,
  supabaseAnonKey, supabaseOrigin,
} from "@/config/installation";
import { contentSecurityPolicy, declaredConnectOrigins } from "@/security/headers";
import { requestOriginFrom } from "@/db/server";
import { GET as signin } from "@/app/auth/signin/route";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { HSTS, NOSNIFF, REFERRER_POLICY, ROBOTS } from "@/security/headers";
import { Gate } from "@/ui/Shell";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

const GOOD = {
  [ENV.appOrigin]: "https://sdd.example.org",
  [ENV.signInDomain]: "example.org",
  [ENV.organizationName]: "Example Organization",
  [ENV.firstOwnerEmail]: "owner@example.org",
  [ENV.supabaseUrl]: "https://abcdefghijklmnopqrst.supabase.co",
};
const without = (k: string) => { const e: Record<string, string | undefined> = { ...GOOD }; delete e[k]; return e; };
const withValue = (k: string, v: string) => ({ ...GOOD, [k]: v });
/** The thrown error, asserted to be the named configuration error. */
function refusal(f: () => unknown): InstallationConfigError {
  try { f(); } catch (e) { expect(e).toBeInstanceOf(InstallationConfigError); return e as InstallationConfigError; }
  throw new Error("expected a refusal, got a value");
}

describe("installation configuration: every value is read, validated and refused by name (AC-DIST-06)", () => {
  it("a complete, well-formed configuration reads back normalized", () => {
    expect(installationConfig(GOOD)).toEqual({
      appOrigin: "https://sdd.example.org", signInDomain: "example.org", organizationName: "Example Organization",
      firstOwnerEmail: "owner@example.org", supabaseOrigin: "https://abcdefghijklmnopqrst.supabase.co",
    });
    expect(signInDomain(withValue(ENV.signInDomain, "Example.ORG"))).toBe("example.org");
    expect(firstOwnerEmail(withValue(ENV.firstOwnerEmail, "Owner@Example.org"))).toBe("owner@example.org");
    expect(organizationName(withValue(ENV.organizationName, "  Acme  "))).toBe("Acme");
    expect(appOrigin(withValue(ENV.appOrigin, "https://sdd.example.org/"))).toBe("https://sdd.example.org");
    expect(appOrigin(withValue(ENV.appOrigin, "http://localhost:3000"))).toBe("http://localhost:3000");   // local runs only
    expect(supabaseOrigin(withValue(ENV.supabaseUrl, "http://127.0.0.1:54321"))).toBe("http://127.0.0.1:54321");
    // pr361-review-lows nits 1 and 2: a top-level domain in punycode, and a *.localhost name as a local host
    expect(signInDomain(withValue(ENV.signInDomain, "example.xn--p1ai"))).toBe("example.xn--p1ai");
    expect(appOrigin(withValue(ENV.appOrigin, "http://app.localhost:3000"))).toBe("http://app.localhost:3000");
    expect(refusal(() => appOrigin(withValue(ENV.appOrigin, "http://app.localhost.example.org:3000"))).reason).toBe("malformed");
    expect(refusal(() => signInDomain(withValue(ENV.signInDomain, "example.xn--"))).reason).toBe("malformed");
  });

  const getters: Array<[string, (env: Record<string, string | undefined>) => unknown]> = [
    [ENV.appOrigin, appOrigin], [ENV.signInDomain, signInDomain], [ENV.organizationName, organizationName],
    [ENV.firstOwnerEmail, firstOwnerEmail], [ENV.supabaseUrl, supabaseOrigin],
  ];
  for (const [name, get] of getters) {
    it(`${name} missing or empty is refused by name; no default is used`, () => {
      for (const env of [without(name), withValue(name, ""), withValue(name, "   ")]) {
        const e = refusal(() => get(env));
        expect(e.variable).toBe(name); expect(e.reason).toBe("missing");
        expect(e.message).toContain(name);
        const all = refusal(() => installationConfig(env));
        expect(all.variable).toBe(name);
      }
    });
  }

  const malformed: Array<[string, string[]]> = [
    [ENV.appOrigin, ["not a url", "ftp://sdd.example.org", "http://sdd.example.org", "https://sdd.example.org/app", "https://sdd.example.org/?x=1",
      "https://user:pw@sdd.example.org", "https://sdd.example.org/#top"]],
    [ENV.signInDomain, ["example", "exa mple.org", "-example.org", "example-.org", "example..org", "@example.org", "https://example.org", "example.org/", "example.o"]],
    [ENV.organizationName, ["x".repeat(201), "Acme\u0000Corp", "Acme\nCorp"]],
    [ENV.firstOwnerEmail, ["owner", "owner@", "@example.org", "owner@@example.org", "own er@example.org", "owner@other.org", "owner@sub.example.org"]],
    [ENV.supabaseUrl, ["not a url", "http://abcdefghijklmnopqrst.supabase.co", "https://abcdefghijklmnopqrst.supabase.co/rest/v1"]],
  ];
  for (const [name, values] of malformed) {
    it(`${name} malformed is refused by name, without echoing the value`, () => {
      const get = getters.find(([n]) => n === name)![1];
      const messages = new Set<string>();
      for (const v of values) {
        const e = refusal(() => get(withValue(name, v)));
        expect(e.variable, v).toBe(name); expect(e.reason, v).toBe("malformed");
        expect(e.message).toContain(name);
        messages.add(e.message);
      }
      expect(messages.size).toBe(1);   // the message names the variable and what is expected, never the value
    });
  }

  it("the first owner's email is checked against the sign-in domain, so a missing domain is named first", () => {
    const e = refusal(() => firstOwnerEmail(without(ENV.signInDomain)));
    expect(e.variable).toBe(ENV.signInDomain);
  });
});

describe("the values that every request needs (state audit of 0e6c5f76d, M-1)", () => {
  const FULL = { ...GOOD, [ENV.supabaseAnonKey]: "anon-key-for-tests", [ENV.serviceRoleKey]: "service-role-key-for-tests" };
  it("requestConfig passes on a complete configuration, and needs no value that has its own state elsewhere", () => {
    expect(() => requestConfig(FULL)).not.toThrow();
    expect(() => requestConfig({ [ENV.supabaseUrl]: GOOD[ENV.supabaseUrl], [ENV.supabaseAnonKey]: "a", [ENV.serviceRoleKey]: "b" })).not.toThrow();
  });
  it.each([[ENV.supabaseUrl, "nope"], [ENV.supabaseAnonKey, "two words"], [ENV.serviceRoleKey, "two\nlines"], [ENV.appOrigin, "sdd.example.org"]])(
    "%s: a malformed value is refused by name and not shown; a missing one too, but APP_ORIGIN can be absent", (name, value) => {
      const e = refusal(() => requestConfig({ ...FULL, [name]: value }));
      expect([e.variable, e.reason]).toEqual([name, "malformed"]); expect(e.message).not.toContain(value);
      for (const empty of [undefined, "", "  "]) {
        if (name === ENV.appOrigin) expect(() => requestConfig({ ...FULL, [name]: empty })).not.toThrow();
        else expect([refusal(() => requestConfig({ ...FULL, [name]: empty })).variable]).toEqual([name]);
      }
    });
  it("the two keys have one reader", () => {
    expect(supabaseAnonKey(FULL)).toBe("anon-key-for-tests"); expect(serviceRoleKey(FULL)).toBe("service-role-key-for-tests");
    const r = spawnSync("git", ["grep", "-l", "-E", "env\\.(NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)|\"(NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)\"", "--", "src"], { cwd: process.cwd(), encoding: "utf8" });
    expect(r.stdout.split("\n").filter(Boolean)).toEqual(["src/config/installation.ts"]);
  });
});

describe("callers read the module (no CyberSkill default anywhere)", () => {
  it("the cookie origin takes a configured APP_ORIGIN, and a malformed one is refused by name rather than silently ignored", () => {
    const h = new Headers({ host: "internal:3000" });
    expect(configuredAppOrigin({})).toBeUndefined();
    expect(requestOriginFrom(h, { APP_ORIGIN: "https://sdd.example.org" })).toBe("https://sdd.example.org");
    expect(refusal(() => requestOriginFrom(h, { APP_ORIGIN: "sdd.example.org" })).variable).toBe(ENV.appOrigin);
  });

  it("NEXT_PUBLIC_SUPABASE_URL has one reader: no file of the application reads it but the configuration module (pr361-review-lows L5)", () => {
    const r = spawnSync("git", ["grep", "-l", "-e", "NEXT_PUBLIC_SUPABASE_URL\")", "-e", "env.NEXT_PUBLIC_SUPABASE_URL", "--", "src"], { cwd: process.cwd(), encoding: "utf8" });
    expect([r.status, r.stdout.split("\n").filter(Boolean)]).toEqual([1, []]);   // git grep: 1 is "no match"
  });

  it("the CSP connects to the configured Supabase origin only; a missing or malformed one is refused by name", () => {
    expect(declaredConnectOrigins(GOOD)).toEqual(["https://abcdefghijklmnopqrst.supabase.co"]);
    expect(refusal(() => declaredConnectOrigins(without(ENV.supabaseUrl))).variable).toBe(ENV.supabaseUrl);
    expect(refusal(() => declaredConnectOrigins(withValue(ENV.supabaseUrl, "nope"))).variable).toBe(ENV.supabaseUrl);
    const connect = contentSecurityPolicy("n0nce", { connect: declaredConnectOrigins(GOOD) }).split("; ").find((d) => d.startsWith("connect-src "));
    expect(connect).toBe("connect-src 'self' https://abcdefghijklmnopqrst.supabase.co");
  });
});

describe("sign-in sends the configured domain and has no default (T-DIST01-01)", () => {
  const saved = { domain: process.env[ENV.signInDomain] };
  beforeAll(() => authEnv());
  afterEach(() => { vi.unstubAllGlobals(); if (saved.domain === undefined) delete process.env[ENV.signInDomain]; else process.env[ENV.signInDomain] = saved.domain; });

  it("the Google authorize redirect carries hd = the configured sign-in domain", async () => {
    vi.stubGlobal("fetch", new FakeAuth().fetch);
    process.env[ENV.signInDomain] = "Example.ORG";
    const res = await signin(new Request("https://sdd.example.org/auth/signin"));
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get("location")!);
    expect(to.origin).toBe(SUPA.url);
    expect(to.searchParams.get("provider")).toBe("google");
    expect(to.searchParams.get("hd")).toBe("example.org");
    process.env[ENV.signInDomain] = "other.example.com";
    expect(new URL((await signin(new Request("https://sdd.example.org/auth/signin"))).headers.get("location")!).searchParams.get("hd")).toBe("other.example.com");
  });

  it("without a sign-in domain (or with a malformed one) the route refuses, naming the variable, and starts no sign-in", async () => {
    for (const v of [undefined, "", "not a domain"]) {
      const auth = new FakeAuth(); vi.stubGlobal("fetch", auth.fetch);
      if (v === undefined) delete process.env[ENV.signInDomain]; else process.env[ENV.signInDomain] = v;
      const res = await signin(new Request("https://sdd.example.org/auth/signin"));
      expect(res.status).toBe(503);
      expect(res.headers.get("location")).toBeNull();
      expect(res.headers.getSetCookie()).toEqual([]);   // no PKCE verifier written: nothing was started
      const body = await res.json();
      expect(body.error).toBe("CONFIGURATION");
      expect(body.message).toContain(ENV.signInDomain);
      expect(auth.calls).toEqual([]);
      // a browser that follows the sign-in link gets the page, not JSON (state audit of 0e6c5f76d, L-1)
      const page = await signin(new Request("https://sdd.example.org/auth/signin", { headers: { accept: "text/html,application/xhtml+xml" } }));
      expect([page.status, page.headers.get("content-type")]).toEqual([503, "text/html; charset=utf-8"]);
      expect(await page.text()).toContain(`Sign-in is not configured yet: ${ENV.signInDomain} is ${v ? "malformed" : "not set"}`);
    }
  });
});

describe("a missing configuration value refuses by name instead of failing the response (T-DIST01-01, PR #361 review)", () => {
  // read before each test, not when the file is collected: the describes above set the values this file runs with (nit 1)
  let savedUrl: string | undefined; let savedName: string | undefined;
  beforeEach(() => { savedUrl = process.env[ENV.supabaseUrl]; savedName = process.env[ENV.organizationName]; });
  afterEach(() => {
    if (savedUrl === undefined) delete process.env[ENV.supabaseUrl]; else process.env[ENV.supabaseUrl] = savedUrl;
    if (savedName === undefined) delete process.env[ENV.organizationName]; else process.env[ENV.organizationName] = savedName;
  });

  it("the middleware answers 503 naming NEXT_PUBLIC_SUPABASE_URL, with the security headers and connect-src 'self' only", async () => {
    for (const v of [undefined, "not a url"]) {
      if (v === undefined) delete process.env[ENV.supabaseUrl]; else process.env[ENV.supabaseUrl] = v;
      for (const path of ["/", "/auth/signin", "/api/v1/projects"]) {
        const r = await middleware(new NextRequest(`https://sdd.example.org${path}`, { headers: { host: "sdd.example.org" } }));
        expect(r.status).toBe(503);
        const body = await r.json();
        expect(body.error).toBe("CONFIGURATION");
        expect(body.message).toContain(ENV.supabaseUrl);
        if (v) expect(body.message).not.toContain(v);
        const csp = r.headers.get("content-security-policy") ?? "";
        expect(csp.split("; ").find((d) => d.startsWith("connect-src "))).toBe("connect-src 'self'");
        expect(r.headers.get("x-content-type-options")).toBe(NOSNIFF);
        expect(r.headers.get("strict-transport-security")).toBe(HSTS);
      }
    }
  });

  it.each([ENV.supabaseAnonKey, ENV.serviceRoleKey])("%s missing: the middleware answers 503 with its name, with a session and without one", async (name) => {
    const saved = { [ENV.supabaseUrl]: process.env[ENV.supabaseUrl], [name]: process.env[name] };
    try {
      process.env[ENV.supabaseUrl] = GOOD[ENV.supabaseUrl]; delete process.env[name];
      const session = `sb-abcdefghijklmnopqrst-auth-token=base64-e30; cyberos-last-use=v1.x.1.x`;
      for (const cookie of [undefined, session]) for (const path of ["/", "/auth/signin", "/api/v1/projects"]) {
        const r = await middleware(new NextRequest(`https://sdd.example.org${path}`, { headers: { host: "sdd.example.org", ...(cookie ? { cookie } : {}) } }));
        expect(r.status, `${path} ${cookie ? "with" : "without"} a session`).toBe(503);
        expect(await r.json()).toMatchObject({ error: "CONFIGURATION", message: expect.stringContaining(name) });
        expect(r.headers.get("x-content-type-options")).toBe(NOSNIFF);
      }
    } finally { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  });

  it("the signed-out prompt names the configured organization; without one it says the name is not configured and keeps the sign-in link", () => {
    process.env[ENV.organizationName] = "Example Organization";
    expect(renderToStaticMarkup(createElement(Gate, { state: "signed-out" }))).toContain("Sign in with your Example Organization Google account");
    delete process.env[ENV.organizationName];
    const html = renderToStaticMarkup(createElement(Gate, { state: "signed-out" }));
    expect(html).toContain("the organization name is not configured");
    expect(html).toContain(ENV.organizationName);
    expect(html).toContain('href="/auth/signin"');   // sign-in needs only the sign-in domain, so the way in stays
    expect(html).not.toContain("Example Organization");
    expect(html).not.toContain("installation configuration:");   // the variable's name, not the whole error text (PR #361 review N4)
  });

  it("the signed-out page says why the last sign-in ended, in fixed words, never echoing the address (PR #364 review L1)", () => {
    process.env[ENV.organizationName] = "Example Organization";
    expect(renderToStaticMarkup(createElement(Gate, { state: "signed-out", signin: "wrong-domain" }))).toContain("not in this organization&#x27;s domain");
    expect(renderToStaticMarkup(createElement(Gate, { state: "signed-out", signin: "expired" }))).toContain("Your session expired");
    expect(renderToStaticMarkup(createElement(Gate, { state: "signed-out", signin: "ended" }))).toContain("Your session ended. Sign in again.");   // REC-AUDIT-005 domain-1#6
    const odd = renderToStaticMarkup(createElement(Gate, { state: "signed-out", signin: "<b>pwned</b>" }));
    expect(odd).not.toContain("pwned");
    expect(odd).not.toContain('role="alert"');
  });

  it("a browser asking for a page gets a short page naming the variable, an API client the JSON (PR #361 review N2)", async () => {
    delete process.env[ENV.supabaseUrl];
    const page = await middleware(new NextRequest("https://sdd.example.org/", { headers: { host: "sdd.example.org", accept: "text/html,application/xhtml+xml" } }));
    expect(page.status).toBe(503);
    expect(page.headers.get("content-type")).toContain("text/html");
    const html = await page.text();
    expect(html).toContain(`${ENV.supabaseUrl} is not set`);
    expect(page.headers.get("x-content-type-options")).toBe(NOSNIFF);
    // a page that a screen reader can use, with a next step (state audit of 0e6c5f76d, L-2)
    for (const part of ['<html lang="en">', "<main><h1>Not configured</h1>", '<a href="/">Try again</a>']) expect(html).toContain(part);
    const api = await middleware(new NextRequest("https://sdd.example.org/api/v1/projects", { headers: { host: "sdd.example.org", accept: "text/html" } }));
    expect(await api.json()).toMatchObject({ error: "CONFIGURATION", variable: ENV.supabaseUrl, reason: "missing" });
  });

  it("a malformed APP_ORIGIN is refused 503 by name in the middleware; an unset one is not", async () => {
    const saved = process.env[ENV.appOrigin];
    try {
      process.env[ENV.supabaseUrl] = GOOD[ENV.supabaseUrl];   // only APP_ORIGIN is wrong here (afterEach restores it)
      process.env[ENV.appOrigin] = "http://sdd.corp:3000";   // http off localhost
      const r = await middleware(new NextRequest("https://sdd.example.org/projects/x", { headers: { host: "sdd.example.org" } }));
      expect(r.status).toBe(503);
      const body = await r.json();
      expect(body.message).toContain(ENV.appOrigin);
      expect(body.message).not.toContain("sdd.corp");
      expect(r.headers.get("x-robots-tag")).toBe(ROBOTS);
      expect(r.headers.get("referrer-policy")).toBe(REFERRER_POLICY);
      delete process.env[ENV.appOrigin];
      expect((await middleware(new NextRequest("https://sdd.example.org/", { headers: { host: "sdd.example.org" } }))).status).not.toBe(503);
    } finally { if (saved === undefined) delete process.env[ENV.appOrigin]; else process.env[ENV.appOrigin] = saved; }
  });
});

describe("hosting variables are read at request time, never fixed by the build (review H1 of PR #380)", () => {
  it("no source reads process.env.NEXT_PUBLIC_* by member access, which Next.js replaces with the build machine's value", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const root = join(__dirname, "..", "..", "src");
    const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.filter((f) => /process\.env\.NEXT_PUBLIC_|process\.env\[\s*["'`]NEXT_PUBLIC_/.test(readFileSync(join(root, f), "utf8")))).toEqual([]);
  });
});
