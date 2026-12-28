// T-GOD02-02 deciding evidence, the routes (plan §6 row GOD-01; spec SPEC v0.20 REQ-GOD-02; ADR-016 points 1 and 1a): S registers a
// service identity and rotates and retires it through the routes, the credential shown once; the credential, `Authorization: Bearer
// cyos_svc_...`, is accepted on every route (an identity holding GOD reaches each one: no route answers it 401), refused 401
// `credential_expired` when expired, ended by rotation or retirement, 401 when unknown and when the request also carries a person's
// session; the drafts read answers it 403 with a declared code; and the credential appears in no request_log row and no log line
// after the suite. Security-sensitive (key handling, sign-in and access rules): reviewed at high effort.
//
// The device routes and the jobs (revision v0.26.2, DEC-366, DEC-367): on a device route the identity is its own connector
// (tests/api/service_device_routes.test.ts holds its claims), and on every job route the shared gate refuses it
// `[job:scheduler_only]` until T-GOD02-04a adds the act's use (tests/api/service_job_routes.test.ts); pairing takes no bearer.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { handedOut, member, outcome, queuedInAct, REMOVED, switchSdd, unattended, waitingSetup, type Waiting } from "./_waiting_requests";
import { moduleOf, pathMatches } from "@/domain/modules";
import { isCredentialShaped } from "@/domain/identities";
vi.mock("@/db/server", () => serverMock());
import { SIGN_IN_BY } from "@/app/api/_lib";
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as rotate } from "@/app/api/v1/admin/identities/[identityId]/credentials/route";
import { POST as retire } from "@/app/api/v1/admin/identities/[identityId]/retirement/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as propose } from "@/app/api/v1/god/acts/route";
import { GET as readDraft } from "@/app/api/v1/projects/[projectId]/drafts/[draftId]/route";

const APP = join(__dirname, "../..");
/** Every route of src/app, /api and /connect (T-CH01-02) alike, except the sign-in flow under /auth, which no credential uses. */
const SIGN_IN_FLOW = join(APP, "src/app/auth");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Handler = (req: Request, c?: unknown) => Promise<Response>;
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const ROUTES = walk(join(APP, "src/app")).filter((f) => f.endsWith(`${sep}route.ts`) && !f.startsWith(SIGN_IN_FLOW + sep)).map((file) => {
  const segs = relative(join(APP, "src/app"), file).split(sep).slice(0, -1);
  const params: Record<string, string> = {};
  const concrete = segs.map((s) => { const m = /^\[(\w+)\]$/.exec(s); if (!m) return s; params[m[1]] = randomUUID(); return params[m[1]]; });
  return { file, pattern: `/${segs.join("/")}`, path: `/${concrete.join("/")}`, params, src: readFileSync(file, "utf8") };
});
const methodsOf = (r: (typeof ROUTES)[number]) => METHODS.filter((m) => new RegExp(`export (const|async function) ${m}\\b`).test(r.src));
/** The job routes: each calls the shared gate (_jobGate.ts), which refuses an identity `[job:scheduler_only]` (revision v0.26.2). */
const isJob = (r: (typeof ROUTES)[number]) => /\bjobGate\(req\)/.test(r.src);

const bearer = (credential: string) => ({ authorization: `Bearer ${credential}` });
const post = (body: unknown, headers: Record<string, string> = {}, url = "http://test.local/api/v1/admin/identities") =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const STATEMENT = "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54).";
const credentials: string[] = [];   // every credential the suite saw: none may reach a log or request_log
const lines: string[] = [];
const spies: Array<ReturnType<typeof vi.spyOn>> = [];

async function registerOne(name = `agent ${randomUUID().slice(0, 8)}`, o: { unattended?: boolean; requestId?: string; expiresAt?: string } = {}) {
  as(U.stephen);
  const r = await res(register(post({ name, answerableUserId: U.stephen, unattended: o.unattended ?? false, expiresAt: o.expiresAt ?? later(), requestId: o.requestId ?? randomUUID() })));
  if (r.body?.credential) credentials.push(r.body.credential);
  return r;
}
/** A call as the identity: no session, the credential on the request. */
async function asIdentity(credential: string, call: (headers: Record<string, string>) => Promise<Response>) {
  as(null);
  try { return await res(call(bearer(credential))); } finally { as(U.stephen); }
}
const grantGod = (userId: string) => res(grants(post({ userId, standingStatement: STATEMENT, requestId: randomUUID() }, {}, "http://test.local/api/v1/admin/god/grants")));

