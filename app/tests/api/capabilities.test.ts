// T-GUI04-04 route conformance: /projects/:id/releases and /projects/:id/capabilities/:capabilityId/reconciliations (architecture §3).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as releasePost } from "@/app/api/v1/projects/[projectId]/releases/route";
import { POST as reconcilePost } from "@/app/api/v1/projects/[projectId]/capabilities/[capabilityId]/reconciliations/route";

const rid = () => randomUUID();
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer: neither contributor, submitter nor approver (AC-41)

let accepted: string; let pending: string;
let q: (fn: string, args: unknown[]) => Promise<any>;
async function approved(title: string) {
  const pkg = (await q("create_package", [state.project, title, U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { t: title }, tasks: [{ id: "T" }], criteria: [{ id: "AC-30", text: "t", check: "c" }], capabilities: ["CAP-x"] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  const s = await q("submit_delivery", [pkg, null, title, r.revision_id, r.content_sha256, "commit", null, null, JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
    JSON.stringify([{ criterion_id: "AC-30", result: "pass", summary: "ok" }]), null, U.demo, rid()]);
  return s;
}
beforeAll(async () => {
  await boot(); const db = state.db!;
  q = async (fn, args) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  // the project's evidence reviewer records assessments (REQ-ACC-07, AC-41; migration 0027)
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@cyberskill.world', now())`);
  await q("add_member", [state.project, R, U.stephen, rid()]);
  await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
  const s = await approved("A");
  await q("record_assessment", [s.submission_id, s.content_sha256, "AC-30", "satisfied", "ok", R, rid()]);
  await q("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null,   // generated scope stated (AC-42, 0026)
    JSON.stringify({ applies: false, changed_units: ["app/src/hand-written.ts"], coverage_version: await q("coverage_inventory_version", [state.project]) })]);
  accepted = s.submission_id;
  pending = (await approved("B")).submission_id;                                    // second package on CAP-x → overlap
});

describe("Capability routes", () => {
  it("releases: 201 · 403 non-S · 422 unaccepted / bad body · 404 unknown · 401", async () => {
    const post = (b: Record<string, unknown> = {}) => res(releasePost(req("POST", { versionLabel: "v1", deployedRef: "dpl_1", schemaVersion: "0020",
      configSha256: "a".repeat(64), submissionIds: [accepted], requestId: rid(), ...b }), ctx({ projectId: state.project })));
    as(U.stephen); const ok = await post(); expect(ok.status).toBe(201); expect(ok.body.seq).toBe(1);
    as(U.demo); expect((await post()).status).toBe(403);
    as(U.stephen); expect((await post({ submissionIds: [pending] })).status).toBe(422);
    expect((await post({ submissionIds: "x" })).status).toBe(422);
    expect((await post({ configSha256: "zz" })).status).toBe(422);
    expect((await post({ submissionIds: [rid()] })).status).toBe(404);
    as(null); expect((await post()).status).toBe(401);
  });
  it("reconciliations: 412 stale · 403 non-approver · 422 bad id / unaccepted · 201 · 422 no open overlap · 404 unknown capability", async () => {
    const st = (await q("capability_view", [state.project, U.stephen])).capabilities.find((c: any) => c.capability_id === "CAP-x");
    expect(st.overlap_open).toBe(true);
    const post = (b: Record<string, unknown> = {}, cap = "CAP-x") => res(reconcilePost(req("POST", { stateSha256: st.state_sha256, acceptedSubmissionId: accepted,
      rationale: "B extends A", requestId: rid(), ...b }), ctx({ projectId: state.project, capabilityId: cap })));
    as(U.stephen); expect((await post({ stateSha256: "0".repeat(64) })).status).toBe(412);
    as(U.demo); expect((await post()).status).toBe(403);
    as(U.stephen); expect((await post({}, "bad id!")).status).toBe(422);
    expect((await post({ acceptedSubmissionId: pending })).status).toBe(422);
    const ok = await post(); expect(ok.status).toBe(201); expect(ok.body.version).toBe(1);
    expect((await post()).status).toBe(422);
    expect((await post({}, "CAP-none")).status).toBe(404);
    as(null); expect((await post()).status).toBe(401);
  });
});
