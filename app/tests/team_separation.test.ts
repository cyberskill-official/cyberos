// T-TEAM01-03 deciding evidence, plan §6 row TEAM-06, Gate 1 part (spec REQ-TEAM-07, REQ-TEAM-06, AC-TEAM-06; ADR-013 points 1, 2,
// 6 and 8; migration 0124): with "Require full separation" on, a one- and a two-person project's Gate 1 behaves as before D-045 (the
// own-contribution review with today's wording; a gate needing one C-11 override passes with it; an independent review no longer
// stands in); the verdicts after the change record it, and a verdict recorded before keeps its label.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { open, seed, U, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });
afterAll(async () => { await t.setting(false); });
const REVIEW_REQUIRED = /^ERR_UNPROCESSABLE: review required — the approver contributed to this subject \(C-11\)$/;

describe("Gate 1 with the setting on (AC-TEAM-06)", () => {
  it("one person: today's refusal, even with an independent review recorded before; a C-11 override passes; the label records the setting; an earlier verdict keeps its label", async () => {
    const A = await t.person();
    const { project, pkg } = await t.project(A);
    const before = await t.revision(pkg, A);
    const ir = await t.independentReview(project, before, A);
    const earlier = await t.approve(before, A);
    const kept = await t.label(earlier.decision_id);
    expect(kept).toEqual({ case: "one", counted: [A], full_separation_required: false, independent_review_id: ir, assessed_by: [], reviewed_by: [] });
    const rev = await t.revision(pkg, A, { predecessor: before.id });
    await t.independentReview(project, rev, A);   // recorded while the case is one
    expect(await t.setting(true)).toMatchObject({ status: "set", required: true });
    await expect(t.approve(rev, A)).rejects.toThrow(REVIEW_REQUIRED);
    const o = await t.override(project, rev, A);
    const a = await t.approve(rev, A, o);
    expect(a).toMatchObject({ status: "approved", override_rule: "C-11" });
    expect(await t.label(a.decision_id)).toEqual({ case: "full", counted: [A], full_separation_required: true, independent_review_id: null, assessed_by: [], reviewed_by: [] });
    expect(await t.label(earlier.decision_id)).toEqual(kept);
    await t.setting(false);
  });
  it("two people, the other removed before reviewing: today's refusal, not other_person_not_member; a C-11 override passes", async () => {
    const [A, B] = [await t.person(), await t.person()];
    const { project, pkg } = await t.project(A, [B]);
    const rev = await t.revision(pkg, A);
    await t.rpc("remove_member_by_owner", [project, B, U.stephen, rid()]);
    await t.setting(true);
    await expect(t.approve(rev, A)).rejects.toThrow(REVIEW_REQUIRED);
    const a = await t.approve(rev, A, await t.override(project, rev, A));
    expect(await t.label(a.decision_id)).toEqual({ case: "full", counted: t.sorted([A, B]), full_separation_required: true, independent_review_id: null, assessed_by: [], reviewed_by: [] });
    await t.setting(false);
  });
  it("two people with a review: approved with no override, the label full with the setting and no reviewer", async () => {
    const [A, B] = [await t.person(), await t.person()];
    const { pkg } = await t.project(A, [B]);
    const rev = await t.revision(pkg, A);
    await t.review(rev, B);
    await t.setting(true);
    const a = await t.approve(rev, A);
    expect(a).toMatchObject({ status: "approved", override_id: null });
    expect(await t.label(a.decision_id)).toMatchObject({ case: "full", full_separation_required: true, reviewed_by: [] });
    await t.setting(false);
  });
});
