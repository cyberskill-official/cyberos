// T-GUI03-01/02/03 deciding evidence: AC-09 (only the designated approver approves an exact package; actor, time,
// immutable subject recorded), AC-10 (own-contribution review; missing attribution blocks; agent identity is not
// attribution), AC-11 (one-word edit = new unapproved revision, old approval kept), AC-13 (pause/resume separate
// from progress), AC-14 (replacement approval supersedes), AC-18 (races and retries manufacture nothing).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let pkg: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (over: Record<string, unknown> = {}) => JSON.stringify({
  spec_set: { title: "SDD first GUI", text: "..." }, policy_version: "CONST-SDD-001 v0.1",
  criteria: [{ id: "AC-08", text: "race", check: "race test" }], plan: { text: "plan" }, tasks: [{ id: "T-GUI01-03" }], adr_refs: ["ADR-001"], ...over });
const newRev = (pred: string | null, over: Record<string, unknown> = {}, actor = U.demo) => rpc("create_revision", [pkg, pred, content(over), actor, randomUUID()]);
const declare = (rev: string, human: string, actor = U.demo, label: string | null = null) => rpc("declare_contribution", [rev, human, "authored", label, actor, randomUUID()]);
const ready = (rev: string, sha: string, actor = U.demo) => rpc("mark_ready", [rev, sha, actor, randomUUID()]);
const review = (rev: string, sha: string, actor = U.demo, blocking = 0) => rpc("record_review", [rev, sha, "read spec, plan, tasks at " + sha.slice(0, 8), JSON.stringify([]), blocking, actor, randomUUID()]);
const approve = (rev: string, sha: string, actor = U.stephen, req = randomUUID()) => rpc("gate1_approve", [rev, sha, actor, req]);

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); pkg = (await rpc("create_package", [project, "First package", U.stephen, randomUUID()])).package_id; });

describe("T-GUI03-01 immutable revisions, readiness, contributions", () => {
  it("readiness is blocked until attribution is declared and every criterion has a check; blockers are named", async () => {
    const r = await newRev(null, { criteria: [{ id: "AC-01", text: "loop" }] });
    const b = await ready(r.revision_id, r.content_sha256);
    expect(b.status).toBe("blocked");
    expect(b.blockers).toEqual(expect.arrayContaining(["criterion AC-01 has no deciding check", "no contribution declared (U-06)"]));
  });
  it("a contributor must be an admitted human; an agent label is recorded separately and is not attribution", async () => {
    const r = await newRev(null);
    await expect(declare(r.revision_id, U.pending)).rejects.toThrow(/agent identity is not attribution/);
    const d = await declare(r.revision_id, U.demo, U.demo, "Claude Fable 5.1");
    expect(d.status).toBe("declared");
    const row = await db.query<{ human_id: string; agent_label: string }>(`select human_id, agent_label from contributions where id = $1`, [d.contribution_id]);
    expect(row.rows[0]).toEqual({ human_id: U.demo, agent_label: "Claude Fable 5.1" });
  });
  it("mark ready needs the exact subject digest (stale otherwise) and is idempotent", async () => {
    const r = await newRev(null); await declare(r.revision_id, U.demo);
    await expect(ready(r.revision_id, "0".repeat(64))).rejects.toThrow(/ERR_STALE/);
    expect((await ready(r.revision_id, r.content_sha256)).status).toBe("ready");
    expect((await ready(r.revision_id, r.content_sha256)).status).toBe("unchanged");
  });
});

