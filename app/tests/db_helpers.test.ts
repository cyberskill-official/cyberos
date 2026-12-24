// The transaction and role helpers of tests/db.ts (PRG-804, PRG-806): a nested withRollback would end the outer
// transaction early and commit what follows, which on staging is a storage row only the Storage API can remove; a
// failed rollback or reset must not hide the test's own error. Runs on PGlite and, in remote mode, on staging.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { asRole, asUser, open, openLocalAt, seed, template, U, withRollback, type Db } from "./db";
import { testDir } from "./support/test_dir";

let db: Db;
beforeAll(async () => { db = await open(); await seed(db); });
afterAll(async () => { await db.close?.(); });

const PROBE = "helpers-nesting-probe";
const probes = async () =>
  (await db.query<{ n: number }>(`select count(*)::int as n from storage.buckets where id = $1`, [PROBE])).rows[0].n;

describe("the template of the in-process database", () => {
  // backup-test-two-databases: the tests of a backup compare every row of two databases, also rows with the time of the build
  const all = "9998";   // every migration, in a template of this test alone: the run of another file does not use it
  afterAll(() => { rmSync(template(all).cache, { force: true }); });
  it("all databases of one process are copies of one build, also when the file on the disk is removed or replaced", async () => {
    const times = async () => { const d = await openLocalAt(all); try { return (await d.query(`select fingerprint, added_at::text from entitlement_signers order by seq`)).rows; } finally { await d.close(); } };
    const first = await times();
    expect(first.length).toBeGreaterThan(0);
    rmSync(template(all).cache, { force: true });   // as another worker does that replaces it, or that removes old builds
    expect(await times()).toEqual(first);
  });
  it("two first opens at the same time use one build", async () => {
    const at = "9997"; rmSync(template(at).cache, { force: true });
    const [a, b] = await Promise.all([openLocalAt(at), openLocalAt(at)]);
    const read = async (d: typeof a) => (await d.query(`select added_at::text from entitlement_signers order by seq`)).rows;
    try { expect(await read(a)).toEqual(await read(b)); } finally { await a.close(); await b.close(); rmSync(template(at).cache, { force: true }); }
  });
  it("a failed build is not kept: the next open builds again", async () => {
    const before = process.env.TMPDIR, dir = join(testDir("db-helpers-"), "missing");
    process.env.TMPDIR = dir;   // the template is written to a folder that does not exist yet
    try {
      await expect(openLocalAt("9996")).rejects.toThrow(/ENOENT/);
      mkdirSync(dir);
      const d = await openLocalAt("9996");
      try { expect((await d.query(`select 1 as n`)).rows).toEqual([{ n: 1 }]); } finally { await d.close(); }
    } finally { if (before === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = before; }
  });
});

describe("withRollback", () => {
  it("refuses to nest, and the outer transaction still rolls back everything", async () => {
    await withRollback(db, async () => {
      await db.query(`insert into storage.buckets (id, name) values ($1, $1)`, [PROBE]);
      await expect(withRollback(db, async () => {})).rejects.toThrow(/already inside withRollback/);
      await db.query(`select 1`);   // the outer fixture carries on after the refused inner call
      expect(await probes()).toBe(1);
    });
    expect(await probes()).toBe(0);
  });

  it("reports fn's error when the rollback itself fails, and the rollback's error when fn succeeded", async () => {
    const broken: Db = {
      query: async () => ({ rows: [] }),
      exec: async (sql) => { if (sql === "rollback") throw new Error("connection lost"); },
    };
    await expect(withRollback(broken, async () => { throw new Error("the test's own failure"); })).rejects.toThrow("the test's own failure");
    await expect(withRollback(broken, async () => {})).rejects.toThrow("connection lost");
  });

  it("is usable again after a refused or failed call", async () => {
    await expect(withRollback(db, async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    let ran = false;
    await withRollback(db, async () => { ran = true; });
    expect(ran).toBe(true);
  });
});

describe("asRole", () => {
  it("refuses two overlapping calls on one db: the second throws, the first completes (review round 9, L5)", async () => {
    let release!: () => void; const held = new Promise<void>((r) => { release = r; });
    const first = asRole(db, "anon", async () => { await held; return "first"; });
    await expect(asRole(db, "service_role", async () => "second")).rejects.toThrow(/asRole: already inside asRole on this db \(nested or concurrent\)/);
    release();
    expect(await first).toBe("first");
    expect(await asRole(db, "service_role", async () => "after")).toBe("after");   // free again once the first ended
  });
  it("refuses to nest inside asRole and inside withRollback keeps the transaction's connection", async () => {
    await expect(asUser(db, U.demo, async () => { await asUser(db, U.outsider, async () => {}); })).rejects.toThrow(/already inside asRole/);
    await withRollback(db, async () => {
      let sub = "";
      await asUser(db, U.demo, async () => {
        sub = (await db.query<{ s: string }>(`select current_setting('request.jwt.claim.sub', true) as s`)).rows[0].s;
      });
      expect(sub).toBe(U.demo);
    });
    const after = (await db.query<{ r: string; s: string }>(`select current_user::text as r, current_setting('request.jwt.claim.sub', true) as s`)).rows[0];
    expect(after.s).toBe("");   // the claim is cleared after the role helpers return
    expect(after.r).not.toBe("authenticated");
  });
});
