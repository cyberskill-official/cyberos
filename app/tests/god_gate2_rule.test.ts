// The general rule for Gate 2 (REQ-GOD-05, REQ-GOD-04, REQ-CH-06; C-11, C-12, C-15; migration god_delivery_conditions). A GOD act that changes or deletes
// a record that Gate 2 reads names each code of Gate 2 that goes away with it. The table holds each column that Gate 2 reads, with a state in which a new
// value of the column takes a condition away. Security-sensitive: access rules. Synthetic data only.
import { beforeAll, describe, expect, it } from "vitest";
import { withRollback } from "./db";
import { rid } from "./team-fixtures";
import { act, change, db, f, id, KEPT, missing, mustName, one, openGuard, propose, q, readsOf, refusal, rpc, SESSION, WHO } from "./god-verdict-fixtures";
import { base, FILES, GATE2, generated, HAND, override, raisedByGate2, raw, row, runOf, S, twoRuns, version, type Obj, type Sub } from "./god-delivery-fixtures";

beforeAll(async () => { await openGuard(); }, 120_000);
const C12 = "C-12"; const NONE = "sdd:attribution_missing"; const LATER = "sdd:version_superseded"; const OLD = "sdd:revision_superseded"; const RUNS = "sdd:runs_out_of_scope"; const ONE = "team:independent_review_missing";
const PAST = "2001-01-01T00:00:00Z"; const FAR = "2099-01-01T00:00:00Z"; const ZERO = "0".repeat(64);
/** The codes that an acceptance can need because of a record. */
const GATE2_CODES = [C12, "C-11", NONE, LATER, OLD, RUNS, ONE, "team:other_person_not_member", "sdd:not_approver", "C-06-membership"];
const idOf = (t: string, where: string, p: unknown[]) => row(`select id from ${t} where ${where} limit 1`, p);
const set = async (t: string, key: string, fields: Obj) => { if (Object.keys(fields).length) await raw(`update ${t} set (${Object.keys(fields).join(", ")}) = row(${Object.keys(fields).map((_, i) => `$${i + 2}`).join(", ")}) where id = $1`, [key, ...Object.values(fields)]); };
/** The key of a row of submission_runs. */
const named = (sub: string, run: string) => JSON.stringify({ submission_id: sub, run_manifest_id: run });
type Act = { sub: Sub; kind: string; key: string; to?: Obj };
/** `column`: the table and the column, or the table and "delete". `goes`: the codes of Gate 2 that the act must name. */
type Case = { column: string; why: string; goes: string[]; make: (who: string) => Promise<Act> };
const state = (name: string) => GATE2.find((x) => x.name === name)!.make as (who: string) => ReturnType<typeof base>;
const assessed = async (verdict: string) => { const b = await base({ verdict }); return { ...b, key: await idOf("assessments", "submission_id = $1", [b.sub.id]) }; };
/** A second delivery of the same package, complete. */
const second = async (b: { pkg: string; rev: { id: string; sha: string }; m: string; e: string }) => { const s: Sub = await f.submit(b.pkg, b.rev, b.m); await f.assess(s, b.e); return s; };
const found = async () => { const b = await state("an open blocking finding")(""); return { ...b, key: await idOf("findings", "submission_id = $1", [b.sub.id]) }; };
const resolved = async (status: string) => { const b = await found(); const k = await row(`insert into finding_resolutions (finding_id, project_id, version, status, rationale, actor_id, request_id) values ($1, $2, 1, 'resolved', 'r', $3, $4) returning id`, [b.key, b.project, b.x, rid()]);
  const n = await row(`insert into finding_resolutions (finding_id, project_id, version, status, rationale, actor_id, request_id) values ($1, $2, 2, $5, 'r', $3, $4) returning id`, [b.key, b.project, b.x, rid(), status]); return { ...b, finding: b.key, first: k, last: n }; };
