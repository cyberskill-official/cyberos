// T-TEAM01-05 deciding evidence, plan §6 row TEAM-05's removal part and AC-03 (spec REQ-TEAM-08, AC-TEAM-05; ADR-013 point 9;
// migration 0124): the approver's removal that would take the project's current members from three to two, or from two to one, is
// refused removal_lowers_case naming the organization owner, through the route and the function, whatever the setting, and nothing changes; from four to
// three it is allowed as before; S's removal of the same member succeeds. On the People tab the refusal shows its declared sentence
// and who clears it (ProjectAdminPanel sends through the shared action hook, whose refusal() reads the reason). Real routes on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, state, serverMock, req, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { DELETE as approverRemove } from "@/app/api/v1/projects/[projectId]/members/[userId]/route";
import { DELETE as ownerRemove } from "@/app/api/v1/admin/projects/[projectId]/members/[userId]/route";
import { refusalSentence } from "@/ui/refusal";
import { TEAM_CODES } from "@/domain/team";

const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
let approver: string;
/** A project whose approver is `approver`, with `others` more current members (synthetic people) and one package. */
async function project(others: number) {
  const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ($1, $2) returning id`, [`Removal ${randomUUID().slice(0, 6)}`, U.stephen]))[0].id;
  const people = [];
  for (let i = 0; i < others; i++) {
    const id = randomUUID(); people.push(id);
    await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, `member.${id.slice(0, 8)}@example.test`]);
  }
  for (const u of [approver, ...people]) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, u, U.stephen]);
  await q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $3)`, [p, approver, U.stephen]);
  await q(`insert into packages (project_id, title, created_by) values ($1, 'Pkg', $2)`, [p, approver]);
  return { p, people };
}
const members = async (p: string) => (await q<{ user_id: string }>(`select user_id from memberships where project_id = $1 and effective_to is null order by user_id`, [p])).map((r) => r.user_id);
const viaRoute = (p: string, u: string, requestId = randomUUID()) =>
  res(approverRemove(req("DELETE", undefined, `http://test.local/api/v1/projects/${p}/members/${u}?requestId=${requestId}`), ctx({ projectId: p, userId: u })));

beforeAll(async () => {
  await boot();
  approver = randomUUID();
  await q(`insert into users (id, email, admitted_at) values ($1, 'approver.removal@example.test', now())`, [approver]);
});

describe("the approver's removal that lowers the case is S's act (REQ-TEAM-08, AC-TEAM-05)", () => {
  for (const [from, to] of [[3, 2], [2, 1]]) {
    it(`${from} to ${to} current members: refused removal_lowers_case naming the organization owner, through the route and the function; nothing changes`, async () => {
      const { p, people } = await project(from - 1); const before = await members(p);
      as(approver);
      const r = await viaRoute(p, people[0]);
      expect([r.status, r.body.error, r.body.reason]).toEqual([422, "UNPROCESSABLE", "team:removal_lowers_case"]);
      expect(r.body.message).toMatch(/^\[team:removal_lowers_case\] .*Only the organization owner makes it/);
      // the People tab's refusal: the declared sentence and who clears it, which names the organization owner
      expect(refusalSentence({ ok: false, status: r.status, data: r.body })).toBe(`${TEAM_CODES.removal_lowers_case.sentence} ${TEAM_CODES.removal_lowers_case.clears}`);
      expect(TEAM_CODES.removal_lowers_case.clears).toMatch(/^The organization owner /);
      await expect(q(`select remove_member($1, $2, $3, $4)`, [p, people[0], approver, randomUUID()])).rejects.toThrow(/ERR_UNPROCESSABLE: \[team:removal_lowers_case\]/);
      expect(await members(p)).toEqual(before);
      expect((await q(`select 1 from request_log where operation = 'remove_member' and actor_id = $1`, [approver])).length).toBe(0);
      // S's removal of the same member succeeds
      as(U.stephen);
      const s = await res(ownerRemove(req("DELETE", { requestId: randomUUID() }), ctx({ projectId: p, userId: people[0] })));
      expect([s.status, s.body.status]).toEqual([200, "removed"]);
      expect(await members(p)).toEqual(before.filter((u) => u !== people[0]));
    });
  }
  it("whatever the setting: with full separation required, 3 to 2 is still refused", async () => {
    const { p, people } = await project(2);
    await q(`select set_full_separation(true, $1, $2)`, [U.stephen, randomUUID()]);
    try {
      as(approver);
      expect((await viaRoute(p, people[0])).body.reason).toBe("team:removal_lowers_case");
    } finally { await q(`select set_full_separation(false, $1, $2)`, [U.stephen, randomUUID()]); }
  });
  it("4 to 3 is allowed as before, and the person's evidence-reviewer designation ends", async () => {
    const { p, people } = await project(3);
    await q(`select designate_evidence_reviewer($1, $2, $3, $4)`, [p, people[0], U.stephen, randomUUID()]);
    as(approver);
    const r = await viaRoute(p, people[0]);
    expect([r.status, r.body]).toEqual([200, { status: "removed", project_id: p, user_id: people[0] }]);
    expect((await members(p)).length).toBe(3);
    expect((await q(`select 1 from evidence_reviewer_designations where project_id = $1 and effective_to is null`, [p])).length).toBe(0);
  });
  it("a user who is not a current member is not refused by the rule: unchanged, as before", async () => {
    const { p } = await project(1);
    as(approver);
    const r = await viaRoute(p, U.outsider);
    expect([r.status, r.body.status]).toEqual([200, "unchanged"]);
  });
  it("the existing checks come first, with their wording: the current approver, and a non-approver", async () => {
    const { p, people } = await project(1);
    as(approver);
    expect((await viaRoute(p, approver)).body.message).toBe("[sdd:approver_removal] This is refused because the current approver is not removed. Appoint another approver first. Detail: the current approver cannot be removed; appoint a replacement first");
    as(people[0]);
    expect((await viaRoute(p, approver)).status).toBe(403);
  });
});
