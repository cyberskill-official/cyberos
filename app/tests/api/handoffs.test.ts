// T-AIPORT01-01 route conformance: /revisions/:id/handoffs, /handoffs/:id, /handoffs/:id/verify, /packages/:id/handoffs (architecture §3).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as handoffPost } from "@/app/api/v1/revisions/[revisionId]/handoffs/route";
import { GET as filesGet } from "@/app/api/v1/handoffs/[handoffId]/route";
import { GET as verifyGet } from "@/app/api/v1/handoffs/[handoffId]/verify/route";
import { GET as listGet } from "@/app/api/v1/packages/[packageId]/handoffs/route";

const rid = () => randomUUID();
let pkg: string; let approved: string; let draft: string;
beforeAll(async () => {
  await boot(); const db = state.db!;
  const q = async (fn: string, args: unknown[]) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: { title: "P", text: "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" }, tasks: [{ id: "T-1", criteria: ["AC-26"] }], criteria: [{ id: "AC-26", text: "t", check: "c" }] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  approved = r.revision_id;
  draft = (await q("create_revision", [pkg, r.revision_id, content.replace('"t"', '"t2"'), U.demo, rid()])).revision_id;
});

describe("Handoff routes", () => {
  it("201 exported · 412 not the current approved revision · 422 bad body / unknown task · 404 non-member · 401; GET files, verify and list", async () => {
    const post = (rev = approved, b: Record<string, unknown> = {}) => res(handoffPost(req("POST", { taskIds: ["T-1"], baseRef: "main@abc", toAgent: "Cursor", requestId: rid(), ...b }), ctx({ revisionId: rev })));
    as(U.demo); const ok = await post(); expect(ok.status).toBe(201); expect(ok.body.files).toBe(9);
    expect((await post(draft)).status).toBe(412);
    expect((await post(approved, { taskIds: [] })).status).toBe(422);
    expect((await post(approved, { taskIds: ["T-9"] })).status).toBe(422);
    expect((await post(approved, { baseRef: "" })).status).toBe(422);
    const files = await res(filesGet(req("GET"), ctx({ handoffId: ok.body.handoff_id }))); expect(files.status).toBe(200);
    expect(files.body.files.find((f: any) => f.path === "HANDOFF.md").content).toContain("http://test.local/projects/");
    const v = await res(verifyGet(req("GET"), ctx({ handoffId: ok.body.handoff_id }))); expect(v.status).toBe(200); expect(v.body.may_continue).toBe(true);
    const list = await res(listGet(req("GET"), ctx({ packageId: pkg }))); expect(list.status).toBe(200); expect(list.body).toHaveLength(1);
    as(U.outsider); expect((await post()).status).toBe(404); expect((await res(verifyGet(req("GET"), ctx({ handoffId: ok.body.handoff_id })))).status).toBe(404);
    as(null); expect((await post()).status).toBe(401);
  });
});
