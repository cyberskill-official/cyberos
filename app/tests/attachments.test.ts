// REC-AUDIT-004 F-052 (DEC-120): the attachment stage-and-bind path of spec section 7 steps 1-2 and architecture section 4
// steps 1-2 (AC-15, REQ-J05-01, T-GUI04-01). Stage: a project-scoped upload intent with size and type limits; bind: the
// server-verified length and SHA-256 must equal the staged ones before the object becomes eligible evidence of the project.
// The private bucket and its membership policies are created by migration 0051 (a stand-in storage schema under PGlite).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asUser, open, seed, U, withRollback, type Db } from "./db";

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
  it("a current member stages an intent at evidence/<project>/<sha256>/<intent id>; nothing is bound or eligible yet", async () => {
    const s = await stage();
    expect(s).toMatchObject({ status: "staged", sha256: SHA, storage_path: `evidence/${project}/${SHA}/${s.upload_id}`, size_bytes: 1234, mime: "application/pdf" });
    expect((await db.query(`select 1 from object_bindings where sha256 = $1`, [SHA])).rows).toHaveLength(0);
    expect((await db.query(`select 1 from objects where sha256 = $1`, [SHA])).rows).toHaveLength(0);
  });
  it("refuses non-members, unadmitted members, bad digests, oversize and disallowed types", async () => {
    await expect(stage({ actor: U.outsider })).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(stage({ actor: U.pending })).rejects.toThrow(/ERR_NOT_FOUND/);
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
    await expect(bind(s.upload_id, 10, SHA2, U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);
    const b = await bind(s.upload_id, 10, SHA2);
    expect(b).toMatchObject({ status: "bound", sha256: SHA2, project_id: project, size_bytes: 10 });
    expect((await db.query(`select storage_path, size_bytes::int as size from objects where sha256 = $1`, [SHA2])).rows[0]).toEqual({ storage_path: `evidence/${project}/${SHA2}/${s.upload_id}`, size: 10 });
    expect((await db.query(`select tombstoned_at from object_bindings where sha256 = $1 and project_id = $2`, [SHA2, project])).rows).toEqual([{ tombstoned_at: null }]);
    const again = await bind(s.upload_id, 10, SHA2);   // binding is idempotent for the same upload
    expect(again.status).toBe("bound");
    const access = await rpc("authorize_object_access", [SHA2, project, U.demo]);
    expect(access).toMatchObject({ allowed: true, storage_path: `evidence/${project}/${SHA2}/${s.upload_id}` });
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
  it("a signed-in user reads no object directly (reads go through the 60 s signed URL, 0062); nobody writes directly", async () => {
    // Real storage needs the second bucket to exist (objects_bucketId_fkey), and the staging reset never empties
    // storage; so the fixture lives in one rolled-back transaction, on staging as on PGlite (PRG-801).
    await withRollback(db, async () => {
      await db.query(`insert into storage.buckets (id, name) values ('other-bucket', 'other-bucket') on conflict (id) do nothing`);
      await db.query(`insert into storage.objects (bucket_id, name) values ('evidence', $1), ('evidence', $2), ('other-bucket', $3)`,
        [`evidence/${project}/${SHA2}`, `evidence/${other}/${SHA2}`, `evidence/${project}/x`]);
      const n = await db.query<{ n: number }>(`select count(*)::int as n from storage.objects where name in ($1, $2, $3)`,
        [`evidence/${project}/${SHA2}`, `evidence/${other}/${SHA2}`, `evidence/${project}/x`]);
      expect(n.rows[0].n).toBe(3);   // the fixture is really there, so the reads below have rows to hide
      const seen = async (user: string) => {
        let names: string[] = [];
        await asUser(db, user, async () => { names = (await db.query<{ name: string }>(`select name from storage.objects order by name`)).rows.map((r) => r.name); });
        return names;
      };
      expect(await seen(U.demo)).toEqual([]);   // a current member included (review4 M2)
      expect(await seen(U.outsider)).toEqual([]);
      expect(await seen(U.pending)).toEqual([]);   // member but not admitted
      await asUser(db, U.demo, async () => {
        await db.exec("savepoint direct_write");   // the refusal aborts the transaction; roll back to here
        await expect(db.query(`insert into storage.objects (bucket_id, name) values ('evidence', $1)`, [`evidence/${project}/${"d".repeat(64)}`]))
          .rejects.toThrow(/row-level security/);   // the RLS refusal itself, not any error
        await db.exec("rollback to savepoint direct_write");
      });
    });
  });
});

// Security review of the F-052 commit (coordinator, 2026-10-12): authorization scope, content squatting, sibling parity.
describe("stage and bind are scoped to the project and to the stager (audit4-F052 review)", () => {
  const SQ = "e".repeat(64);
  it("1. a member of another project can neither stage into nor bind an upload of this project; the path is built server-side", async () => {
    const s = await stage({ sha: "f".repeat(64), size: 3, mime: "text/plain" });
    await expect(stage({ project: project, actor: U.outsider })).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(bind(s.upload_id, 3, "f".repeat(64), U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);
    expect(String(s.storage_path).startsWith(`evidence/${project}/`)).toBe(true);
  });
  it("2a. two members staging the same digest get distinct, unguessable upload paths (no pre-claiming or overwriting)", async () => {
    const a = await stage({ sha: SQ, size: 7, mime: "text/plain", actor: U.demo });
    const b = await stage({ sha: SQ, size: 7, mime: "text/plain", actor: U.stephen });
    expect(a.storage_path).not.toBe(b.storage_path);
    expect(a.storage_path).toBe(`evidence/${project}/${SQ}/${a.upload_id}`);
  });
  it("2b. only the member who staged an upload can bind it", async () => {
    const a = await stage({ sha: "1".repeat(64), size: 7, mime: "text/plain", actor: U.demo });
    await expect(bind(a.upload_id, 7, "1".repeat(64), U.stephen)).rejects.toThrow(/ERR_FORBIDDEN/);
    expect((await bind(a.upload_id, 7, "1".repeat(64), U.demo)).status).toBe("bound");
  });
  it("2c. a member holds at most 20 open (staged, unexpired) upload intents per project", async () => {
    const open = (await db.query<{ n: number }>(`select count(*)::int as n from object_uploads where project_id = $1 and created_by = $2 and status = 'staged' and expires_at > now()`, [project, U.demo])).rows[0].n;
    for (let i = open; i < 20; i++) await stage({ sha: (i + 100).toString(16).padStart(64, "0"), size: 1, mime: "text/plain" });
    await expect(stage({ sha: "9".repeat(64), size: 1, mime: "text/plain" })).rejects.toThrow(/at most 20 open upload intents/);
  });
  it("4. authorization comes first: a non-member gets the same refusal whether or not the project or upload exists", async () => {
    const real = await stage({ sha: "3".repeat(64), size: 2, mime: "text/plain", actor: U.stephen });
    const refusal = (p: Promise<unknown>) => p.then(() => "allowed", (e: Error) => e.message);
    const existingProject = await refusal(stage({ project, actor: U.outsider }));
    const missingProject = await refusal(stage({ project: randomUUID(), actor: U.outsider }));
    expect(existingProject).toMatch(/ERR_NOT_FOUND/); expect(missingProject).toBe(existingProject);
    const existingUpload = await refusal(bind(real.upload_id, 2, "3".repeat(64), U.outsider));
    const missingUpload = await refusal(bind(randomUUID(), 2, "3".repeat(64), U.outsider));
    expect(existingUpload).toMatch(/ERR_NOT_FOUND/); expect(missingUpload).toBe(existingUpload);
    const readExisting = await refusal(rpc("staged_attachment", [real.upload_id, U.outsider]));
    expect(await refusal(rpc("staged_attachment", [randomUUID(), U.outsider]))).toBe(readExisting);
    // a non-member reusing a member's request id is refused as a non-member, never told the id exists
    const req = randomUUID();
    await stage({ sha: "4".repeat(64), size: 2, mime: "text/plain", actor: U.stephen, req });
    expect(await refusal(stage({ sha: "4".repeat(64), size: 2, mime: "text/plain", actor: U.outsider, req }))).toBe(existingProject);
  });
  it("3. a request id already used by another actor is refused, never answered with that actor's response", async () => {
    const req = randomUUID();
    await stage({ sha: "2".repeat(64), size: 2, mime: "text/plain", actor: U.stephen, req });
    await expect(stage({ sha: "2".repeat(64), size: 2, mime: "text/plain", actor: U.outsider, req })).rejects.toThrow(/ERR_CONFLICT|ERR_NOT_FOUND/);
    await expect(stage({ sha: "2".repeat(64), size: 2, mime: "text/plain", actor: U.demo, req })).rejects.toThrow(/ERR_CONFLICT/);
  });
});
