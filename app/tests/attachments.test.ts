// REC-AUDIT-004 F-052 (DEC-120): the attachment stage-and-bind path of spec section 7 steps 1-2 and architecture section 4
// steps 1-2 (AC-15, REQ-J05-01, T-GUI04-01). Stage: a project-scoped upload intent with size and type limits; bind: the
// server-verified length and SHA-256 must equal the staged ones before the object becomes eligible evidence of the project.
// The private bucket and its membership policies are created by migration 0051 (a stand-in storage schema under PGlite).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asUser, open, seed, U, type Db } from "./db";

let db: Db; let project: string; let other: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: Record<string, unknown> }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const SHA = "a".repeat(64); const SHA2 = "b".repeat(64);
const stage = (o: { project?: string; sha?: string; size?: number; mime?: string; actor?: string; req?: string } = {}) =>
  rpc("stage_attachment", [o.project ?? project, o.sha ?? SHA, o.size ?? 1234, o.mime ?? "application/pdf", o.actor ?? U.demo, o.req ?? randomUUID()]);
const bind = (upload: unknown, size: number | null, sha: string | null, actor = U.demo, req = randomUUID()) =>
  rpc("bind_attachment", [upload, size, sha, actor, req]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  other = (await rpc("create_project", ["Other", U.stephen, U.stephen, randomUUID()])).project_id as string;
});

describe("stage (spec section 7 step 1)", () => {
  it("a current member stages an intent at evidence/<project>/<sha256>; nothing is bound or eligible yet", async () => {
    const s = await stage();
    expect(s).toMatchObject({ status: "staged", sha256: SHA, storage_path: `evidence/${project}/${SHA}`, size_bytes: 1234, mime: "application/pdf" });
    expect((await db.query(`select 1 from object_bindings where sha256 = $1`, [SHA])).rows).toHaveLength(0);
    expect((await db.query(`select 1 from objects where sha256 = $1`, [SHA])).rows).toHaveLength(0);
  });
  it("refuses non-members, unadmitted members, bad digests, oversize and disallowed types", async () => {
    await expect(stage({ actor: U.outsider })).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(stage({ actor: U.pending })).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(stage({ sha: "XYZ" })).rejects.toThrow(/sha256/);
    await expect(stage({ size: 0 })).rejects.toThrow(/size/);
    await expect(stage({ size: 100 * 1024 * 1024 + 1 })).rejects.toThrow(/100 MB/);
    await expect(stage({ mime: "application/x-msdownload" })).rejects.toThrow(/type/);
  });
});

describe("bind (spec section 7 step 2)", () => {
  it("binds only when the verified length and digest equal the staged ones; then retrieval is authorized in this project only", async () => {
    const s = await stage({ sha: SHA2, size: 10, mime: "text/plain" });
    await expect(bind(s.upload_id, null, null)).rejects.toThrow(/not found in storage/);
    await expect(bind(s.upload_id, 11, SHA2)).rejects.toThrow(/do not match/);
    await expect(bind(s.upload_id, 10, SHA)).rejects.toThrow(/do not match/);
    await expect(bind(s.upload_id, 10, SHA2, U.outsider)).rejects.toThrow(/ERR_FORBIDDEN/);
    const b = await bind(s.upload_id, 10, SHA2);
    expect(b).toMatchObject({ status: "bound", sha256: SHA2, project_id: project, size_bytes: 10 });
    expect((await db.query(`select storage_path, size_bytes::int as size from objects where sha256 = $1`, [SHA2])).rows[0]).toEqual({ storage_path: `evidence/${project}/${SHA2}`, size: 10 });
    expect((await db.query(`select tombstoned_at from object_bindings where sha256 = $1 and project_id = $2`, [SHA2, project])).rows).toEqual([{ tombstoned_at: null }]);
    const again = await bind(s.upload_id, 10, SHA2);   // binding is idempotent for the same upload
    expect(again.status).toBe("bound");
    const access = await rpc("authorize_object_access", [SHA2, project, U.demo]);
    expect(access).toMatchObject({ allowed: true, storage_path: `evidence/${project}/${SHA2}` });
    expect(await rpc("authorize_object_access", [SHA2, other, U.stephen])).toMatchObject({ allowed: false });
  });
  it("staging an object already bound to the project reports it instead of a second upload", async () => {
    expect(await stage({ sha: SHA2, size: 10, mime: "text/plain" })).toMatchObject({ status: "already_bound", sha256: SHA2 });
  });
  it("an expired intent cannot be bound", async () => {
    const s = await stage({ sha: "c".repeat(64), size: 5, mime: "text/plain" });
    await db.query(`update object_uploads set expires_at = now() - interval '1 minute' where id = $1`, [s.upload_id]);
    await expect(bind(s.upload_id, 5, "c".repeat(64))).rejects.toThrow(/expired/);
  });
});

describe("the private bucket and its membership policies (DEC-120)", () => {
  it("the evidence bucket is private with the 100 MB limit", async () => {
    const b = await db.query<{ public: boolean; file_size_limit: string }>(`select public, file_size_limit::text from storage.buckets where id = 'evidence'`);
    expect(b.rows).toEqual([{ public: false, file_size_limit: String(100 * 1024 * 1024) }]);
  });
  it("a signed-in user reads only objects under the folders of projects they are a current member of; nobody writes directly", async () => {
    await db.query(`insert into storage.objects (bucket_id, name) values ('evidence', $1), ('evidence', $2), ('other-bucket', $3)`,
      [`evidence/${project}/${SHA2}`, `evidence/${other}/${SHA2}`, `evidence/${project}/x`]);
    const seen = async (user: string) => {
      let names: string[] = [];
      await asUser(db, user, async () => { names = (await db.query<{ name: string }>(`select name from storage.objects order by name`)).rows.map((r) => r.name); });
      return names;
    };
    expect(await seen(U.demo)).toEqual([`evidence/${project}/${SHA2}`]);
    expect(await seen(U.outsider)).toEqual([]);
    expect(await seen(U.pending)).toEqual([]);   // member but not admitted
    await asUser(db, U.demo, async () => {
      await expect(db.query(`insert into storage.objects (bucket_id, name) values ('evidence', $1)`, [`evidence/${project}/${"d".repeat(64)}`])).rejects.toThrow();
    });
  });
});
