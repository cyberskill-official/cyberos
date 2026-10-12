// REC-AUDIT-004 concurrency and invariant findings (C-33 bug path; the approved text is unchanged). PGlite runs one connection, so
// two transactions cannot interleave here (PRG-025): each test asserts the lock or index that orders the race, and the invariant
// it protects where a single connection can show it. The races themselves need the staging (remote) mode.
//   F-099  one current membership per (project, user): a partial unique index, and add_member locks the project.
//   F-088  remove_member takes the project lock appoint_approver takes, before its approver check.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
/** The body of a public function (its one definition). */
const src = async (fn: string) =>
  (await db.query<{ s: string }>(`select p.prosrc as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn])).rows[0].s;
/** Asserts that `first` occurs in the function body, and before `then`. */
const ordered = async (fn: string, first: RegExp, then: RegExp) => {
  const s = await src(fn);
  const a = s.search(first); const b = s.search(then);
  expect(a, `${fn}: ${first} present`).toBeGreaterThanOrEqual(0);
  expect(b, `${fn}: ${then} present`).toBeGreaterThanOrEqual(0);
  expect(a, `${fn}: ${first} before ${then}`).toBeLessThan(b);
};
const PROJECT_LOCK = /perform 1 from projects where id = p_project for update/;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
});

describe("F-099 one current membership per user and project", () => {
  it("a second current membership row is refused by a partial unique index", async () => {
    const ix = await db.query(`select 1 from pg_indexes where schemaname = 'public' and tablename = 'memberships' and indexdef ilike 'create unique index%where (effective_to is null)%'`);
    expect(ix.rows.length).toBe(1);
    await expect(db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [project, U.demo])).rejects.toThrow(/duplicate key|unique/);
  });
  it("add_member locks the project before it checks membership (serializes with appoint_approver and remove_member)", async () => {
    await ordered("add_member", PROJECT_LOCK, /is_current_member\(p_project, p_user\)/);
    expect((await rpc("add_member", [project, U.demo, U.stephen, randomUUID()])).status).toBe("unchanged");
  });
});

describe("F-088 remove_member serializes with appoint_approver", () => {
  it("remove_member locks the project before it checks whether the user is the current approver", async () => {
    await ordered("remove_member", PROJECT_LOCK, /from approver_assignments where project_id = p_project and user_id = p_user/);
    await ordered("appoint_approver", PROJECT_LOCK, /is_current_member\(p_project, p_user\)/);
  });
  it("the current approver still cannot be removed; a member still can", async () => {
    await expect(rpc("remove_member", [project, U.stephen, U.stephen, randomUUID()])).rejects.toThrow(/current approver cannot be removed/);
    expect((await rpc("remove_member", [project, U.pending, U.stephen, randomUUID()])).status).toBe("removed");
  });
});
