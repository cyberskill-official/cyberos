// T-DAY01-01 deciding evidence, the data part of plan §6 rows DAY-01, DAY-07 and 77 (migration 0136): resume_view gives, per project,
// the person's roles, who holds the other roles by name, the case of the current members and `recent` (the panel's open state);
// the "deliver" item's handoff and progress are tests/db/resume_view's.
// A non-member's project is not listed (AC-36). Synthetic data only.
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, type Db } from "../db";
import { teamFixtures } from "../team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the view's documented jsonb fields
const proj = async (actor: string, project: string): Promise<any> => (await t.rpc("resume_view", [actor])).projects.find((p: { project_id: string }) => p.project_id === project);

describe("resume_view: roles, the other roles' holders and the case (REQ-DAY-01)", () => {
  it("one person: the approver is approver, not evidence reviewer; names themself as approver; case one", async () => {
    const A = await t.person("Ann Approver");
    const { project } = await t.project(A);
    const p = await proj(A, project);
    expect(p).toMatchObject({ is_approver: true, is_evidence_reviewer: false, approver: "Ann Approver", evidence_reviewer: null, project_team_case: "one" });
  });
  it("two people with an evidence reviewer: each person's roles, the holders by name (email when no display name), case two", async () => {
    const A = await t.person("Ann"); const B = await t.person();
    const { project } = await t.project(A, [B]);
    await t.designate(project, B);
    const bEmail = (await t.one<{ e: string }>(`select email as e from users where id = $1`, [B])).e;
    expect(await proj(A, project)).toMatchObject({ is_approver: true, is_evidence_reviewer: false, approver: "Ann", evidence_reviewer: bEmail, project_team_case: "two" });
    expect(await proj(B, project)).toMatchObject({ is_approver: false, is_evidence_reviewer: true, approver: "Ann", evidence_reviewer: bEmail, project_team_case: "two" });
  });
  it("three people, no evidence reviewer: none named; case full; a non-member sees no such project (AC-36)", async () => {
    const [A, B, C, X] = [await t.person("A3"), await t.person(), await t.person(), await t.person()];
    const { project } = await t.project(A, [B, C]);
    expect(await proj(C, project)).toMatchObject({ is_approver: false, is_evidence_reviewer: false, approver: "A3", evidence_reviewer: null, project_team_case: "full" });
    expect(await proj(X, project)).toBeUndefined();
  });
  it("`recent` is empty until the person's first recorded action in the project, then lists it (the panel's open state, AC-77)", async () => {
    const A = await t.person(); const B = await t.person();
    const { project, pkg } = await t.project(A, [B]);
    expect((await proj(B, project)).recent).toEqual([]);
    await t.revision(pkg, B, { ready: false, declare: false });
    expect((await proj(B, project)).recent.length).toBe(1);
  });
});
