// Agent review 6130228167, low: add_member and remove_member checked is_current_approver before taking the project lock, so an
// approver replaced concurrently could still act after losing authority (0042 fixed this order for the gates only). Since 0066
// both check the caller is a current member, take the project lock, then check the approver under it. PGlite has one
// connection, so the test asserts the order in the function body (as tests/audit4_locks.test.ts does), then the behaviour.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const src = async (fn: string) =>
  (await db.query<{ s: string }>(`select p.prosrc as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn])).rows[0].s;
const before = async (fn: string, first: RegExp, then: RegExp) => {
  const s = await src(fn); const a = s.search(first); const b = s.search(then);
  expect(a, `${fn}: ${first}`).toBeGreaterThanOrEqual(0); expect(b, `${fn}: ${then}`).toBeGreaterThanOrEqual(0);
  expect(a, `${fn}: ${first} before ${then}`).toBeLessThan(b);
};
const LOCK = /perform 1 from projects where id = p_project for update/;

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });

describe("review4 low: membership changes check the approver under the project lock", () => {
  for (const fn of ["add_member", "remove_member"]) {
    it(`${fn}: member check, then the project lock, then the approver check`, async () => {
      await before(fn, /is_current_member\(p_project, p_actor\)/, LOCK);
      await before(fn, LOCK, /is_current_approver\(p_project, p_actor\)/);
    });
  }
  it("the approver still adds and removes; a member who is not the approver and an outsider are refused alike", async () => {
    expect((await rpc("add_member", [project, U.outsider, U.stephen, randomUUID()])).status).toBe("added");
    await expect(rpc("add_member", [project, U.outsider, U.demo, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
    expect((await rpc("remove_member", [project, U.outsider, U.stephen, randomUUID()])).status).toBe("removed");
    await expect(rpc("remove_member", [project, U.demo, U.outsider, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});
