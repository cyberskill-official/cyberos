// SDD-TEAM-01 agent review round 1 (migration 0132; REQ-TEAM-03, REQ-TEAM-04, DEC-248 clause 2): the delivery and revision screens
// show the own-contribution review condition the gate applies by the case (review_condition_met, one function for the gates and the
// views): on a one-person package the independent review of the exact subject meets it, with no override (H-1, M-1); a draft with a
// C-10 readiness override and a recorded independent review needs one override, not two (M-1). In full separation the proof shown
// beside a run is the proof Gate 2 counts, counted_proof (M-2); the proof control is offered while there is none (T-TEAM01-12, 0141).
// S's separation view asks S's test as the writer does (L-2).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { teamFixtures, rid } from "../team-fixtures";
import { U } from "../db";
import { REVIEWER_REFUSAL_TEXT, UNCOUNTED_PROOF_TEXT } from "@/domain/team";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), notFound: () => { throw new Error("not found"); } }));
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const t = teamFixtures(() => state.db!);
const revisionPage = async (project: string, pkg: string, rev: string) => renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: project, packageId: pkg, revisionId: rev }) }));
const deliveryPage = async (project: string, pkg: string, delivery: string) => renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: project, packageId: pkg, deliveryId: delivery }) }));
const primaryButton = (html: string, label: string) => new RegExp(`<button[^>]*data-primary-action="true"[^>]*>${label}`).test(html);
const TWO = "This verdict would need two overrides";

beforeAll(async () => { await boot(); });

describe("one person: the screens follow the gate's case (H-1, M-1)", () => {
  it("delivery: without the independent review the condition is unmet; with it, Accept is the primary action and the gate accepts with no override", async () => {
    const A = await t.person("Ann Lee");
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A); await t.independentReview(project, rev, A); await t.approve(rev, A);
    const sub = await t.submit(pkg, rev, A);
    await t.assess(sub, A);
    as(A);
    expect((await t.rpc("delivery_view", [sub.delivery, A])).submissions[0].review_condition_met).toBe(false);
    let html = await deliveryPage(project, pkg, sub.delivery);
    expect(html).toContain("required — No independent review of this exact subject is recorded.");
    expect(primaryButton(html, "Accept")).toBe(false);
    await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
    expect((await t.rpc("delivery_view", [sub.delivery, A])).submissions[0].review_condition_met).toBe(true);
    html = await deliveryPage(project, pkg, sub.delivery);
    expect(html).not.toContain("Own-contribution review (by another member)");
    expect(html).not.toContain("Needs another member&#x27;s review.");
    expect(html).toContain("recorded — it takes the place of the review by another member");
    expect(primaryButton(html, "Accept")).toBe(true);
    expect(await t.accept(sub, A)).toMatchObject({ status: "accepted", override_id: null });
  });
  it("revision: with the independent review recorded, Approve is the primary action, no other member's review is asked, and the gate approves", async () => {
    const A = await t.person("Ann Lee");
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    as(A);
    let html = await revisionPage(project, pkg, rev.id);
    expect(html).toContain("No independent review of this exact content is recorded: record one first.");
    expect(primaryButton(html, "Approve")).toBe(false);
    await t.independentReview(project, rev, A);
    expect((await t.rpc("revision_view", [rev.id, A])).review_condition_met).toBe(true);
    html = await revisionPage(project, pkg, rev.id);
    expect(html).not.toContain("a review by another member is required first");
    expect(primaryButton(html, "Approve")).toBe(true);
    expect(await t.approve(rev, A)).toMatchObject({ status: "approved", override_id: null });
  });
  it("revision draft with a C-10 override and an independent review: one override, Approve on, and the gate approves citing C-10", async () => {
    const A = await t.person("Ann Lee");
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A, { ready: false });
    const o = await t.override(project, rev, A, "C-10");
    as(A);
    expect(await revisionPage(project, pkg, rev.id)).toContain(TWO);   // no independent review yet: readiness and the review both missing
    await t.independentReview(project, rev, A);
    const html = await revisionPage(project, pkg, rev.id);
    expect(html).not.toContain(TWO);
    expect(primaryButton(html, "Approve")).toBe(true);
    expect(await t.approve(rev, A, o)).toMatchObject({ status: "approved", override_id: o, override_rule: "C-10" });
  });
});

describe("full separation: the proof shown is the proof Gate 2 counts (M-2)", () => {
  it("a newer proof by the evidence reviewer of its time that the gate does not count is not shown; the counted older one is", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person();
    const { project, pkg } = await t.project(A, [B, C, D]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, D);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, D);
    const sub = await t.submit(pkg, rev, D, { declared: [D, C], runs: [run] });
    const older = await t.prove(run, B, "fail");
    await t.designate(project, C);
    await t.prove(run, C, "pass");                                       // a declared human: generation_proof_assessor_ok refuses it
    expect(await t.counted(run, sub)).toBe(older.proof_id);
    const shown = (await t.rpc("delivery_view", [sub.delivery, C])).submissions[0].named_runs[0];
    expect(shown.proof).toMatchObject({ verdict: "fail" });
    expect(shown.can_prove).toBe(false);                                // AC-61: the run has a proof that counts
  });
});

