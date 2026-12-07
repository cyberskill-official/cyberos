// T-GUI01-04 deciding evidence: AC-02 attachment denial and the removed-member URL test;
// project-scoped record reads check membership on every call (REQ-J01-01, REQ-ACC-04).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const SHA = "a".repeat(64);
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const access = (sha: string, proj: string, actor: string) => rpc("authorize_object_access", [sha, proj, actor]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 123, 'application/pdf', $2, $3)`,
    [SHA, `evidence/${project}/${SHA}`, U.stephen]);
  await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [SHA, project, U.stephen]);
});

describe("AC-02 attachment access is re-checked per retrieval", () => {
  it("a current member gets the path to sign with a 60 s validity", async () => {
    expect(await access(SHA, project, U.demo)).toMatchObject({ allowed: true, storage_path: `evidence/${project}/${SHA}`, expires_in_seconds: 60 });
  });
  it("a non-member is refused and the refusal is logged", async () => {
    expect(await access(SHA, project, U.outsider)).toEqual({ allowed: false, reason: "C-06-membership" });
    const log = await db.query<{ allowed: boolean; reason: string }>(`select allowed, reason from object_access_log where actor_id = $1`, [U.outsider]);
    expect(log.rows).toEqual([{ allowed: false, reason: "not a current member" }]);   // committed despite denial
  });
  it("removed-member URL test: after removal the same member can no longer obtain a new URL", async () => {
    expect((await access(SHA, project, U.demo)).storage_path).toBeTruthy();
    await db.query(`with u as (insert into users (id, email, admitted_at) values (gen_random_uuid(), 'extra.member@example.test', now()) returning id) insert into memberships (project_id, user_id, created_by) select $1, id, $2 from u`, [project, U.stephen]);   // a fourth current member: the removal below does not lower the case (REQ-TEAM-08)
    await rpc("remove_member", [project, U.demo, U.stephen, randomUUID()]);
    expect((await access(SHA, project, U.demo)).allowed).toBe(false);
    await rpc("add_member", [project, U.demo, U.stephen, randomUUID()]);   // restore for later tests
  });
  it("an object bound to another project is not reachable through this one; tombstoned bindings are gone", async () => {
    expect(await access("b".repeat(64), project, U.stephen)).toEqual({ allowed: false, reason: "sdd:record_missing" });
    const gone = "e".repeat(64);   // its own object: a tombstone is never reversed (0051, 0056)
    await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 1, 'text/plain', $2, $3)`, [gone, `evidence/${project}/${gone}`, U.stephen]);
    await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [gone, project, U.stephen]);
    expect((await access(gone, project, U.stephen)).allowed).toBe(true);
    await db.query(`update object_bindings set tombstoned_at = now() where sha256 = $1`, [gone]);
    expect((await access(gone, project, U.stephen)).reason).toBe("sdd:record_missing");
  });
});

describe("project-scoped record reads", () => {
  it("my_projects lists only assigned projects and flags the approver", async () => {
    const r = await db.query<{ project_id: string; is_approver: boolean }>(`select * from my_projects($1)`, [U.stephen]);
    expect(r.rows).toEqual([{ project_id: project, name: "First project", is_approver: true }]);
    const o = await db.query(`select * from my_projects($1)`, [U.outsider]); expect(o.rows).toEqual([]);
  });
  it("project_drafts refuses non-members and lists drafts for members", async () => {
    await rpc("create_draft", [project, "D1", U.stephen, randomUUID()]);
    await expect(db.query(`select * from project_drafts($1, $2)`, [project, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
    const r = await db.query<{ title: string }>(`select * from project_drafts($1, $2)`, [project, U.demo]);
    expect(r.rows.map((x) => x.title)).toContain("D1");
  });
});
