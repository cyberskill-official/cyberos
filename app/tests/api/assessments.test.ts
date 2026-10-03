// T-GUI04-02 route conformance: /submissions/:id/assessments, /submissions/:id/findings, /findings/:id/resolutions.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as assessPost } from "@/app/api/v1/submissions/[submissionId]/assessments/route";
import { POST as findingPost } from "@/app/api/v1/submissions/[submissionId]/findings/route";
import { POST as resolvePost } from "@/app/api/v1/findings/[findingId]/resolutions/route";

const rid = () => randomUUID();
let submissionId: string; let sha: string;
beforeAll(async () => {
  await boot(); const db = state.db!;
  const q = async (fn: string, args: unknown[]) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T" }], criteria: [{ id: "AC-16", text: "t", check: "c" }] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  const s = await q("submit_delivery", [pkg, null, "R", r.revision_id, r.content_sha256, "commit", null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
    JSON.stringify([{ criterion_id: "AC-16", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
  submissionId = s.submission_id; sha = s.content_sha256;
});

describe("assessment, finding and resolution routes", () => {
  it("201/412/422/403/401/404 for assessments; findings and resolutions likewise", async () => {
    const assess = (b: Record<string, unknown>, id = submissionId) => res(assessPost(req("POST", { submissionSha256: sha, criterionId: "AC-16", verdict: "satisfied", rationale: "ok", requestId: rid(), ...b }), ctx({ submissionId: id })));
    as(U.stephen);
    expect((await assess({})).status).toBe(201);
    expect((await assess({ submissionSha256: "f".repeat(64) })).status).toBe(412);
    expect((await assess({ verdict: "maybe" })).status).toBe(422);
    expect((await assess({ rationale: "" })).status).toBe(422);
    expect((await assess({}, randomUUID())).status).toBe(404);
    as(U.outsider); expect((await assess({})).status).toBe(403);
    as(null); expect((await assess({})).status).toBe(401);
    as(U.demo);
    const f = await res(findingPost(req("POST", { submissionSha256: sha, severity: "blocking", criterionId: "AC-16", text: "missing case", requestId: rid() }), ctx({ submissionId })));
    expect(f.status).toBe(201); expect(f.body.code).toBe("F-1");
    expect((await res(findingPost(req("POST", { submissionSha256: sha, severity: "urgent", text: "x", requestId: rid() }), ctx({ submissionId })))).status).toBe(422);
    const resolve = (status: string) => res(resolvePost(req("POST", { status, rationale: "done", requestId: rid() }), ctx({ findingId: f.body.finding_id })));
    expect((await resolve("resolved")).status).toBe(201);
    expect((await resolve("resolved")).status).toBe(422);   // already resolved
    expect((await resolve("reopened")).status).toBe(201);
    expect((await res(resolvePost(req("POST", { status: "resolved", rationale: "x", requestId: rid() }), ctx({ findingId: randomUUID() })))).status).toBe(404);
  });
});
