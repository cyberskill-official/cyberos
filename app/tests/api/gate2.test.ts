// T-GUI04-03 route conformance: /submissions/:id/accept and /submissions/:id/reviews (architecture §3 taxonomy).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as acceptPost } from "@/app/api/v1/submissions/[submissionId]/accept/route";
import { POST as reviewPost } from "@/app/api/v1/submissions/[submissionId]/reviews/route";

const rid = () => randomUUID();
let sub: { submission_id: string; content_sha256: string };
beforeAll(async () => {
  await boot(); const db = state.db!;
  const q = async (fn: string, args: unknown[]) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T" }], criteria: [{ id: "AC-17", text: "t", check: "c" }] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  sub = await q("submit_delivery", [pkg, null, "R", r.revision_id, r.content_sha256, "commit", null, null, JSON.stringify([{ human_id: U.stephen, role: "contributor" }]),
    JSON.stringify([{ criterion_id: "AC-17", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
  await q("record_assessment", [sub.submission_id, sub.content_sha256, "AC-17", "satisfied", "ok", U.demo, rid()]);
});

describe("Gate 2 routes", () => {
  it("422 review required · 201 review · 422 approver as reviewer · 403 non-approver · 412 stale · 200 accepted · 409 already decided · 401", async () => {
    const accept = (b: Record<string, unknown> = {}) => res(acceptPost(req("POST", { submissionSha256: sub.content_sha256, requestId: rid(), ...b }), ctx({ submissionId: sub.submission_id })));
    const review = (b: Record<string, unknown> = {}) => res(reviewPost(req("POST", { submissionSha256: sub.content_sha256, examined: "diff and evidence", requestId: rid(), ...b }), ctx({ submissionId: sub.submission_id })));
    as(U.stephen); expect((await accept()).status).toBe(422);                      // approver contributed, no review
    expect((await review()).status).toBe(422);                                      // the approver cannot review
    as(U.demo); expect((await review({ examined: "" })).status).toBe(422);
    expect((await review()).status).toBe(201);
    expect((await accept()).status).toBe(403);                                      // Demo is not the approver
    as(U.stephen); expect((await accept({ submissionSha256: "f".repeat(64) })).status).toBe(412);
    const ok = await accept(); expect(ok.status).toBe(200); expect(ok.body.status).toBe("accepted");
    const again = await accept(); expect(again.status).toBe(409); expect(again.body.decision_id).toBe(ok.body.decision_id);
    as(null); expect((await accept()).status).toBe(401);
  });
});
