// T-STATE01-02 route conformance (REQ-SRC-09, AC-60; REC-AUDIT-005 H6; migration 0104): /projects/:id/generation-contracts.
// Only the approver binds a generation contract to a revision, whatever the revision's status; members create unbound contracts.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST } from "@/app/api/v1/projects/[projectId]/generation-contracts/route";

const rid = () => randomUUID();
let q: (fn: string, args: unknown[]) => Promise<Record<string, string>>;
const revs: Record<"draft" | "ready" | "approved", string> = { draft: "", ready: "", approved: "" };
const post = (b: Record<string, unknown> = {}) => res(POST(req("POST", { name: "gen-route", recipeSha256: "e".repeat(64), allowedInputs: [], dependencyPins: {}, profileBounds: {},
  declaredNetwork: [], decidingChecks: [{ check: "c1", criterion: "AC-42" }], requestId: rid(), ...b }), ctx({ projectId: state.project })));

beforeAll(async () => {
  await boot(); const db = state.db!;
  q = async (fn: string, args: unknown[]) => (await db.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const content = (plan: string) => JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: plan }, tasks: [{ id: "T" }], criteria: [{ id: "AC-42", text: "t", check: "c" }] });
  const make = async (plan: string) => {
    const pkg = (await q("create_package", [state.project, `P ${plan}`, U.stephen, rid()])).package_id;
    const r = await q("create_revision", [pkg, null, content(plan), U.demo, rid()]);
    await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    return r;
  };
  revs.draft = (await make("draft")).revision_id;
  const ready = await make("ready"); await q("mark_ready", [ready.revision_id, ready.content_sha256, U.demo, rid()]); revs.ready = ready.revision_id;
  const approved = await make("approved"); await q("mark_ready", [approved.revision_id, approved.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [approved.revision_id, approved.content_sha256, U.stephen, rid(), null]); revs.approved = approved.revision_id;
});

describe("REQ-SRC-09 binding a generation contract to a revision (AC-60)", () => {
  it("403 for a member binding to a draft, a ready and an approved revision · 201 for the member's unbound contract · 201 for the approver's bound one", async () => {
    as(U.demo);
    for (const s of ["draft", "ready", "approved"] as const) expect((await post({ revisionId: revs[s] })).status, s).toBe(403);
    expect((await state.db!.query<{ n: number }>(`select count(*)::int n from generation_contracts where revision_id is not null`)).rows[0].n).toBe(0);
    const unbound = await post({ name: "gen-member" }); expect(unbound.status).toBe(201); expect(unbound.body.status).toBe("frozen");
    as(U.stephen);
    for (const s of ["draft", "ready", "approved"] as const) expect((await post({ revisionId: revs[s], name: `gen-${s}` })).status, s).toBe(201);
    as(U.outsider); expect((await post({ revisionId: revs.approved })).status).toBe(404);
    as(null); expect((await post()).status).toBe(401);
    as(U.stephen);
  });
});
