// T-TEAM01-01 deciding evidence, plan §6 row TEAM-05's first part (spec REQ-TEAM-01, AC-TEAM-05; ADR-013 point 1; migration 0122):
// team_case counts, for a package, every membership of its project whose end is unset or later than the package's creation, every
// human declared on its revisions and every human declared on its delivery versions; agents never; S and a GOD holder like anyone
// else, when they are or were members or are declared (REQ-TEAM-01 as restated by SPEC v0.17). One, two or three and more people give one, two or full; the setting on gives full. project_team_case counts the
// current members only. Fixtures are raw rows (synthetic), so each membership's times are exact.
// T-TEAM01-04 deciding evidence, plan §6 row TEAM-05, Gate 2 part (REQ-TEAM-02, REQ-TEAM-04, AC-TEAM-05; ADR-013 point 3; migration
// 0126): a person who joins raises the case at the next gate, and an assessment the higher case does not allow then blocks
// assessor_not_allowed until the right person records it; an evidence reviewer's proof of a run they created, stored under the
// two-person fallback, is not counted when the run's package is full separation; of two proofs by the evidence reviewer of their
// time, neither the creator's, where the newer fails today's checks, the older counts and the version is accepted, as today
// (migration 0131, state audit H-1 option A; the approved text says so since SPEC v0.16, DEC-321).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";
import type { TeamCaseView } from "@/domain/team";
import { rid, teamFixtures } from "./team-fixtures";

