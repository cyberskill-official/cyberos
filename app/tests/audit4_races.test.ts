// REC-AUDIT-004 F-088 to F-091 and F-099, the races themselves (audit4-db-staging; audit4_locks.test.ts asserts the locks and
// indexes in the function bodies, since PGlite runs one connection and nothing interleaves there). Staging (remote) mode only.
// Each race: session A calls the first function inside an open transaction; session B calls the second, which must WAIT on A's
// lock (pg_blocking_pids); A commits; B then sees A's effect and the invariant holds. The wait proves the two calls are
// ordered; the outcome assertions prove it is the right lock: without it, F-088 and F-091 do not wait at all ("did not wait"),
// while F-089, F-090 and F-099 still wait on another lock (a foreign key, the proposal row, the unique index) but then decide on
// stale reads, and their outcome assertions fail (an approval that succeeds, a conflict version, a unique violation).
// SDD-KEYS-01 (REQ-KEY-02, REQ-KEY-09): a member's key save against an admission end and against a withdrawal of member keys, in
// both orders; no member key outlives either. Where the save waits, its share locks (review H1, 0119) are what refuse it; where the
// end or withdrawal waits, it waits on the saved row's foreign keys and its deletion removes the key (0115, 0116), 0119 or not.
// Audit finding admission/end-admission-grant-race (REQ-KEY-09, REQ-ACC-02; 0135): every grant that an admission end ends, run
// while an end is uncommitted, waits for it (the subject's users row for share; org_admins for a handover) and is refused, so no
// membership, approver, evidence reviewer, project approver, GOD holding, device or owner outlives the end. Without 0135 the six
// grants still wait (on a foreign key) but decide on their stale read and succeed; the handover does not wait at all ("did not
// wait"): its test person has no auth identity, so move_org_admin would refuse before the owner row, and the test guards the new
// lock, not the owner move itself. Where the end waits for the grant, it ends what was granted or refuses (approver). The
// reverse handover is not run: it would move staging's owner.
// Two copies of one request of an ordinary function (review of 465969b8c): the second gets 503 core:request_in_progress.
// SDD-APPS-01 (ADR-020; 0120; review of the shells, L3): two exchanges of one sign-in code at the same time give one session.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, withSessions, type Db, type Session } from "./db";
import { fromPostgres } from "@/domain/errors";
import { teamFixtures } from "./team-fixtures";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
type Json = Record<string, unknown>;
let db: Db;
const t = teamFixtures(() => db);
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

  // review of the third join, L-1 (0269): the time of the start of B's transaction is before the decision, and its record is after it.
  // counted_proof has one comparison for each team case. Cases one and two are run here; full separation has the same comparison
  for (const people of ["one", "two"] as const) it(`a proof that starts before Gate 2 and waits for it is recorded after the decision, so it does not count for the decided version (team case ${people})`, async () => {
    const A = await t.person(), B = people === "two" ? await t.person() : A;
    const { project: p, pkg } = await t.project(A, B === A ? [] : [B]);
    if (B !== A) await t.designate(p, B);
    const rev = await t.revision(pkg, B);   // B contributed, so the approver decides alone
    if (B === A) await t.independentReview(p, rev, A);
    await t.approve(rev, A);
    const run = await t.run(await t.generated(p, rev, A), rev, B);
    const sub = await t.submit(pkg, rev, B, { runs: [run] });
    await t.assess(sub, B);
    if (B === A) await t.independentReview(p, sub, A, "Reviewer Bot 2.1", "delivery");
    const scope = JSON.stringify({ applies: false, changed_units: ["app/src/hand.ts"], coverage_version: await rpc("coverage_inventory_version", [p]) });
    await withSessions(db, 2, async ([a, b]) => {
      await b.query("begin");
      await b.query("select now()");   // the start of B's transaction
      const r = await race(a, b, ["gate2_accept", [sub.id, sub.sha, A, randomUUID(), null, scope]], ["record_proof", [run, "pass", "checked", "[]", B, randomUUID()]]);
      expect(r.a.status).toBe("accepted");
      expect(r.b.ok).toBe(true);
      await b.query("commit");
    });
    expect(await t.one(`select pf.created_at < d.decided_at as starts_before, pf.recorded_at > d.decided_at as recorded_after
      from proofs pf, decisions d where pf.run_manifest_id = $1 and d.submission_id = $2 and d.gate = 2`, [run, sub.id])).toEqual({ starts_before: true, recorded_after: true });
    expect(await t.counted(run, sub)).toBeNull();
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

describe.skipIf(!REMOTE)("two copies of one request on real Postgres (staging)", () => {
  it("raise_finding: the second waits for the first, then the application answers that the request runs, and the next copy gets the stored answer", async () => {
    const p = await project();
    const pkg = (await rpc("create_package", [p, "Two copies", U.stephen, randomUUID()])).package_id;
    const r = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" },
      tasks: [{ id: "T-RACE-1" }], criteria: [{ id: "AC-1", text: "works", check: "t1" }] }), U.demo, randomUUID()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
    await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
    const sub = await rpc("submit_delivery", [pkg, null, "Result", r.revision_id, r.content_sha256, "commit abc", null, "Claude Code",
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok" }]), null, U.demo, randomUUID()]);
    const finding: [string, unknown[]] = ["raise_finding", [sub.submission_id, sub.content_sha256, "non_blocking", null, "two copies", U.stephen, randomUUID()]];
    await withSessions(db, 2, async ([a, b]) => {
      const o = await race(a, b, finding, finding);
      expect(o.a).toMatchObject({ status: "raised" }); expect(o.b.ok).toBe(false);
      if (!o.b.ok) expect(fromPostgres(o.b.e)).toMatchObject({ code: "UNAVAILABLE", status: 503, reason: "core:request_in_progress" });
      expect(await rpc(...finding)).toEqual(o.a);
    });
    expect((await db.query(`select 1 from findings where submission_id = $1`, [sub.submission_id])).rows).toHaveLength(1);
  });
});

describe.skipIf(!REMOTE)("SDD-KEYS-01 races on real Postgres (staging): a member key never outlives an admission end or a withdrawal", () => {
  /** An admitted member of its own and a cloud profile of its own with member keys allowed. */
  async function keys(): Promise<{ user: string; profile: string }> {
    const user = randomUUID();
    await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [user, `race-${user.slice(0, 8)}@example.test`]);
    const profile = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, tier, adapter, endpoint, paid, est_cost_usd)
      values ($1, 'cloud:anthropic', 'cloud', 'm', 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`, [`race-${user.slice(0, 8)}`])).rows[0].id;
    const sha = (await db.query<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`)).rows[0].s;
    expect((await rpc("set_member_keys", [profile, true, sha, U.stephen, randomUUID()])).status).toBe("allowed");
    return { user, profile };
  }
  /** A synthetic ciphertext and nonce, never key material (LSN-029). */
  const save = (k: { user: string; profile: string }): [string, unknown[]] =>
    ["save_provider_key", [randomUUID(), k.profile, "member", "A".repeat(40), "B".repeat(16), 1, k.user, randomUUID()]];
  const endAdmission = (k: { user: string }): [string, unknown[]] => ["end_admission", [k.user, "race", U.stephen, randomUUID()]];
  const withdraw = (k: { profile: string }): [string, unknown[]] => ["set_member_keys", [k.profile, false, null, U.stephen, randomUUID()]];
  const memberKeys = async (k: { user: string; profile: string }) =>
    (await db.query(`select 1 from provider_keys where profile_id = $1 and owner_kind = 'member' and owner_user = $2`, [k.profile, k.user])).rows.length;
  const ok = (b: Settled) => { if (!b.ok) throw b.e; return b.r; };

  it("a removal that started first and waited behind a replacement is the newest event of the key (state audit L-6)", async () => {
    const k = await keys(); const first = save(k);
    expect((await rpc(...first)).status).toBe("saved");
    await withSessions(db, 2, async ([a, b]) => {
      await b.query("begin"); await b.query("select now()");   // the start of the removal's transaction, before the replacement
      const r = await race(a, b, save(k), ["remove_provider_key", [k.profile, "member", k.user, "removed_by_owner", k.user, randomUUID()]]);
      await b.query("commit");
      expect(r.a.status).toBe("replaced"); expect(ok(r.b).status).toBe("removed");
    });
    const slot = await rpc("provider_key_slot", [k.profile, "member", k.user]);
    expect(slot).toMatchObject({ state: "removed", cause: "removed_by_owner" });
    const events = await db.query<{ event: string }>(`select event from provider_key_events where profile_id = $1 order by at`, [k.profile]);
    expect(events.rows.map((e) => e.event)).toEqual(["saved", "replaced", "removed"]);
  });

  it("a save waiting on an admission end is refused core:not_admitted; nothing is stored", async () => {
    const k = await keys();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, endAdmission(k), save(k));
      expect(r.a.status).toBe("ended");
      expect(ok(r.b)).toMatchObject({ status: "refused", reason: "core:not_admitted" });
    });
    expect(await memberKeys(k)).toBe(0);
  });

  it("an admission end waiting on a save removes the key it saved", async () => {
    const k = await keys();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, save(k), endAdmission(k));
      expect(r.a.status).toBe("saved");
      expect(ok(r.b)).toMatchObject({ status: "ended", keys_removed: 1 });
    });
    expect(await memberKeys(k)).toBe(0);
  });

  it("a save waiting on a withdrawal of member keys is refused core:member_keys_not_allowed; nothing is stored", async () => {
    const k = await keys();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, withdraw(k), save(k));
      expect(r.a.status).toBe("withdrawn");
      expect(ok(r.b)).toMatchObject({ status: "refused", reason: "core:member_keys_not_allowed" });
    });
    expect(await memberKeys(k)).toBe(0);
  });

  it("a withdrawal waiting on a save removes the key it saved", async () => {
    const k = await keys();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, save(k), withdraw(k));
      expect(r.a.status).toBe("saved");
      expect(ok(r.b)).toMatchObject({ status: "withdrawn", removed: 1 });
    });
    expect(await memberKeys(k)).toBe(0);
  });
});

