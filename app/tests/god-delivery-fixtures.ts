// The states of a delivery for the tests of GOD acts at Gate 2 (tests/god_verdict_decisions.test.ts, tests/god_gate2_rule.test.ts and tests/god_gate2_sequences.test.ts):
// each state in which gate2_accept raises other codes. Synthetic data only.
import { U } from "./db";
import { rid } from "./team-fixtures";
import { act, db, f, one, q, refusal, rpc, SESSION } from "./god-verdict-fixtures";

export const S = U.stephen; export type Sub = { id: string; sha: string; delivery: string }; export type Obj = Record<string, unknown>;
export const HAND = { applies: false, changed_units: ["app/src/hand.ts"] };
export const version = (project: string) => rpc("coverage_inventory_version", [project]) as Promise<string>;
export const projectOf = async (sub: Sub) => (await one<{ p: string }>(`select project_id as p from submissions where id = $1`, [sub.id])).p;
export const row = async (sql: string, p: unknown[] = []) => (await one<{ id: string }>(sql, p)).id;
/** Three members and an approved revision, and one delivered version: the evidence and its assessment as given. */
/** `bare`: the project has no delivery yet, so an act on the project shows only the conditions of the delivery that the test adds. */
export const base = async (o: { approver?: string; submitter?: string; declared?: string[]; verdict?: string; bare?: boolean } = {}) => {
  const [m, e, x] = [await f.person(), await f.person(), await f.person()]; const approver = o.approver ?? S; const { project, pkg } = await f.project(approver, [m, e, x]);
  const rev = await f.revision(pkg, m); await f.approve(rev, approver); const sub: Sub = o.bare ? { id: "", sha: "", delivery: "" } : await f.submit(pkg, rev, m, { declared: o.declared }); await f.designate(project, e);
  if (!o.bare && o.verdict !== "none") await f.assess(sub, e, o.verdict ?? "satisfied");
  return { project, pkg, rev, sub, m, e, x, scope: HAND as Obj };
};
export const override = (project: string, rule: string, kind: string, on: { id: string; sha: string }) => row(`insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
  values ($1, $2, $3, $4, $5, $6, 'r', $7) returning id`, [project, rule, kind, on.id, on.sha, S, rid()]);
export const raw = async (sql: string, p: unknown[]) => { await db.exec("set local session_replication_role = replica"); await q(sql, p); await db.exec("set local session_replication_role = origin"); };
/** The codes that gate2_accept itself raises for this holder: the act names one more code after each refusal, until it applies. */
export async function raisedByGate2(who: string, sub: Sub, scope: Obj): Promise<string[]> {
  const codes = [SESSION]; const args = { p_submission_sha256: sub.sha, p_generated_scope: { ...scope, coverage_version: await version(await projectOf(sub)) } };
  for (let i = 0; i < 12; i++) {
    const m = await refusal(() => act(who, "gate2_accept", codes, "submissions", sub.id, args)); if (m === null) return codes.sort();
    const c = /\[([^\]]+)\]/.exec(m)?.[1] ?? ""; if (!c || c === "core:input_shape" || codes.includes(c)) throw new Error(m);
    codes.push(c);
  }
  throw new Error("gate2_accept did not apply");
}
export type Case = { name: string; codes: string[]; condition?: string; make: (who: string) => Promise<{ sub: Sub; scope: Obj }> };
export const generated = async (o: { proof?: boolean; named?: boolean }) => {
  const b = await base({ bare: true }); const k = await f.generated(b.project, b.rev, S); const run = await f.run(k, b.rev, b.m); if (o.proof) await f.prove(run, b.e);
  const sub: Sub = await f.submit(b.pkg, b.rev, b.m, { runs: o.named === false ? [] : [run] }); await f.assess(sub, b.e);
  return { ...b, sub, run, contract: k.contract_id, scope: { applies: true, changed_units: ["app/src/gen/a.ts"], contract_id: k.contract_id, run_manifest_id: run } as Obj };
};
/** A run of this contract that made these files. */
export const runOf = async (k: Obj, rev: { sha: string }, by: string, files: string[], o: { outcome?: string; tasks?: string[]; commit?: string } = {}) => (await rpc("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration", JSON.stringify({ package: rev.sha }),
  JSON.stringify(o.tasks ? { tasks: o.tasks } : {}), "[]", "{}", "r", "ws", "{}", o.commit ?? "commit G", JSON.stringify(Object.fromEntries(files.map((x) => [x, "a".repeat(64)]))),
  JSON.stringify([{ check: "c", criterion: "AC-1", outcome: o.outcome ?? "pass", evidence: "r" }]), "[]", "[]", by, rid()])).run_manifest_id as string;
