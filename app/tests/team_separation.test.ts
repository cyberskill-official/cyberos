// T-TEAM01-03 deciding evidence, plan §6 row TEAM-06, Gate 1 part (spec REQ-TEAM-07, REQ-TEAM-06, AC-TEAM-06; ADR-013 points 1, 2,
// 6 and 8; migration 0125): with "Require full separation" on, a one- and a two-person project's Gate 1 behaves as before D-045 (the
// own-contribution review with today's wording; a gate needing one C-11 override passes with it; an independent review no longer
// stands in); the verdicts after the change record it, and a verdict recorded before keeps its label.
// T-TEAM01-04 (row TEAM-06, Gate 2 part; migration 0126): with the setting on, a one-person Gate 2 is refused even with one override
// (a C-11 override leaves the assessments, a C-12 override the review); a two-person project's assessments follow today's rule and
// wording, and a gate needing one override passes with it.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { open, seed, U, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });
afterAll(async () => { await t.setting(false); });
const REVIEW_REQUIRED = /^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )review required — the approver contributed to this subject \(C-11\)$/;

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

describe("Gate 2 with the setting on (AC-TEAM-06)", () => {
  it("one person: refused even with one override, C-11 or C-12; the approver's assessment recorded before the change no longer counts", async () => {
    const A = await t.person();
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A);
    await t.approve(rev, A);
    const sub = await t.submit(pkg, rev, A);
    await t.assess(sub, A);
    await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
    await t.setting(true);
    await expect(t.accept(sub, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )review required — the approver contributed to this delivery \(C-11, U-06 A\)$/);
    await expect(t.accept(sub, A, { override: await t.deliveryOverride(project, sub, A, "C-11") }))
      .rejects.toThrow(/^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )not acceptable: \[sdd:assessed_by_approver\] criterion AC-1 was assessed by the current approver; the evidence reviewer reassesses it \(REQ-ACC-07\)$/);
    await expect(t.accept(sub, A, { override: await t.deliveryOverride(project, sub, A, "C-12") })).rejects.toThrow(/review required/);
    await expect(t.assess(sub, A)).rejects.toThrow(/^ERR_FORBIDDEN: \[[^\]]+\] .*(?:Detail: |: )no evidence reviewer is designated for this project; no assessment can be recorded \(REQ-ACC-07\)$/);
    expect(await t.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
    await t.setting(false);
  });
  it("two people: the evidence reviewer who submitted is refused with today's wording; a C-12 override passes, the label full with the setting", async () => {
    const [A, B] = [await t.person(), await t.person()];
    const { project, pkg } = await t.project(A, [B]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, B);
    await t.approve(rev, A);
    const sub = await t.submit(pkg, rev, B);
    await t.setting(true);
    await expect(t.assess(sub, B)).rejects.toThrow(/^ERR_FORBIDDEN: \[[^\]]+\] .*(?:Detail: |: )a declared contributor or the submitter of this delivery does not assess it \(REQ-ACC-07\)$/);
    const a = await t.accept(sub, A, { override: await t.deliveryOverride(project, sub, A, "C-12") });
    expect(a).toMatchObject({ status: "accepted", override_rule: "C-12" });
    expect(await t.label(a.decision_id)).toEqual({ case: "full", counted: t.sorted([A, B]), full_separation_required: true, independent_review_id: null, assessed_by: [], reviewed_by: [] });
    await t.setting(false);
  });
});