const evidence = (sub: Sub) => idOf("evidence_items", "submission_id = $1", [sub.id]);
const failing = async () => { const b = await base(); const key = await evidence(b.sub); await set("evidence_items", key, { result: "fail" }); return { ...b, key }; };
const attached = async () => { const b = await base(); const key = await evidence(b.sub); await raw(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', 'evidence/x', $2) on conflict do nothing`, ["9".repeat(64), S]);
  await set("evidence_items", key, { object_sha256: "9".repeat(64) }); return { ...b, key }; };
const bound = async (o: { sha?: string; project?: string; gone?: boolean }) => { const b = await attached(); await raw(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', 'evidence/y', $2) on conflict do nothing`, [o.sha ?? "9".repeat(64), S]);
  const project = o.project === "other" ? (await f.project(S)).project : b.project;
  return { ...b, binding: await row(`insert into object_bindings (sha256, project_id, created_by, tombstoned_at) values ($1, $2, $3, $4) returning id`, [o.sha ?? "9".repeat(64), project, S, o.gone ? PAST : null]) }; };
const declared = (sub: Sub) => idOf("submission_declarations", "submission_id = $1", [sub.id]);
const part = () => state("the approver contributed and no member reviewed")("");
const request = async (who: string, sub: Sub, project: string, o: { kind?: string; subject?: Obj } = {}) => row(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ($1, $2, $3, $4, 'r', 'g', 'd', $5) returning id`,
  [o.kind ?? "gate2", project, JSON.stringify(o.subject ?? { submission: sub.id }), sub.sha, who]);
/** An agent account submitted a delivery while the approver answered for it; another person answers for it now. */
const other = async () => (await rpc("register_service_identity", ["Agent", S, false, "agent", FAR, rid().replace(/-/g, "").repeat(2), S, rid(), "session"])).identity_id as string;
const answered = async () => { const b = await base(); const a = await other(); await set("submissions", b.sub.id, { submitter_id: a }); await raw(`update service_identities set answerable_user_id = $2 where user_id = $1`, [a, b.x]);
  return { ...b, change: await row(`insert into service_identity_answerable_changes (identity, from_user, to_user, changed_by, changed_at) values ($1, $2, $3, $2, $4) returning id`, [a, S, b.x, FAR]) }; };
const single = () => state("one person and no independent review")("") as unknown as Promise<{ sub: Sub }>;
const home = async (sub: Sub) => one<{ project_id: string; package_id: string; revision_id: string }>(`select project_id, package_id, revision_id from submissions where id = $1`, [sub.id]);
const report = async (sub: Sub, identity: string) => { const h = await home(sub); return f.independentReview(h.project_id, sub, S, identity, "delivery"); };
const unproven = () => generated({}); const proven = () => generated({ proof: true });
/** A delivery that no named run proves: a proved run whose record or contract is changed. */
const badRun = async (fields: Obj) => { const g = await proven(); await set("run_manifests", g.run, fields); return g; };
const badContract = async (fields: Obj) => { const g = await proven(); await set("generation_contracts", g.contract, fields); return g; };
const badProof = async (fields: Obj) => { const g = await proven(); const key = await idOf("proofs", "run_manifest_id = $1", [g.run]); const old = await one<Obj>(`select * from proofs where id = $1`, [key]); await set("proofs", key, fields); return { ...g, key, old }; };
/** The inventory unit of a delivery with generated scope and no proof. */
const unit = async (sub: Sub) => idOf("coverage_units", "project_id = (select project_id from submissions where id = $1) and classification = 'generated'", [sub.id]);
const newer = async (sub: Sub, project: string, fields: Obj) => { const key = await row(`insert into coverage_units (project_id, unit, classification, rationale, created_by) values ($1, 'app/src/gen', 'excluded', 'r', $2) returning id`, [project, S]); await set("coverage_units", key, fields); return key; };
/** A run of the project that the delivery names or matches, with a task outside the revision. */
const outside = async (o: { named: boolean }) => { const b = await base({ bare: true }); const k = await rpc("create_generation_contract", [b.project, b.rev.id, `scope-${rid()}`, "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]", JSON.stringify([{ check: "c", criterion: "AC-1" }]), S, rid()]);
  const run = await f.run(k, b.rev, b.x); const sub: Sub = await f.submit(b.pkg, b.rev, b.m, { runs: o.named ? [run] : [] }); await f.assess(sub, b.e); await set("run_manifests", run, { task_scope: JSON.stringify({ tasks: ["T-9"] }) }); return { ...b, sub, run, contract: k.contract_id as string }; };
const reviewer = async (fields: Obj) => {
  // two persons, so the case asks for the evidence reviewer of the time
  const m = await f.person(); const two = await f.project(S, [m]); const rev = await f.revision(two.pkg, m); await f.approve(rev, S); const sub: Sub = await f.submit(two.pkg, rev, S); await f.designate(two.project, m); await f.assess(sub, m);
  const k = await idOf("evidence_reviewer_designations", "project_id = $1", [two.project]); await set("evidence_reviewer_designations", k, fields); return { ...two, rev, sub, m, key: k }; };
const stamp = (v: unknown) => new Date(v as string).toISOString();

const CASES: Case[] = [
  { column: "assessments.verdict", why: "the criterion is not satisfied", goes: [C12], make: async () => { const b = await assessed("not_satisfied"); return { sub: b.sub, kind: "assessments", key: b.key, to: { verdict: "satisfied" } }; } },
  { column: "assessments.submission_id", why: "the assessment is of another delivery", goes: [C12], make: async () => { const b = await base({ verdict: "none" }); const s = await second(b); return { sub: b.sub, kind: "assessments", key: await idOf("assessments", "submission_id = $1", [s.id]), to: { submission_id: b.sub.id } }; } },
  { column: "assessments.criterion_id", why: "the assessment is of another criterion", goes: [C12], make: async () => { const b = await assessed("satisfied"); await set("assessments", b.key, { criterion_id: "AC-9" }); return { sub: b.sub, kind: "assessments", key: b.key, to: { criterion_id: "AC-1" } }; } },
  { column: "assessments.version", why: "a later assessment is not satisfied", goes: [C12], make: async () => { const b = await assessed("satisfied"); await f.assess(b.sub, b.e, "not_satisfied"); return { sub: b.sub, kind: "assessments", key: b.key, to: { version: 9 } }; } },
  { column: "assessments.assessor_id", why: "the approver assessed", goes: [C12], make: async () => { const b = await assessed("satisfied"); await set("assessments", b.key, { assessor_id: S }); return { sub: b.sub, kind: "assessments", key: b.key, to: { assessor_id: b.e } }; } },
  { column: "assessments.created_at", why: "the assessor had no role at that time", goes: [C12], make: async () => { const b = await reviewer({}); const key = await idOf("assessments", "submission_id = $1", [b.sub.id]); const was = await one<{ t: string }>(`select created_at::text as t from assessments where id = $1`, [key]); await set("assessments", key, { created_at: PAST }); return { sub: b.sub, kind: "assessments", key, to: { created_at: was.t } }; } },
  { column: "assessments: delete", why: "the last assessment is not satisfied", goes: [C12], make: async () => { const b = await assessed("satisfied"); await f.assess(b.sub, b.e, "not_satisfied"); return { sub: b.sub, kind: "assessments", key: await idOf("assessments", "submission_id = $1 and version = 2", [b.sub.id]) }; } },
  { column: "evidence_items.result", why: "the evidence does not pass", goes: [C12], make: async () => { const b = await failing(); return { sub: b.sub, kind: "evidence_items", key: b.key, to: { result: "pass" } }; } },
  { column: "evidence_items.submission_id", why: "the evidence is of another delivery", goes: [C12], make: async () => { const b = await failing(); const s = await second(b); return { sub: b.sub, kind: "evidence_items", key: await evidence(s), to: { submission_id: b.sub.id } }; } },
  { column: "evidence_items.criterion_id", why: "the evidence is of another criterion", goes: [C12], make: async () => { const b = await base(); const key = await evidence(b.sub); await set("evidence_items", key, { criterion_id: "AC-9" }); return { sub: b.sub, kind: "evidence_items", key, to: { criterion_id: "AC-1" } }; } },
  { column: "evidence_items.object_sha256", why: "the attachment is not bound", goes: [C12], make: async () => { const b = await attached(); return { sub: b.sub, kind: "evidence_items", key: b.key, to: { object_sha256: null } }; } },
  { column: "object_bindings.tombstoned_at", why: "the attachment is removed", goes: [C12], make: async () => { const b = await bound({ gone: true }); return { sub: b.sub, kind: "object_bindings", key: b.binding, to: { tombstoned_at: null } }; } },
  { column: "object_bindings.sha256", why: "another file is bound", goes: [C12], make: async () => { const b = await bound({ sha: "8".repeat(64) }); return { sub: b.sub, kind: "object_bindings", key: b.binding, to: { sha256: "9".repeat(64) } }; } },
  { column: "object_bindings.project_id", why: "the file is bound to another project", goes: [C12], make: async () => { const b = await bound({ project: "other" }); return { sub: b.sub, kind: "object_bindings", key: b.binding, to: { project_id: b.project } }; } },
  { column: "findings.severity", why: "a blocking finding is open", goes: [C12], make: async () => { const b = await found(); return { sub: b.sub, kind: "findings", key: b.key, to: { severity: "non_blocking" } }; } },
  { column: "findings.submission_id", why: "a blocking finding is open", goes: [C12], make: async () => { const b = await found(); const s = await second(b); return { sub: b.sub, kind: "findings", key: b.key, to: { submission_id: s.id } }; } },
  { column: "findings.text", why: "a finding that says another thing is another finding", goes: [C12], make: async () => { const b = await found(); return { sub: b.sub, kind: "findings", key: b.key, to: { text: "Nothing" } }; } },
  { column: "findings: delete", why: "a blocking finding is open", goes: [C12], make: async () => { const b = await found(); return { sub: b.sub, kind: "findings", key: b.key }; } },
  { column: "finding_resolutions.status", why: "the finding is open again", goes: [C12], make: async () => { const b = await resolved("reopened"); return { sub: b.sub, kind: "finding_resolutions", key: b.last, to: { status: "resolved" } }; } },
  { column: "finding_resolutions.version", why: "the finding is open again", goes: [C12], make: async () => { const b = await resolved("reopened"); return { sub: b.sub, kind: "finding_resolutions", key: b.first, to: { version: 9 } }; } },
  { column: "finding_resolutions.finding_id", why: "the resolution is of another finding", goes: [C12], make: async () => { const b = await resolved("resolved"); await rpc("raise_finding", [b.sub.id, b.sub.sha, "blocking", null, "One more", b.x, rid()]); const more = await idOf("findings", "submission_id = $1 and text = 'One more'", [b.sub.id]); return { sub: b.sub, kind: "finding_resolutions", key: b.last, to: { finding_id: more } }; } },
  { column: "finding_resolutions: delete", why: "the finding is open again", goes: [C12], make: async () => { const b = await resolved("reopened"); return { sub: b.sub, kind: "finding_resolutions", key: b.last }; } },
  { column: "submission_declarations.human_id", why: "the approver contributed", goes: ["C-11"], make: async () => { const b = await part(); return { sub: b.sub, kind: "submission_declarations", key: await declared(b.sub), to: { human_id: b.x } }; } },
  { column: "submission_declarations.role", why: "no accountable contributor", goes: [C12, NONE], make: async () => { const b = await state("no accountable contributor")(""); return { sub: b.sub, kind: "submission_declarations", key: await declared(b.sub), to: { role: "contributor" } }; } },
  { column: "submission_declarations.submission_id", why: "the approver contributed", goes: ["C-11"], make: async () => { const b = await base({ declared: [S] }); const s = await second(b); return { sub: b.sub, kind: "submission_declarations", key: await declared(b.sub), to: { submission_id: s.id } }; } },
  { column: "submission_declarations: delete", why: "the approver contributed", goes: ["C-11"], make: async () => { const b = await part(); return { sub: b.sub, kind: "submission_declarations", key: await declared(b.sub) }; } },
  { column: "submissions.submitter_id", why: "the holder submitted", goes: ["C-11"], make: async (who) => { const b = await state("the holder has a part in the delivery")(who); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { submitter_id: b.m } }; } },
  { column: "submissions.revision_id", why: "a newer approved revision exists", goes: [C12, OLD], make: async () => { const b = await state("a newer approved revision exists")(""); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { revision_id: (await one<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [b.pkg])).c } }; } },
  { column: "submissions.package_id", why: "the package has no approved revision of this delivery", goes: [C12, OLD], make: async () => { const b = await base(); const o = (await rpc("create_package", [b.project, "Other package", S, rid()])).package_id as string; await set("submissions", b.sub.id, { package_id: o }); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { package_id: b.pkg } }; } },
  { column: "submissions.project_id", why: "the holder is no member there", goes: ["C-06-membership", "sdd:not_approver"], make: async (who) => { const b = await base({ approver: await f.person() }); const mine = (await f.project(S)).project; await raw(`update approver_assignments set user_id = $2 where project_id = $1`, [mine, who]); await raw(`update memberships set user_id = $2 where project_id = $1`, [mine, who]); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { project_id: mine } }; } },
  { column: "submissions.version", why: "a later version exists", goes: [LATER], make: async () => { const b = await state("a later version exists")(""); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { version: 9 } }; } },
  { column: "submissions.delivery_id", why: "a later version exists", goes: [LATER], make: async () => { const b = await state("a later version exists")(""); const s = await second(b); await raw(`delete from submissions where id = $1`, [s.id]); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { delivery_id: s.delivery } }; } },
  { column: "submissions: delete", why: "a later version exists", goes: [LATER], make: async () => { const b = await state("a later version exists")(""); return { sub: b.sub, kind: "submissions", key: await idOf("submissions", "delivery_id = $1 and version = 2", [b.sub.delivery]) }; } },
  { column: "submissions.content_sha256", why: "the review is of another fingerprint", goes: ["C-11"], make: async () => { const b = await part(); await f.deliveryReview(b.sub, b.x); await set("submission_reviews", await idOf("submission_reviews", "submission_id = $1", [b.sub.id]), { subject_sha256: ZERO }); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { content_sha256: ZERO } }; } },
  { column: "submissions.output_ref", why: "the run made another output", goes: [C12], make: async () => { const g = await proven(); await set("submissions", g.sub.id, { output_ref: "commit H" }); return { sub: g.sub, kind: "submissions", key: g.sub.id, to: { output_ref: "commit G" } }; } },
  { column: "submissions.revision_sha256", why: "the run used another source", goes: [C12], make: async () => { const g = await proven(); await set("submissions", g.sub.id, { revision_sha256: ZERO }); return { sub: g.sub, kind: "submissions", key: g.sub.id, to: { revision_sha256: g.rev.sha } }; } },
  { column: "submissions.scope_runs", why: "a counted run worked outside the revision", goes: [C12], make: async () => { const b = await outside({ named: false }); await set("submissions", b.sub.id, { scope_runs: [b.run], matching_runs: [] }); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { scope_runs: [] } }; } },
  { column: "submissions.matching_runs", why: "a run to acknowledge worked outside the revision", goes: [RUNS], make: async () => { const b = await outside({ named: false }); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { matching_runs: [] } }; } },
  { column: "submissions.created_at", why: "the run was there before the delivery", goes: [RUNS], make: async () => { const b = await outside({ named: false }); await set("submissions", b.sub.id, { scope_runs: [], matching_runs: null }); return { sub: b.sub, kind: "submissions", key: b.sub.id, to: { created_at: PAST } }; } },
  { column: "submission_runs.run_manifest_id", why: "the named run has no proof", goes: [C12], make: async () => { const g = await unproven(); const k = await one<Obj>(`select contract_id, contract_sha256 from run_manifests where id = $1`, [g.run]); const other = await f.run(k as never, g.rev, g.m); await f.prove(other, g.e); return { sub: g.sub, kind: "submission_runs", key: named(g.sub.id, g.run), to: { run_manifest_id: other } }; } },
  { column: "submission_runs.submission_id", why: "the proved run is named by another delivery", goes: [C12], make: async () => { const g = await generated({ proof: true, named: false }); const s: Sub = await f.submit(g.pkg, g.rev, g.m, { runs: [g.run] }); return { sub: g.sub, kind: "submission_runs", key: named(s.id, g.run), to: { submission_id: g.sub.id } }; } },
  { column: "submission_runs: delete", why: "the named run worked outside the revision", goes: [C12], make: async () => { const b = await outside({ named: true }); return { sub: b.sub, kind: "submission_runs", key: named(b.sub.id, b.run) }; } },
  { column: "run_manifests.task_scope", why: "the named run worked outside the revision", goes: [C12], make: async () => { const b = await outside({ named: true }); return { sub: b.sub, kind: "run_manifests", key: b.run, to: { task_scope: {} } }; } },
  { column: "run_manifests.output_commit", why: "the run made another output", goes: [C12], make: async () => { const g = await badRun({ output_commit: "commit H" }); return { sub: g.sub, kind: "run_manifests", key: g.run, to: { output_commit: "commit G" } }; } },
  { column: "run_manifests.output_hashes", why: "the run did not make the unit", goes: [C12], make: async () => { const g = await badRun({ output_hashes: "{}" }); return { sub: g.sub, kind: "run_manifests", key: g.run, to: { output_hashes: { "app/src/gen/a.ts": ZERO } } }; } },
  { column: "run_manifests.results", why: "a check of the run failed", goes: [C12], make: async () => { const g = await badRun({ results: JSON.stringify([{ check: "c", outcome: "fail" }]) }); return { sub: g.sub, kind: "run_manifests", key: g.run, to: { results: [{ check: "c", criterion: "AC-1", outcome: "pass", evidence: "r" }] } }; } },
  { column: "run_manifests.source_hashes", why: "the run used another source", goes: [C12], make: async () => { const g = await badRun({ source_hashes: "{}" }); return { sub: g.sub, kind: "run_manifests", key: g.run, to: { source_hashes: { package: g.rev.sha } } }; } },
  { column: "run_manifests.contract_sha256", why: "the run used another contract", goes: [C12], make: async () => { const g = await badRun({ contract_sha256: ZERO }); return { sub: g.sub, kind: "run_manifests", key: g.run, to: { contract_sha256: (await one<{ c: string }>(`select contract_sha256 as c from generation_contracts where id = $1`, [g.contract])).c } }; } },
  { column: "run_manifests.contract_id", why: "the run used another contract", goes: [C12], make: async () => { const g = await proven(); const k = await row(`insert into generation_contracts select (jsonb_populate_record(c, jsonb_build_object('id', gen_random_uuid(), 'name', 'other', 'frozen_at', null))).* from generation_contracts c where id = $1 returning id`, [g.contract]); await set("run_manifests", g.run, { contract_id: k }); return { sub: g.sub, kind: "run_manifests", key: g.run, to: { contract_id: g.contract } }; } },
  { column: "run_manifests.project_id", why: "the run is of another project", goes: [C12], make: async () => { const g = await proven(); await set("run_manifests", g.run, { project_id: (await f.project(S)).project }); return { sub: g.sub, kind: "run_manifests", key: g.run, to: { project_id: g.project } }; } },
  { column: "run_manifests.created_by", why: "the person who made the run recorded its proof", goes: [C12], make: async () => { const g = await badRun({}); await set("run_manifests", g.run, { created_by: g.e }); return { sub: g.sub, kind: "run_manifests", key: g.run, to: { created_by: g.m } }; } },
  { column: "run_manifests.created_at", why: "the run was there before the delivery", goes: [RUNS], make: async () => { const b = await outside({ named: false }); await set("submissions", b.sub.id, { scope_runs: [], matching_runs: null }); return { sub: b.sub, kind: "run_manifests", key: b.run, to: { created_at: FAR } }; } },
  { column: "run_manifests: delete", why: "the run to acknowledge worked outside the revision", goes: [RUNS], make: async () => { const b = await outside({ named: false }); return { sub: b.sub, kind: "run_manifests", key: b.run }; } },
  { column: "proofs.verdict", why: "the proof failed", goes: [C12], make: async () => { const g = await badProof({ verdict: "fail" }); return { sub: g.sub, kind: "proofs", key: g.key, to: { verdict: "pass" } }; } },
  { column: "proofs.assessed_by", why: "a declared person recorded the proof", goes: [C12], make: async () => { const g = await proven(); const key = await idOf("proofs", "run_manifest_id = $1", [g.run]); await set("proofs", key, { assessed_by: g.m }); return { sub: g.sub, kind: "proofs", key, to: { assessed_by: g.e } }; } },
  { column: "proofs.created_at", why: "the assessor had no role at that time", goes: [C12], make: async () => { const g = await badProof({ created_at: PAST }); return { sub: g.sub, kind: "proofs", key: g.key, to: { created_at: stamp(g.old.recorded_at) } }; } },
  { column: "proofs.project_id", why: "the proof is of another project", goes: [C12], make: async () => { const g = await proven(); const key = await idOf("proofs", "run_manifest_id = $1", [g.run]); await set("proofs", key, { project_id: (await f.project(S)).project }); return { sub: g.sub, kind: "proofs", key, to: { project_id: g.project } }; } },
  { column: "proofs.run_manifest_id", why: "the proof is of another run", goes: [C12], make: async () => { const g = await proven(); const k = await one<Obj>(`select contract_id, contract_sha256 from run_manifests where id = $1`, [g.run]); const other = await f.run(k as never, g.rev, g.m); const key = await idOf("proofs", "run_manifest_id = $1", [g.run]); await set("proofs", key, { run_manifest_id: other }); return { sub: g.sub, kind: "proofs", key, to: { run_manifest_id: g.run } }; } },
  { column: "proofs.seq", why: "a later proof failed", goes: [C12], make: async () => { const g = await proven(); const key = await idOf("proofs", "run_manifest_id = $1", [g.run]); await f.prove(g.run, g.e, "fail"); return { sub: g.sub, kind: "proofs", key, to: { seq: 900_000 } }; } },
  { column: "proofs: delete", why: "a later proof failed", goes: [C12], make: async () => { const g = await proven(); await f.prove(g.run, g.e, "fail"); return { sub: g.sub, kind: "proofs", key: await idOf("proofs", "run_manifest_id = $1 and verdict = 'fail'", [g.run]) }; } },
  { column: "generation_contracts.frozen_at", why: "the contract is not frozen", goes: [C12], make: async () => { const g = await badContract({ frozen_at: null }); return { sub: g.sub, kind: "generation_contracts", key: g.contract, to: { frozen_at: PAST } }; } },
  { column: "generation_contracts.revision_id", why: "the contract is of another revision", goes: [C12], make: async () => { const g = await badContract({ revision_id: null }); return { sub: g.sub, kind: "generation_contracts", key: g.contract, to: { revision_id: g.rev.id } }; } },
  { column: "generation_contracts.created_by", why: "the approver did not bind the contract", goes: [C12], make: async () => { const g = await badContract({}); await set("generation_contracts", g.contract, { created_by: g.m }); return { sub: g.sub, kind: "generation_contracts", key: g.contract, to: { created_by: S } }; } },
  { column: "generation_contracts.created_at", why: "there was no approver at that time", goes: [C12], make: async () => { const g = await badContract({ created_at: PAST }); return { sub: g.sub, kind: "generation_contracts", key: g.contract, to: { created_at: FAR } }; } },
  { column: "generation_contracts.project_id", why: "the contract is of another project", goes: [C12], make: async () => { const g = await badContract({ project_id: (await f.project(S)).project }); return { sub: g.sub, kind: "generation_contracts", key: g.contract, to: { project_id: g.project } }; } },
  { column: "generation_contracts.contract_sha256", why: "the run used another contract", goes: [C12], make: async () => { const g = await proven(); const { c } = await one<{ c: string }>(`select contract_sha256 as c from generation_contracts where id = $1`, [g.contract]); await set("generation_contracts", g.contract, { contract_sha256: ZERO }); return { sub: g.sub, kind: "generation_contracts", key: g.contract, to: { contract_sha256: c } }; } },
  { column: "coverage_units.classification", why: "the unit is generated and has no proof", goes: [C12], make: async () => { const g = await unproven(); return { sub: g.sub, kind: "coverage_units", key: await unit(g.sub), to: { classification: "governing-input" } }; } },
  { column: "coverage_units.unit", why: "the unit is generated and has no proof", goes: [C12], make: async () => { const g = await unproven(); return { sub: g.sub, kind: "coverage_units", key: await unit(g.sub), to: { unit: "app/src/other" } }; } },
  { column: "coverage_units.project_id", why: "the unit is generated and has no proof", goes: [C12], make: async () => { const g = await unproven(); return { sub: g.sub, kind: "coverage_units", key: await unit(g.sub), to: { project_id: (await f.project(S)).project } }; } },
  { column: "coverage_units.created_by", why: "the approver did not choose the later class", goes: [C12], make: async () => { const g = await unproven(); return { sub: g.sub, kind: "coverage_units", key: await newer(g.sub, g.project, { created_by: g.m }), to: { created_by: S } }; } },
  { column: "coverage_units.created_at", why: "there was no approver at the time of the later class", goes: [C12], make: async () => { const g = await unproven(); return { sub: g.sub, kind: "coverage_units", key: await newer(g.sub, g.project, { created_at: PAST }), to: { created_at: FAR } }; } },
  { column: "coverage_units.last_proof_id", why: "the later class names a proof that is not there", goes: [C12], make: async () => { const g = await unproven(); return { sub: g.sub, kind: "coverage_units", key: await newer(g.sub, g.project, { last_proof_id: rid() }), to: { last_proof_id: null } }; } },
  { column: "coverage_units.seq", why: "the approver chose the class before the unit was generated", goes: [C12], make: async () => { const g = await unproven(); const key = await newer(g.sub, g.project, { seq: -5 }); return { sub: g.sub, kind: "coverage_units", key, to: { seq: 900_001 } }; } },
  { column: "coverage_units: delete", why: "the unit is generated and has no proof", goes: [C12], make: async () => { const g = await unproven(); return { sub: g.sub, kind: "coverage_units", key: await unit(g.sub) }; } },
  { column: "evidence_reviewer_designations.user_id", why: "another person was the evidence reviewer", goes: [C12], make: async () => { const b = await reviewer({ user_id: S }); return { sub: b.sub, kind: "evidence_reviewer_designations", key: b.key, to: { user_id: b.m } }; } },
  { column: "evidence_reviewer_designations.effective_from", why: "the assessor had no role at that time", goes: [C12], make: async () => { const b = await reviewer({ effective_from: FAR }); return { sub: b.sub, kind: "evidence_reviewer_designations", key: b.key, to: { effective_from: PAST } }; } },
  { column: "evidence_reviewer_designations.effective_to", why: "the assessor had no role at that time", goes: [C12], make: async () => { const b = await reviewer({ effective_from: PAST, effective_to: "2002-01-01T00:00:00Z" }); return { sub: b.sub, kind: "evidence_reviewer_designations", key: b.key, to: { effective_to: FAR } }; } },
  { column: "evidence_reviewer_designations.project_id", why: "the assessor has the role in another project", goes: [C12], make: async () => { const b = await reviewer({ project_id: (await f.project(S)).project }); return { sub: b.sub, kind: "evidence_reviewer_designations", key: b.key, to: { project_id: b.project } }; } },
  { column: "submission_reviews.subject_sha256", why: "the review is of another fingerprint", goes: ["C-11"], make: async () => { const b = await part(); await f.deliveryReview(b.sub, b.x); const key = await idOf("submission_reviews", "submission_id = $1", [b.sub.id]); await set("submission_reviews", key, { subject_sha256: ZERO }); return { sub: b.sub, kind: "submission_reviews", key, to: { subject_sha256: b.sub.sha } }; } },
  { column: "submission_reviews.submission_id", why: "the review is of another delivery", goes: ["C-11"], make: async () => { const b = await part(); const s = await second(b); await f.deliveryReview(s, b.x); const key = await idOf("submission_reviews", "submission_id = $1", [s.id]); await set("submission_reviews", key, { subject_sha256: b.sub.sha }); return { sub: b.sub, kind: "submission_reviews", key, to: { submission_id: b.sub.id } }; } },
  { column: "submission_reviews.reviewer_id", why: "the approver reviewed the own part", goes: ["C-11"], make: async () => { const b = await part(); await f.deliveryReview(b.sub, b.x); const key = await idOf("submission_reviews", "submission_id = $1", [b.sub.id]); await set("submission_reviews", key, { reviewer_id: S }); return { sub: b.sub, kind: "submission_reviews", key, to: { reviewer_id: b.x } }; } },
  { column: "independent_reviews.subject_sha256", why: "the independent review is of another fingerprint", goes: ["C-11", ONE], make: async () => { const b = await single(); const key = await report(b.sub, "Reviewer Bot 7"); await set("independent_reviews", key, { subject_sha256: ZERO }); return { sub: b.sub, kind: "independent_reviews", key, to: { subject_sha256: b.sub.sha } }; } },
  { column: "independent_reviews.subject_kind", why: "the independent review is of a revision", goes: ["C-11", ONE], make: async () => { const b = await single(); const key = await report(b.sub, "Reviewer Bot 7"); await set("independent_reviews", key, { subject_kind: "revision" }); return { sub: b.sub, kind: "independent_reviews", key, to: { subject_kind: "delivery" } }; } },
  { column: "independent_reviews.subject_id", why: "the independent review is of another delivery", goes: ["C-11", ONE], make: async () => { const b = await single(); const key = await report(b.sub, "Reviewer Bot 7"); await set("independent_reviews", key, { subject_id: rid() }); return { sub: b.sub, kind: "independent_reviews", key, to: { subject_id: b.sub.id } }; } },
  { column: "approval_requests.raised_by", why: "the holder asked for the acceptance", goes: ["C-11"], make: async (who) => { const b = await base(); return { sub: b.sub, kind: "approval_requests", key: await request(who, b.sub, b.project), to: { raised_by: b.x } }; } },
  { column: "approval_requests.subject", why: "the holder asked for the acceptance", goes: ["C-11"], make: async (who) => { const b = await base(); return { sub: b.sub, kind: "approval_requests", key: await request(who, b.sub, b.project), to: { subject: {} } }; } },
  { column: "approval_requests.kind", why: "the holder asked for the acceptance", goes: ["C-11"], make: async (who) => { const b = await base(); return { sub: b.sub, kind: "approval_requests", key: await request(who, b.sub, b.project, { kind: "acceptance" }), to: { kind: "open_choice" } }; } },
  { column: "approval_requests: delete", why: "the holder asked for the acceptance", goes: ["C-11"], make: async (who) => { const b = await base(); return { sub: b.sub, kind: "approval_requests", key: await request(who, b.sub, b.project) }; } },
  { column: "packages.current_approved_revision", why: "a newer approved revision exists", goes: [C12, OLD], make: async () => { const b = await state("a newer approved revision exists")(""); return { sub: b.sub, kind: "packages", key: b.pkg, to: { current_approved_revision: b.rev.id } }; } },
  { column: "separation_settings.required", why: "one person and no independent review", goes: ["C-11", ONE], make: async () => { const b = await single(); await raw(`insert into separation_settings (required, set_by, request_id) values (false, $1, $2)`, [S, rid()]); await raw(`delete from submission_declarations where submission_id = $1`, [b.sub.id]); return { sub: b.sub, kind: "separation_settings", key: await idOf("separation_settings", "true order by effective_from desc", []), to: { required: true } }; } },
  { column: "memberships: delete", why: "the case of two persons does not take this assessor", goes: [C12], make: async () => { const x = await f.person(); const { project, pkg } = await f.project(S, [x]); const rev = await f.revision(pkg, S); await f.review(rev, x); await f.approve(rev, S);
    const sub: Sub = await f.submit(pkg, rev, S); await f.designate(project, x); await f.assess(sub, x); await set("assessments", await idOf("assessments", "submission_id = $1", [sub.id]), { assessor_id: S }); return { sub, kind: "memberships", key: await idOf("memberships", "project_id = $1 and user_id = $2", [project, x]) }; } },
  { column: "approver_assignments.user_id", why: "the approver assessed", goes: [C12], make: async () => { const b = await assessed("satisfied"); await set("assessments", b.key, { assessor_id: S }); return { sub: b.sub, kind: "approver_assignments", key: await idOf("approver_assignments", "project_id = $1", [b.project]), to: { user_id: b.x } }; } },
  ...([["from_user", async (b) => ({ from_user: b.m })], ["changed_at", async () => ({ changed_at: PAST })], ["identity", async () => ({ identity: await other() })], [": delete", null]] as [string, ((b: { m: string }) => Promise<Obj>) | null][]).map(([column, to]): Case => (
    { column: `service_identity_answerable_changes${to ? "." : ""}${column}`, why: "the approver answered for the identity that submitted", goes: ["C-11"], make: async () => { const b = await answered(); return { sub: b.sub, kind: "service_identity_answerable_changes", key: b.change, ...(to ? { to: await to(b) } : {}) }; } })),
  { column: "users.kind", why: "the reviewer is no person", goes: ["C-11"], make: async () => { const b = await part(); const r = await f.person(); await rpc("add_member", [b.project, r, S, rid()]); await f.deliveryReview(b.sub, r); await set("users", r, { kind: "service", admitted_at: null }); return { sub: b.sub, kind: "users", key: r, to: { kind: "person" } }; } },
];
const gate2 = (codes: string[]) => codes.filter((c) => GATE2_CODES.includes(c)).sort();
/** No act of an agent or service identity takes away an assessment of a person that counts, also when it names the code (migration owner_access). */
const TAKE = "only a GOD act of a person takes away an assessment that counts";
/** The cases whose act takes away such an assessment: of the delivery, or of the delivery that the assessment leaves. */
const TAKES = ["assessments.submission_id", "assessments.criterion_id", "assessments.assessor_id", "memberships: delete"];

describe.each(WHO)("%s: an act names each condition of an acceptance that goes with it", (w) => {
  it.each(CASES)("$column: $why", ({ column, goes, make }) => withRollback(db, async () => {
    const who = id[w]; const a = await make(who); const args = a.to ? { p_fields: a.to } : {}; const op = a.to ? "god_change" : "god_delete";
    if (column === "users.kind" && w !== "person holder") {   // only an act of a person changes the kind of an account (identity_change_person_only, 0278)
      const all = ["C-26", ...await mustName(id["person holder"], op, a.kind, a.key, args)]; expect(await refusal(() => act(who, op, all, a.kind, a.key, args))).toContain("[god:identity_change_person_only]"); return;
    }
    if (column === "submissions.submitter_id" && w !== "person holder") {   // an agent account takes no part of its own off a delivery (tests/delivery_acceptance_roles.test.ts)
      expect(await refusal(() => act(who, op, ["C-26", KEPT, "C-11"], a.kind, a.key, args))).toContain("agent:own_delivery"); return;
    }
    if (TAKES.includes(column) && w !== "person holder") {
      const all = ["C-26", ...new Set([...await mustName(who, op, a.kind, a.key, args), "sdd:separation_of_duties", ...goes])];
      expect(await refusal(() => act(who, op, all, a.kind, a.key, args))).toContain(TAKE); return;
    }
    const named = await mustName(who, op, a.kind, a.key, args); expect(gate2(named), column).toEqual([...goes].sort());
    // the act without one of these codes says which one, and changes nothing; with each code it applies, and its statement gives the codes
    const all = ["C-26", ...named]; for (const c of goes) expect(await missing(() => act(who, op, all.filter((x) => x !== c), a.kind, a.key, args)), c).toEqual([c]);
    const done = await act(who, op, all, a.kind, a.key, args); expect(done).toMatchObject({ state: "applied" }); for (const c of goes) expect(done.statement).toContain(`\n- ${c}: `);
  }));
});

describe("the list of the cases", () => {
  /** The functions that decide the acceptance, without the caller's statement. */
  const ROOTS = ["gate2_delivery_codes", "god_gate2_codes", "acceptance_blockers", "generated_scope_proof", "runs_to_acknowledge", "gate_superseded_codes", "review_condition_met", "holder_review_condition_met"];
  /** The columns that Gate 1 reads too, and that say who counts and which case applies: tests/god_verdict_guard.test.ts has their codes, and one case here for each table shows that a delivery is compared. */
  const GATE1 = ["package_revisions", "packages", "contributions", "memberships", "approver_assignments", "separation_settings", "users", "service_identities", "service_credentials", "org_admins", "god_holders", "independent_reviews", "reviews"];
  /** The columns with no case, and why. */
  const NO_CASE: Record<string, string> = {
    ...Object.fromEntries(["id", "gate", "verdict", "submission_id", "project_id", "package_id", "revision_id", "subject_sha256", "team_label", "decided_at", "generated_scope"].map((c) => [`decisions.${c}`, "a decision is no condition: the delivery is read as if there was none"])),
    ...Object.fromEntries(["approval_requests", "assessments", "evidence_items", "findings", "submission_declarations", "submission_reviews", "submission_runs"].map((t) => [`${t}.project_id`, "the functions read the project of the delivery"])),
    "approval_requests.subject_sha256": "the functions read the fingerprint of the delivery", "findings.criterion_id": "the functions read the criterion of an assessment", "findings.created_at": "the functions read the time of an assessment", "object_bindings.created_at": "the functions read the time of an assessment",
    "findings.seq": "in a text only", "generation_contracts.name": "in a text only", "generation_contracts.version": "in a text only", "run_manifests.kind": "in a text only", "proofs.recorded_at": "read for a delivery that is decided only",
    "assessments.id": "a key", "evidence_items.id": "a key", "findings.id": "a key", "submissions.id": "a key", "submission_declarations.id": "a key", "submission_reviews.id": "a key", "run_manifests.id": "a key", "proofs.id": "a key", "generation_contracts.id": "a key", "coverage_units.id": "a key", "approval_requests.id": "a key", "object_bindings.id": "a key",
  };
  it("holds each column that the functions of Gate 2 read, so a new one fails here", async () => {
    const { read, hidden } = await readsOf(ROOTS, ["god_set_aside", "review_findings_of"]); expect(hidden.filter((x) => !x.startsWith("agent_has_runner"))).toEqual([]);
    const listed = new Set([...CASES.map((c) => c.column), ...Object.keys(NO_CASE)]); const missed: string[] = [];
    for (const [t, columns] of read) if (!GATE1.includes(t)) for (const c of columns) if (c && !listed.has(`${t}.${c}`)) missed.push(`${t}.${c}`);
    const gone = [...listed].filter((c) => !c.endsWith(": delete") && !GATE1.includes(c.split(".")[0]) && !read.get(c.split(".")[0])?.has(c.split(".")[1])); expect(gone, "in the list, and no function reads it").toEqual([]);
    expect(missed.sort()).toEqual([]);
  });
});

describe("one cause does not hide that another one goes", () => {
  /** Each act alone names the code, while the other causes keep it. */
  const each = async (code: string, acts: [op: string, kind: string, key: string, fields?: Obj][]) => {
    expect(acts.length).toBeGreaterThan(1);
    for (const w of WHO) for (const [op, kind, key, fields] of acts) {
      const named = await mustName(id[w], op, kind, key, fields ? { p_fields: fields } : {});
      if (w !== "person holder" && kind === "assessments" && fields && "assessor_id" in fields) {   // it takes away the assessment of a person that counts
        expect(await refusal(() => act(id[w], op, ["C-26", ...new Set([...named, "sdd:separation_of_duties", code])], kind, key, { p_fields: fields }))).toContain(TAKE); continue;
      }
      expect(gate2(named), `${w} ${op} ${kind} ${JSON.stringify(fields)}`).toContain(code);
    }
  };
  it("C-12: findings, criteria, assessors, evidence, attachments and runs", () => withRollback(db, async () => {
    const b = await found(); await rpc("raise_finding", [b.sub.id, b.sub.sha, "blocking", null, "Also not correct", b.x, rid()]); const assessment = await idOf("assessments", "submission_id = $1", [b.sub.id]); const e = await evidence(b.sub);
    await set("assessments", assessment, { verdict: "not_satisfied", assessor_id: S }); await set("evidence_items", e, { result: "fail", object_sha256: null });
    const other = await idOf("findings", "submission_id = $1 and text = 'Also not correct'", [b.sub.id]);
    await each(C12, [["god_delete", "findings", b.key], ["god_delete", "findings", other], ["god_change", "assessments", assessment, { verdict: "satisfied" }], ["god_change", "assessments", assessment, { assessor_id: b.e }], ["god_change", "evidence_items", e, { result: "pass" }]]);
  }));
  it("C-12: each task of each run outside the revision; and the runs to acknowledge", () => withRollback(db, async () => {
    const b = await outside({ named: true }); await set("run_manifests", b.run, { task_scope: JSON.stringify({ tasks: ["T-8", "T-9"] }) });
    await each(C12, [["god_change", "run_manifests", b.run, { task_scope: { tasks: ["T-8"] } }], ["god_change", "run_manifests", b.run, { task_scope: { tasks: ["T-9"] } }]]);
    const c = await outside({ named: false }); await set("run_manifests", c.run, { task_scope: JSON.stringify({ tasks: ["T-8", "T-9"] }) });
    await each(RUNS, [["god_change", "run_manifests", c.run, { task_scope: { tasks: ["T-8"] } }], ["god_change", "run_manifests", c.run, { task_scope: { tasks: ["T-9"] } }]]);
  }));
  it("C-12: what is wrong with a run is named while its proof is not there, so the ordinary proof does not end it", () => withRollback(db, async () => {
    for (const w of WHO) for (const [bad, good] of [[{ output_commit: "commit H" }, { output_commit: "commit G" }], [{ output_hashes: "{}" }, { output_hashes: { "app/src/gen/a.ts": ZERO } }]] as [Obj, Obj][]) {
      await db.exec("savepoint p"); const g = await unproven(); await set("run_manifests", g.run, bad); const fix = (codes: string[]) => change(id[w], [KEPT, ...codes], "run_manifests", g.run, good);
      expect(await missing(() => fix([]))).toEqual([C12]); expect(await fix([C12])).toMatchObject({ state: "applied" }); await f.prove(g.run, g.e);
      expect(await refusal(() => f.accept(g.sub, S, { contract: g.contract, run: g.run }))).toBeNull(); await db.exec("rollback to savepoint p");
    }
  }));
  it("a later version, and each part of C-11", () => withRollback(db, async () => {
    const b = await state("a later version exists")(""); await f.submit(b.pkg, b.rev, b.m, { delivery: b.sub.delivery }); const v = (n: number) => idOf("submissions", "delivery_id = $1 and version = $2", [b.sub.delivery, n]);
    await each(LATER, [["god_delete", "submissions", await v(2)], ["god_delete", "submissions", await v(3)]]);
    const p = await part(); const h = await home(p.sub); await raw(`insert into submission_declarations (submission_id, project_id, human_id, role) values ($1, $2, $3, 'operator')`, [p.sub.id, h.project_id, S]);
    const rows = await q<{ id: string }>(`select id from submission_declarations where submission_id = $1`, [p.sub.id]); expect(rows.length).toBe(2); await each("C-11", rows.map((r) => ["god_delete", "submission_declarations", r.id]));
    // a person with three parts, who is not the approver: the right to decide can come later
    const c = await base(); const [one1, two] = [await request(c.x, c.sub, c.project), await request(c.x, c.sub, c.project, { kind: "acceptance" })]; await set("submissions", c.sub.id, { submitter_id: c.x });
    await each("C-11", [["god_delete", "approval_requests", one1], ["god_delete", "approval_requests", two], ["god_change", "submissions", c.sub.id, { submitter_id: c.m }]]);
  }));
});

describe("the conditions are those of the gate", () => {
  it.each(GATE2)("$name", ({ name, make }) => withRollback(db, async () => {
    const who = id["person holder"]; const { sub, scope } = await make(who); const approver = (await one<{ u: string }>(`select user_id as u from approver_assignments where project_id = (select project_id from submissions where id = $1) and effective_to is null`, [sub.id])).u;
    const list = async (p: string, rights: boolean) => (await one<{ c: string[] }>(`select codes as c from god_gate2_codes($1, $2)`, [JSON.stringify([{ delivery: sub.id, person: p, approver: true }]), rights])).c;
    const mine = approver === S ? S : who; const found2 = new Set([...(await list(mine, true)).filter((c) => !c.includes("#holder")), ...(await list(who, false)).filter((c) => c.includes("#holder"))].map((c) => c.split("#")[0]));
    // a statement of the caller can answer these: it acknowledges a run, and it cites a run that the delivery does not name
    const wants = (await raisedByGate2(who, sub, scope)).filter((c) => c !== SESSION && c !== "sdd:run_not_named");
    if (/acknowledges/.test(name)) wants.push(RUNS);
    // each generated unit of the inventory can be a changed one, so the rule has its cause also when a run proves the files of this statement
    if ((await q(`select 1 from submissions x cross join lateral generated_scope_units(x.project_id) u where x.id = $1`, [sub.id])).length) wants.push(C12);
    expect([...found2].sort()).toEqual([...new Set(wants)].sort());
    // the same delivery with an acceptance: its conditions are read as if there was no decision
    const both = async () => [await list(approver, true), await list(who, true)]; const before = await both(); const v = { ...scope, coverage_version: await rpc("coverage_inventory_version", [(await home(sub)).project_id]) };
    await db.exec("savepoint d"); await act(who, "gate2_accept", await raisedByGate2(who, sub, scope), "submissions", sub.id, { p_submission_sha256: sub.sha, p_generated_scope: v }); expect(await both()).toEqual(before); await db.exec("rollback to savepoint d");
    // the part of a person: the function of the gate and this one give one answer for the current approver
    const [r] = await q<{ a: boolean; b: boolean }>(`select review_condition_met('delivery', $1, $2, 'full') as a, delivery_part_reviewed($1, $2) as b`, [sub.id, approver]); expect(r.a).toBe(r.b);
    // C-12 has a cause exactly when the gate has a blocker, apart from the generated units, which the caller states
    const [k] = await q<{ n: number; c: string[] }>(`select jsonb_array_length(acceptance_blockers($1)) as n, array(select c from unnest(gate2_delivery_codes($1)) c where c like 'C-12#%' and c !~ '#(unit|run|proof|output):') as c`, [sub.id]); expect(k.c.length > 0, k.c.join()).toBe(k.n > 0); expect(k.c).not.toContain("C-12#other");
  }));
});

describe("what an act does not name", () => {
  it("a change of a column that decides nothing, a new condition, and the end of an acceptance", () => withRollback(db, async () => {
    for (const w of WHO) {
      await db.exec("savepoint n"); const who = id[w]; const b = await found(); const assessment = await idOf("assessments", "submission_id = $1", [b.sub.id]);
      expect(gate2(await mustName(who, "god_change", "assessments", assessment, { p_fields: { rationale: "Other" } }))).toEqual([]);
      expect(gate2(await mustName(who, "god_change", "assessments", assessment, { p_fields: { verdict: "not_satisfied" } }))).toEqual([]);
      const c = await base(); await f.accept(c.sub, S); expect(await mustName(who, "god_delete", "decisions", await idOf("decisions", "submission_id = $1", [c.sub.id]), {})).toEqual([KEPT]);
      await db.exec("rollback to savepoint n");
    }
  }));
  it("the code of the team case while C-11 stays", () => withRollback(db, async () => {
    const b = await single(); const h = await home(b.sub); const m = await f.person(); const holder = id["person holder"];
    await q(`insert into memberships (project_id, user_id, created_by, effective_from, effective_to, ended_by) values ($1, $2, $3, $4, $5, $3)`, [h.project_id, m, S, PAST, "2002-01-01T00:00:00Z"]);
    const named = await mustName(holder, "god_change", "memberships", await idOf("memberships", "project_id = $1 and user_id = $2", [h.project_id, m]), { p_fields: { effective_to: null, ended_by: null } }); expect(named).not.toContain(ONE);
  }));
});

describe("an accepted delivery", () => {
  it.each(WHO)("%s: a cause that an acceptance set aside is named when it goes, so a second acceptance does not lose it", (w) => withRollback(db, async () => {
    const who = id[w]; const b = await part(); const args = { p_submission_sha256: b.sub.sha, p_generated_scope: { ...HAND, coverage_version: await rpc("coverage_inventory_version", [b.project]) } }; const other = await f.person(); await rpc("add_member", [b.project, other, S, rid()]);
    await act(who, "gate2_accept", [SESSION, "C-11"], "submissions", b.sub.id, args);
    // the declaration itself is a part of the accepted delivery and stays; a review that is given to this delivery is not a part of it
    const s = await second(b); await f.deliveryReview(s, b.x); const review = await idOf("submission_reviews", "submission_id = $1", [s.id]); await set("submission_reviews", review, { subject_sha256: b.sub.sha });
    expect(await missing(() => change(who, [KEPT], "submission_reviews", review, { submission_id: b.sub.id }))).toEqual(["C-11"]);
  }));
  it.each(WHO)("%s: an independent review that the acceptance did not count is read as if there was no decision", (w) => withRollback(db, async () => {
    const who = id[w]; const b = await single(); const h = await home(b.sub); const review = await report(b.sub, "Reviewer Bot 7"); await set("independent_reviews", review, { subject_sha256: ZERO });
    await act(who, "gate2_accept", [SESSION, "C-11", ONE], "submissions", b.sub.id, { p_submission_sha256: b.sub.sha, p_generated_scope: { ...HAND, coverage_version: await rpc("coverage_inventory_version", [h.project_id]) } });
    expect(await missing(() => change(who, [KEPT], "independent_reviews", review, { subject_sha256: b.sub.sha }))).toEqual(["C-11", ONE]);
  }));
  it.each(WHO)("%s: a proof that the acceptance did not count is read as if there was no decision", (w) => withRollback(db, async () => {
    // two persons: a proof that is recorded after the decision does not count for the decided delivery, and it counts when the acceptance is taken back
    const who = id[w]; const m = await f.person(); const { project, pkg } = await f.project(S, [m]); const rev = await f.revision(pkg, m); await f.approve(rev, S); const k = await f.generated(project, rev, S); const run = await f.run(k, rev, S);
    const sub: Sub = await f.submit(pkg, rev, m, { runs: [run] }); await f.designate(project, m); await f.assess(sub, m); const scope = { applies: true, changed_units: ["app/src/gen/a.ts"], contract_id: k.contract_id, run_manifest_id: run };
    await act(who, "gate2_accept", [SESSION, C12], "submissions", sub.id, { p_submission_sha256: sub.sha, p_generated_scope: { ...scope, coverage_version: await rpc("coverage_inventory_version", [project]) } });
    await f.prove(run, m, "fail"); const proof = await idOf("proofs", "run_manifest_id = $1", [run]); await set("proofs", proof, { recorded_at: FAR }); expect(await f.counted(run, sub)).toBeNull();
    expect(await missing(() => change(who, [KEPT], "proofs", proof, { verdict: "pass" }))).toEqual([C12]);
  }));
  it.each(WHO)("%s: the run, the contract and the proof that it cites, and a run that it names, stay as they are until it is taken back", (w) => withRollback(db, async () => {
    const HELD = /Detail: an acceptance or an override is about this exact delivery/; const who = id[w]; const g = await proven(); await f.accept(g.sub, S, { contract: g.contract, run: g.run }); const proof = await idOf("proofs", "run_manifest_id = $1", [g.run]);
    const acts: [string, string, Obj | null][] = [["run_manifests", g.run, { output_commit: "commit H" }], ["run_manifests", g.run, { task_scope: { tasks: ["T-9"] } }], ["run_manifests", g.run, null], ["generation_contracts", g.contract, { created_by: g.m }], ["proofs", proof, { verdict: "fail" }], ["proofs", proof, null]];
    const run = (codes: string[], [kind, key, fields]: (typeof acts)[number]) => act(who, fields ? "god_change" : "god_delete", codes, kind, key, fields ? { p_fields: fields } : {});
    for (const a of acts) { const m = await refusal(() => run([KEPT, C12], a)); expect(m, JSON.stringify(a)).toMatch(HELD); }
    expect(await refusal(() => change(who, [KEPT], "proofs", proof, { notes: "Other" }))).toBeNull();
    await act(who, "god_delete", [KEPT], "decisions", await idOf("decisions", "submission_id = $1", [g.sub.id]), {}); for (const a of acts) expect(await refusal(() => run([KEPT, C12], a)), JSON.stringify(a)).toBeNull();
    const c = await outside({ named: true }); await override(c.project, C12, "delivery", c.sub); expect(await refusal(() => run([KEPT, C12], ["run_manifests", c.run, { task_scope: {} }]))).toMatch(HELD);
  }));
  it.each(WHO)("%s: a release item that gets a delivery with no acceptance names sdd:not_accepted", (w) => withRollback(db, async () => {
    const who = id[w]; const b = await base(); await f.accept(b.sub, S); const s = await second(b); await rpc("record_release", [b.project, "v1", "ref", "1", ZERO, JSON.stringify([b.sub.id]), null, S, rid()]); const item = await idOf("release_items", "submission_id = $1", [b.sub.id]);
    const move = (codes: string[], fields: Obj) => change(who, [KEPT, SESSION, ...codes], "release_items", item, fields);
    expect(await missing(() => move([], { submission_id: s.id }))).toEqual(["sdd:not_accepted"]); const done = await move(["sdd:not_accepted"], { submission_id: s.id }); expect(done).toMatchObject({ state: "applied" }); expect(done.statement).toContain("\n- sdd:not_accepted: ");
    await f.accept(s, S); const again = await second(b); await f.accept(again, S); expect(await refusal(() => move([], { submission_id: again.id }))).toBeNull();
  }));
});

describe("the gate asks one run for each changed file, so the rule does not add runs together", () => {
  /** What gate2_accept says when it cites this run for these changed files. */
  const cite = async (g: { sub: Sub; project: string; contract: string }, run: string, files = FILES) => refusal(async () => rpc("gate2_accept", [g.sub.id, g.sub.sha, S, rid(), null, JSON.stringify({ applies: true, changed_units: files, contract_id: g.contract, run_manifest_id: run, coverage_version: await version(g.project) })]));
  const hashes = (files: string[]) => ({ output_hashes: Object.fromEntries(files.map((x) => [x, ZERO])) }); type Two = Awaited<ReturnType<typeof twoRuns>>;
  const TWO: { why: string; state: Parameters<typeof twoRuns>[0]; to: (g: Two) => Promise<[string, string, Obj]>; then: (g: Two) => string }[] = [
    { why: "the act adds the second file to a run", state: {}, to: async (g) => ["run_manifests", g.runs[0], hashes(FILES)], then: (g) => g.runs[0] },
    { why: "the act changes the failed check of the run with each file", state: { full: true, outcome: "fail" }, to: async (g) => ["run_manifests", g.runs[0], { results: [{ check: "c", criterion: "AC-1", outcome: "pass", evidence: "r" }] }], then: (g) => g.runs[0] },
    { why: "the act changes the failed proof of the run with each file", state: { full: true, proof: "fail" }, to: async (g) => ["proofs", await idOf("proofs", "run_manifest_id = $1", [g.runs[0]]), { verdict: "pass" }], then: (g) => g.runs[0] },
    { why: "the act gives the delivery a run with each file", state: {}, to: async (g) => ["submission_runs", named(g.sub.id, g.runs[0]), { run_manifest_id: g.spare }], then: (g) => g.spare },
  ];
  it.each(WHO)("%s: the act names C-12, and only then the acceptance passes", (w) => withRollback(db, async () => {
    for (const { why, state: start, to, then } of TWO) {
      await db.exec("savepoint t"); const who = id[w]; const g = await twoRuns(start); for (const r of g.runs) { await db.exec("savepoint r"); expect(await cite(g, r), why).toMatch(/\[C-12\]/); await db.exec("rollback to savepoint r"); }
      const [kind, key, fields] = await to(g); expect(await missing(() => change(who, [KEPT], kind, key, fields)), why).toEqual([C12]); await change(who, [KEPT, C12], kind, key, fields);
      expect(await cite(g, then(g)), why).toBeNull(); await db.exec("rollback to savepoint t");
    }
  }), 300_000);
  it.each(WHO)("%s: two units, and each run made one of them", (w) => withRollback(db, async () => {
    const who = id[w]; const b = await base({ bare: true }); const k = await f.generated(b.project, b.rev, S); await rpc("record_coverage_unit", [b.project, "app/src/other", "generated", "r", "{}", "eligible", S, rid()]); const two = [FILES[0], "app/src/other/c.ts"];
    const runs = [await runOf(k, b.rev, b.m, [two[0]]), await runOf(k, b.rev, b.m, [two[1]])]; for (const r of runs) await f.prove(r, b.e); const sub: Sub = await f.submit(b.pkg, b.rev, b.m, { runs }); await f.assess(sub, b.e);
    expect(await missing(() => change(who, [KEPT], "run_manifests", runs[0], hashes(two)))).toEqual([C12]); await change(who, [KEPT, C12], "run_manifests", runs[0], hashes(two));
    expect(await cite({ sub, project: b.project, contract: k.contract_id }, runs[0], two)).toBeNull();
  }));
  it.each(WHO)("%s: a unit that leaves the inventory, also when a run proves one file of it", (w) => withRollback(db, async () => {
    const who = id[w]; const g = await proven(); const key = await unit(g.sub); expect(await missing(() => change(who, [KEPT], "coverage_units", key, { classification: "governing-input" }))).toEqual([C12]);
  }));
  it("an act that adds no file, and a project with no generated unit, need no code of Gate 2", () => withRollback(db, async () => {
    const who = id["person holder"]; const g = await proven(); expect(await refusal(() => change(who, [KEPT], "run_manifests", g.run, hashes([FILES[0]])))).toBeNull();
    const b = await base({ bare: true }); const k = await rpc("create_generation_contract", [b.project, b.rev.id, `none-${rid()}`, "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]", JSON.stringify([{ check: "c", criterion: "AC-1" }]), S, rid()]);
    const [r1, r2] = [await runOf(k, b.rev, b.m, [FILES[0]]), await runOf(k, b.rev, b.m, [FILES[0]])]; const sub: Sub = await f.submit(b.pkg, b.rev, b.m, { runs: [r1] });
    expect(await refusal(() => change(who, [KEPT], "run_manifests", r1, hashes(FILES)))).toBeNull(); expect(await refusal(() => change(who, [KEPT], "submission_runs", named(sub.id, r1), { run_manifest_id: r2 }))).toBeNull();
  }));
});

/** A delivery of one package, and a run from the contract of another package. */
const across = async (o: { named: boolean; tasks: string[]; draft?: boolean }) => { const b = await base({ bare: true }); const pkg2 = (await rpc("create_package", [b.project, "Other", S, rid()])).package_id as string; const rev2 = await f.revision(pkg2, b.m); if (!o.draft) await f.approve(rev2, S);
  const k = await rpc("create_generation_contract", [b.project, rev2.id, `c-${rid()}`, "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]", JSON.stringify([{ check: "c", criterion: "AC-1" }]), S, rid()]);
  const run = await runOf(k, rev2, b.x, [FILES[0]], { tasks: o.tasks }); const sub: Sub = await f.submit(b.pkg, b.rev, b.m, { runs: o.named ? [run] : [] }); await f.assess(sub, b.e); return { ...b, sub, run, pkg2 }; };

describe("a record of one delivery that another record takes along or reads", () => {
  const REVISION = "sdd:record_immutable";
  it.each(WHO)("%s: the delete of a package that takes the run of a delivery in another package", (w) => withRollback(db, async () => {
    const who = id[w]; const del = (codes: string[], key: string) => act(who, "god_delete", [KEPT, REVISION, ...codes], "packages", key, {});
    for (const [on, code] of [[true, C12], [false, RUNS]] as const) {
      await db.exec("savepoint p"); const c = await across({ named: on, tasks: ["T-9"] }); expect(await missing(() => del([], c.pkg2)), code).toEqual([code]); expect(await refusal(() => del([code], c.pkg2))).toBeNull(); await db.exec("rollback to savepoint p");
    }
    const c = await across({ named: true, tasks: ["T-1"] }); await f.accept(c.sub, S); const HELD = /Detail: an acceptance or an override is about this exact delivery/; expect(await refusal(() => del([C12], c.pkg2))).toMatch(HELD);
    expect(await refusal(() => act(who, "god_delete", [KEPT, REVISION], "packages", c.pkg, {}))).toBeNull();   // the package of the delivery itself: the delivery goes too
  }));
  it.each(WHO)("%s: the delete of a project that takes a record of a delivery in another project", (w) => withRollback(db, async () => {
    const who = id[w]; const b = await base(); await f.assess(b.sub, b.e, "not_satisfied"); const { project } = await f.project(S, [b.x]); const reaches = async () => (await one<{ r: boolean }>(`select project_delete_reaches($1) as r`, [project])).r;
    expect(await reaches()).toBe(false); await set("assessments", await idOf("assessments", "submission_id = $1 and verdict = 'not_satisfied'", [b.sub.id]), { project_id: project }); expect(await reaches()).toBe(true);
    expect(gate2(await mustName(who, "god_delete", "projects", project, {}))).toEqual([C12]);
    const own = await mustName(who, "god_delete", "projects", b.project, {}); expect(gate2(own)).toEqual([]);   // the project of the delivery: the delivery goes too
  }));
  /** A record that an act moves to another project; `goes`: the code that goes away with the delete of that project. */
  const MOVED: { why: string; goes: string; make: (who: string) => Promise<[string, string]> }[] = [
    { why: "a request of the holder for the acceptance", goes: "C-11", make: async (who) => { const b = await base(); return ["approval_requests", await row(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ('gate2', $1, $2, $3, 'r', 'g', 'd', $4) returning id`, [b.project, JSON.stringify({ submission: b.sub.id }), b.sub.sha, who])]; } },
    { why: "a later version", goes: LATER, make: async () => { const b = await base(); return ["submissions", (await f.submit(b.pkg, b.rev, b.m, { delivery: b.sub.delivery })).id]; } },
    { why: "another delivery of the package, whose declared person makes the case of three", goes: C12, make: async () => { const m = await f.person(); const { project, pkg } = await f.project(S, [m]); const rev = await f.revision(pkg, m); await f.approve(rev, S); await f.designate(project, m); const sub: Sub = await f.submit(pkg, rev, m); await f.assess(sub, m);
      const y = await f.person(); await rpc("add_member", [project, y, S, rid()]); const other: Sub = await f.submit(pkg, rev, m, { declared: [y] }); await raw(`delete from memberships where project_id = $1 and user_id = $2`, [project, y]); return ["submissions", other.id]; } },
    { why: "the package of a named run", goes: C12, make: async () => { const c = await across({ named: true, tasks: ["T-9"], draft: true }); return ["packages", c.pkg2]; } },
    { why: "the contract of a run that an old delivery matches", goes: RUNS, make: async () => { const c = await across({ named: false, tasks: ["T-9"] }); await set("submissions", c.sub.id, { scope_runs: null, matching_runs: null }); return ["generation_contracts", (await one<{ c: string }>(`select contract_id as c from run_manifests where id = $1`, [c.run])).c]; } },
  ];
  it.each(MOVED)("a record that an act moved, and the delete of its new project: $why", ({ goes, make }) => withRollback(db, async () => {
    for (const w of WHO) {
      await db.exec("savepoint m"); const who = id[w]; const { project } = await f.project(S); const reaches = async () => (await one<{ r: boolean }>(`select project_delete_reaches($1) as r`, [project])).r; const [kind, key] = await make(who); expect(await reaches()).toBe(false);
      const move = { p_fields: { project_id: project } }; await act(who, "god_change", ["C-26", ...await mustName(who, "god_change", kind, key, move)], kind, key, move); expect(await reaches(), w).toBe(true);
      expect(gate2(await mustName(who, "god_delete", "projects", project, {})), w).toEqual([goes]); await db.exec("rollback to savepoint m");
    }
  }), 300_000);
  /** The same for Gate 1: a record of a revision. `goes`: the codes of Gate 1. */
  const MOVED1: { why: string; goes: string[]; also?: (project: string) => Promise<Obj>; make: (rev: { id: string; sha: string }, who: string, project: string) => Promise<[string, string]> }[] = [
    { why: "the contribution of the approver", goes: ["C-11"], make: async (rev, _w, project) => { await raw(`insert into contributions (revision_id, project_id, human_id, kind, subject_sha256, created_by) values ($1, $2, $3, 'authored', $4, $3)`, [rev.id, project, S, rev.sha]); return ["contributions", await idOf("contributions", "revision_id = $1 and human_id = $2", [rev.id, S])]; } },
    { why: "a request of the holder", goes: ["C-11"], make: async (rev, who, project) => ["approval_requests", await row(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ('gate1', $1, $2, $3, 'r', 'g', 'd', $4) returning id`, [project, JSON.stringify({ revision: rev.id }), rev.sha, who])] },
    { why: "a request of the holder whose subject also gets a delivery of the new project", goes: ["C-11"], also: async (project) => ({ submission: await deliveryOf(project) }), make: async (rev, who, project) => ["approval_requests", await row(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ('gate1', $1, $2, $3, 'r', 'g', 'd', $4) returning id`, [project, JSON.stringify({ revision: rev.id }), rev.sha, who])] },
  ];
  const deliveryOf = async (project: string) => { const pkg = await idOf("packages", "project_id = $1", [project]); const rev = await f.revision(pkg, S); await f.independentReview(project, rev, S); await f.approve(rev, S); return (await f.submit(pkg, rev, S)).id as string; };
  it.each(MOVED1)("Gate 1: a record that an act moved, and the delete of its new project: $why", ({ goes, make, also }) => withRollback(db, async () => {
    for (const w of WHO) {
      await db.exec("savepoint m"); const who = id[w]; const { project } = await f.project(S); const [m, x] = [await f.person(), await f.person()]; const home1 = await f.project(S, [m, x]); const rev = await f.revision(home1.pkg, m); const [kind, key] = await make(rev, who, home1.project);
      const move = { p_fields: { project_id: project, ...(also ? { subject: { revision: rev.id, ...await also(project) } } : {}) } }; await act(who, "god_change", ["C-26", ...await mustName(who, "god_change", kind, key, move)], kind, key, move);
      expect((await mustName(who, "god_delete", "projects", project, {})).filter((c) => /^C-1/.test(c)), w).toEqual(goes); await db.exec("rollback to savepoint m");
    }
  }), 300_000);
  it("the delete of a package or of a project says nothing of the revisions that go with it", () => withRollback(db, async () => {
    const who = id["person holder"]; const { project, pkg } = await f.project(S, [await f.person()]); await f.revision(pkg, S);
    for (const [k, key] of [["packages", pkg], ["projects", project]]) expect((await mustName(who, "god_delete", k, key, {})).filter((c) => /^C-/.test(c)), k).toEqual([]);
  }));
  it("an ordinary project answers no, so its delete does not make the long list", () => withRollback(db, async () => {
    for (const { name, make } of GATE2) { const { sub } = await make(id["person holder"]); expect((await one<{ r: boolean }>(`select project_delete_reaches((select project_id from submissions where id = $1)) as r`, [sub.id])).r, name).toBe(false); }
  }), 300_000);
  it("no table without a project stands between two tables with one, so the question sees each link; and each link without a foreign key gives a yes", () => withRollback(db, async () => {
    const between = await q<{ t: string }>(`with own as (select attrelid as t from pg_attribute where attname = 'project_id' and not attisdropped), links as (select conrelid as c, confrelid as p from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace and conrelid <> confrelid)
      select distinct a.p::regclass::text as t from links a join links b on b.c = a.p where a.c in (select t from own) and b.p in (select t from own) and a.p not in (select t from own) and a.p <> 'projects'::regclass`); expect(between).toEqual([]);
    // and none belongs to two of them: its row would go with one parent and be lost for the other one
    const two = await q<{ t: string }>(`select c.conrelid::regclass::text as t from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace and c.confrelid <> 'projects'::regclass
      and exists (select 1 from pg_attribute a where a.attrelid = c.confrelid and a.attname = 'project_id' and not a.attisdropped) and not exists (select 1 from pg_attribute a where a.attrelid = c.conrelid and a.attname = 'project_id' and not a.attisdropped) group by 1 having count(*) > 1`); expect(two).toEqual([]);
    const { project, pkg } = await f.project(S); const reaches = async () => (await one<{ r: boolean }>(`select project_delete_reaches($1) as r`, [project])).r; const b = await base();
    const review = await row(`select id from independent_reviews where subject_kind = 'delivery' and subject_id = $1`, [(await (async () => { const o = await single(); await report(o.sub, "Reviewer Bot 7"); return o; })()).sub.id]); const g = await proven(); const proof = await idOf("proofs", "run_manifest_id = $1", [g.run]);
    const links: [string, () => Promise<unknown>][] = [["override", async () => set("overrides", await override(b.project, C12, "delivery", b.sub), { project_id: project })], ["independent review", async () => { await set("independent_reviews", review, { project_id: project, package_id: pkg }); await raw(`update object_uploads set project_id = $1 where id = (select report_upload_id from independent_reviews where id = $2)`, [project, review]); }],
      ["unit", () => raw(`insert into coverage_units (project_id, unit, classification, rationale, created_by, last_proof_id) values ($1, 'x', 'generated', 'r', $2, $3)`, [project, S, proof])]];
    for (const [name, make] of links) { await db.exec("savepoint l"); expect(await reaches()).toBe(false); await make(); expect(await reaches(), name).toBe(true); await db.exec("rollback to savepoint l"); }
  }));
  it.each(WHO)("%s: the time of a proof that takes a unit out of the inventory of the project", (w) => withRollback(db, async () => {
    const who = id[w]; const b = await base({ bare: true }); const k = await f.generated(b.project, b.rev, S); const run = await runOf(k, b.rev, b.m, [FILES[0]], { commit: "commit H" }); await f.prove(run, b.e); const proof = await idOf("proofs", "run_manifest_id = $1", [run]);
    const sub: Sub = await f.submit(b.pkg, b.rev, b.m); await f.assess(sub, b.e); const units = async () => (await q(`select 1 from generated_scope_units($1)`, [b.project])).length;
    await raw(`insert into coverage_units (project_id, unit, classification, rationale, created_by, last_proof_id, created_at) select $1, 'app/src/gen', 'excluded', 'r', $2, id, created_at from proofs where id = $3`, [b.project, S, proof]); expect(await units()).toBe(1);
    const to = { created_at: (await one<{ t: string }>(`select (created_at - interval '1 second')::text as t from proofs where id = $1`, [proof])).t };
    expect(await missing(() => change(who, [KEPT], "proofs", proof, to))).toEqual([C12]); await change(who, [KEPT, C12], "proofs", proof, to); expect(await units()).toBe(0);
  }));
});

