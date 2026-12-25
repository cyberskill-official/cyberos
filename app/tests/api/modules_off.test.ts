// T-MOD01-03 deciding evidence, the routes (spec §24 REQ-MOD-04, REQ-MOD-09, AC-MOD-03, AC-85; ADR-014 points 3 and 6; DEC-248
// clauses 2 and 4): every route file of SDD, each of its methods, answers 422 `[module:sdd:off]` (reason module:module_off, with the
// module and its state) while SDD is off, after sign-in and before any other check: a signed-in person gets the refusal, an
// anonymous caller 401 and nothing of the module's state, the connector's device routes 401 without a device token, 403 `unknown
// or revoked device` with a token no paired device holds (whatever the state), and the refusal with a paired device's token,
// pairing (no sign-in of its own) the refusal; nothing is stored. The core's routes are never refused for SDD's
// state. SIGN_IN_BY, the guard's list of routes that do not sign in by the session, is checked against the route files.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { MODULES, moduleOf, moduleOffMessage, pathMatches } from "@/domain/modules";
import { hashToken } from "@/domain/connector";
vi.mock("@/db/server", () => serverMock());
import { SIGN_IN_BY } from "@/app/api/_lib";

const APP = join(__dirname, "../..");
const SDD = MODULES.find((m) => m.id === "sdd")!;
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Handler = (req: Request, c?: unknown) => Promise<Response>;
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
/** Each route file with its served pattern, a concrete path (each `[name]` a fresh UUID), its params and its source. */
/** The sign-in flow under /auth answers before any sign-in exists, so it runs outside handle(); every other route of src/app,
 *  /api and /connect (T-CH01-02) alike, is walked. */
const SIGN_IN_FLOW = join(APP, "src/app/auth");
const ROUTES = walk(join(APP, "src/app")).filter((f) => f.endsWith(`${sep}route.ts`) && !f.startsWith(SIGN_IN_FLOW + sep)).map((file) => {
  const segs = relative(join(APP, "src/app"), file).split(sep).slice(0, -1);
  const params: Record<string, string> = {};
  const concrete = segs.map((s) => { const m = /^\[(\w+)\]$/.exec(s); if (!m) return s; params[m[1]] = randomUUID(); return params[m[1]]; });
  return { file, pattern: `/${segs.join("/")}`, path: `/${concrete.join("/")}`, params, src: readFileSync(file, "utf8") };
});
const sddRoutes = ROUTES.filter((r) => moduleOf(r.pattern, ["operations"])?.id === "sdd");
const coreRoutes = ROUTES.filter((r) => moduleOf(r.pattern, ["operations"])?.id === "core");
const device = (p: string) => SIGN_IN_BY.device.some((x) => pathMatches(x, p));
const noSignIn = (p: string) => SIGN_IN_BY.none.some((x) => pathMatches(x, p));
const call = async (r: (typeof ROUTES)[number], method: (typeof METHODS)[number], headers: Record<string, string> = {}) => {
  const mod = await import(/* @vite-ignore */ r.file) as Partial<Record<(typeof METHODS)[number], Handler>>;
  const body = method === "GET" || method === "DELETE" ? undefined : JSON.stringify({ requestId: randomUUID() });
  const req = new Request(`http://test.local${r.path}?requestId=${randomUUID()}`, { method, body, headers: { "content-type": "application/json", ...headers } });
  return res(mod[method]!(req, ctx(r.params)));
};
const methodsOf = (r: (typeof ROUTES)[number]) => METHODS.filter((m) => new RegExp(`export (const|async function) ${m}\\b`).test(r.src));
const setSdd = (s: "on" | "off") => state.db!.query(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);
const stored = async () => (await state.db!.query<{ n: number }>(`select (select count(*)::int from request_log) + (select count(*)::int from projects)
  + (select count(*)::int from packages) + (select count(*)::int from pairing_failures) + (select count(*)::int from journal) as n`)).rows[0].n;
const OFF_BODY = { error: "UNPROCESSABLE", message: moduleOffMessage(SDD), reason: "module:module_off", module: "sdd", state: "off" };
const DEVICE_TOKEN = "device-token-for-module-tests-0123456789";
/** A paired device's token (its device row is stored before SDD goes off) and a token no device holds. */
const TOKEN = { authorization: `Bearer ${DEVICE_TOKEN}` };
const UNKNOWN = { authorization: "Bearer device-token-nobody-paired-0123456789" };
const UNKNOWN_BODY = { error: "FORBIDDEN", message: "unknown or revoked device" };