beforeAll(async () => {
  await boot();
  for (const m of ["log", "info", "warn", "error", "debug"] as const)
    spies.push(vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { lines.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : typeof x === "string" ? x : JSON.stringify(x))).join(" ")); }));
});
afterAll(() => { for (const s of spies) s.mockRestore(); });

describe("S registers, rotates and retires an identity; the credential is shown once (REQ-GOD-02)", () => {
  it("registration answers 201 with the credential once; the same request again answers without it", async () => {
    const requestId = randomUUID(); const expiresAt = later();   // a retry sends the same body (migration 0230)
    const r = await registerOne("registered agent", { requestId, expiresAt });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: "registered", name: "registered agent", unattended: false });
    expect(isCredentialShaped(r.body.credential)).toBe(true);
    expect(r.body.credential_sha256).toBeUndefined();   // the answer carries the credential once, never its digest
    const again = await registerOne("registered agent", { requestId, expiresAt });
    expect(again.body).toMatchObject({ status: "registered", identity_id: r.body.identity_id, credential: null });
  });
  it("anyone but S is refused 403 `god:not_owner` (never set aside, T-GOD02-04a review round 1, H3); an expiry not in the future is 422", async () => {
    as(U.demo);
    const r = await res(register(post({ name: "x", answerableUserId: U.stephen, unattended: true, expiresAt: later(), requestId: randomUUID() })));
    expect(r).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "god:not_owner",
      message: "[god:not_owner] Only the organization owner registers an agent or service identity." } });
    as(U.stephen);
    for (const expiresAt of [undefined, "soon", new Date(Date.now() - 1000).toISOString()])
      expect((await res(register(post({ name: "x", answerableUserId: U.stephen, unattended: true, expiresAt, requestId: randomUUID() })))).status).toBe(422);
  });
  it("the purpose: agent registers an agent account, no purpose a job identity, any other purpose is 422 (ADR-019 point 1; T-AGT01-03)", async () => {
    as(U.stephen);
    const purposeOf = async (id: string) => (await state.db!.query<{ p: string }>(`select purpose as p from service_identities where user_id = $1`, [id])).rows[0].p;
    const agent = await res(register(post({ name: `agent ${randomUUID().slice(0, 8)}`, answerableUserId: U.stephen, unattended: false, purpose: "agent", expiresAt: later(), requestId: randomUUID() })));
    if (agent.body?.credential) credentials.push(agent.body.credential);
    expect(agent.status).toBe(201);
    expect(await purposeOf(agent.body.identity_id)).toBe("agent");
    const job = await registerOne();
    expect(await purposeOf(job.body.identity_id)).toBe("job");
    expect((await res(register(post({ name: "x", answerableUserId: U.stephen, unattended: false, purpose: "robot", expiresAt: later(), requestId: randomUUID() })))).status).toBe(422);
  });
  it("rotation ends the old credential at once and shows the new one once; retirement ends it; each refused one answers 401 credential_expired", async () => {
    const { body } = await registerOne("rotated agent");
    const id = body.identity_id as string; const first = body.credential as string;
    // the grant route is an approval route and refuses any credential (REQ-CH-06); the propose route reads it
    const read = (c: string) => asIdentity(c, (h) => propose(post({ operation: "probe", subjectKind: "users", subjectId: U.demo, subjectSha256: "0".repeat(64), ruleCodes: ["C-26"], args: {}, requestId: randomUUID() }, h, "http://test.local/api/v1/god/acts")));
    expect((await read(first)).status).toBe(403);   // accepted: the function refuses the proposal, with its code
    const r = await res(rotate(post({ expiresAt: later(), requestId: randomUUID() }, {}, `http://test.local/api/v1/admin/identities/${id}/credentials`), ctx({ identityId: id })));
    expect(r).toMatchObject({ status: 201, body: { status: "rotated", identity_id: id } });
    credentials.push(r.body.credential);
    expect(await read(first)).toMatchObject({ status: 401, body: { error: "UNAUTHENTICATED", reason: "god:credential_expired" } });
    expect((await read(r.body.credential)).status).toBe(403);
    const t = await res(retire(post({ requestId: randomUUID() }, {}, `http://test.local/api/v1/admin/identities/${id}/retirement`), ctx({ identityId: id })));
    expect(t).toMatchObject({ status: 200, body: { status: "retired", identity_id: id } });
    expect(await read(r.body.credential)).toMatchObject({ status: 401, body: { reason: "god:credential_expired" } });
  });
  it("an expired credential answers 401 credential_expired; an unknown one 401 channel:agent_credential_unknown (T-CH01-06, audit CH-1)", async () => {
    const { body } = await registerOne();
    await state.db!.query(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 second' where identity = $1`, [body.identity_id]);
    const call = (c: string) => asIdentity(c, (h) => propose(post({ operation: "probe", subjectKind: "users", subjectId: U.demo, subjectSha256: "0".repeat(64), ruleCodes: ["C-26"], args: {}, requestId: randomUUID() }, h, "http://test.local/api/v1/god/acts")));
    expect(await call(body.credential)).toMatchObject({ status: 401, body: { reason: "god:credential_expired" } });
    const unknown = await call(`cyos_svc_${"A".repeat(43)}`);
    expect(unknown).toMatchObject({ status: 401, body: { reason: "channel:agent_credential_unknown" } });
  });
});

