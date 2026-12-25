// T-GOD02-02 deciding evidence, the identity on the job routes (plan §6 row GOD-01; spec SPEC v0.20 REQ-GOD-02; ADR-016 point 1a;
// revision v0.26.2, DEC-366): every job route is behind the one shared gate (_jobGate.ts); on each a service credential is never
// compared with the scheduler's secret and an identity's call, holding GOD, is refused `[job:scheduler_only]` and runs nothing
// (T-GOD02-04a adds the one way past it, a usable `run_job` act); a `CRON_SECRET` with the service prefix is treated as unset and
// logged `cron_secret_service_prefix`; `/api/v1/health`'s `scheduler_secret` check fails for a secret shorter than 16 characters or
// prefixed, is left out when none is set, and never names the value. Security-sensitive (sign-in and access rules): reviewed at
// high effort.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { boot, as, req, res, serverMock, state } from "./_harness";
import { U } from "../db";
import { MODULES, pathMatches } from "@/domain/modules";
import { GOD_ROUTE_CODES, routeRefusalMessage, type GodRouteCode } from "@/domain/god";

/** Every rpc the routes make, through the harness's transition client: an identity's call to a job route makes none but the
 *  credential's lookup. */
const calls: string[] = [];
vi.mock("@/db/server", () => {
  const base = serverMock();
  const wrap = <C extends { rpc: (fn: string, a: Record<string, unknown>) => Promise<unknown> }>(c: C): C =>
    ({ ...c, rpc: (fn: string, a: Record<string, unknown>) => { calls.push(fn); return c.rpc(fn, a); } });
  return { ...base, transitionClient: () => wrap(base.transitionClient()), sessionClient: async () => wrap(await base.sessionClient()) };
});
/** Each comparison with the scheduler's secret, counted. */
const compared = vi.hoisted(() => ({ n: 0 }));
vi.mock("@/ops/alerts", async (orig) => {
  const m = await orig<typeof import("@/ops/alerts")>();
  return { ...m, cronAuthorized: (...a: Parameters<typeof m.cronAuthorized>) => { compared.n++; return m.cronAuthorized(...a); } };
});
import { cronAuthorized, CRON_SECRET_SERVICE_PREFIX } from "@/ops/alerts";
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { GET as healthRoute } from "@/app/api/v1/health/route";
import { forgetPublicProbe } from "@/ops/health";
// the public probe keeps a result for 15 s (pr348-review-lows L-5); these tests change a check's state between calls, so each
// call starts with no kept result
const health = (r: Request) => { forgetPublicProbe(); return healthRoute(r); };

const APP = join(__dirname, "../..");
const API = join(APP, "src/app/api");
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const ROUTES = walk(API).filter((f) => f.endsWith(`${sep}route.ts`)).map((file) => ({
  file, path: `/${relative(join(APP, "src/app"), file).split(sep).slice(0, -1).join("/")}`, src: readFileSync(file, "utf8") }));
/** The job routes: each calls the shared gate first. */
const JOBS = ROUTES.filter((r) => /\bjobGate\(req\)/.test(r.src));
const SECRET = "a-scheduler-secret-of-32-characters!";
const get = (path: string, bearer?: string) => new Request(`http://test.local${path}`, { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
const post = (url: string, body: unknown) => new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
let credential: string;
/** Every console line of the suite, read by the last check: the credential appears in none (row GOD-01). The console is replaced by
 *  hand, not spied, so the cases' own spies and afterEach's restore leave it in place. */
const lines: string[] = [];
const consoleOriginals = new Map<string, (...a: unknown[]) => void>();
afterAll(() => { for (const [m, f] of consoleOriginals) (console as unknown as Record<string, unknown>)[m] = f; });

beforeAll(async () => {
  for (const m of ["log", "info", "warn", "error", "debug"] as const) {
    const orig = console[m] as (...a: unknown[]) => void; consoleOriginals.set(m, orig);
    console[m] = (...a: unknown[]) => { lines.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : typeof x === "string" ? x : JSON.stringify(x))).join(" ")); };
  }
  await boot();
  const r = await res(register(post("/api/v1/admin/identities", { name: "job agent", answerableUserId: U.stephen, unattended: true,
    expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })));
  credential = r.body.credential;
  expect((await res(grants(post("/api/v1/admin/god/grants", { userId: r.body.identity_id,
    standingStatement: "Acting where no person directs the session, this identity may set aside any rule (R-54).", requestId: randomUUID() })))).status).toBe(201);
});
afterEach(() => { delete process.env.CRON_SECRET; vi.restoreAllMocks(); });