beforeAll(async () => {
  await boot();
  await state.db!.query(`insert into devices (user_id, name, token_hash) values ($1, 'module tests', $2)`, [U.stephen, hashToken(DEVICE_TOKEN)]);
  await setSdd("off");
});
afterAll(async () => { await setSdd("on"); });

describe("the route files", () => {
  it("SDD has route files, each with at least one method; every route file belongs to the core or SDD", () => {
    expect(sddRoutes.length).toBeGreaterThan(50);
    for (const r of sddRoutes) expect(methodsOf(r), r.pattern).not.toEqual([]);
    for (const r of ROUTES) expect(moduleOf(r.pattern, ["operations", "jobs"]), r.pattern).not.toBeNull();
  });
  it("every route runs inside handle(req, …), so the guard comes before any check of its own", () => {
    for (const r of ROUTES) for (const m of methodsOf(r))
      expect(r.src, `${m} ${r.pattern}`).toMatch(new RegExp(`export const ${m} = \\((?:req|_req)(?:: \\w+)?(?:, [^)]*)?\\) => handle\\(req, async`));
  });
  it("SIGN_IN_BY is the routes' own sign-in: the device routes read the device token or a service credential (connectorCaller, revision v0.26.2), pairing signs in no one, every other SDD route calls actor()", () => {
    for (const r of sddRoutes) {
      if (device(r.pattern)) { expect(r.src, r.pattern).toMatch(/connectorCaller\(req\)/); expect(r.src, r.pattern).not.toMatch(/\bactor\(\)/); }
      else if (noSignIn(r.pattern)) expect(r.src, r.pattern).not.toMatch(/\bactor\(\)|bearer\(req\)|connectorCaller\(req\)/);
      else expect(r.src, r.pattern).toMatch(/\bactor\(\)/);
    }
    for (const p of SIGN_IN_BY.device) expect(sddRoutes.some((r) => pathMatches(p, r.pattern)), p).toBe(true);
    // the routes with no sign-in, of any module: each names a route file, and none signs a caller in (the token endpoint
    // of T-CH01-02 is the core's: its client proves itself by the code and the PKCE verifier)
    for (const p of SIGN_IN_BY.none) expect(ROUTES.some((r) => pathMatches(p, r.pattern)), p).toBe(true);
    for (const r of ROUTES.filter((x) => noSignIn(x.pattern))) expect(r.src, r.pattern).not.toMatch(/\bactor\(\)|bearer\(req\)|connectorCaller\(req\)/);
    expect(ROUTES.filter((x) => noSignIn(x.pattern)).map((x) => x.pattern).sort()).toEqual(["/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource/api/v1/mcp",
      "/api/v1/connector/pair", "/connect/mcp/register", "/connect/token"]);
    expect(readdirSync(SIGN_IN_FLOW).length).toBeGreaterThan(0);
  });
});