describe("T-GUI03-02 review and Gate 1", () => {
  it("AC-09: only the current designated approver approves; actor, time and immutable subject are recorded", async () => {
    const r = await newRev(null); await declare(r.revision_id, U.demo); await ready(r.revision_id, r.content_sha256);
    await expect(approve(r.revision_id, r.content_sha256, U.demo)).rejects.toThrow(/not the current designated approver/);
    await expect(approve(r.revision_id, "0".repeat(64))).rejects.toThrow(/ERR_STALE/);
    const a = await approve(r.revision_id, r.content_sha256);
    expect(a.status).toBe("approved");
    const d = await db.query<{ actor_id: string; subject_sha256: string; verdict: string }>(`select actor_id, subject_sha256, verdict from decisions where id = $1`, [a.decision_id]);
    expect(d.rows[0]).toEqual({ actor_id: U.stephen, subject_sha256: r.content_sha256, verdict: "approve" });
    const p = await db.query<{ current_approved_revision: string }>(`select current_approved_revision from packages where id = $1`, [pkg]);
    expect(p.rows[0].current_approved_revision).toBe(r.revision_id);
  });
  it("a draft (not ready) revision cannot be approved", async () => {
    const r = await newRev(null); await expect(approve(r.revision_id, r.content_sha256)).rejects.toThrow(/not ready/);
  });
  it("AC-10: when the approver contributed, a review of that exact subject by another member is required; approver cannot self-review; blocking findings block", async () => {
    const cur = (await db.query<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [pkg])).rows[0].c;
    const r = await newRev(cur, { plan: { text: "plan v2 by Stephen" } }, U.stephen);
    await declare(r.revision_id, U.stephen, U.stephen); await ready(r.revision_id, r.content_sha256, U.stephen);
    await expect(approve(r.revision_id, r.content_sha256)).rejects.toThrow(/review required/);
    await expect(review(r.revision_id, r.content_sha256, U.stephen)).rejects.toThrow(/cannot review their own subject/);
    await expect(review(r.revision_id, "0".repeat(64))).rejects.toThrow(/ERR_STALE/);
    await review(r.revision_id, r.content_sha256, U.demo, 1);
    await expect(approve(r.revision_id, r.content_sha256)).rejects.toThrow(/blocking findings/);
    // a new revision (the fix) resets: old reviews do not carry over because the subject digest differs
    const r2 = await newRev(cur, { plan: { text: "plan v2 by Stephen, fixed" } }, U.stephen);
    await declare(r2.revision_id, U.stephen, U.stephen); await ready(r2.revision_id, r2.content_sha256, U.stephen);
    await review(r2.revision_id, r2.content_sha256, U.demo, 0);
    expect((await approve(r2.revision_id, r2.content_sha256)).status).toBe("approved");
  });
  it("AC-11 + AC-14: a one-word edit creates an unapproved revision; the old approval stays; approving the replacement supersedes it; an old-only ready revision can no longer be approved", async () => {
    const cur = (await db.query<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [pkg])).rows[0].c;
    const edit = await newRev(cur, { plan: { text: "plan v2 by Stephen, fixed!" } });
    expect((await db.query<{ status: string }>(`select status from package_revisions where id = $1`, [cur])).rows[0].status).toBe("approved");
    const stale = await newRev(cur, { plan: { text: "another branch off the same base" } });
    await declare(edit.revision_id, U.demo); await ready(edit.revision_id, edit.content_sha256);
    await declare(stale.revision_id, U.demo); await ready(stale.revision_id, stale.content_sha256);
    const a = await approve(edit.revision_id, edit.content_sha256);
    expect(a.superseded_revision_id).toBe(cur);
    expect((await db.query<{ status: string }>(`select status from package_revisions where id = $1`, [cur])).rows[0].status).toBe("superseded");
    expect((await db.query<{ n: number }>(`select count(*)::int as n from decisions where revision_id = $1`, [cur])).rows[0].n).toBe(1);  // history intact
    await expect(approve(stale.revision_id, stale.content_sha256)).rejects.toThrow(/newer approved revision exists/);
  });
  it("AC-18: concurrent approvals of one revision yield one decision; a retry returns it; reassignment before commit → 403", async () => {
    const cur = (await db.query<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [pkg])).rows[0].c;
    const r = await newRev(cur, { plan: { text: "v3" } }); await declare(r.revision_id, U.demo); await ready(r.revision_id, r.content_sha256);
    const req = randomUUID();
    const results = await Promise.all([approve(r.revision_id, r.content_sha256, U.stephen, req), approve(r.revision_id, r.content_sha256)]);
    expect(results.map((x) => x.status).sort()).toEqual(["already_decided", "approved"]);
    expect((await approve(r.revision_id, r.content_sha256, U.stephen, req))).toEqual(results.find((x) => x.status === "approved" && x.decision_id) ?? results[0]);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from decisions where revision_id = $1`, [r.revision_id])).rows[0].n).toBe(1);
    const r4 = await newRev(r.revision_id, { plan: { text: "v4" } }); await declare(r4.revision_id, U.stephen); await ready(r4.revision_id, r4.content_sha256);   // Stephen contributed; Demo will approve
    await rpc("appoint_approver", [project, U.demo, U.stephen, randomUUID()]);
    await expect(approve(r4.revision_id, r4.content_sha256, U.stephen)).rejects.toThrow(/not the current designated approver/);
    expect((await approve(r4.revision_id, r4.content_sha256, U.demo)).status).toBe("approved");
    await rpc("appoint_approver", [project, U.stephen, U.stephen, randomUUID()]);
  });
});

describe("T-GUI03-03 authorization and progress", () => {
  it("AC-13: only A pauses/resumes; members report progress; the two histories are independent and progress changes nothing", async () => {
    await expect(rpc("set_authorization", [pkg, "paused", "x", U.demo, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
    await rpc("set_authorization", [pkg, "paused", "drafting replacement", U.stephen, randomUUID()]);
    expect(await rpc("current_authorization", [pkg])).toBe("paused");
    const before = (await db.query<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [pkg])).rows[0].c;
    await rpc("report_progress", [pkg, before, "T-GUI01-03", "reported complete", "13 checks pass", U.demo, randomUUID()]);
    await expect(rpc("report_progress", [pkg, before, "T-GUI01-03", "in progress", "x", U.outsider, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    expect((await db.query<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [pkg])).rows[0].c).toBe(before);
    expect(await rpc("current_authorization", [pkg])).toBe("paused");
    await rpc("set_authorization", [pkg, "active", "resumed", U.stephen, randomUUID()]);
    expect(await rpc("current_authorization", [pkg])).toBe("active");
    expect((await db.query<{ n: number }>(`select count(*)::int as n from authorizations where package_id = $1`, [pkg])).rows[0].n).toBe(3);
  });
  // REC-AUDIT-005 db-gates-1#2 (0109): progress names a revision of its own package. A revision of another package (here, of another
  // project) was linked and showed in that revision's trace and task bundles; an unknown id was an untagged foreign-key error (500).
  it("progress citing a revision of another package or an unknown revision is NOT_FOUND and records nothing; a non-member still gets NOT_FOUND first", async () => {
    const other = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Other project', $1) returning id`, [U.stephen])).rows[0].id;
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [other, U.stephen]);
    await db.query(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $2)`, [other, U.stephen]);
    const otherPkg = (await rpc("create_package", [other, "Other package", U.stephen, randomUUID()])).package_id;
    const foreign = (await rpc("create_revision", [otherPkg, null, content(), U.stephen, randomUUID()])).revision_id;
    const before = (await db.query<{ n: number }>(`select count(*)::int as n from progress_reports`)).rows[0].n;
    await expect(rpc("report_progress", [pkg, foreign, "T-GUI01-03", "in progress", "x", U.demo, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(rpc("report_progress", [pkg, randomUUID(), "T-GUI01-03", "in progress", "x", U.demo, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(rpc("report_progress", [pkg, foreign, "T-GUI01-03", "in progress", "x", U.outsider, randomUUID()])).rejects.toThrow(/^ERR_NOT_FOUND: \[C-06-membership\] This needs an admitted member of the project\.$/);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from progress_reports`)).rows[0].n).toBe(before);
    expect((await rpc("report_progress", [pkg, null, "T-GUI01-03", "in progress", "no revision named", U.demo, randomUUID()])).status).toBe("reported");
  });
});