describe("every job route is behind the shared gate (ADR-016 point 1a)", () => {
  it("the gated routes are the module jobs and the core's scheduled checks, and no other route calls cronAuthorized", () => {
    expect(JOBS.map((r) => r.path).sort()).toEqual(["/api/v1/cron/entitlement", "/api/v1/cron/export", "/api/v1/cron/inference", "/api/v1/cron/mirror", "/api/v1/cron/notices",
      "/api/v1/cron/update-check",
      "/api/v1/ops/god-check", "/api/v1/ops/health-check", "/api/v1/ops/journal-check"]);
    for (const m of MODULES) for (const p of m.jobs) expect(JOBS.some((r) => pathMatches(p, r.path)), p).toBe(true);
    expect(ROUTES.filter((r) => /\bcronAuthorized\(/.test(r.src)).map((r) => r.path)).toEqual([]);
  });
  it("every scheduled path in vercel.json is a gated job route (review round 1, L8)", () => {
    const crons = (JSON.parse(readFileSync(join(APP, "vercel.json"), "utf8")) as { crons: Array<{ path: string }> }).crons.map((c) => c.path);
    expect(crons.length).toBeGreaterThan(0);
    for (const p of crons) expect(JOBS.map((r) => r.path), p).toContain(p);
  });
  it("an identity holding GOD is refused `[job:scheduler_only]` on each, never compared with the secret, and nothing runs", async () => {
    process.env.CRON_SECRET = SECRET;
    for (const r of JOBS) {
      const { GET } = await import(/* @vite-ignore */ r.file) as { GET: (q: Request) => Promise<Response> };
      compared.n = 0; calls.length = 0;
      as(null);
      const out = await res(GET(get(r.path, credential)));
      as(U.stephen);
      expect(out, r.path).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "job:scheduler_only" } });
      expect(out.body.message, r.path).toMatch(/Only the scheduler runs a scheduled job/);
      expect(compared.n, r.path).toBe(0);
      expect(calls, r.path).toEqual(["resolve_service_credential"]);
    }
  });
  it("the scheduler's secret still opens the gate, and a caller with neither is 401", async () => {
    process.env.CRON_SECRET = SECRET;
    const r = JOBS.find((x) => x.path === "/api/v1/ops/journal-check")!;
    const { GET } = await import(/* @vite-ignore */ r.file) as { GET: (q: Request) => Promise<Response> };
    as(null);
    try {
      expect((await res(GET(get(r.path)))).status).toBe(401);
      expect((await res(GET(get(r.path, "not-the-secret-but-long-enough")))).status).toBe(401);
      expect((await res(GET(get(r.path, SECRET)))).status).not.toBe(401);
    } finally { as(U.stephen); }
  });
});

describe("the scheduler's secret is never a service credential (revision v0.26.2)", () => {
  it("a presented credential is never compared with the secret, even one equal to it", () => {
    const prefixed = `cyos_svc_${"B".repeat(43)}`;
    expect(cronAuthorized(get("/x", prefixed), { CRON_SECRET: SECRET })).toBe(false);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(cronAuthorized(get("/x", prefixed), { CRON_SECRET: prefixed })).toBe(false);
    expect(err).toHaveBeenCalledWith(expect.stringContaining(CRON_SECRET_SERVICE_PREFIX));
  });
  it("a CRON_SECRET with the prefix is treated as unset and logged `cron_secret_service_prefix`, never naming the value", () => {
    const prefixed = `cyos_svc_${"C".repeat(43)}`;
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(cronAuthorized(get("/x", "any-other-bearer-value"), { CRON_SECRET: prefixed })).toBe(false);
    expect(cronAuthorized(get("/x"), { CRON_SECRET: prefixed })).toBe(false);
    expect(err).toHaveBeenCalledTimes(2);
    for (const [line] of err.mock.calls) {
      expect(String(line)).toMatch(/^cron_secret_service_prefix: /);
      expect(String(line)).not.toContain("C".repeat(43));
    }
  });
});