describe("while SDD is off (REQ-MOD-04, AC-MOD-03, AC-85)", () => {
  it("a signed-in person: every method of every SDD route answers 422 module_off naming the module and its state; nothing is stored", async () => {
    as(U.stephen); const before = await stored();
    for (const r of sddRoutes) for (const m of methodsOf(r)) {
      const got = await call(r, m, device(r.pattern) ? TOKEN : {});
      expect(got, `${m} ${r.pattern}`).toEqual({ status: 422, body: OFF_BODY });
    }
    expect(await stored()).toBe(before);
  });
  it("an anonymous caller: 401 first, and the answer says nothing of the module; pairing, which has no sign-in, gets the refusal", async () => {
    as(null);
    for (const r of sddRoutes) for (const m of methodsOf(r)) {
      const got = await call(r, m);
      if (noSignIn(r.pattern)) { expect(got, `${m} ${r.pattern}`).toEqual({ status: 422, body: OFF_BODY }); continue; }
      expect(got.status, `${m} ${r.pattern}`).toBe(401);
      expect(JSON.stringify(got.body), `${m} ${r.pattern}`).not.toMatch(/module|sdd/i);
    }
    as(U.stephen);
  });
  it("a device route with a paired device's token but no session still gets the refusal (the device token is its sign-in)", async () => {
    as(null);
    for (const r of sddRoutes.filter((x) => device(x.pattern))) for (const m of methodsOf(r))
      expect(await call(r, m, TOKEN), `${m} ${r.pattern}`).toEqual({ status: 422, body: OFF_BODY });
    as(U.stephen);
  });
  it("a device route with a token no device holds: the route's own 403, nothing of the module (review round 1, M1)", async () => {
    for (const who of [null, U.stephen]) {
      as(who);
      for (const r of sddRoutes.filter((x) => device(x.pattern))) for (const m of methodsOf(r)) {
        const got = await call(r, m, UNKNOWN);
        expect(got, `${m} ${r.pattern}`).toEqual({ status: 403, body: UNKNOWN_BODY });
        expect(JSON.stringify(got.body), `${m} ${r.pattern}`).not.toMatch(/module|sdd/i);
      }
    }
    as(U.stephen);
  });
  it("with SDD on, a token no device holds gets the same 403 as while it is off: the answer does not tell the state", async () => {
    await setSdd("on");
    try {
      as(null);
      for (const r of sddRoutes.filter((x) => device(x.pattern))) for (const m of methodsOf(r))
        expect(await call(r, m, UNKNOWN), `${m} ${r.pattern}`).toEqual({ status: 403, body: UNKNOWN_BODY });
    } finally { as(U.stephen); await setSdd("off"); }
  });
  it("the core's routes are never refused for SDD's state (ADR-014 point 6)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    as(U.stephen);
    expect(coreRoutes.map((r) => r.pattern)).toEqual(expect.arrayContaining(["/api/v1/admin/modules/[module]", "/api/v1/health", "/api/v1/admin/users/[userId]/admission"]));
    for (const r of coreRoutes) for (const m of methodsOf(r)) {
      const got = await call(r, m);
      expect(got.body?.reason, `${m} ${r.pattern}`).not.toBe("module_off");
      // the tool list names the refusal of each tool of a module that is off (T-CH01-06, audit CH-6), and is not refused itself
      const { off, ...body } = got.body ?? {};
      if (off !== undefined) expect([r.pattern, got.status]).toEqual(["/api/v1/tools", 200]);
      expect(JSON.stringify(body), `${m} ${r.pattern}`).not.toContain("[module:sdd:off]");
    }
    vi.restoreAllMocks();
  });
  it("the AI tab's route: S enables, disables and enables a profile again, with the arguments the screen sends (review round 1, H1)", async () => {
    const r = ROUTES.find((x) => x.pattern === "/api/v1/admin/profiles/[profileId]/enablement")!;
    const mod = await import(/* @vite-ignore */ r.file) as Partial<Record<(typeof METHODS)[number], Handler>>;
    const profileId = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256)
      values ($1, 'cloud:anthropic', 'cloud', 'm-1', repeat('a', 64)) returning id`, [`module-off-${randomUUID()}`])).rows[0].id;
    const sha = (await state.db!.query<{ s: string }>(`select encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex') as s`)).rows[0].s;
    const post = (enabled: boolean) => res(mod.POST!(new Request(`http://test.local/api/v1/admin/profiles/${profileId}/enablement`, { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled, conditionsSha256: enabled ? sha : null, requestId: randomUUID() }) }), ctx({ profileId })));
    as(U.stephen);
    expect((await state.db!.query<{ s: string }>(`select module_state('sdd') as s`)).rows[0].s).toBe("off");
    for (const [enabled, status] of [[true, "enabled"], [false, "disabled"], [true, "enabled"]] as const) {
      const got = await post(enabled);
      expect(got, `${status}`).toEqual({ status: 200, body: expect.objectContaining({ status, profile_id: profileId, enabled }) });
    }
    expect((await state.db!.query<{ n: number }>(`select count(*)::int as n from profile_enablements where profile_id = $1`, [profileId])).rows[0].n).toBe(3);
  });
  it("the Modules tab's route still reads and switches: S switches SDD on again through it", async () => {
    const r = ROUTES.find((x) => x.pattern === "/api/v1/admin/modules/[module]")!;
    const mod = await import(/* @vite-ignore */ r.file) as Partial<Record<(typeof METHODS)[number], Handler>>;
    const m = methodsOf(r).find((x) => x !== "GET")!;
    const got = await res(mod[m]!(new Request(`http://test.local/api/v1/admin/modules/sdd`, { method: m, headers: { "content-type": "application/json" },
      body: JSON.stringify({ state: "on", requestId: randomUUID() }) }), ctx({ module: "sdd" })));
    expect(got.status, JSON.stringify(got.body)).toBe(200);
    expect((await state.db!.query<{ s: string }>(`select module_state('sdd') as s`)).rows[0].s).toBe("on");
    await setSdd("off");
  });
});

describe("while SDD is on the guard changes nothing", () => {
  it("a signed-in person's SDD read answers as before (GET /api/v1/projects lists the person's projects)", async () => {
    await setSdd("on");
    try {
      as(U.stephen);
      const got = await call(ROUTES.find((r) => r.pattern === "/api/v1/projects")!, "GET");
      expect(got.status).toBe(200); expect(got.body.length).toBeGreaterThan(0);
    } finally { await setSdd("off"); }
  });
});
