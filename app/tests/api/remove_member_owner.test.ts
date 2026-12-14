// T-TEAM01-05 deciding evidence, plan §6 row 82 (spec REQ-TEAM-08, AC-82; ADR-013 point 9; migration 0124): S removes a member on
// the project identifier without membership, a case-lowering removal included, and the person's evidence-reviewer designation ends;
// S's removal of the current approver is refused; a member, an approver of another project, a GOD holder who is not S and a
// non-member are refused not_owner through the route, nothing changed; every package's counted people and case are equal before and
// after. Real route on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, state, serverMock, req, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { DELETE as ownerRemove } from "@/app/api/v1/admin/projects/[projectId]/members/[userId]/route";
import { refusalSentence } from "@/ui/refusal";
import { TEAM_CODES } from "@/domain/team";

const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const user = async (tag: string) => {
  const id = randomUUID(); await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, `${tag}.${id.slice(0, 6)}@example.test`]); return id;
};
const remove = (p: string, u: string, requestId = randomUUID()) => res(ownerRemove(req("DELETE", { requestId }), ctx({ projectId: p, userId: u })));
const members = async (p: string) => (await q<{ user_id: string }>(`select user_id from memberships where project_id = $1 and effective_to is null order by user_id`, [p])).map((r) => r.user_id);
const cases = async () => (await q<{ id: string; c: unknown }>(`select id, team_case(id) as c from packages order by id`)).map((r) => [r.id, r.c]);
let p: string; let approver: string; let member: string; let reviewer: string; let otherApprover: string; let god: string;

beforeAll(async () => {
  await boot();
  approver = await user("approver"); member = await user("member"); reviewer = await user("reviewer"); otherApprover = await user("other"); god = await user("god");
  p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Owner removal', $1) returning id`, [U.stephen]))[0].id;
  for (const u of [approver, member, reviewer]) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, u, U.stephen]);
  await q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $3)`, [p, approver, U.stephen]);
  await q(`insert into packages (project_id, title, created_by) values ($1, 'Pkg', $2)`, [p, approver]);
  await q(`select designate_evidence_reviewer($1, $2, $3, $4)`, [p, reviewer, U.stephen, randomUUID()]);
  const other = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen]))[0].id;
  await q(`select appoint_approver($1, $2, $3, $4)`, [other, otherApprover, U.stephen, randomUUID()]);
  await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [god, U.stephen]);
});

describe("S's removal (AC-82)", () => {
  it("a member, an approver of another project, a GOD holder who is not S and a non-member are refused not_owner; nothing changes", async () => {
    const before = await members(p);
    for (const who of [member, approver, otherApprover, god, U.outsider, U.pending]) {
      as(who);
      const r = await remove(p, reviewer);
      expect([r.status, r.body.error, r.body.reason], who).toEqual([403, "FORBIDDEN", "team:not_owner"]);
      expect(r.body.message).toMatch(/^\[team:not_owner\] /);
      expect(refusalSentence({ ok: false, status: r.status, data: r.body })).toContain(TEAM_CODES.not_owner.sentence);
    }
    as(null);
    expect((await remove(p, reviewer)).status).toBe(401);
    expect(await members(p)).toEqual(before);
    expect((await q(`select 1 from request_log where operation = 'remove_member_by_owner'`)).length).toBe(0);
  });
  it("S, not a member, removes the evidence reviewer though it lowers the case (3 to 2): the designation ends; counted people and case unchanged", async () => {
    expect((await q(`select 1 from memberships where project_id = $1 and user_id = $2`, [p, U.stephen])).length).toBe(0);
    const before = await cases();
    as(U.stephen);
    const id = randomUUID();
    const r = await remove(p, reviewer, id);
    expect([r.status, r.body]).toEqual([200, { status: "removed", project_id: p, user_id: reviewer }]);
    expect((await remove(p, reviewer, id)).body).toEqual(r.body);   // a replay answers the same
    expect(await members(p)).not.toContain(reviewer);
    expect((await q(`select ended_by from evidence_reviewer_designations where project_id = $1 and user_id = $2`, [p, reviewer]))).toEqual([{ ended_by: U.stephen }]);
    expect((await q(`select 1 from evidence_reviewer_designations where project_id = $1 and effective_to is null`, [p])).length).toBe(0);
    expect(await cases()).toEqual(before);
    expect((await q(`select response from request_log where request_id = $1 and operation = 'remove_member_by_owner'`, [id])).length).toBe(1);
  });
  it("2 to 1 as well; a user who is not a current member answers unchanged", async () => {
    const before = await cases();
    as(U.stephen);
    expect((await remove(p, member)).body.status).toBe("removed");
    expect(await members(p)).toEqual([approver]);
    expect((await remove(p, member)).body.status).toBe("unchanged");
    expect(await cases()).toEqual(before);
  });
  it("S's removal of the current approver is refused with remove_member's wording; nothing changes", async () => {
    as(U.stephen);
    const r = await remove(p, approver);
    expect([r.status, r.body.message]).toEqual([422, "[sdd:approver_removal] This is refused because the current approver is not removed. Appoint another approver first. Detail: the current approver cannot be removed; appoint a replacement first"]);
    expect(await members(p)).toEqual([approver]);
  });
  it("an unknown project is not found; bad identifiers are refused 422", async () => {
    as(U.stephen);
    expect((await remove(randomUUID(), member)).status).toBe(404);
    expect((await res(ownerRemove(req("DELETE", { requestId: randomUUID() }), ctx({ projectId: "x", userId: member })))).status).toBe(422);
    expect((await res(ownerRemove(req("DELETE", {}), ctx({ projectId: p, userId: member })))).status).toBe(422);
  });
  it("the function is the service role's only", async () => {
    const r = await q<{ g: string }>(`select grantee as g from information_schema.routine_privileges where routine_name = 'remove_member_by_owner' order by grantee`);
    expect(r.map((x) => x.g).filter((g) => ["PUBLIC", "anon", "authenticated"].includes(g))).toEqual([]);
  });
});
