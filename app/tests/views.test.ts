import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U } from "./db";
import type { PGlite } from "@electric-sql/pglite";
let db: PGlite; let project: string;
const rpc = async (fn: string, args: unknown[]) => { const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r; };
beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });
describe("GUI read views re-check membership per call", () => {
  it("project, package and revision views work for members and refuse outsiders; blockers and digest are present", async () => {
    const pkg = (await rpc("create_package", [project, "P", U.stephen, randomUUID()])).package_id;
    const r = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: {}, policy_version: "", criteria: [], plan: {}, tasks: [] }), U.demo, randomUUID()]);
    const pv = await rpc("project_view", [project, U.demo]); expect(pv.packages[0].id).toBe(pkg); expect(pv.is_approver).toBe(false);
    const kv = await rpc("package_view", [pkg, U.stephen]); expect(kv.is_approver).toBe(true); expect(kv.authorization).toBe("active"); expect(kv.revisions[0].rev).toBe(1);
    const rv = await rpc("revision_view", [r.revision_id, U.demo]);
    expect(rv.revision.content_sha256).toBe(r.content_sha256); expect(rv.readiness_blockers).toContain("policy version missing");
    for (const [fn, id] of [["project_view", project], ["package_view", pkg], ["revision_view", r.revision_id]]) await expect(rpc(fn, [id, U.outsider])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});
