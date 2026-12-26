// T-TEAM01-03 deciding evidence, plan §6 row TEAM-01, Gate 1 part (spec REQ-TEAM-03, REQ-TEAM-06, AC-TEAM-01; ADR-013 points 2 and
// 6; migration 0125): with the approver the only counted person, Gate 1 is refused independent_review_missing with no independent
// review; it passes once a valid one is recorded, with no other member's review, and of two valid ones the label names the newer; a
// C-11 override on the exact subject stands in, the label naming no review and the verdict its override; the readiness,
// attribution and stale refusals of rows 09 and 10 still refuse on the one-person fixture.
// T-TEAM01-04 deciding evidence, plan §6 row TEAM-01, Gate 2 part (REQ-TEAM-03, REQ-TEAM-04, AC-TEAM-01; ADR-013 points 3 and 4;
// migration 0126): the approver records every assessment and the proof of a run they created, the proof's case at write time read
// from the packages whose latest undecided version names the run, or with none from the project's current members; Gate 2 is refused
// independent_review_missing with none, passes with a valid one (the label naming it) and counts by counted_proof; a C-11 override
// stands in; the refusals of rows 16 and 42 still refuse; the setup step "no evidence reviewer" is not shown on the delivery page.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { open, seed, U, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";
import { as, serverMock, state } from "./api/_harness";
import { TEAM_CODES } from "@/domain/team";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), notFound: () => { throw new Error("not found"); } }));
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";

let db: Db;
const t = teamFixtures(() => db);
let A: string;
beforeAll(async () => { db = await open(); await seed(db); state.db = db; A = await t.person("Ann Lee"); });
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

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
    await expect(t.approve(draft, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )revision is not ready \(status draft\)$/);
    const bare = await t.revision(pkg, A, { ready: false, declare: false });
    const c10 = await t.override(project, bare, A, "C-10");
    await expect(t.approve(bare, A, c10)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )no contribution declared \(U-06, C-09\); the override control does not set attribution aside$/);
    const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A);
    await expect(t.approve({ id: rev.id, sha: "f".repeat(64) }, A)).rejects.toThrow(/^ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )subject digest does not match$/);
    await expect(t.approve(rev, U.outsider)).rejects.toThrow(/^ERR_NOT_FOUND: \[C-06-membership\] This needs an admitted member of the project\.$/);
    const older = await t.revision(pkg, A);
    await t.independentReview(project, older, A);
    await t.approve(rev, A);
    await expect(t.approve(older, A)).rejects.toThrow(/^ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )a newer approved revision exists; this revision does not build on it$/);
    await expect(t.approve(rev, A)).resolves.toMatchObject({ status: "already_decided" });
  });
});

/** A one-person package with an approved revision (its independent review recorded) and a version submitted by the approver. */
async function delivered(runs: (k: { project: string; pkg: string; rev: { id: string; sha: string } }) => Promise<string[]> = async () => []) {
  const { project, pkg } = await t.project(A);
  const rev = await t.revision(pkg, A);
  await t.independentReview(project, rev, A);
  await t.approve(rev, A);
  const sub = await t.submit(pkg, rev, A, { runs: await runs({ project, pkg, rev }) });
  return { project, pkg, rev, sub };
}

describe("Assessments and proofs, one person (AC-TEAM-01, REQ-TEAM-04)", () => {
  it("the approver records every assessment, with no designation; assessment_refusal is null for them", async () => {
    const { project, sub } = await delivered();
    expect(await t.count(`evidence_reviewer_designations where project_id = $1`, [project])).toBe(0);
    expect(await t.one(`select assessment_refusal($1, $2) as r`, [sub.id, A])).toEqual({ r: null });
    expect(await t.assess(sub, A)).toMatchObject({ status: "assessed", version: 1 });
    expect(await t.assess(sub, A, "not_satisfied")).toMatchObject({ status: "assessed", version: 2 });
  });
  it("the approver proves a run they created, named by no version (the project's current members: one) and named by one (the package: one)", async () => {
    let k = { contract_id: "", contract_sha256: "" }; let free = "";
    const { project, sub } = await delivered(async ({ project, rev }) => {
      k = await t.generated(project, rev, A);
      free = await t.run(k, rev, A);
      expect((await t.prove(free, A)).status).toBe("pass");             // no version names it yet
      return [await t.run(k, rev, A)];
    });
    const named = (await t.one<{ r: string }>(`select run_manifest_id as r from submission_runs where submission_id = $1`, [sub.id])).r;
    const view = async () => (await t.rpc("delivery_view", [sub.delivery, A])).submissions[0].named_runs[0];
    expect(await view()).toMatchObject({ id: named, can_prove: true, proof: null });   // the creator is offered the control
    const p = await t.prove(named, A);
    expect(await t.counted(named, sub)).toBe(p.proof_id);
    expect(await view()).toMatchObject({ can_prove: false, proof: { verdict: "pass" } });
    await t.assess(sub, A);
    await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
    const a = await t.accept(sub, A, { contract: k.contract_id, run: named });
    expect(a).toMatchObject({ status: "accepted", override_id: null, generated_scope: { condition: "proof", proof_id: p.proof_id } });
    // counted-proof-decided (0220): a later fail of the run does not replace the proof that the decided version's decision counted
    await new Promise((r) => setTimeout(r, 2));
    const later = await t.prove(named, A, "fail");
    expect(later.status).toBe("fail");
    expect(await t.counted(named, sub)).toBe(p.proof_id);
    expect(await view()).toMatchObject({ proof: { verdict: "pass" } });
  });
  it("review 1b M-2: a decided version that names a run offers no proof control, also when its decision counted no proof", async () => {
    let k = { contract_id: "", contract_sha256: "" };
    const { project, sub } = await delivered(async ({ project, rev }) => { k = await t.generated(project, rev, A); return [await t.run(k, rev, A)]; });
    const named = (await t.one<{ r: string }>(`select run_manifest_id as r from submission_runs where submission_id = $1`, [sub.id])).r;
    const view = async () => (await t.rpc("delivery_view", [sub.delivery, A])).submissions[0].named_runs[0];
    await t.assess(sub, A);
    await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
    const a = await t.accept(sub, A);   // generated scope not applicable: the decision counts no proof
    expect(a).toMatchObject({ status: "accepted" });
    expect(await view()).toMatchObject({ id: named, can_prove: false, proof: null });
    // a later proof does not count for the decided version, and the control does not come back
    expect((await t.prove(named, A)).status).toBe("pass");
    expect(await t.counted(named, sub)).toBeNull();
    expect(await view()).toMatchObject({ can_prove: false, proof: null });
    expect(await t.one(`select proof_offered($1, $2, $3) as o`, [named, sub.id, A])).toEqual({ o: false });
  });
});

