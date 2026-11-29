// T-GUI04-04 deciding evidence: AC-30 (spec v0.3 REQ-J07-01, §4 "Capability and release", §13 "Target vs accepted vs deployed"; C-15;
// Gate 1 DEC-061; release authority S per PRG-138). Intent, toolkit archive and deployment cannot manufacture accepted capability;
// target, accepted and deployed are shown separately; overlapping changes are reconciled on an exact state and re-open on change.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, type Db } from "./db";

type Rev = { revision_id: string; content_sha256: string };
type Sub = { submission_id: string; delivery_id: string; content_sha256: string };
let db: Db; let project: string; let p1: string; let p2: string; let r1: Rev; let r2: Rev; let a1: Sub; let a2: Sub;
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer: neither contributor, submitter nor approver (AC-41)
const CAP = "CAP-resume";
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (plan: string, capabilities: unknown[]) => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [],
  plan: { text: plan }, tasks: [{ id: "T-GUI04-04" }], criteria: [{ id: "AC-30", text: "separate views", check: "capabilities.test" }], capabilities });
async function approve(pkg: string, pred: string | null, plan: string, caps: unknown[] = [CAP]): Promise<Rev> {
  const r = await rpc("create_revision", [pkg, pred, content(plan, caps), U.demo, randomUUID()]);
  await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
  return r;
}
const submit = (pkg: string, r: Rev, output = "commit 1"): Promise<Sub> => rpc("submit_delivery", [pkg, null, `Delivery ${output}`, r.revision_id, r.content_sha256, output, null, "Claude Code",
  JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-30", result: "pass", summary: "ok" }]), null, U.demo, randomUUID()]);
async function accepted(pkg: string, r: Rev, output: string) {
  const s = await submit(pkg, r, output);
  await rpc("record_assessment", [s.submission_id, s.content_sha256, "AC-30", "satisfied", "checked", R, randomUUID()]);   // the evidence reviewer (0027)
  // every Gate 2 decision states generated scope (AC-42, migration 0026): not applicable here
  await rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, JSON.stringify({ applies: false, changed_units: ["app/src/hand-written.ts"], coverage_version: await rpc("coverage_inventory_version", [project]) })]);
  return s;
}
const cap = async (id = CAP, actor = U.demo) => (await rpc("capability_view", [project, actor])).capabilities.find((c: any) => c.capability_id === id);
const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int n from ${table}`)).rows[0].n;
const CFG = "c".repeat(64);
const release = (subs: string[], o: { actor?: string; label?: string; cfg?: string; req?: string; proj?: string } = {}) =>
  rpc("record_release", [o.proj ?? project, o.label ?? "v1.0.0", "dpl_abc123", "0020", o.cfg ?? CFG, JSON.stringify(subs), null, o.actor ?? U.stephen, o.req ?? randomUUID()]);
const reconcile = (state: string, sub: string | null, actor = U.stephen, req = randomUUID()) =>
  rpc("reconcile_capability", [project, CAP, state, sub, "P2 builds on P1's resume view", actor, req]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  // the project's evidence reviewer records assessments (REQ-ACC-07, AC-41; migration 0027)
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await rpc("add_member", [project, R, U.stephen, randomUUID()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
  p1 = (await rpc("create_package", [project, "Resume view", U.stephen, randomUUID()])).package_id;
  p2 = (await rpc("create_package", [project, "Resume filters", U.stephen, randomUUID()])).package_id;
});

describe("AC-30: intent and archive cannot manufacture accepted capability; the three views are separate", () => {
  it("a Gate 1 approval naming a capability shows target intent only — nothing accepted, nothing deployed", async () => {
    r1 = await approve(p1, null, "v1", [CAP, { id: "CAP-nav" }, "bad id!", 7]);
    expect(await rpc("revision_capabilities", [r1.revision_id])).toEqual(["CAP-nav", CAP]);       // malformed entries ignored, never guessed
    const c = await cap();
    expect(c.target.map((t: any) => [t.package_id, t.revision_id])).toEqual([[p1, r1.revision_id]]);
    expect([c.accepted, c.current_accepted_submission_id, c.deployed, c.overlap_open]).toEqual([[], null, null, false]);
  });

  it("a task bundle export or a submission alone changes nothing accepted", async () => {
    await rpc("export_task_bundle", [r1.revision_id, null, U.demo, randomUUID()]);
    const s = await submit(p1, r1, "commit pending");
    const c = await cap();
    expect(c.accepted).toEqual([]); expect(c.current_accepted_submission_id).toBeNull();
    expect(await count("decisions where gate = 2")).toBe(0);
    await expect(release([s.submission_id])).rejects.toThrow(/has not been accepted at Gate 2; deployment cannot manufacture acceptance/);
  });

  it("only a Gate 2 acceptance makes an accepted capability; it is accepted-not-deployed until a release includes it", async () => {
    a1 = await accepted(p1, r1, "commit a1");
    const c = await cap();
    expect(c.current_accepted_submission_id).toBe(a1.submission_id);
    expect([c.accepted_not_deployed, c.intent_changed_since_acceptance, c.deployed]).toEqual([true, false, null]);
    expect(c.accepted[0]).toMatchObject({ submission_id: a1.submission_id, package_id: p1, intent_current: true });
  });
});

describe("Releases: recorded by S as a member; only accepted submissions; never a decision", () => {
  it("refuses a non-S actor, S without membership, bad digest, unknown or other-project ids, duplicates", async () => {
    await expect(release([a1.submission_id], { actor: U.demo })).rejects.toThrow(/not the organization owner/);
    // one current S at a time (0110 org_admins_one_current): the outsider takes the role for this check, then Stephen again
    await db.query(`update org_admins set effective_to = now() where effective_to is null`);
    await db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [U.outsider]);
    await expect(release([a1.submission_id], { actor: U.outsider })).rejects.toThrow(/ERR_NOT_FOUND/);
    await db.query(`update org_admins set effective_to = now() where effective_to is null`);
    await db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [U.stephen]);
    await expect(release([a1.submission_id], { cfg: "xyz" })).rejects.toThrow(/configSha256/);
    await expect(release([randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(release([a1.submission_id, a1.submission_id])).rejects.toThrow(/listed twice/);
    await expect(release(["nope"])).rejects.toThrow(/array of ids/);
  });

  it("records a release with exact versions; deployed is shown separately; no decision is written; records are immutable; retry returns it", async () => {
    const before = await count("decisions"); const req = randomUUID();
    const rl = await release([a1.submission_id], { req });
    expect(rl).toMatchObject({ status: "recorded", seq: 1 }); expect(await release([a1.submission_id], { req })).toEqual(rl);
    expect(await count("decisions")).toBe(before);
    const c = await cap();
    expect(c.deployed).toMatchObject({ seq: 1, version_label: "v1.0.0", deployed_ref: "dpl_abc123", submissions: [a1.submission_id] });
    expect([c.accepted_not_deployed, c.deployed_differs_from_accepted]).toEqual([false, false]);
    const v = await rpc("capability_view", [project, U.demo]);
    expect(v.releases[0]).toMatchObject({ seq: 1, schema_version: "0020", config_sha256: CFG, by: "approver.synthetic@example.test" });
    expect(v.releases[0].items).toEqual([{ submission_id: a1.submission_id, delivery_title: "Delivery commit a1", version: 1 }]);
    for (const sql of [`update releases set version_label = 'x'`, `delete from release_items`]) await expect(db.exec(sql)).rejects.toThrow(/immutable/);
  });

  it("a release with no accepted capability change (infrastructure only) is allowed and changes no capability", async () => {
    expect((await release([], { label: "v1.0.1" })).seq).toBe(2);
    expect((await cap()).deployed.seq).toBe(1);
  });

  it("concurrent releases get distinct sequence numbers", async () => {
    const rs = await Promise.all([release([], { label: "c1" }), release([], { label: "c2" }), release([a1.submission_id], { label: "c3" })]);
    expect(new Set(rs.map((r: any) => r.seq)).size).toBe(3);
  });
});

describe("Overlaps: two packages on one capability are reconciled on an exact state; any change re-opens", () => {
  it("replacement intent on the same package shows 'intent changed since acceptance' and keeps the earlier acceptance", async () => {
    const r1b = await approve(p1, r1.revision_id, "v1b");
    const c = await cap();
    expect(c.target.map((t: any) => t.revision_id)).toEqual([r1b.revision_id]);
    expect(c.current_accepted_submission_id).toBe(a1.submission_id); expect(c.intent_changed_since_acceptance).toBe(true);
    expect(c.overlap_open).toBe(false);                                                             // still one package
    r1 = r1b;
  });

  it("a second package's intent on the capability opens an overlap; A reconciles that exact state, naming an accepted delivery", async () => {
    r2 = await approve(p2, null, "p2");
    let c = await cap();
    expect([c.overlap_open, c.overlap_packages, c.current_accepted_submission_id]).toEqual([true, 2, a1.submission_id]);
    await expect(reconcile(c.state_sha256, a1.submission_id, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(reconcile("0".repeat(64), a1.submission_id)).rejects.toThrow(/ERR_STALE/);
    await expect(reconcile(c.state_sha256, null)).rejects.toThrow(/cannot manufacture acceptance/);
    const pending = await submit(p2, r2, "commit p2-pending");
    await expect(reconcile(c.state_sha256, pending.submission_id)).rejects.toThrow(/cannot manufacture acceptance/);
    await expect(rpc("reconcile_capability", [project, CAP, c.state_sha256, a1.submission_id, "  ", U.stephen, randomUUID()])).rejects.toThrow(/rationale/);
    const req = randomUUID();
    const rec = await reconcile(c.state_sha256, a1.submission_id, U.stephen, req);
    expect(rec).toMatchObject({ status: "reconciled", version: 1, accepted_submission_id: a1.submission_id });
    expect(await reconcile(c.state_sha256, a1.submission_id, U.stephen, req)).toEqual(rec);
    c = await cap();
    expect(c.overlap_open).toBe(false); expect(c.last_reconciliation).toMatchObject({ version: 1, stale: false, by: "approver.synthetic@example.test" });
    await expect(reconcile(c.state_sha256, a1.submission_id)).rejects.toThrow(/no open overlap/);
  });

  it("a later acceptance from the other package re-opens it with no current accepted until A reconciles again", async () => {
    a2 = await accepted(p2, r2, "commit a2");
    let c = await cap();
    expect([c.overlap_open, c.current_accepted_submission_id]).toEqual([true, null]);
    expect(c.last_reconciliation.stale).toBe(true);
    expect(c.accepted.map((x: any) => x.submission_id)).toEqual([a1.submission_id, a2.submission_id]);
    await reconcile(c.state_sha256, a2.submission_id);
    c = await cap();
    expect([c.overlap_open, c.current_accepted_submission_id, c.accepted_not_deployed, c.deployed_differs_from_accepted]).toEqual([false, a2.submission_id, true, true]);
    expect(c.deployed.submissions).toEqual([a1.submission_id]);                                   // deployed truth stays what was deployed
    const v = await rpc("capability_view", [project, U.demo]);
    expect(v.reconciliations.filter((r: any) => r.capability_id === CAP).map((r: any) => r.version)).toEqual([2, 1]);
    expect(await count("capability_reconciliations")).toBe(2);
    await expect(db.exec(`update capability_reconciliations set rationale = 'x'`)).rejects.toThrow(/immutable/);
  });
});

describe("Access", () => {
  it("members only; anon and authenticated cannot execute the functions", async () => {
    await expect(rpc("capability_view", [project, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select record_release($1,'v','d','s',$2,'[]',null,$3,$4)`, [project, CFG, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select reconcile_capability($1,'CAP-x',$2,null,'r',$3,$4)`, [project, CFG, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select capability_view($1,$2)`, [project, U.demo])).rejects.toThrow(/permission denied/);
      });
    }
  });
});