describe("the credential on the routes (ADR-016 point 1)", () => {
  let credential: string; let identity: string;
  beforeAll(async () => {
    const r = await registerOne("route agent"); credential = r.body.credential; identity = r.body.identity_id;
    expect((await grantGod(identity)).status).toBe(201);
  });
  it("with a person's session on the same request it is refused 401: whose request it is would be a guess", async () => {
    as(U.stephen);   // the session
    const r = await res(propose(post({ operation: "probe", subjectKind: "users", subjectId: U.demo, subjectSha256: "0".repeat(64), ruleCodes: ["C-26"], args: {}, requestId: randomUUID() }, bearer(credential), "http://test.local/api/v1/god/acts")));
    expect(r).toMatchObject({ status: 401, body: { error: "UNAUTHENTICATED", reason: "channel:session_and_credential" } });
  });
  it("an identity holding GOD reaches every route: none answers it 401; each job route answers it 403 `[job:scheduler_only]` (revision v0.26.2)", async () => {
    const reached: string[] = []; const refused: string[] = []; const jobs: string[] = [];
    for (const r of ROUTES) for (const method of methodsOf(r)) {
      const mod = await import(/* @vite-ignore */ r.file) as Partial<Record<(typeof METHODS)[number], Handler>>;
      const body = method === "GET" || method === "DELETE" ? undefined : JSON.stringify({ requestId: randomUUID() });
      const out = await asIdentity(credential, (h) => mod[method]!(new Request(`http://test.local${r.path}?requestId=${randomUUID()}`,
        { method, body, headers: { "content-type": "application/json", ...h } }), ctx(r.params)));
      if (out.status === 401) refused.push(`${method} ${r.pattern}: 401 ${JSON.stringify(out.body)}`);
      else if (isJob(r)) { if (out.status !== 403 || out.body?.reason !== "job:scheduler_only") refused.push(`${method} ${r.pattern}: ${out.status}`); else jobs.push(r.pattern); }
      else reached.push(`${method} ${r.pattern}`);
    }
    expect(refused).toEqual([]);
    expect(jobs.length).toBe(9);   // cron: entitlement (T-ENT01-03), export, inference, mirror, notices, update-check (T-ENT01-04); ops: god-check (T-GOD02-06), health-check, journal-check
    expect(reached.length).toBeGreaterThan(50);
    // the device routes among them: the identity reaches each as its own connector (tests/api/service_device_routes.test.ts)
    for (const p of [...SIGN_IN_BY.device, ...SIGN_IN_BY.none]) expect(reached.some((x) => pathMatches(p, x.split(" ")[1])), p).toBe(true);
  });
  it("the drafts read answers an identity that is not a member 404, as each person who is not a member (0276)", async () => {
    const r = await asIdentity(credential, (h) => readDraft(new Request(`http://test.local/api/v1/projects/${state.project}/drafts/${randomUUID()}`, { headers: h }),
      ctx({ projectId: state.project, draftId: randomUUID() })));
    expect(r).toMatchObject({ status: 404, body: { error: "NOT_FOUND" } });
    expect(r.body.reason).toBeUndefined();
  });
  it("the header is removed from the request before the route runs", async () => {
    const request = post({ userId: U.demo, requestId: randomUUID() }, bearer(credential), "http://test.local/api/v1/admin/god/grants");
    as(null); try { await grants(request); } finally { as(U.stephen); }
    expect(request.headers.get("authorization")).toBeNull();
  });
  it("a device route takes it as the identity's own connector, and a job route refuses it 403 `[job:scheduler_only]`, running nothing", async () => {
    const device = ROUTES.find((r) => r.pattern === "/api/v1/connector/claim")!;
    const job = ROUTES.find((r) => moduleOf(r.pattern, ["jobs"]) !== null)!;
    const run = async (r: (typeof ROUTES)[number]) => {
      const mod = await import(/* @vite-ignore */ r.file) as Partial<Record<(typeof METHODS)[number], Handler>>;
      const method = methodsOf(r)[0];
      return asIdentity(credential, (h) => mod[method]!(new Request(`http://test.local${r.path}`, { method, headers: { "content-type": "application/json", ...h },
        body: method === "GET" ? undefined : "{}" }), ctx(r.params)));
    };
    expect(await run(device)).toMatchObject({ status: 200, body: { status: "none" } });
    expect(await run(job)).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "job:scheduler_only" } });
  });
});