export const FILES = ["app/src/gen/a.ts", "app/src/gen/b.ts"];
/** A delivery that names two runs, and none of them proves the two files; `spare` is a run that does. `full`: the first run made the two files, and its check or its proof is as given. */
export const twoRuns = async (o: { full?: boolean; outcome?: string; proof?: string }) => {
  const b = await base({ bare: true }); const k = await f.generated(b.project, b.rev, S); const [x, y] = FILES;
  const runs = [await runOf(k, b.rev, b.m, o.full ? FILES : [x], { outcome: o.outcome }), await runOf(k, b.rev, b.m, o.full ? [x] : [y])]; const spare = await runOf(k, b.rev, b.m, FILES);
  await f.prove(runs[0], b.e, o.proof); await f.prove(runs[1], b.e); await f.prove(spare, b.e); const sub: Sub = await f.submit(b.pkg, b.rev, b.m, { runs }); await f.assess(sub, b.e);
  return { ...b, sub, runs, spare, contract: k.contract_id as string };
};
export const GATE2: Case[] = [
  { name: "each condition is met", codes: [], make: () => base() },
  { name: "the criterion is not assessed", codes: ["C-12"], make: () => base({ verdict: "none" }) },
  { name: "an open blocking finding", codes: ["C-12"], make: async () => { const b = await base(); await rpc("raise_finding", [b.sub.id, b.sub.sha, "blocking", null, "Not correct", b.x, rid()]); return b; } },
  { name: "the approver contributed and no member reviewed", codes: ["C-11"], make: () => base({ declared: [S] }) },
  { name: "the approver answered for the identity that submitted", codes: ["C-11"], make: async () => {
    const b = await base(); const a = (await rpc("register_service_identity", ["Agent", S, false, "agent", "2099-01-01T00:00:00Z", rid().replace(/-/g, "").repeat(2), S, rid(), "session"])).identity_id;
    await raw(`update submissions set submitter_id = $2 where id = $1`, [b.sub.id, a]); return b; } },
  { name: "one person and no independent review", codes: ["C-11", "team:independent_review_missing"], make: async () => {
    const { project, pkg } = await f.project(S); const rev = await f.revision(pkg, S); await f.independentReview(project, rev, S); await f.approve(rev, S);
    const sub: Sub = await f.submit(pkg, rev, S); await f.assess(sub, S); return { sub, scope: HAND }; } },
  { name: "the holder has a part in the delivery", codes: ["C-11"], make: async (who) => {
    const b = await base(); await raw(`update submissions set submitter_id = $2 where id = $1`, [b.sub.id, who]); return b; } },
  { name: "another approver, and the holder is no member", codes: ["C-06-membership", "sdd:not_approver"], make: async () => base({ approver: await f.person() }) },
  { name: "another approver, and the holder has a part", codes: ["C-06-membership", "C-11", "sdd:not_approver"], make: async (who) => {
    const b = await base({ approver: await f.person() }); await raw(`update submission_declarations set human_id = $2 where submission_id = $1`, [b.sub.id, who]); return b; } },
  { name: "a later version exists", codes: ["sdd:version_superseded"], make: async () => { const b = await base(); await f.submit(b.pkg, b.rev, b.m, { delivery: b.sub.delivery }); return b; } },
  { name: "a newer approved revision exists", codes: ["C-12", "sdd:revision_superseded"], make: async () => {
    const b = await base(); await f.approve(await f.revision(b.pkg, b.m, { predecessor: b.rev.id }), S); return b; } },
  { name: "two persons, and the other one is no member now", codes: ["C-11", "team:other_person_not_member"], make: async () => {
    const m = await f.person(); const { project, pkg } = await f.project(S, [m]); const rev = await f.revision(pkg, m); await f.approve(rev, S); const sub: Sub = await f.submit(pkg, rev, S); await f.designate(project, m); await f.assess(sub, m);
    await q(`update memberships set effective_to = clock_timestamp() + interval '1 second', ended_by = $3 where project_id = $1 and user_id = $2`, [project, m, S]); return { sub, scope: HAND }; } },
  { name: "a run outside the revision, which the row acknowledges", codes: [], make: async () => {
    const b = await base({ bare: true }); const k = await f.generated(b.project, b.rev, S);
    await rpc("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration", JSON.stringify({ package: b.rev.sha }), JSON.stringify({ tasks: ["T-9"] }), "[]", "{}", "r", "ws", "{}", "commit G",
      JSON.stringify({ "app/src/gen/a.ts": "a".repeat(64) }), JSON.stringify([{ check: "c", criterion: "AC-1", outcome: "pass", evidence: "r" }]), "[]", "[]", b.x, rid()]);
    const sub: Sub = await f.submit(b.pkg, b.rev, b.m); await f.assess(sub, b.e); return { sub, scope: HAND }; } },
  { name: "no accountable contributor", codes: ["C-12", "sdd:attribution_missing"], make: async () => {
    const b = await base(); await raw(`update submission_declarations set role = 'operator' where submission_id = $1`, [b.sub.id]); return b; } },
  { name: "the proof of generated scope", codes: [], condition: "proof", make: () => generated({ proof: true }) },
  { name: "generated scope with no proof", codes: ["C-12"], condition: "god_act", make: () => generated({}) },
  { name: "the run is not one that the delivery names", codes: ["sdd:run_not_named"], condition: "proof", make: () => generated({ proof: true, named: false }) },
];