// REC-AUDIT-004 F-023: the two AC-10 cases plan section 6 row 10 names beside approver contribution and unresolved attribution.
describe("AC-10 at Gate 1: mere upload and AI-assisted contribution (plan §6 row 10)", () => {
  const current = async () => (await db.query<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [pkg])).rows[0].c;
  it("AC-10 mere upload does not trigger: the approver creates and readies the revision, another member is the sole declared contributor, and approval needs no review", async () => {
    const r = await newRev(await current(), { plan: { text: "uploaded by the approver, written by Demo" } }, U.stephen);
    await declare(r.revision_id, U.demo, U.stephen);
    await ready(r.revision_id, r.content_sha256, U.stephen);
    const row = await db.query<{ created_by: string }>(`select created_by from package_revisions where id = $1`, [r.revision_id]);
    expect(row.rows[0].created_by).toBe(U.stephen);                                        // the approver did upload it
    expect((await db.query<{ n: number }>(`select count(*)::int n from reviews where revision_id = $1`, [r.revision_id])).rows[0].n).toBe(0);
    expect((await approve(r.revision_id, r.content_sha256)).status).toBe("approved");
  });
  it("AC-10 AI-assisted contribution: the approver applied an AI proposal (kind 'applied', agent label) and approval requires another member's review", async () => {
    const r = await newRev(await current(), { plan: { text: "AI proposal applied by the approver" } });
    await declare(r.revision_id, U.demo);
    await rpc("declare_contribution", [r.revision_id, U.stephen, "applied", "Claude Fable 5.1", U.stephen, randomUUID()]);
    await ready(r.revision_id, r.content_sha256);
    await expect(approve(r.revision_id, r.content_sha256)).rejects.toThrow(/review required/);
    await review(r.revision_id, r.content_sha256, U.demo, 0);
    expect((await approve(r.revision_id, r.content_sha256)).status).toBe("approved");
  });
});
