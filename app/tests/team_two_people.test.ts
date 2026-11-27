// T-TEAM01-03 deciding evidence, plan §6 row TEAM-02, Gate 1 part (spec REQ-TEAM-03, REQ-TEAM-06, AC-TEAM-02; ADR-013 points 2
// and 6; DEC-314 Q6; migration 0124): with the approver and one other counted person, when the approver contributed Gate 1 is refused
// until the member reviews the exact subject; with that person removed before reviewing the refusal is other_person_not_member
// naming the approver, and naming S first when their admission was also ended; removed after reviewing, their review still counts.
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, U, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
let A: string;
beforeAll(async () => { db = await open(); await seed(db); A = await t.person(); });
const removeByOwner = (project: string, user: string) => t.rpc("remove_member_by_owner", [project, user, U.stephen, rid()]);

describe("Gate 1, two people (AC-TEAM-02)", () => {
  it("the approver contributed: refused with today's wording until the member reviews the exact subject; the label names the reviewer", async () => {
    const B = await t.person();
    const { pkg } = await t.project(A, [B]);
    expect((await t.one<{ c: string }>(`select team_case($1)->>'case' as c`, [pkg])).c).toBe("two");
    const rev = await t.revision(pkg, A);
    await expect(t.approve(rev, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: review required — the approver contributed to this subject \(C-11\)$/);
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
      /^ERR_UNPROCESSABLE: \[team:other_person_not_member\] The other counted person must review this subject, and they are not a current member: the approver adds them as a member again, or a rule-override holder records an override of the review by another member\.$/);
    expect(await t.q(`select 1 from decisions where revision_id = $1`, [rev.id])).toEqual([]);
    const o = await t.override(project, rev, A);
    expect(await t.approve(rev, A, o)).toMatchObject({ status: "approved", override_rule: "C-11" });
  });
  it("the other person's admission also ended: the refusal names S first", async () => {
    const B = await t.person();
    const { project, pkg } = await t.project(A, [B]);
    const rev = await t.revision(pkg, A);
    await removeByOwner(project, B);
    await t.rpc("end_admission", [B, "left the organization", U.stephen, rid()]);
    await expect(t.approve(rev, A)).rejects.toThrow(
      /^ERR_UNPROCESSABLE: \[team:other_person_not_member\] The other counted person must review this subject, and they are not a current member: the organization owner \(S\) admits them again, then the approver adds them as a member, or a rule-override holder records an override of the review by another member\.$/);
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
