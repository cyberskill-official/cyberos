// The helper setMigrationRecord (tests/support/migration_record.ts) changes the record of applied migrations only inside a transaction.
// A test here calls it outside a transaction. With a fault in the helper, that call would change the record of the database. So this
// file opens a throwaway local stack or PGlite, and never a hosted database.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { open, openLocal, withRollback, type Db } from "./db";
import { isLocalHost } from "../scripts/pg-connect.mjs";
import { setMigrationRecord } from "./support/migration_record";

const url = process.env.STAGING_DATABASE_URL ? new URL(process.env.STAGING_DATABASE_URL) : null;
const throwaway = url !== null && isLocalHost(url.hostname) && `${url.hostname}:${url.port}` === process.env.THROWAWAY_DATABASE;   // as openRemote compares them

let db: Db;
beforeAll(async () => { db = throwaway ? await open() : await openLocal(); });
afterAll(async () => { await db?.close?.(); });

/** The schema of the record, its tables, and the versions in the record (null when there is no record). */
async function record() {
  const tables = (await db.query<{ t: string | null }>(`select c.relname as t from pg_namespace n left join pg_class c on c.relnamespace = n.oid and c.relkind = 'r'
    where n.nspname = 'supabase_migrations' order by 1`)).rows.map((r) => r.t);
  if (!tables.includes("schema_migrations")) return { tables, versions: null };
  return { tables, versions: (await db.query<{ version: string }>(`select version from supabase_migrations.schema_migrations order by 1`)).rows.map((r) => r.version) };
}

describe("setMigrationRecord changes the record of applied migrations only inside a transaction", () => {
  it.each([["takes the record away", null], ["sets a version", ["0001"]]])("outside a transaction the database refuses the call that %s, and nothing changes", async (_what, versions) => {
    const before = await record();
    await expect(setMigrationRecord(db, versions)).rejects.toThrow(/SAVEPOINT can only be used in transaction blocks/);
    expect(await record()).toEqual(before);
  });
  it("inside withRollback the record is the one that the test sets, and the rollback brings the first one back", async () => {
    const before = await record();
    await withRollback(db, async () => { await setMigrationRecord(db, ["0001"]); expect((await record()).versions).toEqual(["0001"]); });
    await withRollback(db, async () => { await setMigrationRecord(db, null); expect((await record()).versions).toBeNull(); });
    expect(await record()).toEqual(before);
  });
});
