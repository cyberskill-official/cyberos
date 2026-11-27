// T-TEAM01-03 deciding evidence, plan §6 row TEAM-01, Gate 1 part (spec REQ-TEAM-03, REQ-TEAM-06, AC-TEAM-01; ADR-013 points 2 and
// 6; migration 0124): with the approver the only counted person, Gate 1 is refused independent_review_missing with no independent
// review; it passes once a valid one is recorded, with no other member's review, and of two valid ones the label names the newer; a
// C-11 override on the exact subject stands in, the label naming no review and the verdict its override; the readiness,
// attribution and stale refusals of rows 09 and 10 still refuse on the one-person fixture.
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, U, type Db } from "./db";
import { teamFixtures } from "./team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
let A: string;
beforeAll(async () => { db = await open(); await seed(db); A = await t.person("Ann Lee"); });

describe("Gate 1, one person (AC-TEAM-01)", () => {
  it("the fixture is the one-person case", async () => {
    const { pkg } = await t.project(A);
    expect(await t.one(`select team_case($1) as c`, [pkg])).toEqual({ c: { case: "one", counted: [A], full_separation_required: false } });
  });
  it("with no independent review: refused independent_review_missing, nothing decided", async () => {
    const { pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    await expect(t.approve(rev, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:independent_review_missing\] No independent review of this exact subject is recorded\.$/);
    expect(await t.q(`select 1 from decisions where revision_id = $1`, [rev.id])).toEqual([]);
  });
  it("an independent review of another revision does not count", async () => {
    const { project, pkg } = await t.project(A);
    const [r1, r2] = [await t.revision(pkg, A), await t.revision(pkg, A)];
    await t.independentReview(project, r1, A);
    await expect(t.approve(r2, A)).rejects.toThrow(/\[team:independent_review_missing\]/);
  });
  it("passes with a valid independent review and no other member's review; the label names the review", async () => {
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    const ir = await t.independentReview(project, rev, A);
    expect(await t.q(`select 1 from reviews where revision_id = $1`, [rev.id])).toEqual([]);
    const a = await t.approve(rev, A);
    expect(a).toMatchObject({ status: "approved", override_id: null });
    expect(await t.label(a.decision_id)).toEqual({ case: "one", counted: [A], full_separation_required: false, independent_review_id: ir, assessed_by: [], reviewed_by: [] });
  });
  it("of two valid independent reviews the label names the newer", async () => {
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A, "Reviewer Bot 2.1");
    const newer = await t.independentReview(project, rev, A, "Reviewer Bot 2.2");
    const a = await t.approve(rev, A);
    expect((await t.label(a.decision_id))?.independent_review_id).toBe(newer);
  });
  it("a C-11 override on the exact subject stands in: the label names no review, the verdict carries the override", async () => {
    const { project, pkg } = await t.project(A);
    const [other, rev] = [await t.revision(pkg, A), await t.revision(pkg, A)];
    const elsewhere = await t.override(project, other, A);
    await expect(t.approve(rev, A, elsewhere)).rejects.toThrow(/^ERR_/);   // an override of another subject never stands in
    const o = await t.override(project, rev, A);
    const a = await t.approve(rev, A, o);
    expect(a).toMatchObject({ status: "approved", override_id: o, override_rule: "C-11" });
    expect(await t.one(`select override_id from decisions where id = $1`, [a.decision_id])).toEqual({ override_id: o });
    expect(await t.label(a.decision_id)).toEqual({ case: "one", counted: [A], full_separation_required: false, independent_review_id: null, assessed_by: [], reviewed_by: [] });
  });
  it("rows 09 and 10 still refuse on the one-person fixture, with a valid independent review recorded: readiness, attribution, digest, out of date", async () => {
    const { project, pkg } = await t.project(A);
    const draft = await t.revision(pkg, A, { ready: false });
    await t.independentReview(project, draft, A);
    await expect(t.approve(draft, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: revision is not ready \(status draft\)$/);
    const bare = await t.revision(pkg, A, { ready: false, declare: false });
    const c10 = await t.override(project, bare, A, "C-10");
    await expect(t.approve(bare, A, c10)).rejects.toThrow(/^ERR_UNPROCESSABLE: no contribution declared \(U-06, C-09\); attribution is never overridden$/);
    const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A);
    await expect(t.approve({ id: rev.id, sha: "f".repeat(64) }, A)).rejects.toThrow(/^ERR_STALE: subject digest does not match$/);
    await expect(t.approve(rev, U.outsider)).rejects.toThrow(/^ERR_NOT_FOUND$/);
    const older = await t.revision(pkg, A);
    await t.independentReview(project, older, A);
    await t.approve(rev, A);
    await expect(t.approve(older, A)).rejects.toThrow(/^ERR_STALE: a newer approved revision exists; this revision does not build on it$/);
    await expect(t.approve(rev, A)).resolves.toMatchObject({ status: "already_decided" });
  });
});
