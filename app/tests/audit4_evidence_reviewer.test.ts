// REC-AUDIT-004 F-047 (C-33 bug path): the evidence reviewer is a member who is not the approver, enforced both ways (spec section 2
// actor E, REQ-ACC-07, AC-41, DEC-073). designate_evidence_reviewer already refuses the approver (0027); appoint_approver now refuses
// the current evidence reviewer, and remove_member ends a removed member's designation, so no designation outlives its holder's
// membership and blocks Gate 2 silently.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const R = "00000000-0000-4000-8000-000000000005";
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const current = async () =>
  (await db.query<{ u: string | null }>(`select user_id as u from evidence_reviewer_designations where project_id = $1 and effective_to is null`, [project])).rows[0]?.u ?? null;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@cyberskill.world', now())`);
  await rpc("add_member", [project, R, U.stephen, randomUUID()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
});

describe("F-047 evidence-reviewer invariants hold both ways", () => {
  it("appoint_approver refuses the current evidence reviewer", async () => {
    await expect(rpc("appoint_approver", [project, R, U.stephen, randomUUID()])).rejects.toThrow(/evidence reviewer cannot be the approver/);
    expect(await current()).toBe(R);
    const a = await db.query<{ u: string }>(`select user_id as u from approver_assignments where project_id = $1 and effective_to is null`, [project]);
    expect(a.rows.map((r) => r.u)).toEqual([U.stephen]);
  });

  it("remove_member ends a removed member's designation, recording who ended it", async () => {
    expect((await rpc("remove_member", [project, R, U.stephen, randomUUID()])).status).toBe("removed");
    expect(await current()).toBeNull();
    const h = await db.query<{ ended_by: string }>(`select ended_by from evidence_reviewer_designations where project_id = $1 and user_id = $2`, [project, R]);
    expect(h.rows).toEqual([{ ended_by: U.stephen }]);
  });
});
