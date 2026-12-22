// A fresh installation on PGlite for the installer tests (T-DIST01-05): every migration of the repository applied, recorded
// as the Supabase CLI records them (supabase_migrations.schema_migrations), and the first owner's email set.
import { FIXTURE_DOMAIN } from "./_world";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { openLocal } from "../db";

export const APP = join(__dirname, "..", "..");
export const RELEASE_MIGRATIONS = readdirSync(join(APP, "supabase", "migrations")).filter((f) => f.endsWith(".sql")).sort()
  .map((f) => ({ version: f.slice(0, 4), name: f.slice(5, -4) }));
export const OWNER = `owner@${FIXTURE_DOMAIN}`;

type Q = { query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }> };
/** Every public table's rows in a fixed order (as tests/logical_export.test.ts tableRows); `except` leaves tables out. */
export async function tableRows(db: Q, except: string[] = []): Promise<Record<string, unknown>> {
  const names = (await db.query<{ t: string }>(`select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' order by 1`)).rows.map((r) => r.t).filter((t) => !except.includes(t));
  const out: Record<string, unknown> = {};
  for (const t of names) out[t] = (await db.query<{ j: unknown }>(`select coalesce(jsonb_agg(to_jsonb(x) order by x::text collate "C"), '[]') as j from public."${t}" x`)).rows[0].j;
  return out;
}

/** A restored database's rows as the backup holds them: the installer's restore appends one GOD record entry of kind `restore`
 *  (T-GOD02-06; 0149 record_god_restore) and the stream event its append publishes; both are taken out here after checking there is
 *  exactly one, the newest entry, citing the backup it restored. */
export async function restoredTableRows(db: Q, except: string[] = []): Promise<Record<string, unknown>> {
  const out = await tableRows(db, except);
  const restores = (out.god_record as Array<{ seq: number; id: string; entry_kind: string; statement: string }>).filter((e) => e.entry_kind === "restore");
  if (restores.length !== 1) throw new Error(`expected one restore entry, found ${restores.length}`);
  const r = restores[0];
  if (Math.max(...(out.god_record as Array<{ seq: number }>).map((e) => e.seq)) !== r.seq) throw new Error("the restore entry is not the newest entry");
  if (!/^Restored from the backup [a-z0-9-]+\/\d{8}T\d{9}Z \(manifest SHA-256 [0-9a-f]{64}\)/.test(r.statement)) throw new Error(`unexpected restore statement: ${r.statement}`);
  out.god_record = (out.god_record as Array<{ id: string }>).filter((e) => e.id !== r.id);
  if ("module_events" in out) {
    const events = out.module_events as Array<{ kind: string; subject_id: string | null }>;
    if (events.filter((e) => e.kind === "god_record_entry" && e.subject_id === r.id).length !== 1) throw new Error("the restore entry's event is missing");
    out.module_events = events.filter((e) => !(e.kind === "god_record_entry" && e.subject_id === r.id));
  }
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
