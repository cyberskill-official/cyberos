// T-GOD02-04a (revision v0.26.5; ADR-016 point 1a; DEC-386, DEC-387; migration 0150): a service identity runs a scheduled job by
// naming an applied run_job act in the header X-God-Act. The gate lets it through; the route makes the job's 503 checks first, so a
// run that cannot start uses nothing (a window on export, inference, mirror and notices keeps its 503, the act unused); then it uses
// the act once (an act not usable is 403 god:act_not_usable). The three check routes make no maintenance check: during a window
// they run under an act only when it names core:maintenance. A run names the identity that started it: its alerts carry
// started_by, and the export and mirror run records take it (a person or an unknown id refused).
// Security-sensitive (sign-in and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { boot, as, res, serverMock, state } from "./_harness";
import { U } from "../db";
import { GOD_JOB_ROUTES, type GodJobRoute } from "@/domain/god";

vi.mock("@/db/server", () => serverMock());
/** Every alert the jobs send, captured in place of the operators' channels. */
const alerts = vi.hoisted(() => [] as Array<{ source: string; details: Record<string, unknown> }>);
vi.mock("@/ops/alerts", async (orig) => {
  const m = await orig<typeof import("@/ops/alerts")>();
  return { ...m, notifierFromEnv: () => ({ notify: async (a: { source: string; details: Record<string, unknown> }) => { alerts.push(a); } }) };
});
import { namingStarter } from "@/ops/alerts";
import { GOD_ACT_HEADER } from "@/app/api/_jobGate";
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { GET as journalCheck } from "@/app/api/v1/ops/journal-check/route";
import { GET as notices } from "@/app/api/v1/cron/notices/route";

const post = (url: string, body: unknown) => new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
let identity: string; let credential: string;
const call = (path: string, act?: string) => new Request(`http://test.local${path}`,
  { headers: { authorization: `Bearer ${credential}`, ...(act ? { [GOD_ACT_HEADER]: act } : {}) } });
/** The identity's run_job act on the route, applied at proposal (an unattended identity). */
const runJob = async (path: GodJobRoute, codes = ["job:scheduler_only"]) => {
  const r = await rpc("propose_god_act", ["run_job", JSON.stringify(codes), "job_route", path, sha(path), "{}", null, null, identity, randomUUID()]);
  expect(r).toMatchObject({ status: "applied", state: "applied" });
  return r.act_id as string;
};
const used = async (act: string) => (await q<{ u: boolean }>(`select used_at is not null as u from god_acts where id = $1`, [act]))[0].u;
const asIdentity = async <T>(fn: () => Promise<T>) => { as(null); try { return await fn(); } finally { as(U.stephen); } };
const window = (on: boolean) => rpc("set_maintenance", [on, on ? "restore drill" : "drill over", U.stephen, randomUUID()]);

beforeAll(async () => {
  await boot();
  const r = await res(register(post("/api/v1/admin/identities", { name: "job agent", answerableUserId: U.stephen, unattended: true,
    expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })));
  credential = r.body.credential; identity = r.body.identity_id;
  expect((await res(grants(post("/api/v1/admin/god/grants", { userId: identity,
    standingStatement: "Acting where no person directs the session, this identity may run the scheduled jobs.", requestId: randomUUID() })))).status).toBe(201);
});
afterEach(() => { alerts.length = 0; });

