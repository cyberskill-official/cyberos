// T-ADAPT01-01 route conformance: /projects/:id/adapters, /revisions/:id/projections (POST, GET), /projections/:id (architecture §3).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as adaptersPost, GET as adaptersGet } from "@/app/api/v1/projects/[projectId]/adapters/route";
import { POST as projectPost, GET as projectionsGet } from "@/app/api/v1/revisions/[revisionId]/projections/route";
import { GET as filesGet } from "@/app/api/v1/projections/[projectionId]/route";
import { POST as migrationsPost } from "@/app/api/v1/projects/[projectId]/adapters/migrations/route";

const rid = () => randomUUID();
let approved: string; let draft: string;
beforeAll(async () => {
  await boot(); const db = state.db!;
  const q = async (fn: string, args: unknown[]) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const pkg = (await q("create_package", [state.project, "P", U.stephen, rid()])).package_id;
  const content = JSON.stringify({ spec_set: { title: "P", text: "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" }, tasks: [{ id: "T-1" }], criteria: [{ id: "AC-25", text: "t", check: "c" }] });
  const r = await q("create_revision", [pkg, null, content, U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid(), null]);
  approved = r.revision_id;
  draft = (await q("create_revision", [pkg, r.revision_id, content.replace('"t"', '"t2"'), U.demo, rid()])).revision_id;
});

describe("Projection routes", () => {
  it("422 not enabled · 403 non-approver config · 201 config · 201 published · 200 unchanged · 422 draft / unknown adapter · GET list and files · 404 non-member · 401", async () => {
    const project = (rev = approved, b: Record<string, unknown> = {}) => res(projectPost(req("POST", { adapter: "speckit", requestId: rid(), ...b }), ctx({ revisionId: rev })));
    const config = (b: Record<string, unknown> = {}) => res(adaptersPost(req("POST", { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: rid(), ...b }), ctx({ projectId: state.project })));
    as(U.demo); expect((await project()).status).toBe(422);
    expect((await config()).status).toBe(403);
    as(U.stephen); expect((await config({ enabled: "yes" })).status).toBe(422);
    const c = await config(); expect(c.status).toBe(201); expect(c.body.generation).toBe(1);
    as(U.demo); const p = await project(); expect(p.status).toBe(201); expect(p.body).toMatchObject({ status: "published", files: 5 });
    expect(p.body.losses).toBeGreaterThan(0);
    expect((await project()).status).toBe(200);
    expect((await project(draft)).status).toBe(422);
    expect((await project(approved, { adapter: "kiro" })).status).toBe(422);
    const list = await res(projectionsGet(req("GET"), ctx({ revisionId: approved }))); expect(list.status).toBe(200); expect(list.body.projections).toHaveLength(1);
    const files = await res(filesGet(req("GET"), ctx({ projectionId: p.body.projection_id }))); expect(files.status).toBe(200); expect(files.body.files).toHaveLength(5);
    as(U.outsider); expect((await res(filesGet(req("GET"), ctx({ projectionId: p.body.projection_id })))).status).toBe(404);
    expect((await project()).status).toBe(404);
    as(null); expect((await project()).status).toBe(401);
  });
  it("T-ADAPT01-03: GET adapters (states, history, shipped pins) · POST records the probe · an incompatible declaration gives 201 but projections 422 with the reason", async () => {
    const get = () => res(adaptersGet(req("GET"), ctx({ projectId: state.project })));
    as(U.demo); const g = await get(); expect(g.status).toBe(200);
    expect(g.body.shipped.map((s: any) => s.name)).toEqual(["speckit", "openspec"]);
    expect(g.body.adapters.find((a: any) => a.adapter === "speckit").probe.compatible).toBe(true);
    as(U.stephen);
    const bad = await res(adaptersPost(req("POST", { adapter: "speckit", enabled: true, declared: { version: "0.0.1" }, requestId: rid() }), ctx({ projectId: state.project })));
    expect(bad.status).toBe(201); expect(bad.body.probe).toMatchObject({ compatible: false, adapterVersion: "0.1.0" });
    as(U.demo);
    const p = await res(projectPost(req("POST", { adapter: "speckit", requestId: rid() }), ctx({ revisionId: approved })));
    expect(p.status).toBe(422); expect(p.body.message).toMatch(/incompatible with the declared configuration .*supported =1\.0\.14\.dev0/);
    as(U.outsider); expect((await get()).status).toBe(404);
    as(null); expect((await get()).status).toBe(401);
  });
  it("T-ADAPT01-04: migrations route — 422 unknown action / unshipped target / nothing to roll back / no dry-run · 412 target already pinned · 403 non-approver · 401", async () => {
    const post = (b: Record<string, unknown>) => res(migrationsPost(req("POST", { adapter: "speckit", requestId: rid(), ...b }), ctx({ projectId: state.project })));
    as(U.stephen);
    expect((await post({ action: "upgrade" })).status).toBe(422);
    expect((await post({ action: "dry_run", toVersion: "9.9.9" })).status).toBe(422);
    const same = await post({ action: "dry_run", toVersion: "0.1.0" }); expect(same.status).toBe(412); expect(same.body).toMatchObject({ reason: "sdd:adapter_pinned", message: expect.stringMatching(/already pinned to speckit version 0\.1\.0/) });
    expect((await post({ action: "apply", toVersion: "0.2.0", reportSha256: "a".repeat(64) })).status).toBe(422);
    expect((await post({ action: "rollback" })).status).toBe(422);
    as(U.demo); expect((await post({ action: "dry_run", toVersion: "0.1.0" })).status).toBe(403);
    as(null); expect((await post({ action: "rollback" })).status).toBe(401);
  });
});