let db: Db;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
const teamCase = async (pkg: string) => (await one<{ r: TeamCaseView }>(`select team_case($1) as r`, [pkg])).r;
const projectCase = async (project: string) => (await one<{ r: TeamCaseView }>(`select project_team_case($1) as r`, [project])).r;
const sorted = (ids: string[]) => [...ids].sort();
let n = 0;
async function person(): Promise<string> {
  const id = randomUUID();
  await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, `counted${++n}@example.test`]);
  return id;
}
/** A project whose memberships have the given times (relative to the package's creation, now), and one package created now. */
async function fixture(members: Array<{ u: string; from?: string; to?: string }>) {
  const project = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Counting', $1) returning id`, [U.stephen])).id;
  for (const m of members)
    await q(`insert into memberships (project_id, user_id, created_by, effective_from, effective_to) values ($1, $2, $3, now() + coalesce($4::interval, '-30 days'), now() + $5::interval)`,
      [project, m.u, U.stephen, m.from ?? null, m.to ?? null]);
  const pkg = (await one<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'Counted', $2) returning id`, [project, U.stephen])).id;
  return { project, pkg };
}
async function revision(project: string, pkg: string) {
  return (await one<{ id: string }>(`insert into package_revisions (package_id, project_id, rev, content, content_sha256, created_by)
    values ($1, $2, (select count(*) + 1 from package_revisions where package_id = $1), '{}', repeat('a', 64), $3) returning id`, [pkg, project, U.stephen])).id;
}
const contribute = async (project: string, pkg: string, human: string, agent: string | null = null) =>
  q(`insert into contributions (revision_id, project_id, human_id, kind, agent_label, subject_sha256, created_by) values ($1, $2, $3, 'authored', $4, repeat('a', 64), $3)`,
    [await revision(project, pkg), project, human, agent]);
async function declare(project: string, pkg: string, humans: Array<{ u: string; role: "contributor" | "operator"; agent?: string }>, submitter = humans[0].u) {
  const rev = await revision(project, pkg);
  const d = (await one<{ id: string }>(`insert into deliveries (project_id, package_id, title, created_by) values ($1, $2, 'D', $3) returning id`, [project, pkg, submitter])).id;
  const s = (await one<{ id: string }>(`insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, submitter_id, content_sha256, request_id)
    values ($1, $2, $3, 1, $4, repeat('a', 64), 'commit c', $5, repeat('b', 64), $6) returning id`, [d, project, pkg, rev, submitter, randomUUID()])).id;
  for (const h of humans) await q(`insert into submission_declarations (submission_id, project_id, human_id, role, agent_label) values ($1, $2, $3, $4, $5)`, [s, project, h.u, h.role, h.agent ?? null]);
}

beforeAll(async () => { db = await open(); await seed(db); });

describe("team_case: who counts for a package (REQ-TEAM-01, AC-TEAM-05)", () => {
  it("the current members, sorted and distinct: one person is the one-person case, two the two-person case", async () => {
    const [a, b] = [await person(), await person()];
    const solo = await fixture([{ u: a }]);
    expect(await teamCase(solo.pkg)).toEqual({ case: "one", counted: [a], full_separation_required: false });
    const pair = await fixture([{ u: b }, { u: a }]);
    expect(await teamCase(pair.pkg)).toEqual({ case: "two", counted: sorted([a, b]), full_separation_required: false });
  });
  it("three or more people are the full-separation case", async () => {
    const ps = [await person(), await person(), await person(), await person()];
    expect(await teamCase((await fixture(ps.slice(0, 3).map((u) => ({ u })))).pkg)).toMatchObject({ case: "full", counted: sorted(ps.slice(0, 3)) });
    expect((await teamCase((await fixture(ps.map((u) => ({ u })))).pkg)).case).toBe("full");
  });
  it("a membership ended after the package's creation still counts; one ended before it does not", async () => {
    const [a, b, c] = [await person(), await person(), await person()];
    const f = await fixture([{ u: a }, { u: b, to: "-1 second" }]);   // ended a second ago, the package created just now: before
    expect(await teamCase(f.pkg)).toMatchObject({ case: "one", counted: [a] });
    const g = await fixture([{ u: a }, { u: c }]);
    await q(`update memberships set effective_to = now() + interval '1 second' where project_id = $1 and user_id = $2`, [g.project, c]);   // ended after the package's creation
    expect(await teamCase(g.pkg)).toMatchObject({ case: "two", counted: sorted([a, c]) });
    expect(await projectCase(g.project)).toMatchObject({ case: "one", counted: [a] });
  });
  it("a person who joins after the package's creation counts, also once they have left again", async () => {
    const [a, b] = [await person(), await person()];
    const f = await fixture([{ u: a }]);
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [f.project, b, U.stephen]);
    await q(`update memberships set effective_to = now() + interval '1 second' where project_id = $1 and user_id = $2 and effective_to is null`, [f.project, b]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "two", counted: sorted([a, b]) });
  });
  it("a declared contributor who was never a member counts", async () => {
    const [a, x] = [await person(), await person()];
    const f = await fixture([{ u: a }]);
    await contribute(f.project, f.pkg, x);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "two", counted: sorted([a, x]) });
  });
  it("a human declared on a delivery version (contributor or operator) counts", async () => {
    const [a, x, y] = [await person(), await person(), await person()];
    const f = await fixture([{ u: a }]);
    await declare(f.project, f.pkg, [{ u: a, role: "contributor" }, { u: x, role: "operator" }]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "two", counted: sorted([a, x]) });
    await declare(f.project, f.pkg, [{ u: y, role: "contributor" }]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "full", counted: sorted([a, x, y]) });
  });
  it("agents never count: a contribution or declaration with an agent counts only its human, once", async () => {
    const a = await person();
    const f = await fixture([{ u: a }]);
    await contribute(f.project, f.pkg, a, "Claude Code");
    await declare(f.project, f.pkg, [{ u: a, role: "operator", agent: "Claude Code" }]);
    expect(await teamCase(f.pkg)).toEqual({ case: "one", counted: [a], full_separation_required: false });
  });
  it("S and a GOD holder count like anyone else: as members", async () => {
    const [a, g] = [await person(), await person()];
    await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [g, U.stephen]);
    const f = await fixture([{ u: a }]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "one", counted: [a] });   // S (U.stephen) created it and is no member
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [f.project, U.stephen]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "two", counted: sorted([a, U.stephen]) });
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [f.project, g, U.stephen]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "full", counted: sorted([a, U.stephen, g]) });
  });
  it("S, never a member, declared on a revision of the package, counts", async () => {
    const a = await person();
    const f = await fixture([{ u: a }]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "one", counted: [a] });   // S (U.stephen) created it and is no member
    await contribute(f.project, f.pkg, U.stephen);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "two", counted: sorted([a, U.stephen]) });
    expect(await one(`select count(*)::int as n from memberships where project_id = $1 and user_id = $2`, [f.project, U.stephen])).toEqual({ n: 0 });
  });
  it("an unknown package is not found", async () => {
    await expect(teamCase(randomUUID())).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

describe("project_team_case: the current members only (REQ-TEAM-08, REQ-TEAM-09)", () => {
  it("a membership ended after the package's creation counts for the package, not for the project", async () => {
    const [a, b] = [await person(), await person()];
    const f = await fixture([{ u: a }, { u: b }]);
    await q(`update memberships set effective_to = now() + interval '1 second' where project_id = $1 and user_id = $2`, [f.project, b]);
    expect(await projectCase(f.project)).toEqual({ case: "one", counted: [a], full_separation_required: false });
    expect(await teamCase(f.pkg)).toMatchObject({ case: "two" });
  });
  it("a declared non-member never counts for the project; an unknown project is not found", async () => {
    const [a, x] = [await person(), await person()];
    const f = await fixture([{ u: a }]);
    await contribute(f.project, f.pkg, x);
    expect(await projectCase(f.project)).toMatchObject({ case: "one", counted: [a] });
    await expect(projectCase(randomUUID())).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

describe("the setting (REQ-TEAM-07): on, every case is full separation", () => {
  it("a one- and a two-person package and project read full while it is on, and their own case again once it is off", async () => {
    const [a, b] = [await person(), await person()];
    const solo = await fixture([{ u: a }]); const pair = await fixture([{ u: a }, { u: b }]);
    await q(`select set_full_separation(true, $1, $2)`, [U.stephen, randomUUID()]);
    expect(await teamCase(solo.pkg)).toEqual({ case: "full", counted: [a], full_separation_required: true });
    expect(await teamCase(pair.pkg)).toEqual({ case: "full", counted: sorted([a, b]), full_separation_required: true });
    expect(await projectCase(solo.project)).toEqual({ case: "full", counted: [a], full_separation_required: true });
    await q(`select set_full_separation(false, $1, $2)`, [U.stephen, randomUUID()]);
    expect(await teamCase(solo.pkg)).toEqual({ case: "one", counted: [a], full_separation_required: false });
    expect((await teamCase(pair.pkg)).case).toBe("two");
  });
});

describe("Gate 2 counting (AC-TEAM-05, REQ-TEAM-02)", () => {
  const t = teamFixtures(() => db);
  const NOT_ALLOWED = /\[team:assessor_not_allowed\] The case of this package does not allow this person to record its assessments\. Criterion AC-1/;
  it("a person who joins raises the case: the approver's assessment then blocks assessor_not_allowed until the evidence reviewer records it", async () => {
    const A = await t.person(); const B = await t.person();
    const { project, pkg } = await t.project(A);
    const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A);
    await t.approve(rev, A);
    const sub = await t.submit(pkg, rev, A);
    await t.assess(sub, A);                                              // allowed: one person
    await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
    await t.rpc("add_member", [project, B, A, rid()]);                  // the case rises to two with no act
    expect(await t.one(`select team_case($1)->>'case' as c`, [pkg])).toEqual({ c: "two" });
    const blockers = (await t.one<{ b: string[] }>(`select acceptance_blockers($1) as b`, [sub.id])).b;
    expect(blockers.filter((b) => NOT_ALLOWED.test(b))).toHaveLength(1);
    await t.designate(project, B);
    await t.deliveryReview(sub, B);                                     // two people: the approver contributed, so B reviews
    await expect(t.accept(sub, A)).rejects.toThrow(NOT_ALLOWED);
    await t.assess(sub, B);
    const a = await t.accept(sub, A);
    expect(await t.label(a.decision_id)).toMatchObject({ case: "two", assessed_by: [B], reviewed_by: [B] });
  });
  it("full separation reached by a joining person: an evidence reviewer who submitted, allowed in two, then blocks with the fixed check", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person();
    const { project, pkg } = await t.project(A, [B]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, B);
    await t.approve(rev, A);
    const sub = await t.submit(pkg, rev, B);
    await t.assess(sub, B);
    await t.rpc("add_member", [project, C, A, rid()]);
    const blockers = (await t.one<{ b: string[] }>(`select acceptance_blockers($1) as b`, [sub.id])).b;
    expect(blockers).toEqual([expect.stringMatching(NOT_ALLOWED)]);
  });
  it("an evidence reviewer's proof of a run they created, stored under the two-person fallback, is not counted once its package is full separation", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person();
    const { project, pkg } = await t.project(A, [B]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, B);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, B);
    const p = await t.prove(run, B);                                    // no version names it: the project's two current members
    const sub = await t.submit(pkg, rev, B, { runs: [run] });
    expect(await t.counted(run, sub)).toBe(p.proof_id);
    await t.rpc("add_member", [project, C, A, rid()]);                  // the package becomes full separation
    expect(await t.counted(run, sub)).toBeNull();
    expect(await t.one(`select run_reviewer_proof($1) as r`, [run])).toEqual({ r: null });
    expect(await t.proofBlockers(sub, k, run)).toContain("generated scope (AC-42): the regeneration checks lack an independent assessment (by the project's evidence reviewer, who is neither a declared contributor nor the submitter)");
    const view = (await t.rpc("delivery_view", [sub.delivery, C])).submissions[0].named_runs[0];
    expect(view).toMatchObject({ proof: null, can_prove: false });        // C is not the evidence reviewer
  });
  // H-1, option A, migration 0131: full separation keeps today's choice, the newest proof that passes today's checks, plus the
  // creator check, as the approved text says since SPEC v0.16 (DEC-321) and plan row TEAM-05 restates
  it("two proofs by the evidence reviewer of their time, neither the creator's, the newer failing today's checks: the older counts, as today, and the version is accepted", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person();
    const { project, pkg } = await t.project(A, [B, C, D]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, D);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, D);
    const sub = await t.submit(pkg, rev, D, { declared: [D, C], runs: [run] });
    const older = await t.prove(run, B);                                // passes today's checks on its own
    await t.assess(sub, B);                                             // B, the evidence reviewer of its time, assesses AC-1
    await t.designate(project, C);
    const newer = await t.prove(run, C);                                // by the evidence reviewer of its time, a declared human
    const ok = async (proof: string) => (await t.one<{ r: boolean }>(`select generation_proof_assessor_ok($1, $2) as r`, [proof, sub.id])).r;
    expect([await ok(older.proof_id), await ok(newer.proof_id)]).toEqual([true, false]);
    expect(await t.one(`select run_reviewer_proof($1) as r`, [run])).toEqual({ r: newer.proof_id });   // the proof shown, as today
    expect(await t.counted(run, sub)).toBe(older.proof_id);
    expect(await t.proofBlockers(sub, k, run)).toEqual([]);
    const a = await t.accept(sub, A, { contract: k.contract_id, run });
    expect(a).toMatchObject({ status: "accepted", override_id: null, generated_scope: { condition: "proof", proof_id: older.proof_id } });
  });
});