describe("an act that waits", () => {
  it("is stale when a condition of another kind came after its proposal, and not for one more finding", () => withRollback(db, async () => {
    for (const w of ["person holder", "directed AI"] as const) {
      await db.exec("savepoint a"); const who = id[w]; const b = await assessed("satisfied"); const approve = (p: Awaited<ReturnType<typeof propose>>) => rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()]);
      const p = await propose(who, "god_change", [KEPT], "assessments", b.key, { p_fields: { version: 9 } }); await f.assess(b.sub, b.e, "not_satisfied");
      expect((await rpc("god_act_view", [p.act_id, p.approver_id])).stale_reason).toBe("statement_stale"); expect(await approve(p)).toMatchObject({ status: "stale" }); expect(await missing(() => change(who, [KEPT], "assessments", b.key, { version: 9 }))).toEqual([C12]);
      await db.exec("rollback to savepoint a"); const c = await found(); const e = await evidence(c.sub); const n = await propose(who, "god_change", [KEPT], "evidence_items", e, { p_fields: { summary: "Other" } });
      await rpc("raise_finding", [c.sub.id, c.sub.sha, "blocking", null, "One more", c.x, rid()]); expect(await approve(n)).toMatchObject({ status: "applied" }); await db.exec("rollback to savepoint a");
    }
  }));
});

