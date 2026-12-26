// T-GUI04-02 deciding evidence: AC-16, assessment half (spec v0.3 REQ-J05-02; Gate 1 DEC-061). Findings, resolutions and
// per-criterion assessments are recorded against one exact submission with versioned history; an unsatisfied or unassessed
// criterion and an unresolved blocking finding are listed as acceptance blockers (Gate 2, T-GUI04-03, refuses on them).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, type Db } from "./db";

let db: Db; let project: string; let pkg: string; let sub: { submission_id: string; delivery_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" }, tasks: [{ id: "T-GUI04-02" }],
  criteria: [{ id: "AC-15", text: "form", check: "t1" }, { id: "AC-16", text: "assess", check: "t2" }] });
// The project's evidence reviewer records assessments (REQ-ACC-07, AC-41; migration 0027): R, designated by S, neither contributor nor
// submitter nor approver.
const R = "00000000-0000-4000-8000-000000000005";
const assess = (c: string, verdict: string, actor = R, sha = sub.content_sha256, rationale = `${c} checked against evidence`) =>
  rpc("record_assessment", [sub.submission_id, sha, c, verdict, rationale, actor, randomUUID()]);
const blockers = () => rpc("acceptance_blockers", [sub.submission_id]);
const view = async (actor = U.stephen) => (await rpc("delivery_view", [sub.delivery_id, actor])).submissions[0];

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await rpc("add_member", [project, R, U.stephen, randomUUID()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
  pkg = (await rpc("create_package", [project, "Assessed", U.stephen, randomUUID()])).package_id;
  const r = await rpc("create_revision", [pkg, null, content, U.demo, randomUUID()]);
  await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
  sub = await rpc("submit_delivery", [pkg, null, "Result", r.revision_id, r.content_sha256, "commit abc", null, "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-15", result: "pass", summary: "ok" }, { criterion_id: "AC-16", result: "pass", summary: "ok" }]),
    null, U.demo, randomUUID()]);
});