describe("the credential is never logged (REQ-GOD-02)", () => {
  it("no request_log row and no log line of the suite holds a credential", async () => {
    expect(credentials.length).toBeGreaterThan(3);
    const log = JSON.stringify((await state.db!.query(`select * from request_log`)).rows);
    const rows = JSON.stringify((await state.db!.query(`select * from god_record`)).rows);
    for (const c of credentials) {
      expect(log.includes(c), "request_log").toBe(false);
      expect(rows.includes(c), "god_record").toBe(false);
      expect(lines.filter((l) => l.includes(c)), "log lines").toEqual([]);
      expect(lines.filter((l) => l.includes(c.slice("cyos_svc_".length))), "log lines (the secret part)").toEqual([]);
    }
  });
  it("request_log keeps no credential digest: the registration's and rotation's logged answers have no credential_sha256 (review round 1, L1)", async () => {
    const logged = (await state.db!.query<{ operation: string; response: Record<string, unknown> }>(
      `select operation, response from request_log where operation in ('register_service_identity', 'rotate_service_credential')`)).rows;
    expect(new Set(logged.map((x) => x.operation))).toEqual(new Set(["register_service_identity", "rotate_service_credential"]));
    const digests = (await state.db!.query<{ d: string }>(`select credential_sha256 as d from service_credentials`)).rows.map((x) => x.d);
    expect(digests.length).toBeGreaterThan(3);
    for (const x of logged) {
      expect(Object.hasOwn(x.response, "credential_sha256"), x.operation).toBe(false);
      const text = JSON.stringify(x.response);
      for (const d of digests) expect(text.includes(d), x.operation).toBe(false);
    }
  });
});

// T-GOD03-11 (spec REQ-GOD-01; revision v0.37, DEC-548)
describe("a retirement ends the waiting AI requests of the identity (AC-GOD-01)", () => {
  let w: Waiting;
  beforeAll(async () => { as(U.stephen); w = await waitingSetup(); });
  for (const sdd of ["on", "off"] as const) for (const purpose of ["agent", undefined] as const)
    it(`SDD ${sdd}: ${purpose ? "an agent account that is a member" : "a service identity"}: queued and handed out, each ends requester_not_member and frees its reservation`, async () => {
      as(U.stephen);
      const r = await res(register(post({ name: `waiting ${randomUUID().slice(0, 8)}`, answerableUserId: U.stephen, unattended: false, purpose, expiresAt: later(), requestId: randomUUID() })));
      credentials.push(r.body.credential);
      const id = r.body.identity_id as string;
      await unattended(id);
      expect((await grantGod(id)).status).toBe(201);
      if (purpose) await member(id);
      const queued = await queuedInAct(w, id), held = await queuedInAct(w, id);
      await handedOut(held.job, id);
      if (sdd === "off") await switchSdd("off");
      try {
        expect(await res(retire(post({ requestId: randomUUID() }, {}, `http://test.local/api/v1/admin/identities/${id}/retirement`), ctx({ identityId: id }))))
          .toMatchObject({ status: 200, body: { status: "retired" } });
      } finally { if (sdd === "off") await switchSdd("on"); }
      expect(await outcome(queued.job)).toBe(REMOVED);
      expect(await outcome(held.job)).toBe(REMOVED);
    });
});