describe("/api/v1/health reports the scheduler_secret check (revision v0.26.2)", () => {
  const probe = async (secret?: string) => {
    if (secret === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = secret;
    const r = await res(health(req("GET", undefined, "http://test.local/api/v1/health")));
    if (secret) expect(JSON.stringify(r.body)).not.toContain(secret);
    return r;
  };
  it("ok for a secret of 16 characters or more", async () => {
    expect((await probe(SECRET)).body.checks.scheduler_secret).toBe("ok");
  });
  it("fail, and the probe 503, for a secret shorter than 16 characters or with the service prefix", async () => {
    for (const s of ["short-secret", `cyos_svc_${"D".repeat(43)}`]) {
      const r = await probe(s);
      expect(r.status, s).toBe(503);
      expect(r.body.checks.scheduler_secret, s).toBe("fail");
    }
  });
  it("left out when none is set", async () => {
    const r = await probe();
    expect(Object.hasOwn(r.body.checks, "scheduler_secret")).toBe(false);
  });
});

describe("the route codes are what the database and the gate raise (review round 1, L3)", () => {
  /** The raised `[<part>:<code>] <sentence>` texts of the route codes in every function of the database, by function. */
  const raisedInDb = async () => (await state.db!.query<{ fn: string; code: string; text: string }>(
    `select p.proname as fn, m[1] as code, m[2] as text from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
       regexp_matches(p.prosrc, '\\[((?:connector|job|inference):[a-z_]+)\\] ((?:[^'']|'''')*)''', 'g') m
      where n.nspname = 'public' order by 1, 2`)).rows.map((r) => ({ ...r, text: r.text.replace(/''/g, "'") }));
  it("create_pairing_code and pair_device raise [connector:pair_person_only] with god.ts's sentence; the job gate raises routeRefusalMessage", async () => {
    const raised = await raisedInDb();
    const pairing = raised.filter((r) => r.code === "connector:pair_person_only");
    expect(pairing.map((r) => r.fn).sort()).toEqual(["create_pairing_code", "pair_device"]);
    for (const r of pairing) expect(`[${r.code}] ${r.text}`, r.fn).toBe(routeRefusalMessage("connector:pair_person_only"));
    const gate = readFileSync(join(API, "_jobGate.ts"), "utf8");
    expect(gate).toContain(`routeRefusalMessage("job:scheduler_only")`);
    expect(routeRefusalMessage("job:scheduler_only")).toBe(`[job:scheduler_only] ${GOD_ROUTE_CODES["job:scheduler_only"].sentence}`);
  });
  it("the declared route codes are the codes raised, inference:identity_unattested by create_inference_request (T-GOD02-05)", async () => {
    const inDb = (await raisedInDb()).map((r) => r.code);
    const inSrc = ROUTES.map((r) => r.src).concat(walk(join(APP, "src")).filter((f) => f.endsWith(".ts") && !f.endsWith(join("domain", "god.ts"))).map((f) => readFileSync(f, "utf8")))
      .flatMap((t) => [...t.matchAll(/routeRefusalMessage\("([a-z]+:[a-z_]+)"\)/g)].map((m) => m[1]));
    const raised = [...new Set([...inDb, ...inSrc])].sort();
    expect(raised).toEqual((Object.keys(GOD_ROUTE_CODES) as GodRouteCode[]).sort());
    const unattested = (await raisedInDb()).filter((r) => r.code === "inference:identity_unattested");
    expect(unattested.map((r) => r.fn)).toEqual(["create_inference_request"]);
    for (const r of unattested) expect(`[${r.code}] ${r.text}`).toBe(routeRefusalMessage("inference:identity_unattested"));
  });
});

describe("the credential is never logged (row GOD-01)", () => {
  it("no request_log row and no console line of the suite holds the credential or its secret part", async () => {
    const log = JSON.stringify((await state.db!.query(`select * from request_log`)).rows);
    expect(log.includes(credential)).toBe(false);
    expect(log.includes(credential.slice("cyos_svc_".length))).toBe(false);
    expect(lines.filter((l) => l.includes(credential.slice("cyos_svc_".length)))).toEqual([]);
  });
});
