// Agent review 6130228167, low: 0049 (REC-AUDIT-004 F-102) gave five readers an insert sequence, but missed two that still order
// by created_at alone: project_projection_sources picked the published projection by `order by x.created_at desc limit 1`, and
// package_view's authorization_history listed by `order by created_at desc`. created_at is the transaction's start time, so two
// rows of one transaction or one clock tick came out in any order. Since 0070 projections have seq (as authorizations got in
// 0049) and both readers order by seq; the package list of project_projection_sources breaks a created_at tie by id.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let pkg: string;
const rpc = async <T = Record<string, unknown>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const src = async (fn: string) =>
  (await db.query<{ s: string }>(`select p.prosrc as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn])).rows[0].s;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc<{ package_id: string }>("create_package", [project, "Order", U.stephen, randomUUID()])).package_id;
});

describe("review4 low: the remaining latest-row readers order by the insert sequence", () => {
  it("package_view lists authorization_history newest first by seq, also under a created_at tie", async () => {
    const at = "2026-10-12T03:00:00Z";
    for (const [state, id] of [["active", "0"], ["paused", "f"], ["active", "8"]] as const)
      await db.query(`insert into authorizations (id, package_id, project_id, state, reason, created_at, created_by) values ($1, $2, $3, $4, 'tie', $5, $6)`,
        [id + randomUUID().slice(1), pkg, project, state, at, U.stephen]);
    const v = await rpc<{ authorization_history: Array<{ state: string }> }>("package_view", [pkg, U.stephen]);
    expect(v.authorization_history.slice(0, 3).map((h) => h.state)).toEqual(["active", "paused", "active"]);
    expect(await src("package_view")).toMatch(/order by seq desc\) from authorizations/);
  });

  it("project_projection_sources picks the published projection by seq and orders packages with an id tie-break", async () => {
    const s = await src("project_projection_sources");
    expect(s).toMatch(/order by x\.seq desc limit 1/);
    expect(s).toMatch(/order by p\.created_at, p\.id\)/);
    const c = await db.query(`select 1 from information_schema.columns where table_schema = 'public' and table_name = 'projections' and column_name = 'seq' and is_nullable = 'NO'`);
    expect(c.rows).toHaveLength(1);
  });
});