describe("AC-16 assessments, findings and resolutions (versioned; block acceptance until satisfied)", () => {
  it("an unassessed criterion is an acceptance blocker; the submission's own blockers are separate", async () => {
    expect(await blockers()).toEqual(["[sdd:criterion_not_assessed] criterion AC-15 not yet assessed", "[sdd:criterion_not_assessed] criterion AC-16 not yet assessed"]);
    expect((await view()).blockers).toEqual([]);
  });

  it("assessing every criterion satisfied clears them; re-assessing makes version 2 and keeps the history", async () => {
    await assess("AC-15", "satisfied"); await assess("AC-16", "satisfied");
    expect(await blockers()).toEqual([]);
    const r = await assess("AC-15", "not_satisfied", R, sub.content_sha256, "rerun shows a failing case");
    expect(r.version).toBe(2);
    expect(await blockers()).toEqual(["[sdd:criterion_not_satisfied] criterion AC-15 assessed as not satisfied"]);
    const a = (await view()).assessments.find((x: any) => x.criterion_id === "AC-15");
    expect([a.version, a.verdict, a.versions, a.assessor]).toEqual([2, "not_satisfied", 2, "reviewer@example.test"]);
    await assess("AC-15", "satisfied");
    expect(await blockers()).toEqual([]);
  });

  it("a blocking finding blocks until resolved; a non-blocking one never does; reopen restores it; history is kept", async () => {
    const nb = await rpc("raise_finding", [sub.submission_id, sub.content_sha256, "non_blocking", null, "naming nit", U.demo, randomUUID()]);
    expect(nb.code).toBe("F-1"); expect(await blockers()).toEqual([]);
    const b = await rpc("raise_finding", [sub.submission_id, sub.content_sha256, "blocking", "AC-16", "assessment rationale missing for the race case", U.demo, randomUUID()]);
    expect(b.code).toBe("F-2");
    expect(await blockers()).toEqual(["[sdd:finding_open] blocking finding F-2 open: assessment rationale missing for the race case"]);
    await rpc("resolve_finding", [b.finding_id, "resolved", "race case added to the evidence", U.stephen, randomUUID()]);
    expect(await blockers()).toEqual([]);
    await rpc("resolve_finding", [b.finding_id, "reopened", "the added case does not cover retries", U.demo, randomUUID()]);
    expect(await blockers()).toHaveLength(1);
    await expect(rpc("resolve_finding", [b.finding_id, "reopened", "again", U.demo, randomUUID()])).rejects.toThrow(/already open/);
    await rpc("resolve_finding", [b.finding_id, "resolved", "retries now covered", U.stephen, randomUUID()]);
    await expect(rpc("resolve_finding", [b.finding_id, "resolved", "again", U.stephen, randomUUID()])).rejects.toThrow(/already resolved/);
    const f = (await view()).findings.find((x: any) => x.code === "F-2");
    expect(f.status).toBe("resolved"); expect(f.history.map((h: any) => h.status)).toEqual(["resolved", "reopened", "resolved"]);
  });

  it("exact subject and valid input are enforced; non-members are refused", async () => {
    await expect(assess("AC-15", "satisfied", R, "f".repeat(64))).rejects.toThrow(/ERR_STALE/);
    await expect(assess("AC-99", "satisfied")).rejects.toThrow(/not in the revision/);
    await expect(assess("AC-15", "maybe")).rejects.toThrow(/verdict must be/);
    await expect(assess("AC-15", "satisfied", R, sub.content_sha256, "  ")).rejects.toThrow(/rationale/);
    await expect(assess("AC-15", "satisfied", U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(rpc("raise_finding", [sub.submission_id, sub.content_sha256, "urgent", null, "x", U.demo, randomUUID()])).rejects.toThrow(/severity/);
    await expect(rpc("raise_finding", [sub.submission_id, sub.content_sha256, "blocking", null, "x", U.outsider, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
  });

  it("records are immutable, retries return the same answer, and nothing here accepts or changes the submission", async () => {
    const before = (await db.query<{ n: number }>(`select count(*)::int n from decisions`)).rows[0].n;
    const req = randomUUID();
    const x = await rpc("record_assessment", [sub.submission_id, sub.content_sha256, "AC-16", "satisfied", "retry check", R, req]);
    const y = await rpc("record_assessment", [sub.submission_id, sub.content_sha256, "AC-16", "satisfied", "retry check", R, req]);
    expect(y).toEqual(x);
    for (const sql of [`update assessments set verdict = 'satisfied'`, `delete from findings`, `update finding_resolutions set status = 'resolved'`]) {
      await expect(db.exec(sql)).rejects.toThrow(/immutable/);
    }
    expect((await db.query<{ n: number }>(`select count(*)::int n from decisions`)).rows[0].n).toBe(before);
    expect((await view()).content_sha256).toBe(sub.content_sha256);
  });

  it("anon and authenticated cannot execute the transitions", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select record_assessment($1,$2,'AC-15','satisfied','x',$3,$4)`, [sub.submission_id, sub.content_sha256, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select acceptance_blockers($1)`, [sub.submission_id])).rejects.toThrow(/permission denied/);
      });
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------
// T-EVID01-05 deciding evidence: AC-41 (spec v0.4 REQ-ACC-07, §2 E, §6 assess row; DEC-067, DEC-068, DEC-073), migration 0027.
describe("AC-41 assessments by the evidence reviewer only; designation by S with history; findings raised by any member", () => {
  const R2 = "00000000-0000-4000-8000-000000000006";
  const submitAs = (submitter: string, contributors: string[]) => rpc("submit_delivery", [pkg, null, `By ${submitter}`, sub_rev.revision_id, sub_rev.content_sha256, "commit x", null, null,
    JSON.stringify(contributors.map((h) => ({ human_id: h, role: "contributor" }))), JSON.stringify([{ criterion_id: "AC-15", result: "pass", summary: "ok" }]), null, submitter, randomUUID()]);
  const assessOn = (s: { submission_id: string; content_sha256: string }, actor: string) =>
    rpc("record_assessment", [s.submission_id, s.content_sha256, "AC-15", "satisfied", "checked", actor, randomUUID()]);
  const designate = (user: string, actor = U.stephen) => rpc("designate_evidence_reviewer", [project, user, actor, randomUUID()]);
  let sub_rev: { revision_id: string; content_sha256: string };
  beforeAll(async () => {
    sub_rev = (await db.query<any>(`select revision_id as revision_id, revision_sha256 as content_sha256 from submissions where id = $1`, [sub.submission_id])).rows[0];
    await db.exec(`insert into users (id, email, admitted_at) values ('${R2}', 'reviewer2@example.test', now())`);
    await rpc("add_member", [project, R2, U.stephen, randomUUID()]);
  });

  it("refused: a declared contributor, the submitter of that delivery, the approver, another member, a non-member; recorded: the evidence reviewer", async () => {
    const byDemo = await submitAs(U.demo, [U.demo]);
    await expect(assessOn(byDemo, U.demo)).rejects.toThrow(/ERR_FORBIDDEN: \[[^\]]+\] .*(?:Detail: |: )only the project's evidence reviewer/);      // contributor and submitter, not E
    await expect(assessOn(byDemo, U.stephen)).rejects.toThrow(/ERR_FORBIDDEN: \[[^\]]+\] .*(?:Detail: |: )only the project's evidence reviewer/);   // the approver
    await expect(assessOn(byDemo, R2)).rejects.toThrow(/ERR_FORBIDDEN: \[[^\]]+\] .*(?:Detail: |: )only the project's evidence reviewer/);          // another member
    await expect(assessOn(byDemo, U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);                                        // a non-member
    const ok = await assessOn(byDemo, R);
    expect(ok).toMatchObject({ status: "assessed", version: 1 });
    expect((await db.query<any>(`select assessor_id from assessments where id = $1`, [ok.assessment_id])).rows[0].assessor_id).toBe(R);   // attributed
    expect((await assessOn(byDemo, R)).version).toBe(2);                                                                // versioned
    // the evidence reviewer is refused on a delivery they contributed to or submitted
    const rContributed = await submitAs(U.demo, [U.demo, R]);
    await expect(assessOn(rContributed, R)).rejects.toThrow(/declared contributor or the submitter of this delivery does not assess it/);
    const rSubmitted = await submitAs(R, [U.demo]);
    await expect(assessOn(rSubmitted, R)).rejects.toThrow(/declared contributor or the submitter of this delivery does not assess it/);
    // what the delivery view tells each caller
    const view = async (actor: string) => (await rpc("delivery_view", [byDemo.delivery_id, actor]));
    expect((await view(R)).submissions[0].assessment_refusal).toBeNull();
    expect((await view(R)).is_evidence_reviewer).toBe(true);
    expect((await view(U.demo)).submissions[0].assessment_refusal).toMatch(/Only the project's evidence reviewer/);
    expect((await view(U.stephen)).evidence_reviewer).toMatchObject({ user_id: R, email: "reviewer@example.test", designated_by: "approver.synthetic@example.test" });
    expect((await rpc("delivery_view", [rContributed.delivery_id, R])).submissions[0].assessment_refusal).toMatch(/declared contributor or the submitter/);
  });

  it("an evidence reviewer appointed approver can no longer assess; designation by A or a member is refused, by S recorded, with history", async () => {
    const s = await submitAs(U.demo, [U.demo]);
    // A who is not S: Demo is appointed approver for a moment
    await rpc("appoint_approver", [project, U.demo, U.stephen, randomUUID()]);
    await expect(designate(R2, U.demo)).rejects.toThrow(/ERR_FORBIDDEN: \[core:not_owner\] only the organization owner/);                                       // A
    await expect(designate(R2, R)).rejects.toThrow(/ERR_FORBIDDEN: \[core:not_owner\] only the organization owner/);                                            // a member (even the current E)
    await expect(designate(U.demo)).rejects.toThrow(/the approver cannot be the evidence reviewer/);
    await rpc("appoint_approver", [project, U.stephen, U.stephen, randomUUID()]);
    await expect(designate(U.outsider)).rejects.toThrow(/current member/);
    await expect(designate(U.pending)).rejects.toThrow(/admitted user/);
    await expect(designate(U.stephen)).rejects.toThrow(/the approver cannot be the evidence reviewer/);
    expect((await designate(R)).status).toBe("unchanged");
    const before = new Date((await db.query<{ t: string }>(`select now()::text t`)).rows[0].t);
    const d = await designate(R2);
    expect(d).toMatchObject({ status: "designated", evidence_reviewer_id: R2, previous_evidence_reviewer_id: R });
    await expect(assessOn(s, R)).rejects.toThrow(/only the project's evidence reviewer/);                                 // R no longer designated
    expect((await assessOn(s, R2)).status).toBe("assessed");
    const h = await rpc("evidence_reviewer_history", [project, U.demo]);
    expect(h.current).toMatchObject({ user_id: R2 });
    expect(h.history.map((x: any) => [x.email, x.effective_to === null])).toEqual([["reviewer2@example.test", true], ["reviewer@example.test", false]]);
    expect(h.history[1].ended_by).toBe("approver.synthetic@example.test");
    expect(await rpc("evidence_reviewer_at", [project, new Date(before.getTime() - 1).toISOString()])).toBe(R);           // effective-time history
    await expect(rpc("evidence_reviewer_history", [project, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
    for (const sql of [`update evidence_reviewer_designations set user_id = '${U.demo}' where user_id = '${R}'`, `delete from evidence_reviewer_designations`])
      await expect(db.exec(sql)).rejects.toThrow(/never deleted|only ever ended/);
    // the designated reviewer cannot be appointed approver while designated (REC-AUDIT-004 F-047, migration 0045)
    await expect(rpc("appoint_approver", [project, R2, U.stephen, randomUUID()])).rejects.toThrow(/evidence reviewer cannot be the approver/);
    await designate(R);
  });

  it("with no designation nobody can assess, and Gate 2 stays blocked by the missing assessments", async () => {
    const other = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('No E', $1) returning id`, [U.stephen])).rows[0].id;
    await db.exec(`insert into memberships (project_id, user_id, created_by) values ('${other}', '${U.stephen}', '${U.stephen}'), ('${other}', '${U.demo}', '${U.stephen}'), ('${other}', '${R}', '${U.stephen}');
      insert into approver_assignments (project_id, user_id, created_by) values ('${other}', '${U.stephen}', '${U.stephen}')`);
    const p2 = (await rpc("create_package", [other, "P", U.stephen, randomUUID()])).package_id;
    const r = await rpc("create_revision", [p2, null, content, U.demo, randomUUID()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
    await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
    const s = await rpc("submit_delivery", [p2, null, "x", r.revision_id, r.content_sha256, "commit", null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
      JSON.stringify([{ criterion_id: "AC-15", result: "pass", summary: "ok" }, { criterion_id: "AC-16", result: "pass", summary: "ok" }]), null, U.demo, randomUUID()]);
    for (const actor of [R, U.stephen, U.demo]) await expect(assessOn(s, actor)).rejects.toThrow(/no evidence reviewer is designated/);
    expect((await rpc("delivery_view", [s.delivery_id, R])).submissions[0].assessment_refusal).toMatch(/No evidence reviewer is designated/);
    expect((await rpc("delivery_view", [s.delivery_id, R])).evidence_reviewer).toBeNull();
    await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null,
      JSON.stringify({ applies: false, changed_units: ["x"], coverage_version: await rpc("coverage_inventory_version", [other]) })])).rejects.toThrow(/criterion AC-15 not yet assessed/);
  });

  it("any current member raises a finding; only the approver or the raiser resolves or reopens it", async () => {
    for (const raiser of [U.demo, R, U.stephen]) {
      const f = await rpc("raise_finding", [sub.submission_id, sub.content_sha256, "blocking", null, `raised by ${raiser}`, raiser, randomUUID()]);
      const others = [U.demo, R, R2].filter((x) => x !== raiser);
      for (const o of others) await expect(rpc("resolve_finding", [f.finding_id, "resolved", "by another member", o, randomUUID()])).rejects.toThrow(/only the approver or the member who raised/);
      await expect(rpc("resolve_finding", [f.finding_id, "resolved", "x", U.outsider, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
      expect((await rpc("resolve_finding", [f.finding_id, "resolved", "fixed", raiser, randomUUID()])).status).toBe("resolved");     // the raiser
      expect((await rpc("resolve_finding", [f.finding_id, "reopened", "not fixed", U.stephen, randomUUID()])).status).toBe("reopened"); // the approver
      for (const o of others.filter((x) => x !== U.stephen)) await expect(rpc("resolve_finding", [f.finding_id, "resolved", "x", o, randomUUID()])).rejects.toThrow(/only the approver or the member who raised/);
      await rpc("resolve_finding", [f.finding_id, "resolved", "fixed again", U.stephen, randomUUID()]);
      const v = (await rpc("delivery_view", [sub.delivery_id, raiser])).submissions[0].findings.find((x: any) => x.id === f.finding_id);
      expect(v.can_resolve).toBe(true);
    }
    expect((await rpc("delivery_view", [sub.delivery_id, R2])).submissions[0].findings.every((x: any) => x.can_resolve === false)).toBe(true);
  });

  it("anon and authenticated cannot designate or read the designation functions", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select designate_evidence_reviewer($1,$2,$3,$4)`, [project, R, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select evidence_reviewer_history($1,$2)`, [project, U.stephen])).rejects.toThrow(/permission denied/);
        await expect(db.query(`insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values ($1,$2,$2,$3)`, [project, U.demo, randomUUID()])).rejects.toThrow(/permission denied/);
      });
    }
  });
});
