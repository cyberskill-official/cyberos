// T-TEAM01-07 deciding evidence, plan §6 row DAY-10 (REQ-TEAM-09, AC-DAY-10; ADR-013 point 10; migration 0128): the statement of the
// case a project's current members make (project_team_statement, members only) for one, two and three or more current members and
// with the setting on; each package whose case is higher listed with its case and reason; org_admin_view with the same, by identifier
// and never by title; and the property test: a seeded random sequence of additions, removals and declarations after which, for every
// package, the case shown equals the case team_case gives the gate, and Gate 1 enforces that case on a sample.
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, U, type Db } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
import type { HigherPackage, TeamCase, TeamStatementView } from "@/domain/team";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });
const statement = (project: string, actor: string) => t.rpc("project_team_statement", [project, actor]) as Promise<TeamStatementView>;
const adminTeam = async (project: string) =>
  ((await t.rpc("org_admin_view", [U.stephen])).projects as Array<{ project_id: string; team: TeamStatementView }>).find((p) => p.project_id === project)!.team;
const caseOf = async (pkg: string) => (await t.rpc("team_case", [pkg])).case as TeamCase;
const declare = async (pkg: string, human: string, actor: string) => {
  const r = await t.revision(pkg, actor, { declare: false, ready: false });
  await t.rpc("declare_contribution", [r.id, human, "authored", null, actor, rid()]);
};
const removeByOwner = (project: string, user: string) => t.rpc("remove_member_by_owner", [project, user, U.stephen, rid()]);