describe.skipIf(!REMOTE)("audit: no grant outlives an admission end (0135, REQ-KEY-09)", () => {
  /** An admitted person of their own. */
  async function person(): Promise<string> {
    const u = randomUUID();
    await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [u, `grant-${u.slice(0, 8)}@example.test`]);
    return u;
  }
  const endAdmission = (u: string): [string, unknown[]] => ["end_admission", [u, "race", U.stephen, randomUUID()]];
  const refusedNotAdmitted = (b: Settled) => { expect(b.ok).toBe(false); if (!b.ok) expect(b.e.message).toMatch(/not admitted|admitted (human )?user|ERR_FORBIDDEN/); };
  const ok = (b: Settled) => { if (!b.ok) throw b.e; return b.r; };
  const one = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows.length;
  const pairingCode = async (u: string) => (await rpc("create_pairing_code", [u, randomUUID()])).code as string;
  const pair = (code: string): [string, unknown[]] => ["pair_device", [code, "race device", randomUUID().replace(/-/g, "").padEnd(64, "0")]];
  const liveDevices = (u: string) => one(`select 1 from devices where user_id = $1 and revoked_at is null`, [u]);

  it("add_member waiting on an end is refused; no membership is left", async () => {
    const p = await project(); const x = await person();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, endAdmission(x), ["add_member", [p, x, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("ended"); refusedNotAdmitted(r.b);
    });
    expect(await currentMember(p, x)).toBe(0);
  });
  it("an end waiting on add_member ends the membership it added", async () => {
    const p = await project(); const x = await person();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, ["add_member", [p, x, U.stephen, randomUUID()]], endAdmission(x));
      expect(r.a.status).toBe("added"); expect(ok(r.b)).toMatchObject({ status: "ended", memberships_ended: 1 });
    });
    expect(await currentMember(p, x)).toBe(0);
  });
  // review of bd75992e4, L-1 (REQ-SRC-08): the approver of the time after the wait for the coverage lock decides, not of the start
  it("a unit version that waits for the coverage lock while S appoints a new approver: the old approver takes nothing out, the new one does", async () => {
    const p = await project(); const unit = "app/src/race";
    const inScope = async () => (await db.query<{ u: string }>(`select generated_scope_units($1) as u`, [p])).rows.length;
    for (const [cls, by] of [["generated", U.demo], ["transitional", U.demo]])
      await db.query(`insert into coverage_units (project_id, unit, classification, rationale, created_by) values ($1, $2, $3, 'written directly', $4)`, [p, unit, cls, by]);
    expect(await inScope()).toBe(1);
    const version = (actor: string) => [p, unit, "excluded", "race", "{}", "eligible", actor, randomUUID()];
    await withSessions(db, 2, async ([a, b]) => {
      for (const [from, to, sender, left] of [[U.stephen, U.demo, U.stephen, 1], [U.demo, U.stephen, U.stephen, 0]] as const) {
        expect(await currentApprover(p)).toEqual([from]);
        await a.query("begin"); await a.query(`select pg_advisory_xact_lock(hashtextextended('coverage:' || $1::text, 0))`, [p]);
        const args = version(sender); const wait = b.query(call("record_coverage_unit", args), args);
        for (let i = 0; i < 300; i++) { if ((await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [a.pid, b.pid])).rows[0].w) break; await sleep(50); if (i === 299) throw new Error("the version did not wait"); }
        await rpc("appoint_approver", [p, to, U.stephen, randomUUID()]);
        await sleep(20); await a.query("commit"); await wait;
        expect(await inScope()).toBe(left);
      }
    });
  });
  it("appoint_approver waiting on an end is refused; the project keeps its approver", async () => {
    const p = await project(); const x = await person();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, endAdmission(x), ["appoint_approver", [p, x, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("ended"); refusedNotAdmitted(r.b);
    });
    expect(await currentApprover(p)).toEqual([U.stephen]);
  });
  it("an end waiting on appoint_approver is refused core:person_is_approver; the new approver stays admitted", async () => {
    const p = await project(); const x = await person();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, ["appoint_approver", [p, x, U.stephen, randomUUID()]], endAdmission(x));
      expect(r.a.status).toBeDefined(); expect(ok(r.b)).toMatchObject({ status: "refused", reason: "core:person_is_approver" });   // the code of 0164
    });
    expect(await currentApprover(p)).toEqual([x]);
    expect(await one(`select 1 from users where id = $1 and admitted_at is not null`, [x])).toBe(1);
  });
  it("designate_evidence_reviewer waiting on an end is refused; no designation is left", async () => {
    const p = await project(); const x = await person();
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, x, U.stephen]);
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, endAdmission(x), ["designate_evidence_reviewer", [p, x, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("ended"); refusedNotAdmitted(r.b);
    });
    expect(await one(`select 1 from evidence_reviewer_designations where user_id = $1 and effective_to is null`, [x])).toBe(0);
  });
  it("create_project naming an approver whose end is in flight is refused; no project is made", async () => {
    const x = await person(); const name = `race-${x.slice(0, 8)}`;
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, endAdmission(x), ["create_project", [name, x, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("ended"); refusedNotAdmitted(r.b);
    });
    expect(await one(`select 1 from projects where name = $1`, [name])).toBe(0);
  });
  it("grant_god waiting on an end is refused; no GOD holding is left", async () => {
    const x = await person();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, endAdmission(x), ["grant_god", [x, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("ended"); refusedNotAdmitted(r.b);
    });
    expect(await one(`select 1 from god_holders where user_id = $1 and effective_to is null`, [x])).toBe(0);
  });
  it("pair_device waiting on an end is refused; no device is left", async () => {
    const x = await person(); const code = await pairingCode(x);
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, endAdmission(x), pair(code));   // the end ends the code too (0250), so the code is not valid now
      expect(r.a.status).toBe("ended"); expect(ok(r.b)).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
    });
    expect(await liveDevices(x)).toBe(0);
  });
  it("an end waiting on pair_device revokes the device it paired", async () => {
    const x = await person(); const code = await pairingCode(x);
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, pair(code), endAdmission(x));
      expect(r.a.status).toBe("paired"); expect(ok(r.b)).toMatchObject({ status: "ended", devices_revoked: 1 });
    });
    expect(await liveDevices(x)).toBe(0);
  });
  it("hand_over_org_admin waiting on an end is refused god:not_owner, cause not-admitted; the owner stays", async () => {
    const x = await person();
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, endAdmission(x), ["hand_over_org_admin", [x, U.stephen, randomUUID()]]);
      expect(r.a.status).toBe("ended"); expect(ok(r.b)).toMatchObject({ status: "refused", reason: "god:not_owner", cause: "not-admitted" });   // the code of 0163
    });
    expect(await one(`select 1 from org_admins where user_id = $1 and effective_to is null`, [U.stephen])).toBe(1);
  });
});

// apps01-review-l3: the code is single use (shell_handover_take, 0120). The second exchange waits on the row that the first locked
// (`for update`) and then reads it as used. Without the lock it also waits, on the update, but decided on its first read: both
// would be answered "taken" and one code would give two sessions.
describe.skipIf(!REMOTE)("SDD-APPS-01: two exchanges of one code of the signed-in shell (real Postgres)", () => {
  it("the first takes the code; the second waits, then is refused core:handover_used, and the code is used once", async () => {
    const hash = randomUUID().replace(/-/g, "").repeat(2), challenge = "c".repeat(43);
    expect(await rpc("shell_handover_issue", [U.stephen, challenge, hash])).toMatchObject({ status: "issued" });
    await withSessions(db, 2, async ([a, b]) => {
      const r = await race(a, b, ["shell_handover_take", [hash, challenge]], ["shell_handover_take", [hash, challenge]]);
      expect(r.a).toMatchObject({ status: "taken", user_id: U.stephen });
      expect(r.b).toEqual({ ok: true, r: { status: "refused", reason: "core:handover_used" } });
    });
    expect((await db.query(`select 1 from shell_handovers where code_hash = $1 and used_at is not null`, [hash])).rows).toHaveLength(1);
  });
});
