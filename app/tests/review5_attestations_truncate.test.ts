// Agent review 6131483403 low 7: device_attestations is history-like (rows are superseded or revoked, never deleted) but has
// no row guard, so 0064's selection (tables a BEFORE DELETE row trigger guards) skipped it and service_role kept TRUNCATE
// from 0029's `grant all`. Since 0073 TRUNCATE is revoked from every client and the service role, and the BEFORE TRUNCATE
// statement trigger of 0064 (forbid_truncate) refuses it, the owner included, outside the staging reset.
import { describe, it, expect, beforeAll } from "vitest";
import { asRole, open, seed, type Db } from "./db";

let db: Db;
beforeAll(async () => { db = await open(); await seed(db); });

describe("review5 low 7: device_attestations cannot be truncated", () => {
  it("truncate device_attestations as service_role is refused", async () => {
    let out = "";
    await db.exec("begin");
    try {
      await asRole(db, "service_role", async () => {
        try { await db.exec("savepoint t; truncate device_attestations"); out = "truncated"; } catch (e) { out = (e as Error).message; }
        await db.exec("rollback to savepoint t");
      });
    } finally { await db.exec("rollback"); }
    expect(out).toMatch(/permission denied|immutable/);
  });

  it("no TRUNCATE for anon, authenticated or service_role, and a BEFORE TRUNCATE guard that refuses the owner too", async () => {
    const r = await db.query<{ priv: boolean; guard: boolean }>(`
      select exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) r(role)
                     where has_table_privilege(r.role, 'device_attestations'::regclass, 'TRUNCATE')) as priv,
             exists (select 1 from pg_trigger g where g.tgrelid = 'device_attestations'::regclass and not g.tgisinternal
                     and (g.tgtype & 32) = 32 and (g.tgtype & 2) = 2) as guard`);
    expect(r.rows[0]).toEqual({ priv: false, guard: true });
    await db.exec("begin");
    try { await expect(db.exec("truncate device_attestations")).rejects.toThrow(/immutable/); }
    finally { await db.exec("rollback"); }
  });
});
