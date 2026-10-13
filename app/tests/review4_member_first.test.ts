// Agent review 6130228167, low: record_review and declare_contribution took the package lock (FOR SHARE) and apply_proposal the
// proposal row lock (FOR UPDATE) before checking is_current_member, so a signed-in non-member caused lock contention and had a
// timing oracle, contrary to 0037's membership-first intent. Since 0067 each checks membership before its first lock (and
// still re-checks under it). PGlite has one connection, so the order is asserted in the body, then the refusal.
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

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });

describe("review4 low: membership is checked before the first lock", () => {
  it("record_review and declare_contribution: is_current_member before the package lock", async () => {
    for (const fn of ["record_review", "declare_contribution"])
      await before(fn, /is_current_member\(v_project, p_actor\)/, /from packages where id = v_package for share/);
  });
  it("apply_proposal: is_current_member before the proposal row lock", async () => {
    await before("apply_proposal", /is_current_member\(v_project, p_actor\)/, /for update of p/);
  });
  it("a non-member is refused by all three", async () => {
    const pkg = (await rpc("create_package", [project, "P", U.stephen, randomUUID()])).package_id;
    const rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [], criteria: [] }), U.demo, randomUUID()]);
    await expect(rpc("declare_contribution", [rev.revision_id, U.outsider, "authored", null, U.outsider, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(rpc("record_review", [rev.revision_id, rev.content_sha256, "x", "[]", 0, U.outsider, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
    const draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id;
    const conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
    const prop = (await db.query<{ id: string }>(`insert into proposals (conversation_id, project_id, base_version, content, created_by) values ($1, $2, 0, '{}', $3) returning id`, [conv, project, U.demo])).rows[0].id;
    await expect(rpc("apply_proposal", [prop, null, U.outsider, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});