describe("the statement of the current members' case (REQ-TEAM-09)", () => {
  it("one person: one counted, case one, the approver named; no higher package", async () => {
    const A = await t.person();
    const { project } = await t.project(A);
    expect(await statement(project, A)).toMatchObject({ counted: 1, case: "one", full_separation_required: false, approver: expect.stringContaining("@example.test"), evidence_reviewer: null, packages: [] });
  });
  it("two people: two counted, case two, the approver and the evidence reviewer named", async () => {
    const A = await t.person(); const B = await t.person();
    const { project } = await t.project(A, [B]);
    await t.designate(project, B);
    const s = await statement(project, B);
    const email = async (u: string) => (await t.one<{ e: string }>(`select email as e from users where id = $1`, [u])).e;
    expect(s).toMatchObject({ counted: 2, case: "two", approver: await email(A), evidence_reviewer: await email(B), packages: [] });
  });
  it("three or more: full separation; with the setting on, every project is full and none is higher", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person();
    const big = await t.project(A, [B, C]);
    expect(await statement(big.project, C)).toMatchObject({ counted: 3, case: "full", full_separation_required: false });
    const solo = await t.person(); const one = await t.project(solo);
    const D = await t.person(); await declare(one.pkg, D, solo);   // a higher package while the setting is off
    expect((await statement(one.project, solo)).packages).toHaveLength(1);
    await t.setting(true);
    try {
      expect(await statement(one.project, solo)).toMatchObject({ counted: 1, case: "full", full_separation_required: true, packages: [] });
      expect(await adminTeam(one.project)).toMatchObject({ counted: 1, case: "full", full_separation_required: true, packages: [] });
    } finally { await t.setting(false); }
  });
  it("a non-member and a former member get not found", async () => {
    const A = await t.person(); const B = await t.person(); const X = await t.person();
    const { project } = await t.project(A, [B]);
    await expect(statement(project, X)).rejects.toThrow(/ERR_NOT_FOUND/);
    await removeByOwner(project, B);
    await expect(statement(project, B)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(t.rpc("project_team_statement", [project, null])).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

describe("the higher-case packages, with case and reason", () => {
  it("former members and declared non-members are counted and named as the reason; members see titles, S only identifiers", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person();
    const { project, pkg } = await t.project(A, [B, C]);
    const later = (await t.rpc("create_package", [project, "Hidden title 7", A, rid()])).package_id as string;
    await new Promise((r) => setTimeout(r, 5));   // the removal's end strictly after the package's creation (a shared clock tick is not "since")
    await removeByOwner(project, C);           // pkg and later: C is a former member and still counts
    await declare(later, D, A);                // later: D, never a member, declared
    const s = await statement(project, A);
    expect(s).toMatchObject({ counted: 2, case: "two" });
    expect(s.packages).toHaveLength(2);   // in creation order; two packages made within one clock tick tie, so compared as a set
    expect(s.packages).toEqual(expect.arrayContaining([
      { package_id: pkg, title: "Team package", case: "full", former_members: 1, declared_non_members: 0 },
      { package_id: later, title: "Hidden title 7", case: "full", former_members: 1, declared_non_members: 1 }]));
    const admin = await adminTeam(project);
    expect(admin.packages).toEqual(s.packages.map(({ title: _t, ...rest }) => rest));
    expect(JSON.stringify((await t.rpc("org_admin_view", [U.stephen])).projects)).not.toContain("Hidden title 7");
  });
  it("a member removed before a package was created does not count for it; declared they count as a declared non-member", async () => {
    const A = await t.person(); const B = await t.person();
    const { project } = await t.project(A, [B]);
    await removeByOwner(project, B);
    const fresh = (await t.rpc("create_package", [project, "After", A, rid()])).package_id as string;
    expect((await statement(project, A)).packages.map((p: HigherPackage) => p.package_id)).not.toContain(fresh);
    await declare(fresh, B, A);
    expect((await statement(project, A)).packages.find((p: HigherPackage) => p.package_id === fresh)).toMatchObject({ case: "two", former_members: 0, declared_non_members: 1 });
  });
});

// ---------- the property of plan row DAY-10 ----------
/** mulberry32: a small deterministic generator, so a failure replays with its seed. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const RANK: Record<TeamCase, number> = { one: 1, two: 2, full: 3 };

describe("property: for every package, the case shown is the case team_case gives the gate (plan §6 row DAY-10)", () => {
  it.each([1, 4, 7, 10])("seed %i: adds, removes and declares, compared after each step", async (seedValue) => {
    const rnd = prng(seedValue); const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
    const A = await t.person();
    const pool = [await t.person(), await t.person(), await t.person()];
    const { project, pkg } = await t.project(A);
    const packages = [pkg]; const log: string[] = []; const shownAtGate = new Set<TeamCase>();
    // the gate enforces the case shown: Gate 1 on the approver's own ready revision, with no review, refused by that case's rule
    const gateSample = async () => {
      const s = await statement(project, A);
      for (const p of packages) {
        const shown = s.packages.find((h) => h.package_id === p)?.case ?? s.case; shownAtGate.add(shown);
        const rev = await t.revision(p, A);
        const expected = shown === "one" ? /\[team:independent_review_missing\]/ : shown === "two" ? /\[team:other_person_not_member\]|review required/ : /review required — the approver contributed/;
        await expect(t.approve(rev, A), `${log.join("; ")} — gate of package ${packages.indexOf(p)} (${shown})`).rejects.toThrow(expected);
      }
    };
    const current = async () => (await t.q<{ u: string }>(`select user_id as u from memberships where project_id = $1 and effective_to is null`, [project])).map((r) => r.u);
    for (let step = 0; step < 30; step++) {
      const members = await current(); const outside = pool.filter((u) => !members.includes(u)); const removable = members.filter((u) => u !== A);
      const r = rnd();
      if (r < 0.25 && outside.length) { const u = pick(outside); await t.rpc("add_member", [project, u, A, rid()]); log.push(`add ${pool.indexOf(u)}`); }
      else if (r < 0.6 && removable.length) { const u = pick(removable); await removeByOwner(project, u); log.push(`remove ${pool.indexOf(u)}`); }
      else if (r < 0.75) { const p = pick(packages); const u = pick([A, ...pool]); await declare(p, u, A); log.push(`declare ${pool.indexOf(u)} on ${packages.indexOf(p)}`); }
      else { packages.push((await t.rpc("create_package", [project, `P${packages.length}`, A, rid()])).package_id as string); log.push("package"); }
      const s = await statement(project, A); const admin = await adminTeam(project);
      expect({ counted: admin.counted, case: admin.case }, log.join("; ")).toEqual({ counted: s.counted, case: s.case });
      expect(s.counted, log.join("; ")).toBe((await current()).length);
      for (const p of packages) {
        const gate = await caseOf(p);
        const higher = s.packages.find((h) => h.package_id === p);
        const shown = higher ? higher.case : s.case;
        expect(shown, `${log.join("; ")} — package ${packages.indexOf(p)}`).toBe(gate);
        expect(Boolean(higher), log.join("; ")).toBe(RANK[gate] > RANK[s.case]);
        if (higher) expect(higher.former_members + higher.declared_non_members, log.join("; ")).toBeGreaterThan(0);
        expect(admin.packages.find((h) => h.package_id === p)?.case ?? admin.case).toBe(gate);
      }
      if (step % 6 === 5) await gateSample();
    }
    expect([...shownAtGate].sort(), log.join("; ")).toEqual(["full", "one", "two"]);   // the sequence reached every case at a gate
  });
});