it("an act locks the package of each delivery that its record belongs to, and for the inventory and the designations the project", () => withRollback(db, async () => {
  const g = await proven(); await f.assess(g.sub, g.e); const finding = (await rpc("raise_finding", [g.sub.id, g.sub.sha, "blocking", null, "F", g.x, rid()])) as Obj; await f.deliveryReview(g.sub, g.x); void finding;
  const f1 = await idOf("findings", "submission_id = $1", [g.sub.id]); const r1 = await row(`insert into finding_resolutions (finding_id, project_id, version, status, rationale, actor_id, request_id) values ($1, $2, 1, 'resolved', 'r', $3, $4) returning id`, [f1, g.project, g.x, rid()]);
  const locked = async (t: string, k: string) => (await one<{ a: boolean }>(`select xmax::text::bigint <> 0 as a from ${t} where id = $1`, [k])).a;
  const kinds: [string, string, string, string][] = [["assessments", await idOf("assessments", "submission_id = $1", [g.sub.id]), "packages", g.pkg], ["submission_reviews", await idOf("submission_reviews", "submission_id = $1", [g.sub.id]), "packages", g.pkg],
    ["findings", f1, "packages", g.pkg], ["finding_resolutions", r1, "packages", g.pkg], ["proofs", await idOf("proofs", "run_manifest_id = $1", [g.run]), "packages", g.pkg], ["run_manifests", g.run, "packages", g.pkg], ["generation_contracts", g.contract, "packages", g.pkg],
    ["coverage_units", await idOf("coverage_units", "project_id = $1", [g.project]), "projects", g.project], ["evidence_reviewer_designations", await idOf("evidence_reviewer_designations", "project_id = $1", [g.project]), "projects", g.project]];
  for (const [kind, key, t, k] of kinds) {
    await db.exec("savepoint k"); await raw(`create temp table k on commit drop as select * from ${t} where id = $1`, [k]); await raw(`delete from ${t} where id = $1`, [k]); await raw(`insert into ${t} select * from k`, []);   // a new row: the lock of the fixture is gone
    expect(await locked(t, k)).toBe(false); await rpc("god_act_delivery_lock", ["god_change", kind, key, { p_fields: {} }]); expect(await locked(t, k), kind).toBe(true); await db.exec("rollback to savepoint k");
  }
  // the delete of another package that takes a run of this delivery along, and a proof that a unit of the inventory names
  const c = await across({ named: false, tasks: ["T-9"] }); const proof = await idOf("proofs", "run_manifest_id = $1", [g.run]); await raw(`update coverage_units set last_proof_id = $2 where project_id = $1`, [g.project, proof]);
  for (const [op, kind, key, t, k] of [["god_delete", "packages", c.pkg2, "packages", c.pkg], ["god_change", "proofs", proof, "projects", g.project], ["god_delete", "generation_contracts", g.contract, "projects", g.project]]) {
    await db.exec("savepoint k"); await raw(`create temp table k on commit drop as select * from ${t} where id = $1`, [k]); await raw(`delete from ${t} where id = $1`, [k]); await raw(`insert into ${t} select * from k`, []);
    expect(await locked(t, k)).toBe(false); await rpc("god_act_delivery_lock", [op, kind, key, { p_fields: {} }]); expect(await locked(t, k), `${op} ${kind}`).toBe(true); await db.exec("rollback to savepoint k");
  }
}));
