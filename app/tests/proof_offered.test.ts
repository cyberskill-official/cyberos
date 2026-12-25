// T-STATE02-04 deciding evidence, plan row 95 (AC-95; spec REQ-J01-05, REQ-J05-08, REQ-SRC-08, REQ-SRC-09; migration proof_contract).
// One function, proof_contract_refusal, says whether a run's generation contract is approved for the delivered revision. The delivery
// page's control, the proof queue, the contracts offered for the acceptance and Gate 2 all read it. Before the migration a proof was
// offered for a run whose contract Gate 2 refuses. A proof by direct request is stored in each case (AC-61).
import { describe, it, expect, beforeAll } from "vitest";
import { open, seed, U, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";
import { PROOF_CONTRACT_REFUSALS } from "@/domain/source";

let db: Db;
const t = teamFixtures(() => db);
beforeAll(async () => { db = await open(); await seed(db); });
type Contract = { contract_id: string; contract_sha256: string };
let n = 0;
const contract = (project: string, revision: string | null, by: string) =>
  t.rpc("create_generation_contract", [project, revision, `k-${++n}`, "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]",
    JSON.stringify([{ check: "c", criterion: "AC-1" }]), by, rid()]) as Promise<Contract>;
/** A contract that a person who is not the approver bound to a revision. create_generation_contract refuses it, so this is the state of a
 *  GOD act or of a row from before migration 0104. */
const boundBy = async (project: string, revision: string, by: string, frozen = true) =>
  t.one<Contract>(`insert into generation_contracts (project_id, revision_id, name, version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_by)
    select project_id, $2, name || ' copy', version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, case when $4 then now() end, $3 from generation_contracts where id = $1 returning id as contract_id, contract_sha256`,
    [(await contract(project, null, by)).contract_id, revision, by, frozen]);
const named = async (delivery: string, run: string, actor: string) =>
  ((await t.rpc("delivery_view", [delivery, actor])).submissions[0].named_runs as Array<{ id: string; can_prove: boolean; contract_refusal: string | null }>).find((r) => r.id === run)!;
const items = async (project: string, delivery: string, actor: string) =>
  ((await t.rpc("resume_view", [actor])).projects as Array<{ project_id: string; waiting: Array<{ kind: string; href: string }> }>)
    .find((p) => p.project_id === project)!.waiting.filter((w) => w.kind === "proof" && w.href.endsWith(delivery)).length;
/** The contracts that the delivery view offers for the acceptance. */
const forAcceptance = async (delivery: string, actor: string) =>
  ((await t.rpc("delivery_view", [delivery, actor])).submissions[0].generated_scope.contracts as Array<{ id: string }>).map((k) => k.id);

/** Four people (full separation): A approves, R is the evidence reviewer, D made the run and the delivery; two approved revisions. */
async function team() {
  const A = await t.person(); const R = await t.person(); const D = await t.person(); const C = await t.person();
  const { project, pkg } = await t.project(A, [R, D, C]); await t.designate(project, R);
  await t.rpc("record_coverage_unit", [project, "app/src/gen", "generated", "generated scope", "{}", "eligible", A, rid()]);
  const other = await t.revision((await t.rpc("create_package", [project, "Another package", A, rid()])).package_id, D); await t.approve(other, A);
  const rev = await t.revision(pkg, D); await t.approve(rev, A);
  return { A, R, D, C, project, pkg, other, rev };
}
const deliver = async (w: Awaited<ReturnType<typeof team>>, k: Contract) => {
  const run = await t.run(k, w.rev, w.D); const sub = await t.submit(w.pkg, w.rev, w.D, { runs: [run] }); return { run, sub };
};
const refusal = async (k: string | null, sub: { id: string }) => (await t.one<{ r: string | null }>(`select proof_contract_refusal($1, $2) as r`, [k, sub.id])).r;

describe("a proof is offered only where Gate 2 can count it (AC-95)", () => {
  it("a frozen contract that is not approved, and one bound to no revision or to another: no control, no item, not offered for the acceptance, refused by Gate 2; the proof by direct request is stored", async () => {
    const w = await team();
    for (const [what, revision, by, reason, blocker] of [
      ["not approved: bound by a member", w.rev.id, w.D, "not_approved", /approver/], ["bound to no revision", null, w.A, "other_revision", /revision/], ["bound to another revision", w.other.id, w.A, "other_revision", /revision/],
    ] as const) {
      const k = reason === "not_approved" ? await boundBy(w.project, w.rev.id, by) : await contract(w.project, revision, by); const { run, sub } = await deliver(w, k);
      expect([what, await refusal(k.contract_id, sub)]).toEqual([what, reason]);
      for (const x of [w.A, w.R, w.D, w.C]) {
        expect(await named(sub.delivery, run, x)).toMatchObject({ can_prove: false, contract_refusal: reason }); expect(await items(w.project, sub.delivery, x)).toBe(0);
      }
      expect(await forAcceptance(sub.delivery, w.A)).not.toContain(k.contract_id);
      const proof = await t.prove(run, w.R); expect(proof.status).toBe("pass"); expect(await t.count("proofs where id = $1", [proof.proof_id])).toBe(1);
      const blockers = await t.proofBlockers(sub, k, run); expect(blockers).toHaveLength(1); expect(blockers[0]).toMatch(blocker);
      expect(await named(sub.delivery, run, w.R)).toMatchObject({ can_prove: false, contract_refusal: reason });
      // the submitter is the evidence reviewer: another reviewer does not help here, so the page gives no reason about the reviewer (T-V047-01)
      await t.designate(w.project, w.D); expect(await named(sub.delivery, run, w.A)).toMatchObject({ contract_refusal: reason, reviewer_refusal: null }); await t.designate(w.project, w.R);
    }
  });
  it("a contract that the approver bound to the delivered revision: the control and the item for the evidence reviewer; the proof counts, and both end", async () => {
    const w = await team(); const k = await contract(w.project, w.rev.id, w.A); const { run, sub } = await deliver(w, k);
    expect(await refusal(k.contract_id, sub)).toBeNull(); expect(await forAcceptance(sub.delivery, w.A)).toContain(k.contract_id);
    expect(await named(sub.delivery, run, w.R)).toMatchObject({ can_prove: true, contract_refusal: null }); expect(await items(w.project, sub.delivery, w.R)).toBe(1);
    for (const x of [w.A, w.D, w.C]) { expect((await named(sub.delivery, run, x)).can_prove).toBe(false); expect(await items(w.project, sub.delivery, x)).toBe(0); }
    await t.prove(run, w.R); expect(await t.proofBlockers(sub, k, run)).toEqual([]);
    expect((await named(sub.delivery, run, w.R)).can_prove).toBe(false); expect(await items(w.project, sub.delivery, w.R)).toBe(0);
  });
  it("the approver of the time of the contract: a later approver change keeps an approved contract, and does not approve another one", async () => {
    const w = await team(); const own = await contract(w.project, w.rev.id, w.A); const byC = await boundBy(w.project, w.rev.id, w.C); const { run, sub } = await deliver(w, own);
    await new Promise((r) => setTimeout(r, 2)); await t.rpc("appoint_approver", [w.project, w.C, U.stephen, rid()]);
    expect([await refusal(own.contract_id, sub), await refusal(byC.contract_id, sub)]).toEqual([null, "not_approved"]);
    expect((await named(sub.delivery, run, w.R)).can_prove).toBe(true);
  });
  it("a contract that is missing, of another project or not frozen gives not_frozen; the reasons of the database are those of the screens", async () => {
    const w = await team(); const k = await contract(w.project, w.rev.id, w.A); const { run, sub } = await deliver(w, k); const v = await team();
    for (const id of [null, rid(), (await contract(v.project, v.rev.id, v.A)).contract_id, (await boundBy(w.project, w.rev.id, w.A, false)).contract_id]) expect(await refusal(id, sub)).toBe("not_frozen");
    expect((await t.proofBlockers(sub, { contract_id: rid() }, run))).toEqual(["generated scope (AC-42): the attached generation manifest is not a frozen generation contract of this project"]);
    const def = (await t.one<{ d: string }>(`select pg_get_functiondef('proof_contract_refusal(uuid, uuid)'::regprocedure) as d`)).d;
    expect([...def.matchAll(/then '([a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual(Object.keys(PROOF_CONTRACT_REFUSALS).sort());
  });
});

// Review of bd75992e4, H-1 (REQ-SRC-08, AC-59, AC-42): record_proof writes a new version of each unit of the proof and copies its
// classification. The approver did not choose that classification, so the version takes no unit out of generated scope.
describe("a proof takes no unit out of generated scope (REQ-SRC-08)", () => {
  const UNIT = "app/src/gen";
  const inScope = async (project: string) => (await t.rpc("generated_units_changed", [project, [`${UNIT}/a.ts`]])) as unknown as string[];
  const without = async (project: string, sub: { id: string; sha: string }, actor: string) => t.rpc("gate2_accept", [sub.id, sub.sha, actor, rid(), null,
    JSON.stringify({ applies: false, changed_units: [`${UNIT}/a.ts`], coverage_version: await t.rpc("coverage_inventory_version", [project]) })]);
  const latest = (project: string) => t.one<{ classification: string; last_proof_id: string | null; created_by: string }>(
    `select classification, last_proof_id, created_by from coverage_units where project_id = $1 and unit = $2 order by seq desc limit 1`, [project, UNIT]);
  const taken = (project: string, by: string) => t.one(`insert into coverage_units (project_id, unit, classification, rationale, created_by) values ($1, $2, 'transitional', 'written directly', $3) returning id`, [project, UNIT, by]);
  for (const verdict of ["pass", "fail"]) for (const units of [[UNIT], [UNIT, UNIT]]) {
    it(`one person: the approver's proof (${verdict}, the unit named ${units.length} time(s)) keeps the unit in scope, and Gate 2 refuses; the approver's own version takes it out`, async () => {
      const A = await t.person(); const { project, pkg } = await t.project(A); const rev = await t.revision(pkg, A);
      await t.independentReview(project, rev, A); await t.approve(rev, A);
      const k = await t.generated(project, rev, A); const run = await t.run(k, rev, A);
      const sub = await t.submit(pkg, rev, A, { runs: [run] }); await t.assess(sub, A); await t.independentReview(project, sub, A, "Reviewer Bot 2.1", "delivery");
      await taken(project, U.demo); expect(await inScope(project)).toEqual([UNIT]);
      await t.rpc("record_proof", [run, verdict, "checked", JSON.stringify(units), A, rid()]);
      expect(await latest(project)).toMatchObject({ classification: "transitional", created_by: A, last_proof_id: expect.any(String) });
      expect(await inScope(project)).toEqual([UNIT]);
      await expect(without(project, sub, A)).rejects.toThrow(/ERR_/);
      expect(await t.count("decisions where submission_id = $1", [sub.id])).toBe(0);
      // the approver's own version keeps the link to the proof, and it takes the unit out
      await new Promise((r) => setTimeout(r, 2));
      await t.rpc("record_coverage_unit", [project, UNIT, "transitional", "taken out by the approver", "{}", "eligible", A, rid()]);
      expect((await latest(project)).last_proof_id).not.toBeNull();
      expect(await inScope(project)).toEqual([]);
      expect(await without(project, sub, A)).toMatchObject({ status: "accepted" });
    });
  }
  for (const verdict of ["pass", "fail"]) it(`separate people: the evidence reviewer's proof (${verdict}) keeps the unit in scope, also when the evidence reviewer becomes the approver`, async () => {
    const x = await team(); const k = await contract(x.project, x.rev.id, x.A); const run = await t.run(k, x.rev, x.D);
    await taken(x.project, x.C); expect(await inScope(x.project)).toEqual([UNIT]);
    await t.rpc("record_proof", [run, verdict, "checked", JSON.stringify([UNIT]), x.R, rid()]);
    expect(await inScope(x.project)).toEqual([UNIT]);
    // the approver's proof, as a GOD act can record it: the row that record_proof writes, in one transaction
    await t.one(`with p as (insert into proofs (project_id, run_manifest_id, kind, verdict, assessed_by) values ($1, $2, 'clean-regeneration', $3, $4) returning id)
      insert into coverage_units (project_id, unit, classification, rationale, last_proof_id, created_by) select $1, $5, 'transitional', 'copied', p.id, $4 from p returning id`, [x.project, run, verdict, x.A, UNIT]);
    expect(await inScope(x.project)).toEqual([UNIT]);
    await new Promise((r) => setTimeout(r, 2));
    await t.rpc("record_coverage_unit", [x.project, UNIT, "excluded", "taken out by the approver", "{}", "eligible", x.A, rid()]);
    expect(await inScope(x.project)).toEqual([]);
  });
  // review of e858fbe20, L-5: coverage_units.last_proof_id has no foreign key, so a GOD act can delete the proof and leave the version
  for (const verdict of ["pass", "fail"]) it(`a GOD act deletes the approver's proof (${verdict}): the version that it wrote takes nothing out, and the approver's own version does`, async () => {
    const A = await t.person(); const { project, pkg } = await t.project(A); const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A); await t.approve(rev, A);
    const run = await t.run(await t.generated(project, rev, A), rev, A);
    await taken(project, U.demo); await t.rpc("record_proof", [run, verdict, "checked", JSON.stringify([UNIT]), A, rid()]);
    const proof = (await latest(project)).last_proof_id!;
    await db.query(`insert into god_holders (user_id, granted_by) select $1, $1 where not exists (select 1 from god_holders where user_id = $1 and effective_to is null)`, [U.stephen]);
    const act = await t.rpc("propose_god_act", ["god_delete", JSON.stringify(["core:record_immutable"]), "proofs", proof, await t.rpc("god_subject_sha256", ["proofs", proof]), "{}", null, null, U.stephen, rid()]);
    await t.rpc("approve_god_act", [act.act_id, act.statement_sha256, U.stephen, rid()]);
    expect(await t.count("proofs where id = $1", [proof])).toBe(0);
    expect(await latest(project)).toMatchObject({ classification: "transitional", last_proof_id: proof });
    expect(await inScope(project)).toEqual([UNIT]);
    await t.rpc("record_coverage_unit", [project, UNIT, "transitional", "taken out by the approver", "{}", "eligible", A, rid()]);
    expect(await latest(project)).toMatchObject({ classification: "transitional", last_proof_id: null });
    expect(await inScope(project)).toEqual([]);
  });
  it("the rule holds also when the time of a proof is the clock and not the start of the transaction", async () => {
    const A = await t.person(); const { project, pkg } = await t.project(A); const rev = await t.revision(pkg, A);
    await t.independentReview(project, rev, A); await t.approve(rev, A);
    const run = await t.run(await t.generated(project, rev, A), rev, A); await taken(project, U.demo);
    await db.query("begin");
    try {
      await db.query("alter table proofs alter column created_at set default clock_timestamp()"); await db.query("select pg_sleep(0.01)");
      await t.rpc("record_proof", [run, "fail", "checked", JSON.stringify([UNIT]), A, rid()]);
      const later = (await db.query(`select p.created_at > c.created_at as later from coverage_units c join proofs p on p.id = c.last_proof_id where c.project_id = $1`, [project])).rows;
      expect([later, await inScope(project)]).toEqual([[{ later: true }], [UNIT]]);
    } finally { await db.query("rollback"); }
  });
  // each writer of a unit version is known: a new one must say here if it is the approver's own choice
  it("only record_coverage_unit and record_proof write a version of a unit", async () => {
    const { rows } = await db.query<{ f: string }>(`select p.proname as f from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.prosrc ~* '(insert\\s+into|update|merge\\s+into)\\s+(public\\.)?coverage_units\\M' order by 1`);
    expect(rows.map((r) => r.f)).toEqual(["record_coverage_unit", "record_proof"]);
  });
});
