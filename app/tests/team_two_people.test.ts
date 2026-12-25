// T-TEAM01-03 deciding evidence, plan §6 row TEAM-02, Gate 1 part (spec REQ-TEAM-03, REQ-TEAM-06, AC-TEAM-02; ADR-013 points 2
// and 6; DEC-314 Q6; migration 0125): with the approver and one other counted person, when the approver contributed Gate 1 is refused
// until the member reviews the exact subject; with that person removed before reviewing the refusal is other_person_not_member
// naming the approver, and naming S first when their admission was also ended; removed after reviewing, their review still counts.
// T-TEAM01-04 deciding evidence, plan §6 row TEAM-02, Gate 2 part (REQ-TEAM-03, REQ-TEAM-04, AC-TEAM-02; ADR-013 points 3 and 4;
// DEC-314 Q6; migration 0126): the evidence reviewer who contributed, submitted and created the run records the assessments and the
// proof and the approver accepts with no override, the label naming who assessed; the approver's assessment and proof are refused
// assessor_not_allowed and proof_not_allowed through the route and the function, nothing stored; a proof of a run no undecided version
// names, and of one named by packages in different cases, takes the project's current members' case; with no designation Gate 2 stays
// blocked no_evidence_reviewer naming S; the other person removed before reviewing gives other_person_not_member; removed after
// reviewing and assessing, their review and assessments still count.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { open, seed, U, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";
import { as, ctx, req, res, serverMock, state } from "./api/_harness";
import { TEAM_CODES } from "@/domain/team";
vi.mock("@/db/server", () => serverMock());
import { POST as assessPost } from "@/app/api/v1/submissions/[submissionId]/assessments/route";
import { POST as proofPost } from "@/app/api/v1/run-manifests/[runId]/proofs/route";

let db: Db;
const t = teamFixtures(() => db);
let A: string;
beforeAll(async () => { db = await open(); await seed(db); state.db = db; A = await t.person(); });
const removeByOwner = (project: string, user: string) => t.rpc("remove_member_by_owner", [project, user, U.stephen, rid()]);

describe("Gate 1, two people (AC-TEAM-02)", () => {
  it("the approver contributed: refused with today's wording until the member reviews the exact subject; the label names the reviewer", async () => {
    const B = await t.person();
    const { pkg } = await t.project(A, [B]);
    expect((await t.one<{ c: string }>(`select team_case($1)->>'case' as c`, [pkg])).c).toBe("two");
    const rev = await t.revision(pkg, A);
    await expect(t.approve(rev, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )review required — the approver contributed to this subject \(C-11\)$/);
    const next = await t.revision(pkg, A);
    await t.review(next, B);   // a review of another subject does not count
    await expect(t.approve(rev, A)).rejects.toThrow(/review required/);
    await t.review(rev, B);
    const a = await t.approve(rev, A);
    expect(await t.label(a.decision_id)).toEqual({ case: "two", counted: t.sorted([A, B]), full_separation_required: false, independent_review_id: null, assessed_by: [], reviewed_by: [B] });
  });
  it("the approver did not contribute: approved with no review, reviewed_by empty (no label is shown: it ran as in full separation)", async () => {
    const B = await t.person();
    const { pkg } = await t.project(A, [B]);
    const a = await t.approve(await t.revision(pkg, B), A);
    expect(await t.label(a.decision_id)).toEqual({ case: "two", counted: t.sorted([A, B]), full_separation_required: false, independent_review_id: null, assessed_by: [], reviewed_by: [] });
  });
  it("the other person removed before reviewing: other_person_not_member naming the approver; a C-11 override stands in", async () => {
    const B = await t.person();
    const { project, pkg } = await t.project(A, [B]);
    const rev = await t.revision(pkg, A);
    await removeByOwner(project, B);
    expect((await t.one<{ c: string }>(`select team_case($1)->>'case' as c`, [pkg])).c).toBe("two");   // still counted
    await expect(t.approve(rev, A)).rejects.toThrow(
      /^ERR_UNPROCESSABLE: \[team:other_person_not_member\] The other counted person must review this subject, and they are not a current member\. The approver adds them as a member again, or a rule-override holder records an override of the review by another member\.$/);
    expect(await t.q(`select 1 from decisions where revision_id = $1`, [rev.id])).toEqual([]);
    const o = await t.override(project, rev, A);
    expect(await t.approve(rev, A, o)).toMatchObject({ status: "approved", override_rule: "C-11" });
  });
  it("the other person's admission also ended: the refusal names the organization owner first", async () => {
    const B = await t.person();
    const { project, pkg } = await t.project(A, [B]);
    const rev = await t.revision(pkg, A);
    await removeByOwner(project, B);
    await t.rpc("end_admission", [B, "left the organization", U.stephen, rid()]);
    await expect(t.approve(rev, A)).rejects.toThrow(
      /^ERR_UNPROCESSABLE: \[team:other_person_not_member\] The other counted person must review this subject, and they are not a current member\. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member\.$/);
  });
  it("the other person removed after reviewing: their review still counts", async () => {
    const B = await t.person();
    const { project, pkg } = await t.project(A, [B]);
    const rev = await t.revision(pkg, A);
    await t.review(rev, B);
    await removeByOwner(project, B);
    const a = await t.approve(rev, A);
    expect(a).toMatchObject({ status: "approved", override_id: null });
    expect((await t.label(a.decision_id))?.reviewed_by).toEqual([B]);
  });
});

