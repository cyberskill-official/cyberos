// REC-AUDIT-004 F-033, residual after 0036 (C-33 bug path; AC-02, C-07, REQ-SEC-03): request_log no longer holds whole export
// responses. export_task_bundle and export_project_archive log only the export's id and manifest digest; a retry by the same
// actor rebuilds the response from the identified export row (the manifest, the immutable revision content, the tasks in scope,
// the authorization recorded in the manifest, the history up to the export) and gets the same body; trace.json is recomputed
// for the replaying actor, who must still hold the right to export. The digest the log holds is the answer's, for the review bundle
// and the complete archive's four-argument form as well, and a retry answers the same digest (T-GOD02-04a, the 0149 fold-in).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";
import { teamFixtures } from "./team-fixtures";

type Json = Record<string, unknown>;
let db: Db; let project: string; let rev: { revision_id: string; content_sha256: string };
const MARK = "export-body-marker-7f3a";
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const logged = async (r: string) => (await db.query<{ response: Json }>(`select response from request_log where request_id = $1`, [r])).rows[0].response;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  const pkg = (await rpc("create_package", [project, "P", U.stephen, randomUUID()])).package_id;
  rev = await rpc("create_revision", [pkg, null, JSON.stringify({
    spec_set: { t: MARK }, policy_version: "CONST-SDD-001 v0.6", adr_refs: ["ADR-001"],
    criteria: [{ id: "AC-02", text: "deny", check: "denial matrix" }], plan: { t: "plan" },
    tasks: [{ id: "T-1", criteria: ["AC-02"] }, { id: "T-2", criteria: ["AC-02"] }] }), U.demo, randomUUID()]) as typeof rev;
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID()]);
  const d = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [project, d, 0, JSON.stringify({ goal: MARK }), U.demo, randomUUID()]);
});

describe("F-033 export responses are not stored whole in request_log", () => {
  it("task bundle: the log holds the export id and manifest digest only; a retry returns the same body", async () => {
    const r = randomUUID();
    const first = await rpc("export_task_bundle", [rev.revision_id, JSON.stringify(["T-2"]), U.demo, r]);
    expect((first.files as Json)["records/tasks.json"]).toEqual([{ id: "T-2", criteria: ["AC-02"] }]);
    const log = await logged(r);
    expect(log).toEqual({ status: "exported", export_id: first.export_id, manifest_sha256: first.manifest_sha256 });
    expect(JSON.stringify(log)).not.toContain(MARK);
    expect(await rpc("export_task_bundle", [rev.revision_id, JSON.stringify(["T-2"]), U.demo, r])).toEqual(first);
  });

  it("project archive: the log holds the export id and manifest digest only; a retry after later activity returns the same body", async () => {
    const r = randomUUID();
    const first = await rpc("export_project_archive", [project, U.stephen, r]);
    expect((first.history as unknown[]).length).toBeGreaterThan(0);
    const log = await logged(r);
    expect(log).toEqual({ status: "exported", export_id: first.export_id, manifest_sha256: first.manifest_sha256 });
    const d = (await rpc("create_draft", [project, "Later", U.demo, randomUUID()])).draft_id;
    await rpc("save_draft", [project, d, 0, JSON.stringify({ goal: "later" }), U.demo, randomUUID()]);
    expect(await rpc("export_project_archive", [project, U.stephen, r])).toEqual(first);
  });

  it("a retry by an actor who has since lost the right to export is refused, not answered from the log", async () => {
    const r = randomUUID();
    await rpc("export_task_bundle", [rev.revision_id, null, U.pending, r]).catch(() => undefined);   // unadmitted: refused, nothing logged
    const mine = randomUUID();
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, U.outsider, U.stephen]);
    await rpc("export_task_bundle", [rev.revision_id, null, U.outsider, mine]);
    await rpc("remove_member", [project, U.outsider, U.stephen, randomUUID()]);
    await expect(rpc("export_task_bundle", [rev.revision_id, null, U.outsider, mine])).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

describe("the logged digest is the answer's (0149: export_review_bundle and the archive's four-argument form)", () => {
  it("export_review_bundle: request_log's manifest_sha256 equals the answer's, and a retry answers the same digest", async () => {
    const t = teamFixtures(() => db);
    const A = await t.person("Ann Lee");
    const { pkg } = await t.project(A);
    const subject = await t.revision(pkg, A);
    const r = randomUUID();
    const first = await rpc("export_review_bundle", ["revision", subject.id, A, r]);
    expect(first.manifest_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await logged(r)).toEqual({ status: "exported", export_id: first.export_id, manifest_sha256: first.manifest_sha256 });
    expect((await rpc("export_review_bundle", ["revision", subject.id, A, r])).manifest_sha256).toBe(first.manifest_sha256);
  });
  it("export_project_archive(project, actor, request, '{\"source\":\"none\"}'): request_log's manifest_sha256 equals the answer's, and a retry answers the same digest", async () => {
    const r = randomUUID();
    const first = await rpc("export_project_archive", [project, U.stephen, r, JSON.stringify({ source: "none" })]);
    expect(first.manifest_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await logged(r)).toEqual({ status: "exported", export_id: first.export_id, manifest_sha256: first.manifest_sha256 });
    expect((await rpc("export_project_archive", [project, U.stephen, r, JSON.stringify({ source: "none" })])).manifest_sha256).toBe(first.manifest_sha256);
  });
});
