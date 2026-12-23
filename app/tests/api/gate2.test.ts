// T-GUI04-03 route conformance: /submissions/:id/accept and /submissions/:id/reviews (architecture §3 taxonomy).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { storedRefusal } from "@/ui/outcomes";
import { POST as acceptPost } from "@/app/api/v1/submissions/[submissionId]/accept/route";
import { POST as reviewPost } from "@/app/api/v1/submissions/[submissionId]/reviews/route";

const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer: neither contributor, submitter nor approver (AC-41)

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
let sub: { submission_id: string; content_sha256: string };
let q: (fn: string, args: unknown[]) => Promise<any>; let pkg: string; let rev: { revision_id: string; content_sha256: string };
// Every Gate 2 request states generated scope (AC-42, T-EVID01-01); "not applicable" against the current inventory unless a test says otherwise.
const notApplicable = async () => ({ applies: false, changedUnits: ["app/src/hand-written.ts"], coverageVersion: await q("coverage_inventory_version", [state.project]) });
beforeAll(async () => {
  await boot(); const db = state.db!;
  q = async (fn: string, args: unknown[]) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  // the project's evidence reviewer records assessments (REQ-ACC-07, AC-41; migration 0027)
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await q("add_member", [state.project, R, U.stephen, rid()]);
  await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
  pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T" }], criteria: [{ id: "AC-17", text: "t", check: "c" }] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]); rev = r;
  sub = await q("submit_delivery", [pkg, null, "R", r.revision_id, r.content_sha256, "commit", null, null, JSON.stringify([{ human_id: U.stephen, role: "contributor" }]),
    JSON.stringify([{ criterion_id: "AC-17", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
  await q("record_assessment", [sub.submission_id, sub.content_sha256, "AC-17", "satisfied", "ok", R, rid()]);
});

describe("Gate 2 routes", () => {
  it("422 review required · 201 review · 422 approver as reviewer · 403 non-approver · 412 stale · 200 accepted · 409 already decided · 401", async () => {
    const accept = async (b: Record<string, unknown> = {}) => res(acceptPost(req("POST", { submissionSha256: sub.content_sha256, requestId: rid(), generatedScope: await notApplicable(), ...b }), ctx({ submissionId: sub.submission_id })));
    const review = (b: Record<string, unknown> = {}) => res(reviewPost(req("POST", { submissionSha256: sub.content_sha256, examined: "diff and evidence", requestId: rid(), ...b }), ctx({ submissionId: sub.submission_id })));
    as(U.stephen); expect((await accept()).status).toBe(422);                      // approver contributed, no review
    expect((await review()).status).toBe(422);                                      // the approver cannot review
    as(U.demo); expect((await review({ examined: "" })).status).toBe(422);
    expect((await review()).status).toBe(201);
    expect((await accept()).status).toBe(403);                                      // Demo is not the approver
    as(U.stephen); expect((await accept({ submissionSha256: "f".repeat(64) })).status).toBe(412);
    const ok = await accept(); expect(ok.status).toBe(200); expect(ok.body.status).toBe("accepted");
    const again = await accept(); expect(again.status).toBe(409); expect(again.body.decision_id).toBe(ok.body.decision_id);
    // already_decided is stored under the id, and the screen reads it so (T-STATE02-08, review of 3892c33f5, L-2)
    expect(storedRefusal({ ok: false, status: again.status, data: again.body })).toBe(true);
    as(null); expect((await accept()).status).toBe(401);
  });
});

describe("T-EVID01-01 Gate 2 route: the generated-scope condition (AC-42)", () => {
  it("422 silent · 422 malformed · 422 no inventory version · 412 inventory changed · 422 contradicts the inventory · 422 in scope without proof · 200 with proof, recorded", async () => {
    const s = await q("submit_delivery", [pkg, null, "G", rev.revision_id, rev.content_sha256, "commit G", null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
      JSON.stringify([{ criterion_id: "AC-17", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
    await q("record_assessment", [s.submission_id, s.content_sha256, "AC-17", "satisfied", "ok", R, rid()]);
    await q("record_coverage_unit", [state.project, "app/src/gen", "generated", "generated scope", "{}", "eligible", U.stephen, rid()]);
    const version = () => q("coverage_inventory_version", [state.project]);
    const accept = (generatedScope: unknown, sub: { submission_id: string; content_sha256: string } = s) =>
      res(acceptPost(req("POST", { submissionSha256: sub.content_sha256, requestId: rid(), ...(generatedScope === undefined ? {} : { generatedScope }) }), ctx({ submissionId: sub.submission_id })));
    as(U.stephen);
    const silent = await accept(undefined); expect(silent.status).toBe(422); expect(silent.body.message).toMatch(/silent on generated scope/);
    expect((await accept({ applies: "no", changedUnits: ["x"] })).status).toBe(422);
    expect((await accept({ applies: false, changedUnits: [] })).status).toBe(422);
    const noVersion = await accept({ applies: false, changedUnits: ["docs/x.md"] }); expect(noVersion.status).toBe(422); expect(noVersion.body.message).toMatch(/coverage-inventory version/);
    expect((await accept({ applies: false, changedUnits: ["docs/x.md"], coverageVersion: "0".repeat(64) })).status).toBe(412);
    const contra = await accept({ applies: false, changedUnits: ["app/src/gen/a.ts"], coverageVersion: await version() }); expect(contra.status).toBe(422); expect(contra.body.message).toMatch(/generated scope applies/);
    const noProof = await accept({ applies: true, changedUnits: ["app/src/gen/a.ts"], coverageVersion: await version() }); expect(noProof.status).toBe(422); expect(noProof.body.message).toMatch(/no generation manifest/);
    const k = await q("create_generation_contract", [state.project, rev.revision_id, "gen", "e".repeat(64), "[]", "{}", "{}", "[]", JSON.stringify([{ check: "c1", criterion: "AC-17" }]), U.stephen, rid()]);
    const run = await q("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration", JSON.stringify({ package: rev.content_sha256 }), "{}", "[]", "{}", "gen", "ws", "{}", "commit G",
      JSON.stringify({ "app/src/gen/a.ts": "a".repeat(64) }), JSON.stringify([{ check: "c1", criterion: "AC-17", outcome: "pass" }]), "[]", "[]", U.stephen, rid()]);
    // DEC-133: version 1 names no run, so it cannot cite this one; version 2 names it
    const unnamed = await accept({ applies: true, changedUnits: ["app/src/gen/a.ts"], coverageVersion: await version(), contractId: k.contract_id, runManifestId: run.run_manifest_id });
    expect(unnamed.status).toBe(422); expect(unnamed.body.message).toMatch(/not one this version names/);
    const s2 = await q("submit_delivery", [pkg, s.delivery_id, null, rev.revision_id, rev.content_sha256, "commit G", null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
      JSON.stringify([{ criterion_id: "AC-17", result: "pass", summary: "ok" }]), null, U.demo, rid(), JSON.stringify([run.run_manifest_id])]);
    await q("record_assessment", [s2.submission_id, s2.content_sha256, "AC-17", "satisfied", "ok", R, rid()]);
    const page = async () => renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: s.delivery_id }) }));
    const before = await page();                                                   // the condition and its blocker are on the delivery view
    expect(before).toContain("<strong>Generated scope</strong>"); expect(before).toContain("app/src/gen");
    expect(before).toContain("named by this version"); expect(before).toContain("not named by this version");
    expect(before).toContain("checks all passed; produced app/src/gen/a.ts;"); expect(before).toContain("no independent assessment");
    const unassessed = await accept({ applies: true, changedUnits: ["app/src/gen/a.ts"], coverageVersion: await version(), contractId: k.contract_id, runManifestId: run.run_manifest_id }, s2);
    expect(unassessed.status).toBe(422); expect(unassessed.body.message).toMatch(/independent assessment/);
    await q("record_proof", [run.run_manifest_id, "pass", "re-ran the checks", "[]", R, rid()]);
    const v = await version();
    const ok = await accept({ applies: true, changedUnits: ["app/src/gen/a.ts"], coverageVersion: v, contractId: k.contract_id, runManifestId: run.run_manifest_id }, s2);
    expect(ok.status).toBe(200); expect(ok.body.generated_scope).toMatchObject({ applies: true, condition: "proof", coverage_version: v, run_manifest_id: run.run_manifest_id });
    const after = await page();
    expect(after).toContain("applicable — proved"); expect(after).toContain("Delivery acceptance (Gate 2)</a>: ACCEPTED");
  });
});

describe("T-PILOT01-11 Gate 2: only pass is passing evidence (C-12, DEC-546)", () => {
  it("a criterion whose only evidence is not_run or not_applicable refuses the acceptance, also when it is assessed satisfied; the page names the value in words", async () => {
    for (const [result, words] of [["not_run", "not run"], ["not_applicable", "not applicable"]]) {
      const s = await q("submit_delivery", [pkg, null, `No ${words}`, rev.revision_id, rev.content_sha256, `commit ${result}`, null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
        JSON.stringify([{ criterion_id: "AC-17", result, summary: "claim" }]), null, U.demo, rid()]);
      expect(s.status).toBe("submitted");   // the claim is accepted at submission
      await q("record_assessment", [s.submission_id, s.content_sha256, "AC-17", "satisfied", "ok", R, rid()]);
      as(U.stephen);
      const r = await res(acceptPost(req("POST", { submissionSha256: s.content_sha256, requestId: rid(), generatedScope: await notApplicable() }), ctx({ submissionId: s.submission_id })));
      expect(r.status).toBe(422); expect(r.body.message).toMatch(/criterion AC-17 has no passing evidence/);
      const html = renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, deliveryId: s.delivery_id }) }));
      expect(html).toContain(`<div>${words} — claim`);
    }
  });
});
