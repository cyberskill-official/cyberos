// T-TEAM01-12 deciding evidence, plan §6 row 61 under plan v0.22 (AC-61, AC-TEAM-03 second exception; spec REQ-TEAM-04 as restated by
// SPEC v0.17, DEC-335 answer 12; migration 0141): a run named by a delivery version awaits a proof while that version has no proof
// that counts (counted_proof), in every case. The dead end of full separation: the evidence reviewer submitted the version and
// recorded a pass proof of a run another member created; that proof does not count, so Gate 2 is refused as before, the delivery page
// shows it as not counted with its reason, and that evidence reviewer is offered no control and no home item. Once S designates
// another member, that member is offered both, records the proof, and Gate 2 counts it, while the former evidence reviewer is still
// offered neither, also when designated again; a member who proved by direct request before being designated is offered both once
// designated. proof_offered is the one function delivery_view's can_prove and resume_view's proof item call; record_proof still
// accepts the former evidence reviewer's direct request.
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, U, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";
import { REVIEWER_REFUSAL_TEXT } from "@/domain/team";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });

type NamedRun = { id: string; proof: { verdict: string } | null; uncounted_proof: { verdict: string; reason: string | null } | null; can_prove: boolean; reviewer_refusal: string | null };
const named = async (delivery: string, run: string, actor: string) =>
  ((await t.rpc("delivery_view", [delivery, actor])).submissions[0].named_runs as NamedRun[]).find((r) => r.id === run)!;
const proofItem = async (project: string, run: string, actor: string) => {
  const v = await t.rpc("resume_view", [actor]);
  const waiting = (v.projects as Array<{ project_id: string; waiting: Array<{ kind: string; detail: string }> }>).find((p) => p.project_id === project)?.waiting ?? [];
  // the item names the run as the delivery page does, never by its id (0224): run_name of the run for a version that names it
  const names = (await db.query<{ n: string }>(`select run_name($1, sr.submission_id) as n from submission_runs sr where sr.run_manifest_id = $1`, [run])).rows.map((r) => r.n);
  return waiting.some((w) => w.kind === "proof" && names.some((n) => w.detail.startsWith(n)) && !w.detail.includes(run.slice(0, 8)));
};
const offered = async (run: string, sub: { id: string }, actor: string) =>
  (await t.one<{ o: boolean }>(`select proof_offered($1, $2, $3) as o`, [run, sub.id, actor])).o;
/** Both places that offer the proof, for one actor: [the delivery page's control, the home item]. */
const both = async (project: string, delivery: string, run: string, actor: string) => [(await named(delivery, run, actor)).can_prove, await proofItem(project, run, actor)];

/** Four people (full separation): A approves, B is the evidence reviewer and submits the version, D created the run and contributed;
 *  B records a pass proof of D's run, which does not count (B submitted the version). C is a member. */
async function deadEnd() {
  const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person();
  const { project, pkg } = await t.project(A, [B, C, D]);
  await t.designate(project, B);
  const rev = await t.revision(pkg, D);
  await t.approve(rev, A);
  const k = await t.generated(project, rev, A);
  const run = await t.run(k, rev, D);
  const sub = await t.submit(pkg, rev, B, { declared: [D], runs: [run] });
  expect(await t.one(`select team_case($1)->>'case' as c`, [pkg])).toEqual({ c: "full" });
  const bProof = await t.prove(run, B);
  return { A, B, C, D, project, pkg, rev, k, run, sub, bProof };
}