/** A two-person package (approver A, member B designated evidence reviewer unless `designate` is false) with a revision approved at
 *  Gate 1 (contributed by B unless `approverContributed`) and a version submitted by `submitter`, declaring `declared`, naming a run
 *  B created. */
async function delivered(o: { designate?: boolean; approverContributed?: boolean; submitter?: "A" | "B" } = {}) {
  const B = await t.person();
  const { project, pkg } = await t.project(A, [B]);
  if (o.designate !== false) await t.designate(project, B);
  const rev = await t.revision(pkg, B);
  await t.approve(rev, A);
  const k = await t.generated(project, rev, A);
  const run = await t.run(k, rev, B);
  const by = o.submitter === "A" ? A : B;
  const sub = await t.submit(pkg, rev, by, { declared: o.approverContributed ? [A, B] : [by], runs: [run] });
  return { B, project, pkg, rev, k, run, sub };
}
const ASSESSOR = `[team:assessor_not_allowed] ${TEAM_CODES.assessor_not_allowed.sentence}`;
const PROOF = `[team:proof_not_allowed] ${TEAM_CODES.proof_not_allowed.sentence}`;
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

describe("Assessments, proofs and Gate 2, two people (AC-TEAM-02)", () => {
  it("the evidence reviewer who contributed, submitted and created the run records the assessment and the proof; the approver accepts with no override", async () => {
    const { B, sub, k, run } = await delivered();
    expect(await t.one(`select assessment_refusal($1, $2) as r`, [sub.id, B])).toEqual({ r: null });
    await t.assess(sub, B);
    const p = await t.prove(run, B);
    expect(await t.counted(run, sub)).toBe(p.proof_id);
    const a = await t.accept(sub, A, { contract: k.contract_id, run });
    expect(a).toMatchObject({ status: "accepted", override_id: null, generated_scope: { condition: "proof", proof_id: p.proof_id } });
    expect(await t.label(a.decision_id)).toEqual({ case: "two", counted: t.sorted([A, B]), full_separation_required: false, independent_review_id: null, assessed_by: [B], reviewed_by: [] });
  });
  it("the approver's assessment and proof are refused assessor_not_allowed and proof_not_allowed by the function, nothing stored", async () => {
    const { sub, run } = await delivered();
    expect(await t.one(`select assessment_refusal($1, $2) as r`, [sub.id, A])).toEqual({ r: TEAM_CODES.assessor_not_allowed.sentence });
    await expect(t.assess(sub, A)).rejects.toThrow(new RegExp(`^ERR_UNPROCESSABLE: ${esc(ASSESSOR)}$`));
    await expect(t.prove(run, A)).rejects.toThrow(new RegExp(`^ERR_UNPROCESSABLE: ${esc(PROOF)}$`));
    expect(await t.count(`assessments where submission_id = $1`, [sub.id])).toBe(0);
    expect(await t.count(`proofs where run_manifest_id = $1`, [run])).toBe(0);
  });
  it("and through the routes: 422 with the code as reason, nothing stored", async () => {
    const { sub, run } = await delivered();
    as(A);
    const r1 = await res(assessPost(req("POST", { submissionSha256: sub.sha, criterionId: "AC-1", verdict: "satisfied", rationale: "ok", requestId: rid() }), ctx({ submissionId: sub.id })));
    expect([r1.status, r1.body.reason]).toEqual([422, "team:assessor_not_allowed"]);
    const r2 = await res(proofPost(req("POST", { verdict: "pass", requestId: rid() }), ctx({ runId: run })));
    expect([r2.status, r2.body.reason]).toEqual([422, "team:proof_not_allowed"]);
    expect(await t.count(`assessments where submission_id = $1`, [sub.id]) + await t.count(`proofs where run_manifest_id = $1`, [run])).toBe(0);
  });
  it("a proof of a run no undecided version names takes the case of the project's current members", async () => {
    const { B, project, rev, k } = await delivered();
    const free = await t.run(k, rev, B);
    expect(await t.one(`select project_team_case($1)->>'case' as c`, [project])).toEqual({ c: "two" });
    await expect(t.prove(free, A)).rejects.toThrow(/\[team:proof_not_allowed\]/);
    expect((await t.prove(free, B)).status).toBe("pass");               // the creator, under the two-person case
  });
  it("a run named by versions of packages in different cases takes the project's current members' case", async () => {
    const { B, project, run, sub } = await delivered();
    // a second package whose case is full: a declared contributor who is no member counts for it (REQ-TEAM-01)
    const C = await t.person();
    const pkg2 = (await t.rpc("create_package", [project, "Full package", A, rid()])).package_id as string;
    const rev2 = await t.revision(pkg2, B, { ready: false });
    await t.rpc("declare_contribution", [rev2.id, C, "authored", null, B, rid()]);
    await t.rpc("mark_ready", [rev2.id, rev2.sha, B, rid()]);
    await t.approve(rev2, A);
    expect(await t.one(`select team_case($1)->>'case' as c`, [pkg2])).toEqual({ c: "full" });
    const sub2 = await t.submit(pkg2, rev2, B, { runs: [run] });
    // the project's current members make two: the approver is refused (the full rule would let them prove), the creator is not
    await expect(t.prove(run, A)).rejects.toThrow(/\[team:proof_not_allowed\]/);
    const p = await t.prove(run, B);
    expect(await t.counted(run, sub)).toBe(p.proof_id);                 // the two-person package counts it
    expect(await t.counted(run, sub2)).toBeNull();                       // the full-separation package never counts the creator's proof
  });
  it("with no evidence reviewer designated: assessment and proof refused no_evidence_reviewer; Gate 2 stays blocked naming the organization owner", async () => {
    const { B, sub, run } = await delivered({ designate: false });
    await expect(t.assess(sub, B)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:no_evidence_reviewer\] No evidence reviewer is designated for this project\.$/);
    await expect(t.prove(run, B)).rejects.toThrow(/\[team:no_evidence_reviewer\]/);
    await expect(t.accept(sub, A)).rejects.toThrow(/not acceptable: \[sdd:criterion_not_assessed\] criterion AC-1 not yet assessed; \[team:no_evidence_reviewer\] No evidence reviewer is designated for this project\. The organization owner designates a current member other than the approver as the evidence reviewer\.$/);
    expect(await t.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
  });
  it("the approver contributed and the other person was removed before reviewing: other_person_not_member naming the approver", async () => {
    const { B, project, sub } = await delivered({ approverContributed: true, submitter: "A" });
    await t.assess(sub, B);
    await t.rpc("remove_member_by_owner", [project, B, U.stephen, rid()]);
    await expect(t.accept(sub, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:other_person_not_member\] The other counted person must review this subject, and they are not a current member\. The approver adds them as a member again/);
    expect(await t.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
  });
  it("removed after reviewing and assessing: their review and assessment still count; the label names them", async () => {
    const { B, project, sub } = await delivered({ approverContributed: true, submitter: "A" });
    await expect(t.accept(sub, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )review required — the approver contributed to this delivery \(C-11, U-06 A\)$/);
    await t.deliveryReview(sub, B);
    await t.assess(sub, B);
    await t.rpc("remove_member_by_owner", [project, B, U.stephen, rid()]);
    const a = await t.accept(sub, A);
    expect(a).toMatchObject({ status: "accepted", override_id: null });
    expect(await t.label(a.decision_id)).toMatchObject({ case: "two", assessed_by: [B], reviewed_by: [B] });
  });
});
