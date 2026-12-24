// The record of applied migrations, for the tests of the schema check (migration 0223). The Supabase CLI keeps it in a database that it
// migrates, such as the staging branch and a local stack. PGlite has no such record. So a test that needs a known record sets it first.
import type { Db } from "../db";

/** Sets the record of applied migrations to `versions`, or takes the record away (null). Use it inside withRollback only: the rollback
 *  brings the record of the database back. The first statement is a savepoint, which the database refuses outside a transaction. So a
 *  call outside a transaction changes nothing (tests/migration_record.test.ts). */
export async function setMigrationRecord(db: Db, versions: string[] | null): Promise<void> {
  await db.exec(`savepoint migration_record`);   // a call of its own, before each change
  await db.exec(`create schema if not exists supabase_migrations;
    alter table if exists supabase_migrations.schema_migrations rename to schema_migrations_before_test`);
  if (versions === null) return;
  await db.exec(`create table supabase_migrations.schema_migrations (version text primary key, name text)`);
  for (const v of versions) await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, 'test')`, [v]);
}
