// A fresh installation on PGlite for the installer tests (T-DIST01-05): every migration of the repository applied, recorded
// as the Supabase CLI records them (supabase_migrations.schema_migrations), and the first owner's email set.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { openLocal } from "../db";

export const APP = join(__dirname, "..", "..");
export const RELEASE_MIGRATIONS = readdirSync(join(APP, "supabase", "migrations")).filter((f) => f.endsWith(".sql")).sort()
  .map((f) => ({ version: f.slice(0, 4), name: f.slice(5, -4) }));
export const OWNER = "owner@example.org";

type Q = { query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }> };
/** Every public table's rows in a fixed order (as tests/logical_export.test.ts tableRows); `except` leaves tables out. */
export async function tableRows(db: Q, except: string[] = []): Promise<Record<string, unknown>> {
  const names = (await db.query<{ t: string }>(`select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' order by 1`)).rows.map((r) => r.t).filter((t) => !except.includes(t));
  const out: Record<string, unknown> = {};
  for (const t of names) out[t] = (await db.query<{ j: unknown }>(`select coalesce(jsonb_agg(to_jsonb(x) order by x::text collate "C"), '[]') as j from public."${t}" x`)).rows[0].j;
  return out;
}

/** Every migration applied; `record` the CLI's list, `owner` the first owner's email. */
export async function installed({ record = true, owner = OWNER as string | null } = {}): Promise<PGlite> {
  const db = await openLocal();
  await db.exec(`create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);
  if (record) for (const m of RELEASE_MIGRATIONS) await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [m.version, m.name]);
  if (owner) await db.query(`select set_first_owner_email($1)`, [owner]);
  return db;
}
