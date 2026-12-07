// Agent review 6130228167 medium 2: the evidence bucket's storage read policy (0055 evidence_member_read) let a signed-in
// member select objects in the project folder directly, tombstoned and never-bound ones included, with no access-log row.
// Every read goes through the server: authorize_object_access (live binding, membership recheck, object_access_log) and a
// 60 s signed URL issued with the service role (src/domain/readpaths.ts). Since 0062 no client role may select from the bucket.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asUser, open, seed, U, withRollback, type Db } from "./db";

let db: Db; let project: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: Record<string, unknown> }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const TOMB = "7".repeat(64); const UNBOUND = "8".repeat(64); const LIVE = "6".repeat(64);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
});

describe("review4 M2: a member cannot read the evidence bucket directly", () => {
  it("a tombstoned object and an unbound staged object are not selectable by a signed-in member", async () => {
    const t = await rpc("stage_attachment", [project, TOMB, 4, "text/plain", U.demo, randomUUID()]);
    await rpc("bind_attachment", [t.upload_id, 4, TOMB, U.demo, randomUUID()]);
    await db.query(`update object_bindings set tombstoned_at = now() where sha256 = $1 and project_id = $2`, [TOMB, project]);
    const u = await rpc("stage_attachment", [project, UNBOUND, 4, "text/plain", U.stephen, randomUUID()]);
    const l = await rpc("stage_attachment", [project, LIVE, 4, "text/plain", U.demo, randomUUID()]);
    await rpc("bind_attachment", [l.upload_id, 4, LIVE, U.demo, randomUUID()]);
    expect(await rpc("authorize_object_access", [TOMB, project, U.demo])).toMatchObject({ allowed: false, reason: "sdd:record_missing" });
    // the objects in a rolled-back transaction: the staging reset never empties storage (PRG-801)
    await withRollback(db, async () => {
      await db.query(`insert into storage.objects (bucket_id, name) values ('evidence', $1), ('evidence', $2), ('evidence', $3)`,
        [t.storage_path, u.storage_path, l.storage_path]);
      let names: string[] = ["unset"];
      await asUser(db, U.demo, async () => { names = (await db.query<{ name: string }>(`select name from storage.objects`)).rows.map((r) => r.name); });
      expect(names).toEqual([]);   // not the tombstoned, not the other member's unbound upload, not even the live one
    });
  });
  it("no policy lets a client role select from storage.objects", async () => {
    const p = await db.query<{ policyname: string }>(
      `select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd in ('SELECT', 'ALL')`);
    expect(p.rows).toEqual([]);
  });
});
