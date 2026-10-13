// REC-AUDIT-004 F-088 to F-091 and F-099, the races themselves (audit4-db-staging; audit4_locks.test.ts asserts the locks and
// indexes in the function bodies, since PGlite runs one connection and nothing interleaves there). Staging (remote) mode only.
// Each race: session A calls the first function inside an open transaction; session B calls the second, which must WAIT on A's
// lock (pg_blocking_pids); A commits; B then sees A's effect and the invariant holds. The wait proves the two calls are
// ordered; the outcome assertions prove it is the right lock: without it, F-088 and F-091 do not wait at all ("did not wait"),
// while F-089, F-090 and F-099 still wait on another lock (a foreign key, the proposal row, the unique index) but then decide on
// stale reads, and their outcome assertions fail (an approval that succeeds, a conflict version, a unique violation).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, withSessions, type Db, type Session } from "./db";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
type Json = Record<string, unknown>;
let db: Db;
const call = (fn: string, args: unknown[]) => `select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`;
const rpc = async (fn: string, args: unknown[]) => (await db.query<{ r: Json }>(call(fn, args), args)).rows[0].r;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A project of its own: Stephen approver and member, Demo member. */
async function project(): Promise<string> {
  const id = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('race', $1) returning id`, [U.stephen])).rows[0].id;
  await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2), ($1, $3, $2)`, [id, U.stephen, U.demo]);
  await db.query(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $2)`, [id, U.stephen]);
  return id;
}

type Settled = { ok: true; r: Json } | { ok: false; e: Error };
/** A runs `first` and keeps its transaction open; B runs `second` and must block on A; then A commits and B's outcome is returned. */
async function race(a: Session, b: Session, first: [string, unknown[]], second: [string, unknown[]]): Promise<{ a: Json; b: Settled }> {
  await a.query("begin");
  try {
    const ra = (await a.query<{ r: Json }>(call(...first), first[1])).rows[0].r;
    let done = false;
    const pb: Promise<Settled> = b.query<{ r: Json }>(call(...second), second[1])
      .then((x) => ({ ok: true as const, r: x.rows[0].r }), (e: Error) => ({ ok: false as const, e }))
      .finally(() => { done = true; });
    for (let t = 0; ; t += 50) {
      if (done) throw new Error(`${second[0]} did not wait for ${first[0]}: no lock orders them`);
      const w = await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [a.pid, b.pid]);
      if (w.rows[0].w) break;
      if (t > 15000) throw new Error(`timed out waiting for ${second[0]} to block on ${first[0]}`);
      await sleep(50);
    }
    await a.query("commit");
    return { a: ra, b: await pb };
  } catch (e) { await a.query("rollback").catch(() => {}); throw e; }
}
const currentApprover = async (p: string) =>
  (await db.query<{ u: string }>(`select user_id as u from approver_assignments where project_id = $1 and effective_to is null`, [p])).rows.map((r) => r.u);
const currentMember = async (p: string, u: string) =>
  (await db.query(`select 1 from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [p, u])).rows.length;

beforeAll(async () => { db = await open(); await seed(db); });
afterAll(async () => { await db.close?.(); });

describe.skipIf(!REMOTE)("REC-AUDIT-004 races on real Postgres (staging)", () => {
  it("control: two calls that share no lock are reported as not waiting, so a missing lock fails these tests", async () => {
    const p = await project();
    await withSessions(db, 2, async ([a, b]) => {
      await expect(race(a, b, ["create_draft", [p, "one", U.demo, randomUUID()]], ["create_draft", [p, "two", U.demo, randomUUID()]]))
        .rejects.toThrow(/did not wait/);
    });
  });

  it("F-088: removing a member while the same member is appointed approver leaves an approver who is still a member", async () => {
    const p = await project();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, ["appoint_approver", [p, U.demo, U.stephen, randomUUID()]], ["remove_member", [p, U.demo, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("appointed");
      expect(r.b.ok).toBe(false);   // refused after the lock: Stephen is no longer the approver, or Demo now is
    });
    expect(await currentApprover(p)).toEqual([U.demo]);
    expect(await currentMember(p, U.demo)).toBe(1);
  });

  it("F-089: a Gate 1 approval waiting on a reassignment is decided by the new approver's authority, not the old one's", async () => {
    const p = await project();
    const pkg = (await rpc("create_package", [p, "race", U.stephen, randomUUID()])).package_id as string;
    const rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { t: "race" }, policy_version: "CONST-SDD-001 v0.6",
      adr_refs: ["ADR-001"], criteria: [{ id: "AC-02", text: "t", check: "c" }], plan: { t: "p" }, tasks: [{ id: "T-1", criteria: ["AC-02"] }] }), U.demo, randomUUID()]);
    await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, ["appoint_approver", [p, U.demo, U.stephen, randomUUID()]],
        ["gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("appointed");
      expect(r.b.ok).toBe(false);
      if (!r.b.ok) expect(r.b.e.message).toMatch(/not the current designated approver/);
    });
    const s = await db.query<{ status: string }>(`select status from package_revisions where id = $1`, [rev.revision_id]);
    expect(s.rows[0].status).not.toBe("approved");
  });

  it("F-090: a second apply of one proposal waits for the first, reads 'applied' and writes no conflict version", async () => {
    const p = await project();
    const d = (await rpc("create_draft", [p, "race", U.demo, randomUUID()])).draft_id as string;
    const c = (await rpc("start_conversation", [p, d, "intent", U.demo, randomUUID()])).conversation_id as string;
    const pr = (await rpc("propose", [c, 0, JSON.stringify({ title: "x" }), "manual", U.demo, randomUUID()])).proposal_id as string;
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, ["apply_proposal", [pr, null, U.demo, randomUUID()]], ["apply_proposal", [pr, null, U.demo, randomUUID()]]);
      expect(r.a.proposal_status).toBe("applied");
      expect(r.b.ok).toBe(false);
      if (!r.b.ok) expect(r.b.e.message).toMatch(/already applied/);
    });
    const k = await db.query(`select 1 from draft_versions where draft_id = $1 and kind = 'conflict'`, [d]);
    expect(k.rows).toEqual([]);
  });

  it("F-091: two AI requests on one conversation at once: exactly one job, the second refused", async () => {
    const p = await project();
    const profile = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('race', 'lmstudio', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
    await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [p, profile, U.stephen]);
    const d = (await rpc("create_draft", [p, "race", U.demo, randomUUID()])).draft_id as string;
    await rpc("save_draft", [p, d, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
    const c = (await rpc("start_conversation", [p, d, "intent", U.demo, randomUUID()])).conversation_id as string;
    const req = () => ["create_inference_request", [c, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()]] as [string, unknown[]];
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, req(), req());
      expect(r.a.job_id).toBeTruthy();
      expect(r.b.ok && r.b.r.job_id).toBeFalsy();   // refused, or answered without a second job
    });
    const jobs = await db.query(`select 1 from inference_jobs where conversation_id = $1`, [c]);
    expect(jobs.rows.length).toBe(1);
  });

  it("F-099: two adds of one user at once leave one current membership", async () => {
    const p = await project();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, ["add_member", [p, U.outsider, U.stephen, randomUUID()]], ["add_member", [p, U.outsider, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("added");
      expect(r.b.ok && r.b.r.status).toBe("unchanged");
    });
    expect(await currentMember(p, U.outsider)).toBe(1);
  });
});