describe("full separation: a recorded proof that does not count is said, not \"no proof yet\" (R2-M-1)", () => {
  it("the evidence reviewer's only proof, by a declared human: the screen names it and why it does not count; no control is offered", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person();
    const { project, pkg } = await t.project(A, [B, C, D]);
    await t.designate(project, C);
    const rev = await t.revision(pkg, D);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, D);
    const sub = await t.submit(pkg, rev, D, { declared: [D, C], runs: [run] });
    await t.prove(run, C, "pass");                                       // the evidence reviewer of its time, a declared human
    expect(await t.counted(run, sub)).toBeNull();
    const shown = (await t.rpc("delivery_view", [sub.delivery, C])).submissions[0].named_runs[0];
    expect(shown).toMatchObject({ proof: null, can_prove: false, uncounted_proof: { verdict: "pass", reason: "declared" } });
    as(C);
    const html = await deliveryPage(project, pkg, sub.delivery);
    expect(html).toContain(`${UNCOUNTED_PROOF_TEXT.lead}: ${UNCOUNTED_PROOF_TEXT.reasons.declared}.`);
    expect(html).not.toContain("no proof by the evidence reviewer yet");
    expect(await t.proofBlockers(sub, k, run)).toContain("generated scope (AC-42): the regeneration checks lack an independent assessment (by the project's evidence reviewer, who is neither a declared contributor nor the submitter)");
  });
  it("a counted proof carries no uncounted proof", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person();
    const { project, pkg } = await t.project(A, [B, C, D]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, D);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, D);
    const sub = await t.submit(pkg, rev, D, { runs: [run] });
    await t.prove(run, B);
    expect((await t.rpc("delivery_view", [sub.delivery, B])).submissions[0].named_runs[0]).toMatchObject({ proof: { verdict: "pass" }, uncounted_proof: null });
  });
});

describe("full separation: the proof control follows the proof that counts (plan §6 row 61, T-TEAM01-12; migration 0141)", () => {
  it("the evidence reviewer who submitted and proved: the page says the proof does not count and offers them no control; the newly designated member gets it", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person();
    const { project, pkg } = await t.project(A, [B, C, D]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, D);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, D);
    const sub = await t.submit(pkg, rev, B, { declared: [D], runs: [run] });
    // T-V047-01, item C: before B records a proof, the page says why B gets no control, to B and to another member
    const other = `${REVIEWER_REFUSAL_TEXT.lead} ${REVIEWER_REFUSAL_TEXT.reasons.submitter}. ${REVIEWER_REFUSAL_TEXT.way}`;
    for (const x of [B, D]) {
      as(x);
      const before = await deliveryPage(project, pkg, sub.delivery);
      expect(before).toContain(other); expect(before).toContain("no proof by the evidence reviewer yet"); expect(before).not.toContain("Record proof for 1. ");
    }
    await t.prove(run, B);                                               // the submitter's proof: it does not count
    const control = `<button aria-label="Record proof for 1. `;   // the run by its place and name, never its id (review M-4 of N2)
    as(B);
    let html = await deliveryPage(project, pkg, sub.delivery);
    expect(html).toContain(`${UNCOUNTED_PROOF_TEXT.lead}: ${UNCOUNTED_PROOF_TEXT.reasons.submitter}.`);
    expect(html).toContain(other);
    expect(html).not.toContain(control);
    await t.designate(project, C);
    as(C);
    html = await deliveryPage(project, pkg, sub.delivery);
    expect(html).toContain(`${UNCOUNTED_PROOF_TEXT.lead}: ${UNCOUNTED_PROOF_TEXT.reasons.submitter}.`);
    expect(html).toContain(control);
    expect(html).not.toContain(REVIEWER_REFUSAL_TEXT.lead);
    as(B);
    expect(await deliveryPage(project, pkg, sub.delivery)).not.toContain(control);
    await t.prove(run, C);
    as(C);
    html = await deliveryPage(project, pkg, sub.delivery);
    expect(html).not.toContain(control);
    expect(html).not.toContain(UNCOUNTED_PROOF_TEXT.lead);
  });
});

describe("S's separation view asks S's test as the writer does (L-2)", () => {
  it("the org_admins row of a user whose admission was ended is refused [team:not_owner], as by set_full_separation", async () => {
    expect((await t.rpc("separation_view", [U.stephen])).required).toBe(false);
    const was = (await t.one<{ a: string }>(`select admitted_at as a from users where id = $1`, [U.stephen])).a;
    await t.q(`update users set admitted_at = null where id = $1`, [U.stephen]);
    try {
      await expect(t.rpc("separation_view", [U.stephen])).rejects.toThrow(/ERR_FORBIDDEN: \[team:not_owner\]/);
      await expect(t.rpc("set_full_separation", [true, U.stephen, rid()])).rejects.toThrow(/ERR_FORBIDDEN: \[team:not_owner\]/);
    } finally { await t.q(`update users set admitted_at = $2 where id = $1`, [U.stephen, was]); }
  });
});