describe("a run_job act on a job route (ADR-016 point 1a)", () => {
  it("the identity runs the job once under its act; the act is used; the alerts name the identity", async () => {
    const act = await runJob("/api/v1/ops/journal-check");
    // the act's entry records the route's path as its subject id, text since 0150 (review round 1, H2); its digest is computed as before
    const [entry] = await q<{ subject_kind: string; subject_id: string; ok: boolean; t: string }>(`select subject_kind, subject_id, entry_sha256 = god_entry_sha256(g) as ok,
      pg_typeof(subject_id)::text as t from god_record g where seq = (select max(seq) from god_record where operation = 'run_job')`);
    expect(entry).toEqual({ subject_kind: "job_route", subject_id: "/api/v1/ops/journal-check", ok: true, t: "text" });
    const out = await asIdentity(() => res(journalCheck(call("/api/v1/ops/journal-check", act))));
    expect(out.status).toBe(200);
    expect(await used(act)).toBe(true);
    expect(alerts.length).toBeGreaterThan(0);
    for (const a of alerts) expect(a.details.started_by, a.source).toBe(identity);
    // used once: the same act again is 403 god:act_not_usable, nothing run
    alerts.length = 0;
    const again = await asIdentity(() => res(journalCheck(call("/api/v1/ops/journal-check", act))));
    expect(again).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });
    expect(alerts).toEqual([]);
  });
  it("an act of another route, or a header that is not an act's id, does not open the route", async () => {
    const other = await runJob("/api/v1/ops/health-check");
    expect(await asIdentity(() => res(journalCheck(call("/api/v1/ops/journal-check", other))))).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });
    expect(await used(other)).toBe(false);
    expect(await asIdentity(() => res(journalCheck(call("/api/v1/ops/journal-check", "not-an-id"))))).toMatchObject({ status: 403, body: { reason: "job:scheduler_only" } });
  });
  it("during a window a route that makes a maintenance check answers 503 and leaves the act unused (DEC-386)", async () => {
    expect(GOD_JOB_ROUTES["/api/v1/cron/notices"].maintenance).toBe(true);
    const act = await runJob("/api/v1/cron/notices", ["core:maintenance", "job:scheduler_only"]);
    await window(true);
    try {
      const out = await asIdentity(() => res(notices(call("/api/v1/cron/notices", act))));
      expect(out).toMatchObject({ status: 503, body: { reason: "core:maintenance" } });
      expect(await used(act)).toBe(false);
    } finally { await window(false); }
  });
  it("during a window a check route runs under an act only when it names core:maintenance (DEC-387)", async () => {
    expect(GOD_JOB_ROUTES["/api/v1/ops/journal-check"].maintenance).toBe(false);
    const without = await runJob("/api/v1/ops/journal-check");
    const withCode = await runJob("/api/v1/ops/journal-check", ["core:maintenance", "job:scheduler_only"]);
    await window(true);
    try {
      expect(await asIdentity(() => res(journalCheck(call("/api/v1/ops/journal-check", without))))).toMatchObject({ status: 503, body: { reason: "core:maintenance" } });
      expect(await used(without)).toBe(false);
      expect((await asIdentity(() => res(journalCheck(call("/api/v1/ops/journal-check", withCode))))).status).toBe(200);
      expect(await used(withCode)).toBe(true);
    } finally { await window(false); }
  });
  it("each job route uses its act through takeJobAct, with the declared maintenance check", () => {
    const API = join(__dirname, "../../src/app/api");
    for (const path of Object.keys(GOD_JOB_ROUTES) as GodJobRoute[]) {
      const src = readFileSync(join(API, path.replace(/^\/api\//, ""), "route.ts"), "utf8");
      expect(src, path).toContain(`takeJobAct(req, db, "${path}")`);
    }
  });
});

describe("a run names the identity that started it (started_by)", () => {
  it("namingStarter adds started_by for an identity and leaves the scheduler's alerts as they were", async () => {
    const seen: unknown[] = [];
    const n = { notify: async (a: unknown) => { seen.push(a); } };
    const a = { source: "logical-export" as const, severity: "critical" as const, summary: "x", details: { k: 1 }, at: "now" };
    await namingStarter(n, null).notify(a); await namingStarter(n, identity).notify(a);
    expect(seen).toEqual([a, { ...a, details: { k: 1, started_by: identity } }]);
  });
  it("the export and mirror run records take the identity, and refuse a person or an unknown id", async () => {
    const run = (by?: unknown) => ({ export_id: "20261205T010203004Z", manifest_sha256: "a".repeat(64), snapshot_at: new Date().toISOString(),
      finished_at: new Date().toISOString(), tables: 1, rows: 1, bytes: 1, ...(by === undefined ? {} : { started_by: by }) });
    const { id } = await rpc("record_export_run", [JSON.stringify(run(identity))]);
    expect((await q<{ started_by: string }>(`select started_by from export_runs where id = $1`, [id]))[0].started_by).toBe(identity);
    // a person's id is a rule's refusal, an unknown id a missing record (T-GOD02-04b review round 2, L-d)
    await expect(rpc("record_export_run", [JSON.stringify({ ...run(U.stephen), export_id: "20261205T010203005Z" })])).rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:run_starter_not_identity\] .* Detail: started_by names the agent identity that started the run/);
    await expect(rpc("record_export_run", [JSON.stringify({ ...run(randomUUID()), export_id: "20261205T010203006Z" })])).rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:record_missing\] The record named does not exist: started_by names no user$/);
    const { id: sched } = await rpc("record_export_run", [JSON.stringify({ ...run(), export_id: "20261205T010203007Z" })]);
    expect((await q<{ started_by: string | null }>(`select started_by from export_runs where id = $1`, [sched]))[0].started_by).toBeNull();
    const parity = { schema: "mirror-parity/1", parity: true, unresolved: 0, started_at: new Date().toISOString(), finished_at: new Date().toISOString(), started_by: identity };
    const { id: pid } = await rpc("record_mirror_parity", [JSON.stringify(parity)]);
    expect((await q<{ started_by: string }>(`select started_by from mirror_parity_runs where id = $1`, [pid]))[0].started_by).toBe(identity);
    await expect(rpc("record_mirror_parity", [JSON.stringify({ ...parity, started_by: U.stephen })])).rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:run_starter_not_identity\] /);
  });
});
