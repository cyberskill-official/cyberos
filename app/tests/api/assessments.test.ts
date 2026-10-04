// T-GUI04-02 route conformance: /submissions/:id/assessments, /submissions/:id/findings, /findings/:id/resolutions.
// T-EVID01-05 (AC-41, migration 0027): assessments only by the project's evidence reviewer; resolutions by the approver or the raiser;
// /projects/:id/evidence-reviewer — designation by S only, with history.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import { POST as assessPost } from "@/app/api/v1/submissions/[submissionId]/assessments/route";
import { POST as findingPost } from "@/app/api/v1/submissions/[submissionId]/findings/route";
import { POST as resolvePost } from "@/app/api/v1/findings/[findingId]/resolutions/route";
import { GET as erGet, POST as erPost } from "@/app/api/v1/projects/[projectId]/evidence-reviewer/route";

const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-000000000005";    // designated evidence reviewer
const R2 = "00000000-0000-4000-8000-000000000006";   // another member
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
let submissionId: string; let sha: string; let deliveryId: string; let packageId: string; let q: (fn: string, args: unknown[]) => Promise<any>;
const designate = (b: Record<string, unknown> = {}) => res(erPost(req("POST", { userId: R, requestId: rid(), ...b }), ctx({ projectId: state.project })));
beforeAll(async () => {
  await boot(); const db = state.db!;
  q = async (fn: string, args: unknown[]) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T" }], criteria: [{ id: "AC-16", text: "t", check: "c" }] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  const s = await q("submit_delivery", [pkg, null, "R", r.revision_id, r.content_sha256, "commit", null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
    JSON.stringify([{ criterion_id: "AC-16", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
  submissionId = s.submission_id; sha = s.content_sha256; deliveryId = s.delivery_id; packageId = pkg;
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@cyberskill.world', now()), ('${R2}', 'member@cyberskill.world', now())`);
  for (const u of [R, R2]) await q("add_member", [state.project, u, U.stephen, rid()]);
});

describe("assessment, finding and resolution routes", () => {
  it("201/412/422/403/401/404 for assessments; findings and resolutions likewise", async () => {
    const assess = (b: Record<string, unknown>, id = submissionId) => res(assessPost(req("POST", { submissionSha256: sha, criterionId: "AC-16", verdict: "satisfied", rationale: "ok", requestId: rid(), ...b }), ctx({ submissionId: id })));
    as(R); expect((await assess({})).status).toBe(403);                              // no evidence reviewer designated yet
    as(U.stephen); expect((await designate()).status).toBe(200);                    // S designates R
    as(R);
    expect((await assess({})).status).toBe(201);
    expect((await assess({ submissionSha256: "f".repeat(64) })).status).toBe(412);
    expect((await assess({ verdict: "maybe" })).status).toBe(422);
    expect((await assess({ rationale: "" })).status).toBe(422);
    expect((await assess({}, randomUUID())).status).toBe(404);
    as(U.outsider); expect((await assess({})).status).toBe(403);
    as(null); expect((await assess({})).status).toBe(401);
    as(U.stephen); expect((await assess({})).status).toBe(403);                     // the approver
    as(U.demo); expect((await assess({})).status).toBe(403);                        // the contributor and submitter
    as(R2); expect((await assess({})).status).toBe(403);                            // another member
    as(U.demo);
    const f = await res(findingPost(req("POST", { submissionSha256: sha, severity: "blocking", criterionId: "AC-16", text: "missing case", requestId: rid() }), ctx({ submissionId })));
    expect(f.status).toBe(201); expect(f.body.code).toBe("F-1");
    expect((await res(findingPost(req("POST", { submissionSha256: sha, severity: "urgent", text: "x", requestId: rid() }), ctx({ submissionId })))).status).toBe(422);
    const resolve = (status: string) => res(resolvePost(req("POST", { status, rationale: "done", requestId: rid() }), ctx({ findingId: f.body.finding_id })));
    as(R); expect((await resolve("resolved")).status).toBe(403);                    // neither the approver nor the raiser
    as(R2); expect((await res(findingPost(req("POST", { submissionSha256: sha, severity: "non_blocking", text: "any member raises", requestId: rid() }), ctx({ submissionId })))).status).toBe(201);
    as(U.demo);                                                                     // the raiser
    expect((await resolve("resolved")).status).toBe(201);
    expect((await resolve("resolved")).status).toBe(422);   // already resolved
    as(U.stephen); expect((await resolve("reopened")).status).toBe(201);            // the approver
    expect((await res(resolvePost(req("POST", { status: "resolved", rationale: "x", requestId: rid() }), ctx({ findingId: randomUUID() })))).status).toBe(404);
  });
});

describe("T-EVID01-05 evidence-reviewer designation route (DEC-073)", () => {
  it("POST: 403 the approver who is not S · 403 a member · 422 approver / non-member / bad id · 200 S, unchanged on repeat · GET history 200 member, 403 non-member · 401", async () => {
    as(U.stephen); await q("appoint_approver", [state.project, U.demo, U.stephen, rid()]);   // A ≠ S for this check
    as(U.demo); expect((await designate({ userId: R2 })).status).toBe(403);
    as(R); expect((await designate({ userId: R2 })).status).toBe(403);
    as(U.stephen);
    expect((await designate({ userId: U.demo })).status).toBe(422);                 // the approver cannot be E
    await q("appoint_approver", [state.project, U.stephen, U.stephen, rid()]);
    expect((await designate({ userId: U.outsider })).status).toBe(422);             // not a member
    expect((await designate({ userId: "nope" })).status).toBe(422);
    expect((await res(erPost(req("POST", { userId: R2, requestId: rid() }), ctx({ projectId: randomUUID() })))).status).toBe(404);
    const repeat = await designate(); expect(repeat.status).toBe(200); expect(repeat.body.status).toBe("unchanged");
    const changed = await designate({ userId: R2 }); expect(changed.body).toMatchObject({ status: "designated", evidence_reviewer_id: R2, previous_evidence_reviewer_id: R });
    as(U.demo);
    const h = await res(erGet(req("GET"), ctx({ projectId: state.project })));
    expect(h.status).toBe(200); expect(h.body.current.email).toBe("member@cyberskill.world");
    expect(h.body.history.map((x: any) => [x.email, x.effective_to === null])).toEqual([["member@cyberskill.world", true], ["reviewer@cyberskill.world", false]]);
    as(U.outsider); expect((await res(erGet(req("GET"), ctx({ projectId: state.project })))).status).toBe(403);
    as(null); expect((await designate()).status).toBe(401); expect((await res(erGet(req("GET"), ctx({ projectId: state.project })))).status).toBe(401);
    as(U.stephen);
  });
});

describe("T-EVID01-05 the delivery view shows who may assess (AC-41 via GUI)", () => {
  it("the evidence reviewer gets the Assess control; the approver, the contributor/submitter and other members see why they may not", async () => {
    const page = async () => renderToStaticMarkup(await DeliveryPage({ params: Promise.resolve({ projectId: state.project, packageId, deliveryId }) }));
    as(U.stephen); await designate({ userId: R });
    as(R); const asReviewer = await page();
    expect(asReviewer).toContain("Who may assess (REQ-ACC-07):"); expect(asReviewer).toContain("reviewer@cyberskill.world (you)");
    expect(asReviewer).toContain('placeholder="rationale against the evidence"');
    for (const [who, reason] of [[U.stephen, "Only the project&#x27;s evidence reviewer records criterion assessments."], [U.demo, "Only the project&#x27;s evidence reviewer records criterion assessments."],
      [R2, "Only the project&#x27;s evidence reviewer records criterion assessments."]] as const) {
      as(who); const html = await page();
      expect(html).toContain(reason); expect(html).not.toContain('placeholder="rationale against the evidence"');
    }
    as(U.stephen);
  });
});