describe("Gate 2, one person (AC-TEAM-01, REQ-TEAM-03)", () => {
  it("with no independent review of the exact version: refused independent_review_missing, nothing decided; a review of the revision does not count", async () => {
    const { sub } = await delivered();
    await t.assess(sub, A);
    await expect(t.accept(sub, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[team:independent_review_missing\] No independent review of this exact subject is recorded\.$/);
    expect(await t.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
  });
  it("passes with a valid independent review and no other member's review; the label names it, assessed_by empty", async () => {
    const { project, sub } = await delivered();
    await t.assess(sub, A);
    const ir = await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
    const a = await t.accept(sub, A);
    expect(a).toMatchObject({ status: "accepted", override_id: null });
    expect(await t.label(a.decision_id)).toEqual({ case: "one", counted: [A], full_separation_required: false, independent_review_id: ir, assessed_by: [], reviewed_by: [] });
  });
  it("a C-11 override on the exact version stands in; the label names no review", async () => {
    const { project, sub } = await delivered();
    await t.assess(sub, A);
    const o = await t.deliveryOverride(project, sub, A);
    const a = await t.accept(sub, A, { override: o });
    expect(a).toMatchObject({ status: "accepted", override_id: o, override_rule: "C-11" });
    expect((await t.label(a.decision_id))?.independent_review_id).toBeNull();
  });
  it("rows 16 and 42 still refuse with a valid independent review: an unassessed or not-satisfied criterion, an open blocking finding, the digest, the proof", async () => {
    let k = { contract_id: "", contract_sha256: "" }; let run = "";
    const { project, sub } = await delivered(async ({ project, rev }) => { k = await t.generated(project, rev, A); run = await t.run(k, rev, A); return [run]; });
    await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
    await expect(t.accept(sub, A)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )not acceptable: \[sdd:criterion_not_assessed\] criterion AC-1 not yet assessed$/);
    await t.assess(sub, A, "not_satisfied");
    await expect(t.accept(sub, A)).rejects.toThrow(/criterion AC-1 assessed as not satisfied/);
    await t.assess(sub, A);
    const f = await t.rpc("raise_finding", [sub.id, sub.sha, "blocking", null, "missing test", A, rid()]);
    await expect(t.accept(sub, A)).rejects.toThrow(/blocking finding F-1 open/);
    await t.rpc("resolve_finding", [f.finding_id, "resolved", "added", A, rid()]);
    await expect(t.accept({ id: sub.id, sha: "f".repeat(64) }, A)).rejects.toThrow(/^ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )submission digest does not match$/);
    await expect(t.accept(sub, A, { contract: k.contract_id, run })).rejects.toThrow(/lack an independent assessment/);   // no proof yet (AC-42)
    expect(await t.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
  });
});

describe("the delivery page, one person (AC-TEAM-01)", () => {
  it("does not show the setup step \"no evidence reviewer\"; the approver is offered the assessment", async () => {
    const { project, pkg, sub } = await delivered();
    as(A);
    const html = renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: project, packageId: pkg, deliveryId: sub.delivery }) }));
    expect(html).not.toMatch(/no evidence reviewer is designated/i);
    expect(html).not.toContain(TEAM_CODES.no_evidence_reviewer.sentence);
    expect(html).toContain("on a one-person project the approver records the assessments");
    expect(html).toContain('placeholder="rationale against the evidence"');
  });
});
