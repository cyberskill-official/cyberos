// Agent review 6130228167 medium 5: the immutability triggers of 0016 onward, 0039 and 0056 are row triggers on UPDATE and
// DELETE, and TRUNCATE fires neither; service_role kept TRUNCATE from `grant all`, so `truncate assessments cascade` as the
// service role emptied Gate 2 records. Since 0064 every table a BEFORE DELETE row trigger guards has TRUNCATE revoked from
// every client and service role, and a BEFORE TRUNCATE statement trigger refuses it as a second guard, owner included.
// installation_settings (0200): its guard refuses what its row trigger refuses, a TRUNCATE inside a GOD act while a recovery is pending.
import { describe, it, expect, beforeAll } from "vitest";
import { asRole, open, seed, type Db } from "./db";

let db: Db;
beforeAll(async () => { db = await open(); await seed(db); });

/** Truncate `table` as the service role inside a transaction that is always rolled back; the error text, or "truncated". */
async function truncateAsService(table: string): Promise<string> {
  let out = "";
  await db.exec("begin");
  try {
    await asRole(db, "service_role", async () => {
      try { await db.exec(`savepoint t; truncate ${table} cascade`); out = "truncated"; }
      catch (e) { out = (e as Error).message; }
      await db.exec("rollback to savepoint t");
    });
  } finally { await db.exec("rollback"); }
  return out;
}

describe("review4 M5: no role truncates an immutable table", () => {
  for (const t of ["assessments", "evidence_items", "findings", "releases", "decisions", "request_log"]) {
    it(`truncate ${t} cascade as service_role is refused`, async () => {
      expect(await truncateAsService(t)).toMatch(/permission denied|immutable/);
    });
  }

  it("every table a BEFORE DELETE row trigger guards: no TRUNCATE for anon, authenticated or service_role, and a BEFORE TRUNCATE guard", async () => {
    const r = await db.query<{ t: string; priv: boolean; guard: boolean }>(`
      with guarded as (
        select distinct c.oid, c.relname from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and not g.tgisinternal and (g.tgtype & 1) = 1 and (g.tgtype & 2) = 2 and (g.tgtype & 8) = 8)
      select relname as t,
             exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) r(role) where has_table_privilege(r.role, gd.oid, 'TRUNCATE')) as priv,
             exists (select 1 from pg_trigger g where g.tgrelid = gd.oid and not g.tgisinternal and (g.tgtype & 32) = 32 and (g.tgtype & 2) = 2) as guard
      from guarded gd order by 1`);
    expect(r.rows.length).toBeGreaterThan(30);
    expect(r.rows.filter((x) => x.priv || !x.guard).map((x) => x.t)).toEqual([]);
  });

  it("the statement guard refuses the owner too", async () => {
    await db.exec("begin");
    try { await expect(db.exec("truncate findings cascade")).rejects.toThrow(/immutable/); }
    finally { await db.exec("rollback"); }
  });

  // service_identities (0278): its own guard refuses, and not only the guard of a table that the cascade reaches
  it("truncate service_identities cascade: the service role has no privilege on it, and its own guard refuses the owner and keeps the rows", async () => {
    const own = async () => (await db.query<{ n: number }>(`select count(*)::int as n from service_identities`)).rows[0].n;
    await db.exec("begin");
    try {
      const { rows } = await db.query<{ id: string }>(`insert into users (id, email, kind) values (gen_random_uuid(), 'agent.synthetic@example.test', 'service') returning id`);
      await db.query(`insert into service_identities (user_id, name, answerable_user_id, unattended, created_by, purpose) select $1, 'Agent', id, false, id, 'agent' from users where kind = 'person' and admitted_at is not null limit 1`, [rows[0].id]);
      const before = await own(); expect(before).toBeGreaterThan(0);
      await db.exec("savepoint t"); await expect(db.exec("truncate service_identities cascade")).rejects.toThrow("Detail: service_identities rows are immutable; TRUNCATE is refused"); await db.exec("rollback to savepoint t");
      expect(await own()).toBe(before);
    } finally { await db.exec("rollback"); }
    expect(await truncateAsService("service_identities")).toBe("permission denied for table service_identities");
  });

  it("the staging reset (tests/db.ts remote mode) passes only as the migration role with the setting; the service role never", async () => {
    await db.exec("begin");
    try {
      await db.exec(`set local cyberos.staging_reset = 'on'; truncate findings cascade`);
      expect((await db.query(`select 1 from findings`)).rows).toEqual([]);
    } finally { await db.exec("rollback"); }
    await db.exec("begin");
    try {
      await db.exec(`set local cyberos.staging_reset = 'on'; grant truncate on object_access_log to service_role`);
      let msg = "";
      await asRole(db, "service_role", async () => {
        try { await db.exec("savepoint t; truncate object_access_log"); msg = "truncated"; } catch (e) { msg = (e as Error).message; }
        await db.exec("rollback to savepoint t");
      });
      expect(msg).toMatch(/immutable/);   // even with the privilege granted back, the trigger refuses the service role
    } finally { await db.exec("rollback"); }
  });
});
