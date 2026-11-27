// T-TEAM01-01 deciding evidence, plan §6 row TEAM-05's first part (spec REQ-TEAM-01, AC-TEAM-05; ADR-013 point 1; migration 0121):
// team_case counts, for a package, every membership of its project whose end is unset or later than the package's creation, every
// human declared on its revisions and every human declared on its delivery versions; agents never; S and a GOD holder only when they
// are members. One, two or three and more people give one, two or full; the setting on gives full. project_team_case counts the
// current members only. Fixtures are raw rows (synthetic), so each membership's times are exact.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";
import type { TeamCaseView } from "@/domain/team";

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
  it("S and a GOD holder count only when they are members", async () => {
    const [a, g] = [await person(), await person()];
    await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [g, U.stephen]);
    const f = await fixture([{ u: a }]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "one", counted: [a] });   // S (U.stephen) created it and is no member
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [f.project, U.stephen]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "two", counted: sorted([a, U.stephen]) });
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [f.project, g, U.stephen]);
    expect(await teamCase(f.pkg)).toMatchObject({ case: "full", counted: sorted([a, U.stephen, g]) });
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
