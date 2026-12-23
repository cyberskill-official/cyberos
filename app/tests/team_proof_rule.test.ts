// T-TEAM01-08 (state audit of 992e423ba, M-1 and L-2; spec REQ-TEAM-04, REQ-TEAM-11; ADR-013 points 3 and 5; DEC-248 clauses 2 and
// 3; migration 0130): who may record a proof of a run now is one rule, proof_write_rule, asked by record_proof and by proof_offered
// (0141, T-TEAM01-12), which delivery_view (can_prove) and resume_view (the proof item) call, so a screen offers the control only to
// whom the guard allows; on full separation
// the guard and the screens answer as before (only the run's creator refused by the guard; the control offered to the current
// evidence reviewer who did not create the run and has no uncounted proof of it recorded as the evidence reviewer of its time,
// proof_offered, 0141). record_independent_review takes the gates' project lock before its approver check.
import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, seed, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });

const rule = async (run: string, actor: string) => (await t.one<{ r: { case: string; submission: string | null; refusal: string | null } }>(
  `select proof_write_rule($1, $2) as r`, [run, actor])).r;
const canProve = async (delivery: string, run: string, actor: string) => {
  const v = await t.rpc("delivery_view", [delivery, actor]);
  return (v.submissions[0].named_runs as Array<{ id: string; can_prove: boolean }>).find((r) => r.id === run)!.can_prove;
};
const proofItem = async (project: string, run: string, actor: string) => {
  const v = await t.rpc("resume_view", [actor]);
  const waiting = (v.projects as Array<{ project_id: string; waiting: Array<{ kind: string; detail: string }> }>).find((p) => p.project_id === project)?.waiting ?? [];
  // the item names the run as the delivery page does, never by its id (0224): run_name of the run for a version that names it
  const names = (await db.query<{ n: string }>(`select run_name($1, sr.submission_id) as n from submission_runs sr where sr.run_manifest_id = $1`, [run])).rows.map((r) => r.n);
  return waiting.some((w) => w.kind === "proof" && names.some((n) => w.detail.startsWith(n)) && !w.detail.includes(run.slice(0, 8)));
};

describe("one rule for who may prove a run now (M-1)", () => {
  it("a run named by versions of packages in different cases: the guard follows the current members' case; the full package's row offers the run's creator nothing (row 61, 0142)", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person();
    const { project, pkg } = await t.project(A, [B]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, B);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, B);                                   // B, the evidence reviewer, created the run
    await t.submit(pkg, rev, B, { runs: [run] });
    // a second package whose case is full: a declared contributor who is no member counts for it (REQ-TEAM-01)
    const pkg2 = (await t.rpc("create_package", [project, "Full package", A, rid()])).package_id as string;
    const rev2 = await t.revision(pkg2, B, { ready: false });
    await t.rpc("declare_contribution", [rev2.id, C, "authored", null, B, rid()]);
    await t.rpc("mark_ready", [rev2.id, rev2.sha, B, rid()]);
    await t.approve(rev2, A);
    const sub2 = await t.submit(pkg2, rev2, B, { runs: [run] });
    expect(await t.one(`select team_case($1)->>'case' as c`, [pkg2])).toEqual({ c: "full" });
    expect(await rule(run, B)).toEqual({ case: "two", submission: null, refusal: null });
    expect(await rule(run, A)).toMatchObject({ case: "two", refusal: "proof_not_allowed" });
    // the guard allows B; the full package's row offers B nothing, since B created the run (plan §6 row 61, never to the run's creator;
    // 0142, PR #617 review M-1), while B's home item stays, from the two-person package's row; A is refused by both
    expect([await canProve(sub2.delivery, run, B), await canProve(sub2.delivery, run, A)]).toEqual([false, false]);
    expect([await proofItem(project, run, B), await proofItem(project, run, A)]).toEqual([true, false]);
    await expect(t.prove(run, A)).rejects.toThrow(/\[team:proof_not_allowed\]/);
    expect((await t.prove(run, B)).status).toBe("pass");
  });
  it("full separation as before: the creator refused in prose; the control offered only to the evidence reviewer who did not create the run", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person();
    const { project, pkg } = await t.project(A, [B, C, D]);
    await t.designate(project, B);
    const rev = await t.revision(pkg, C);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const byC = await t.run(k, rev, C); const byB = await t.run(k, rev, B);
    const sub = await t.submit(pkg, rev, C, { runs: [byC, byB] });
    expect(await rule(byC, C)).toEqual({ case: "full", submission: sub.id, refusal: "creator" });
    expect(await rule(byC, D)).toMatchObject({ case: "full", refusal: null });
    expect([await canProve(sub.delivery, byC, B), await canProve(sub.delivery, byC, C), await canProve(sub.delivery, byC, D), await canProve(sub.delivery, byB, B)])
      .toEqual([true, false, false, false]);
    expect([await proofItem(project, byC, B), await proofItem(project, byC, D), await proofItem(project, byB, B)]).toEqual([true, false, false]);
    await expect(t.prove(byC, C)).rejects.toThrow(/^ERR_FORBIDDEN: \[[^\]]+\] .*(?:Detail: |: )the proof must be assessed independently of the run creator$/);
    await expect(t.prove(byB, B)).rejects.toThrow(/^ERR_FORBIDDEN: \[[^\]]+\] .*(?:Detail: |: )the proof must be assessed independently of the run creator$/);
    expect(await t.count(`proofs where run_manifest_id = any($1)`, [[byC, byB]])).toBe(0);
    const p = await t.prove(byC, B);
    expect([await canProve(sub.delivery, byC, B), await proofItem(project, byC, B)]).toEqual([false, false]);   // its proof counts
    expect(await t.one(`select run_reviewer_proof($1) as r`, [byC])).toEqual({ r: p.proof_id });
  });
  it("only the service role may ask the rule", async () => {
    const grants = await t.q<{ g: string }>(`select grantee as g from information_schema.routine_privileges where routine_name = 'proof_write_rule' order by grantee`);
    expect(grants.map((g) => g.g).filter((g) => ["anon", "authenticated", "PUBLIC"].includes(g))).toEqual([]);
  });
});

describe("record_independent_review takes the gates' project lock before its approver check (L-2)", () => {
  it("in its final definition, the project lock (no key update) comes before the package lock and the approver check", () => {
    const snap = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8");
    const body = /CREATE OR REPLACE FUNCTION public\.record_independent_review\([\s\S]*?end \$function\$;/.exec(snap)![0];
    const lock = body.indexOf("from projects where id = v_project for no key update");
    expect(lock).toBeGreaterThan(0);
    expect(lock).toBeLessThan(body.indexOf("from packages where id = v_package for share"));
    expect(lock).toBeLessThan(body.indexOf("is_current_approver(v_project, p_actor)"));
  });
});