describe("full separation: the run awaits the proof that counts (row 61's dead end; T-TEAM01-12)", () => {
  it("the evidence reviewer's uncounted proof: Gate 2 refused as before, the proof shown as not counted, that reviewer offered nothing", async () => {
    const { A, B, C, D, project, k, run, sub, bProof } = await deadEnd();
    expect(await t.counted(run, sub)).toBeNull();
    expect(await t.one(`select run_reviewer_proof($1) as r`, [run])).toEqual({ r: bProof.proof_id });   // still names the proof shown
    expect(await named(sub.delivery, run, B)).toMatchObject({ proof: null, uncounted_proof: { verdict: "pass", reason: "submitter" }, can_prove: false });
    for (const x of [A, B, C, D]) expect(await both(project, sub.delivery, run, x)).toEqual([false, false]);
    expect(await offered(run, sub, B)).toBe(false);
    // refused as before: the proof part of the refusal, beside the assessment nobody could record (B submitted, A approves)
    await expect(t.accept(sub, A, { contract: k.contract_id, run })).rejects.toThrow(
      /^ERR_UNPROCESSABLE: \[[^\]]+\] .*(?:Detail: |: )not acceptable: \[sdd:criterion_not_assessed\] criterion AC-1 not yet assessed; generated scope \(AC-42\): the regeneration checks lack an independent assessment \(by the project's evidence reviewer, who is neither a declared contributor nor the submitter\)$/);
    // record_proof unchanged: B's direct request is still stored, and still does not count
    expect((await t.prove(run, B)).status).toBe("pass");
    expect(await t.counted(run, sub)).toBeNull();
  });

  it("S designates another member: that member is offered the control and the item, records the proof, and Gate 2 counts it; the former evidence reviewer is offered neither", async () => {
    const { A, B, C, project, k, run, sub } = await deadEnd();
    await t.designate(project, C);
    expect(await both(project, sub.delivery, run, C)).toEqual([true, true]);
    expect(await offered(run, sub, C)).toBe(true);
    expect(await both(project, sub.delivery, run, B)).toEqual([false, false]);
    await t.assess(sub, C);
    const p = await t.prove(run, C);
    expect(await t.counted(run, sub)).toBe(p.proof_id);
    expect(await named(sub.delivery, run, C)).toMatchObject({ proof: { verdict: "pass" }, uncounted_proof: null, can_prove: false });
    for (const x of [B, C]) expect(await both(project, sub.delivery, run, x)).toEqual([false, false]);
    expect(await t.accept(sub, A, { contract: k.contract_id, run })).toMatchObject({ status: "accepted", override_id: null,
      generated_scope: { condition: "proof", proof_id: p.proof_id } });
  });

  it("a member who proved by direct request before being designated is offered both once designated", async () => {
    const { B, C, project, run, sub } = await deadEnd();
    await t.prove(run, C);                                              // C is no evidence reviewer yet: stored, does not count
    expect(await t.counted(run, sub)).toBeNull();
    expect(await both(project, sub.delivery, run, C)).toEqual([false, false]);
    await t.designate(project, C);
    expect(await both(project, sub.delivery, run, C)).toEqual([true, true]);
    const p = await t.prove(run, C);
    expect(await t.counted(run, sub)).toBe(p.proof_id);
    expect(await both(project, sub.delivery, run, B)).toEqual([false, false]);
  });

  it("the former evidence reviewer designated again is still offered neither: they recorded, as the evidence reviewer of its time, a proof that does not count", async () => {
    const { B, C, project, run, sub } = await deadEnd();
    await t.designate(project, C);
    await t.designate(project, B);
    expect(await both(project, sub.delivery, run, B)).toEqual([false, false]);
    expect(await both(project, sub.delivery, run, C)).toEqual([false, false]);   // no longer the evidence reviewer
  });

  it("two versions: once the latest version has a proof that counts, the superseded version's row offers no control (review round 3 M-1)", async () => {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person(); const E = await t.person();
    const { project, pkg } = await t.project(A, [B, C, D, E]);
    const rev = await t.revision(pkg, D);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, D);
    const v1 = await t.submit(pkg, rev, C, { declared: [D], runs: [run] });
    const v2 = await t.submit(pkg, rev, D, { declared: [D], runs: [run], delivery: v1.delivery });
    await t.designate(project, C);
    const p = await t.prove(run, C);                                   // counts for v2; not for v1, which C submitted
    expect([await t.counted(run, v2), await t.counted(run, v1)]).toEqual([p.proof_id, null]);
    await t.designate(project, B);
    const rows = (await t.rpc("delivery_view", [v1.delivery, B])).submissions as Array<{ id: string; named_runs: NamedRun[] }>;
    const row = (sub: { id: string }) => rows.find((s) => s.id === sub.id)!.named_runs.find((r) => r.id === run)!;
    expect(row(v2)).toMatchObject({ proof: { verdict: "pass" }, can_prove: false });
    expect(row(v1)).toMatchObject({ proof: null, can_prove: false });
    expect([await offered(run, v1, B), await offered(run, v2, B), await proofItem(project, run, B)]).toEqual([false, false, false]);
  });

  /** Full separation: A approves; B, C, D, E are members; D created the run and contributed. */
  async function fiveRun() {
    const A = await t.person(); const B = await t.person(); const C = await t.person(); const D = await t.person(); const E = await t.person();
    const { project, pkg } = await t.project(A, [B, C, D, E]);
    const rev = await t.revision(pkg, D);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, D);
    return { A, B, C, D, E, project, pkg, rev, k, run };
  }
  const rowOf = async (sub: { id: string; delivery: string }, run: string, actor: string) =>
    ((await t.rpc("delivery_view", [sub.delivery, actor])).submissions as Array<{ id: string; named_runs: NamedRun[] }>)
      .find((s) => s.id === sub.id)!.named_runs.find((r) => r.id === run)!;
  const proofItems = async (project: string, actor: string) =>
    ((await t.rpc("resume_view", [actor])).projects as Array<{ project_id: string; waiting: Array<{ kind: string; href: string }> }>)
      .find((p) => p.project_id === project)?.waiting.filter((w) => w.kind === "proof").map((w) => w.href) ?? [];

  it("a run named by two deliveries: the delivery whose version has no proof that counts still offers the control and the home item (review round 4 H-1)", async () => {
    const { B, C, D, E, project, pkg, rev, run } = await fiveRun();
    const x = await t.submit(pkg, rev, C, { declared: [D], runs: [run] });
    const y = await t.submit(pkg, rev, E, { declared: [D], runs: [run] });
    expect(x.delivery).not.toBe(y.delivery);
    await t.designate(project, C);
    const p = await t.prove(run, C);                                   // counts for Y; not for X, which C submitted
    expect([await t.counted(run, y), await t.counted(run, x)]).toEqual([p.proof_id, null]);
    await t.designate(project, B);
    expect(await rowOf(y, run, B)).toMatchObject({ proof: { verdict: "pass" }, can_prove: false });
    expect(await rowOf(x, run, B)).toMatchObject({ proof: null, can_prove: true });
    const items = await proofItems(project, B);
    expect(items).toHaveLength(1);
    expect(items[0]).toContain(`/deliveries/${x.delivery}`);
    const q = await t.prove(run, B);
    expect(await t.counted(run, x)).toBe(q.proof_id);                 // the run's newest proof by its evidence reviewer: Y counts it too
    expect([(await rowOf(x, run, B)).can_prove, await proofItems(project, B)]).toEqual([false, []]);
  });

  it("the latest version accepted at Gate 2: the superseded version's row offers no control (review round 4 M-1)", async () => {
    const { A, B, C, D, project, pkg, rev, k, run } = await fiveRun();
    const v1 = await t.submit(pkg, rev, C, { declared: [D], runs: [run] });
    const v2 = await t.submit(pkg, rev, D, { declared: [D], runs: [run], delivery: v1.delivery });
    await t.designate(project, C);
    const p = await t.prove(run, C);
    await t.assess(v2, C);
    expect(await t.accept(v2, A, { contract: k.contract_id, run })).toMatchObject({ status: "accepted" });
    await t.designate(project, B);
    expect(await rowOf(v1, run, B)).toMatchObject({ proof: null, can_prove: false });
    expect(await rowOf(v2, run, B)).toMatchObject({ proof: { verdict: "pass" }, can_prove: false });
    expect([await offered(run, v1, B), await proofItems(project, B)]).toEqual([false, []]);
    expect(await t.counted(run, v2)).toBe(p.proof_id);
  });

  it("the owner removes members so the project's case drops to two: the full package's superseded row still offers no control (state audit M-1, 0142)", async () => {
    const { A, B, C, D, E, project, pkg, rev, k, run } = await fiveRun();
    const v1 = await t.submit(pkg, rev, C, { declared: [D], runs: [run] });
    const v2 = await t.submit(pkg, rev, D, { declared: [D], runs: [run], delivery: v1.delivery });
    await t.designate(project, C);
    await t.prove(run, C);                                             // counts for v2; not for v1, which C submitted
    await t.assess(v2, C);
    expect(await t.accept(v2, A, { contract: k.contract_id, run })).toMatchObject({ status: "accepted" });
    await t.designate(project, B);
    for (const x of [C, D, E]) await t.rpc("remove_member_by_owner", [project, x, U.stephen, rid()]);
    expect(await t.one(`select team_case($1)->>'case' as pkg, project_team_case($2)->>'case' as proj, proof_write_rule($3, $4)->>'case' as rule`,
      [pkg, project, run, B])).toEqual({ pkg: "full", proj: "two", rule: "two" });
    expect(await rowOf(v1, run, B)).toMatchObject({ proof: null, can_prove: false });
    expect([await offered(run, v1, B), await offered(run, v2, B), await proofItems(project, B)]).toEqual([false, false, []]);
  });

  it("one run named by a full and a two-person package: the full package's row offers the run's creator nothing, the two-person row offers the control and the item (PR #617 review M-1, 0142)", async () => {
    const A = await t.person(); const B = await t.person(); const D = await t.person(); const E = await t.person();
    const { project, pkg } = await t.project(A, [B, D, E]);
    const rev = await t.revision(pkg, D);
    await t.approve(rev, A);
    const k = await t.generated(project, rev, A);
    const run = await t.run(k, rev, D);                                 // D created the run
    const vFull = await t.submit(pkg, rev, B, { declared: [D], runs: [run] });
    for (const x of [B, E]) await t.rpc("remove_member_by_owner", [project, x, U.stephen, rid()]);
    const pkg2 = (await t.rpc("create_package", [project, "Second", A, rid()])).package_id as string;
    const rev2 = await t.revision(pkg2, D);
    await t.approve(rev2, A);
    // a contract is approved for one revision (T-STATE02-04, AC-95), so the second package names the run in its first version, and a
    // run of its own contract in the next one
    const vOther = await t.submit(pkg2, rev2, D, { declared: [D], runs: [run] });
    await t.designate(project, D);
    expect(await t.one(`select team_case($1)->>'case' as p1, team_case($2)->>'case' as p2, proof_write_rule($3, $4)->>'case' as rule`,
      [pkg, pkg2, run, D])).toEqual({ p1: "full", p2: "two", rule: "two" });
    expect([(await rowOf(vFull, run, D)).can_prove, await offered(run, vFull, D)]).toEqual([false, false]);
    expect([(await rowOf(vOther, run, D)).can_prove, await offered(run, vOther, D), await proofItems(project, D)]).toEqual([false, false, []]);
    const own = await t.run(await t.generated(project, rev2, A), rev2, D);
    const vTwo = await t.submit(pkg2, rev2, D, { declared: [D], runs: [run, own], delivery: vOther.delivery });
    expect([(await rowOf(vTwo, own, D)).can_prove, await offered(own, vTwo, D), (await rowOf(vTwo, run, D)).can_prove]).toEqual([true, true, false]);
    const items = await proofItems(project, D);
    expect(items).toHaveLength(1);
    expect(items[0]).toContain(`/deliveries/${vTwo.delivery}`);
    const p = await t.prove(run, D); const q = await t.prove(own, D);
    expect([await t.counted(run, vTwo), await t.counted(run, vFull), await t.counted(own, vTwo)]).toEqual([p.proof_id, null, q.proof_id]);
    expect([await offered(run, vFull, D), await offered(own, vTwo, D), await proofItems(project, D)]).toEqual([false, false, []]);   // review L-2
  });

  // T-V047-01, item C (revision v0.47; AC-61, AC-TEAM-03, REQ-TEAM-04): nobody is offered a proof that Gate 2 does not count
  it.each(["submitter", "declared", "approver", "creator"] as const)("the evidence reviewer is the %s and has recorded no proof: no control and no item, the reason is given to each reader, and a direct request is as before", async (who) => {
    const { A, B, C, D, E, project, pkg, rev, k, run } = await fiveRun();
    await t.designate(project, who === "creator" ? D : B);
    const sub = await t.submit(pkg, rev, who === "submitter" ? B : E, { declared: who === "declared" ? [B] : [C], runs: [run] });
    if (who === "approver") {   // appoint_approver refuses this, so only a GOD act that sets aside sdd:separation_of_duties gives this state
      await t.q(`update approver_assignments set effective_to = now() where project_id = $1 and effective_to is null`, [project]);
      await t.q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $3)`, [project, B, U.stephen]);
    }
    const reviewer = who === "creator" ? D : B;
    expect(await t.one(`select evidence_reviewer_at($1, now()) as r`, [project])).toEqual({ r: reviewer });
    expect(await offered(run, sub, reviewer)).toBe(false);
    for (const x of [A, B, C, D, E]) {
      expect(await both(project, sub.delivery, run, x)).toEqual([false, false]);
      expect((await named(sub.delivery, run, x)).reviewer_refusal).toBe(who);
    }
    // record_proof does not change: it stores the proof, and refuses the run's creator only
    if (who === "creator") await expect(t.prove(run, D)).rejects.toThrow(/ERR_/);
    else { await t.prove(run, B); expect(await t.counted(run, sub)).toBeNull(); expect(await t.proofBlockers(sub, k, run)).toHaveLength(1); }
    // another evidence reviewer whose own proof can count: both are offered, the reason ends, and Gate 2 counts the proof
    if (who === "approver") {   // E submitted this version: refused too, for another reason
      await t.designate(project, E); expect((await named(sub.delivery, run, A)).reviewer_refusal).toBe("submitter");
    }
    const able = { submitter: E, declared: C, approver: A, creator: B }[who];   // A is a member after B became the approver
    await t.designate(project, able);
    expect(await both(project, sub.delivery, run, able)).toEqual([true, true]);
    expect((await named(sub.delivery, run, able)).reviewer_refusal).toBeNull();
    const p = await t.prove(run, able);
    expect(await t.counted(run, sub)).toBe(p.proof_id);
    expect(await both(project, sub.delivery, run, able)).toEqual([false, false]);
  });
  it("an evidence reviewer whose proof counts, no evidence reviewer, and a decided version: no reason is given", async () => {
    const { A, B, C, project, pkg, rev, k, run } = await fiveRun();
    const sub = await t.submit(pkg, rev, C, { runs: [run] });
    expect((await named(sub.delivery, run, A)).reviewer_refusal).toBeNull();                     // nobody is designated
    await t.designate(project, B);
    expect(await named(sub.delivery, run, B)).toMatchObject({ reviewer_refusal: null, can_prove: true });
    await t.prove(run, B); await t.assess(sub, B); await t.accept(sub, A, { contract: k.contract_id, run });
    await t.designate(project, C);
    expect(await named(sub.delivery, run, A)).toMatchObject({ proof: { verdict: "pass" }, reviewer_refusal: null });
    // who becomes the approver after the decision does not change what counted (REQ-ACC-07). The assignment is written as above
    await t.q(`update approver_assignments set effective_to = now() where project_id = $1 and effective_to is null`, [project]);
    await t.q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $3)`, [project, B, U.stephen]);
    expect((await t.one<{ r: string | null }>(`select proof_person_refusal($1, $2, $3) as r`, [run, sub.id, B])).r).toBeNull();
    expect(await named(sub.delivery, run, A)).toMatchObject({ proof: { verdict: "pass" }, uncounted_proof: null });
  });
  it("one function gives the reasons, and Gate 2, the offer and the page read it; team.ts has a sentence for each", async () => {
    const def = async (f: string) => (await t.one<{ d: string }>(`select pg_get_functiondef(oid) as d from pg_proc where proname = $1`, [f])).d;
    expect([...(await def("proof_person_refusal")).matchAll(/then '([a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual(Object.keys(REVIEWER_REFUSAL_TEXT.reasons).sort());
    for (const f of ["generation_proof_assessor_ok", "proof_offered", "delivery_view"]) expect(await def(f)).toMatch(/proof_person_refusal\(/);
    const grants = await t.q<{ g: string }>(`select grantee as g from information_schema.routine_privileges where routine_name = 'proof_person_refusal'`);
    expect(grants.map((g) => g.g).filter((g) => ["anon", "authenticated", "service_role", "PUBLIC"].includes(g))).toEqual([]);
  });

  // review of the third join, L-1 and L-2 (0269): counted_proof has one comparison for each team case, so each case is run. PGlite has one
  // connection, so the row is written as record_proof writes it when its transaction starts before the decision and waits for it.
  // audit4_races.test.ts runs the race itself on PostgreSQL
  it.each(["one", "two", "full"] as const)("team case %s: a proof that starts before the decision and is recorded after it does not count, and one recorded before it counts", async (people) => {
    const A = await t.person(); const others = people === "one" ? [] : people === "two" ? [await t.person()] : [await t.person(), await t.person(), await t.person()];
    const [B, C, D] = people === "full" ? others : [others[0] ?? A, others[0] ?? A, others[0] ?? A];   // B proves, C submits, D contributes
    const { project, pkg } = await t.project(A, others);
    if (people !== "one") await t.designate(project, B);
    const rev = await t.revision(pkg, D);
    if (people === "one") await t.independentReview(project, rev, A);
    await t.approve(rev, A);
    expect(await t.one(`select team_case($1)->>'case' as c`, [pkg])).toEqual({ c: people });
    const k = await t.generated(project, rev, A); const late = await t.run(k, rev, D); const early = await t.run(k, rev, D);
    const sub = await t.submit(pkg, rev, C, { declared: [D], runs: [late, early] });
    const p = await t.prove(early, B);
    await t.assess(sub, B);
    if (people === "one") await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
    expect(await t.accept(sub, A)).toMatchObject({ status: "accepted" });   // the decision cites no run
    expect(await t.one(`insert into proofs (project_id, run_manifest_id, kind, verdict, assessed_by, created_at)
      select $1, $2, 'clean-regeneration', 'pass', $3, d.decided_at - interval '1 millisecond' from decisions d where d.submission_id = $4 and d.gate = 2
      returning created_at < recorded_at as waited`, [project, late, B, sub.id])).toEqual({ waited: true });
    expect([await t.counted(late, sub), await t.counted(early, sub)]).toEqual([null, p.proof_id]);
  });

  it("only the service role may ask proof_offered", async () => {
    const grants = await t.q<{ g: string }>(`select grantee as g from information_schema.routine_privileges where routine_name = 'proof_offered' order by grantee`);
    expect(grants.map((g) => g.g)).toContain("service_role");
    expect(grants.map((g) => g.g).filter((g) => ["anon", "authenticated", "PUBLIC"].includes(g))).toEqual([]);
  });
});
