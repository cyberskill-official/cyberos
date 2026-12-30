// REC-AUDIT-004 F-102 (C-33 bug path; the fix pattern of PRG-459 and migration 0032): the latest row of authorizations,
// adapter_migrations and proofs is the last one written, also when two rows share a created_at (now() is the transaction's start
// time, and PGlite ticks in milliseconds), never a random pick by uuid. The tie below is made on purpose: the older row's id
// starts with f and the newer one's with 0, so the old tie-break (created_at desc, id desc) picks the older row.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let pkg: string;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const READERS = ["apply_adapter_migration", "rollback_adapter_migration", "current_authorization", "delivery_generated_scope", "generation_proof_newest"];

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Order", U.stephen, randomUUID()])).package_id;
});

describe("F-102 the latest row is chosen deterministically under a created_at tie", () => {
  it("current_authorization returns the state written last (paused), not the older row with the higher id", async () => {
    const at = "2026-10-12T03:00:00Z";
    await db.query(`insert into authorizations (id, package_id, project_id, state, created_at, created_by) values ($1, $2, $3, 'active', $4, $5)`,
      ["f" + randomUUID().slice(1), pkg, project, at, U.stephen]);
    await db.query(`insert into authorizations (id, package_id, project_id, state, reason, created_at, created_by) values ($1, $2, $3, 'paused', 'tie', $4, $5)`,
      ["0" + randomUUID().slice(1), pkg, project, at, U.stephen]);
    expect(await rpc<string>("current_authorization", [pkg])).toBe("paused");
  });

  it("no reader breaks a created_at tie by uuid; each orders by the insert sequence", async () => {
    for (const fn of READERS) {
      const s = (await db.query<{ s: string }>(`select p.prosrc as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn])).rows[0].s;
      expect(s, fn).not.toMatch(/created_at desc, ([a-z]+\.)?id desc/);
      expect(s, fn).toMatch(/seq desc limit 1/);
    }
    for (const t of ["authorizations", "adapter_migrations", "proofs"]) {
      const c = await db.query(`select 1 from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = 'seq' and is_nullable = 'NO'`, [t]);
      expect(c.rows.length, t).toBe(1);
    }
  });
});
