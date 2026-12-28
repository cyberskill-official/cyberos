// The general rule of migration god_delivery_conditions, by sequences of acts (REQ-GOD-05): from a start state of a delivery, each act on the records that Gate 2
// reads, and pairs of them, with the ordinary functions between them. Each GOD act names the code of each cause that goes with it. The causes are read here
// from the tables, and from the list of the gate (gate2_rule_codes), so the check does not depend on the marks of gate2_delivery_codes.
// An ordinary run has one state, because CI gives 15 minutes to all tests. Before the merge of a migration that changes a function of these rules, run
// SEQ_STATES=all (each state, about 25 minutes for the two files) and give the result in the progress row.
// Security-sensitive: access rules. Synthetic data only.
import { beforeAll, describe, expect, it } from "vitest";
import { withRollback } from "./db";
import { rid } from "./team-fixtures";
import { act, db, f, id, KEPT, one, openGuard, q, rpc, SESSION } from "./god-verdict-fixtures";
import { base, GATE2, generated, HAND, raw, S, twoRuns, version, type Obj, type Sub } from "./god-delivery-fixtures";

beforeAll(async () => { await openGuard(); }, 120_000);
const FAR = "2099-01-01T00:00:00Z"; const PAST = "2001-01-01T00:00:00Z";
type Start = { sub: Sub; scope: Obj; run?: string; contract?: string };
const update = (t: string, where: string, set: string, p: unknown[]) => raw(`update ${t} set ${set} where ${where}`, p);
const MORE: { name: string; make: (who: string) => Promise<Start> }[] = [
  { name: "two open findings, and an assessment of the approver that is not satisfied", make: async () => { const b = await base({ verdict: "not_satisfied" });
    for (const t of ["One", "Two"]) await rpc("raise_finding", [b.sub.id, b.sub.sha, "blocking", null, t, b.x, rid()]);
    await update("assessments", "submission_id = $1", "assessor_id = $2", [b.sub.id, S]); return b; } },
  { name: "the approver has two declarations, and a review of another fingerprint", make: async () => { const b = await base({ declared: [S] }); await raw(`insert into submission_declarations (submission_id, project_id, human_id, role) values ($1, $2, $3, 'operator')`, [b.sub.id, b.project, S]);
    await f.deliveryReview(b.sub, b.x); await update("submission_reviews", "submission_id = $1", "subject_sha256 = $2", [b.sub.id, "0".repeat(64)]); return b; } },
  { name: "a member submitted, asked two times and is declared", make: async () => { const b = await base();
    for (const kind of ["gate2", "acceptance"]) await q(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ($1, $2, $3, $4, 'r', 'g', 'd', $5)`, [kind, b.project, JSON.stringify({ submission: b.sub.id }), b.sub.sha, b.m]);
    return b; } },
  { name: "a run with another output, a failed check and no proof", make: async () => { const g = await generated({}); await update("run_manifests", "id = $1", `output_commit = 'commit H', results = '[{"check":"c","outcome":"fail"}]'`, [g.run]); return g; } },
  { name: "a proved run whose contract is not frozen and is not of the approver", make: async () => { const g = await generated({ proof: true }); await update("generation_contracts", "id = $1", "frozen_at = null, created_by = $2", [g.contract, g.m]); return g; } },
  { name: "a named run with two tasks outside the revision", make: async () => { const g = await generated({ proof: true }); await update("run_manifests", "id = $1", `task_scope = '{"tasks":["T-8","T-9"]}'`, [g.run]); return g; } },
  { name: "the evidence fails, and its attachment is not bound", make: async () => { const b = await base(); await raw(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', 'evidence/x', $2) on conflict do nothing`, ["9".repeat(64), S]);
    await raw(`insert into object_bindings (sha256, project_id, created_by, tombstoned_at) values ($1, $2, $3, now())`, ["9".repeat(64), b.project, S]); await update("evidence_items", "submission_id = $1", "result = 'fail', object_sha256 = $2", [b.sub.id, "9".repeat(64)]); return b; } },
  { name: "two named runs, and each one proves a part of the files", make: async () => { const g = await twoRuns({}); return { ...g, run: g.runs[0] }; } },
  { name: "two named runs, and the one with each file has a failed check", make: async () => { const g = await twoRuns({ full: true, outcome: "fail" }); return { ...g, run: g.runs[0] }; } },
  { name: "one person, accepted, and the act set the independent review aside", make: async (who) => { const b = await GATE2.find((c) => c.name === "one person and no independent review")!.make(""); const h = await one<{ p: string }>(`select project_id as p from submissions where id = $1`, [b.sub.id]);
    await f.independentReview(h.p, b.sub, S, "Reviewer Bot 7", "delivery"); await update("independent_reviews", "subject_id = $1", "subject_sha256 = $2", [b.sub.id, "0".repeat(64)]);
    await act(who, "gate2_accept", [SESSION, "C-11", "team:independent_review_missing"], "submissions", b.sub.id, { p_submission_sha256: b.sub.sha, p_generated_scope: { ...HAND, coverage_version: await version(h.p) } }); return b; } },
  { name: "accepted, and the act set the open finding aside", make: async (who) => { const b = await base(); await rpc("raise_finding", [b.sub.id, b.sub.sha, "blocking", null, "Not correct", b.x, rid()]);
    await act(who, "gate2_accept", [SESSION, "C-12"], "submissions", b.sub.id, { p_submission_sha256: b.sub.sha, p_generated_scope: { ...HAND, coverage_version: await version(b.project) } }); return b; } },
  { name: "accepted, and the act set the proof of generated scope aside", make: async (who) => { const g = await generated({});
    await act(who, "gate2_accept", [SESSION, "C-12"], "submissions", g.sub.id, { p_submission_sha256: g.sub.sha, p_generated_scope: { ...g.scope, coverage_version: await version(g.project) } }); return g; } },
];
/** The state of an ordinary run: it found faults, and CI gives 15 minutes to all tests together. SEQ_STATES=all makes each state, and SEQ_ALL=1 also each pair: hours. tests/god_gate2_rule.test.ts has each column always. */
const FULL = !!(process.env.SEQ_ALL || process.env.SEQ_STATES); const DAILY = /^two named runs, and each one/;
const STARTS = [...GATE2.slice(1).map((c) => ({ name: c.name, make: c.make as (who: string) => Promise<Start> })), ...MORE];

type Step = { op: string; kind: string; key: string; fields?: Obj; ordinary?: () => Promise<unknown> };
/** The approver of the project; each person while it has none, because one of them can get the role. */
const approvers = async (sub: string, people: string[]) => { const a = (await q<{ u: string }>(`select z.user_id as u from approver_assignments z join submissions x on x.project_id = z.project_id where x.id = $1 and z.effective_to is null`, [sub])).map((r) => r.u); return a.length ? a : people; };
/** The causes, as "<code> <cause>", for these persons: each one from its records, as if the delivery had no decision. `carry`: who needs the independent review as the approver. */
const causes = async (sub: string, people: string[], carry: string[]) => new Set((await one<{ c: string[] }>(`with x as (select * from submissions where id = $1),
    crit as (select c.v->>'id' as c from x join package_revisions r on r.id = x.revision_id cross join lateral jsonb_array_elements(coalesce(r.content->'criteria', '[]'::jsonb)) c(v)),
    tc as (select team_case(package_id)->>'case' as k from x), appr as (select z.user_id as u from approver_assignments z join x on x.project_id = z.project_id where z.effective_to is null),
    las as (select crit.c, a.* from crit left join lateral (select * from assessments a where a.submission_id = $1 and a.criterion_id = crit.c order by a.version desc limit 1) a on true),
    runs as (select m.* from submission_runs n join run_manifests m on m.id = n.run_manifest_id where n.submission_id = $1),
    counted as (select m.* from run_manifests m join x on x.project_id = m.project_id where exists (select 1 from submission_runs n where n.submission_id = x.id and n.run_manifest_id = m.id) or m.id = any(x.scope_runs)
                  or (x.scope_runs is null and same_commit(m.output_commit, x.output_ref) and m.created_at <= x.created_at and (m.created_by = x.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = x.id and d.human_id = m.created_by)))),
    seen as (select m.* from run_manifests m join x on x.project_id = m.project_id where not exists (select 1 from counted c where c.id = m.id) and (m.id = any(x.matching_runs) or (x.matching_runs is null and same_commit(m.output_commit, x.output_ref) and m.created_at <= x.created_at))),
    tasks as (select r.id, t from package_revisions r join x on x.revision_id = r.id cross join lateral jsonb_array_elements(coalesce(r.content->'tasks', '[]'::jsonb)) k cross join lateral (select k->>'id' as t) y),
    proof as (select r.id, (select p.verdict = 'pass' from proofs p join x on true where p.run_manifest_id = r.id and p.project_id = x.project_id
                 and case (select k from tc) when 'one' then p.assessed_by = approver_at(p.project_id, p.created_at) else p.assessed_by = evidence_reviewer_at(p.project_id, p.created_at) end
                 and ((select k from tc) <> 'full' or (p.assessed_by not in (x.submitter_id, r.created_by) and p.assessed_by not in (select u from appr) and not exists (select 1 from submission_declarations d where d.submission_id = x.id and d.human_id = p.assessed_by)))
                 order by p.seq desc limit 1) as pass from runs r),
    k as (select r.id as run, g.*, r.contract_sha256 as used from runs r left join generation_contracts g on g.id = r.contract_id),
    wrong as (select r.id as run, w from runs r join x on true left join k on k.run = r.id cross join lateral (values
        ('project', r.project_id <> x.project_id), ('frozen', k.frozen_at is null or k.project_id <> x.project_id), ('revision', k.revision_id is distinct from x.revision_id), ('approver', k.created_by is distinct from approver_at(x.project_id, k.created_at)),
        ('contract', k.contract_sha256 is distinct from r.contract_sha256), ('source', r.source_hashes->>'package' is distinct from x.revision_sha256), ('output', norm_commit(r.output_commit) is distinct from norm_commit(x.output_ref)),
        ('checks', exists (select 1 from jsonb_array_elements(r.results) e where e->>'outcome' is distinct from 'pass'))) v(w, bad) where bad),
    units as (select u from x cross join lateral generated_scope_units(x.project_id) u)
  select array(select 'sdd:revision_superseded current' from x join packages p on p.id = x.package_id where p.current_approved_revision is distinct from x.revision_id
    union all select 'C-12 superseded' from x join packages p on p.id = x.package_id where p.current_approved_revision is distinct from x.revision_id
    union all select 'sdd:version_superseded ' || y.id from submissions y join x on x.delivery_id = y.delivery_id and y.version > x.version
    union all select c || ' contributor' from unnest(array['sdd:attribution_missing', 'C-12']) c where not exists (select 1 from submission_declarations d where d.submission_id = $1 and d.role = 'contributor')
    union all select 'C-12 evidence ' || c from crit where not exists (select 1 from evidence_items e where e.submission_id = $1 and e.criterion_id = crit.c and e.result = 'pass')
    union all select 'C-12 verdict ' || c from las where verdict is distinct from 'satisfied'
    union all select 'C-12 assessor ' || c from las join x on true where las.id is not null and case (select k from tc) when 'one' then las.assessor_id is distinct from approver_at(x.project_id, las.created_at)
        when 'two' then las.assessor_id is distinct from evidence_reviewer_at(x.project_id, las.created_at) or las.assessor_id in (select u from appr)
        else las.assessor_id in (select u from appr) or las.assessor_id = x.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = x.id and d.human_id = las.assessor_id) end
    union all select 'C-12 finding ' || i.id || ' ' || i.text from findings i where i.submission_id = $1 and i.severity = 'blocking' and coalesce((select r.status from finding_resolutions r where r.finding_id = i.id order by r.version desc limit 1), '') <> 'resolved'
    union all select 'C-12 attachment ' || e.id from evidence_items e join x on true where e.submission_id = $1 and e.object_sha256 is not null and not exists (select 1 from object_bindings b where b.sha256 = e.object_sha256 and b.project_id = x.project_id and b.tombstoned_at is null)
    union all select 'C-12 scope ' || c.id || ' ' || t from counted c cross join lateral jsonb_array_elements_text(coalesce(c.task_scope->'tasks', '[]'::jsonb)) t where t not in (select t from tasks)
    union all select 'sdd:runs_out_of_scope ' || c.id || ' ' || t from seen c cross join lateral jsonb_array_elements_text(coalesce(c.task_scope->'tasks', '[]'::jsonb)) t where t not in (select t from tasks)
    union all select 'C-12 unit ' || u from units
    union all select 'C-12 proof ' || p.id from proof p where not coalesce(p.pass, false) and exists (select 1 from units)
    union all select 'C-12 output ' || r.id || ' ' || u from runs r cross join units where not exists (select 1 from jsonb_object_keys(r.output_hashes) o where units_overlap(o, u))
    -- what is wrong with a run is one cause: only a GOD act can end it, so the last act that does names the code
    union all select distinct 'C-12 run ' || w.run from wrong w where exists (select 1 from units)
    union all select p::text || ' C-11 approver' from unnest($2::uuid[]) p join x on true where case when (select k from tc) = 'one' then not exists (select 1 from independent_reviews i where i.subject_kind = 'delivery' and i.subject_id = x.id and i.subject_sha256 = x.content_sha256 and exists (select 1 from object_bindings b where b.sha256 = i.report_sha256 and b.project_id = i.project_id and b.tombstoned_at is null) and not exists (select 1 from appr where independent_review_names(i.identity, u))) and (p = any($3::uuid[]) or exists (select 1 from submission_declarations d where d.submission_id = x.id and d.human_id = p))
        else exists (select 1 from submission_declarations d where d.submission_id = x.id and d.human_id = p) and not exists (select 1 from submission_reviews r join users u on u.id = r.reviewer_id and u.kind = 'person' where r.submission_id = x.id and r.subject_sha256 = x.content_sha256 and r.reviewer_id <> p) end
    union all select p::text || ' C-11 ' || k.cause from unnest($2::uuid[]) p join x on true join lateral (select d.id::text as cause from submission_declarations d where d.submission_id = x.id and d.human_id = p union all select 'submitted' where x.submitter_id = p
        union all select a.id::text from approval_requests a where a.kind in ('gate2', 'acceptance') and a.subject->>'submission' = x.id::text and a.raised_by = p) k on true where not holder_review_condition_met('delivery', x.id, p)) as c`, [sub, people, carry])).c);
/** What the gate itself asks (gate2_rule_codes, 0275), for each person and each list of changed files: the codes that the acceptance needs whichever named run it cites. No text of 0277 is in this list.
 * The changed files do not depend on the person, so one person states each list. A run of another project is no citation: gate2_accept refuses it (sdd:run_not_of_project), and no act sets that aside. */
const gateAsks = async (sub: string, people: string[]) => new Set((await one<{ c: string[] }>(`with said as (select f, r from (values (array['app/src/hand.ts']), (array['app/src/gen/a.ts']), (array['app/src/gen/b.ts']), (array['app/src/gen/a.ts', 'app/src/gen/b.ts']), (array['app/src/gen/a.ts', 'app/src/other/c.ts'])) v(f)
      cross join lateral (select null::uuid as r union all select b.run_manifest_id from submission_runs b join run_manifests m on m.id = b.run_manifest_id join submissions x on x.id = b.submission_id where x.id = $1 and m.project_id = x.project_id) n),
    asked as (select p, f, c, (select count(*) from said y where y.f = said.f) as runs from said join unnest($2::uuid[]) p on p = $3 or f = array['app/src/hand.ts'] left join run_manifests m on m.id = r
      cross join lateral unnest(gate2_rule_codes($1, p, jsonb_strip_nulls(jsonb_build_object('changed_units', f, 'run_manifest_id', r, 'contract_id', m.contract_id)), null)) c)
  select array(select c || ' asked of ' || p || ' for ' || f::text from asked where c <> all(array['channel:approval_needs_session', 'C-06-membership', 'sdd:not_approver']) and not exists (select 1 from decisions d where d.submission_id = $1) group by p, f, c, runs having count(*) = runs) as c`, [sub, people, S])).c);
const code = (c: string) => /(C-1[12]|(sdd|team):\w+)/.exec(c)![1];

/** The acts on the records of the delivery and its project: for each column that Gate 2 reads, the values that can take a condition away or give one; and each delete. */
async function steps(s: Start): Promise<Step[]> {
  const h = await one<{ project_id: string; package_id: string; delivery_id: string; revision_id: string; content_sha256: string; revision_sha256: string; submitter_id: string }>(`select * from submissions where id = $1`, [s.sub.id]);
  const m = h.submitter_id; const e = (await q<{ u: string }>(`select user_id as u from evidence_reviewer_designations where project_id = $1`, [h.project_id]))[0]?.u ?? S; const other = await f.project(S, [await f.person()]);
  const x = (await q<{ u: string }>(`select user_id as u from memberships where project_id = $1 and user_id not in ($2, $3, $4)`, [h.project_id, m, e, S]))[0]?.u ?? await f.person(); const approved = (await one<{ r: string }>(`select current_approved_revision as r from packages where id = $1`, [h.package_id])).r;
  const contract = s.contract ? await one<Obj>(`select contract_sha256 as sha from generation_contracts where id = $1`, [s.contract]) : null; const persons = [m, e, x, S]; const files = { "app/src/gen/a.ts": "a".repeat(64) };
  const value: Record<string, unknown[]> = {
    verdict: ["satisfied", "not_satisfied", "pass", "fail"], criterion_id: ["AC-1", "AC-9"], version: [9], assessor_id: persons, assessed_by: persons, created_by: persons, submitter_id: persons, human_id: persons, reviewer_id: persons, raised_by: [x], user_id: [m, x],
    created_at: [PAST, FAR], result: ["pass", "fail"], object_sha256: [null], tombstoned_at: [null, PAST], severity: ["non_blocking"], text: ["Other"], status: ["resolved", "reopened"], role: ["contributor", "operator"], revision_id: [approved], project_id: [h.project_id, other.project],
    scope_runs: [[], s.run ? [s.run] : []], matching_runs: [[]], output_ref: ["commit G", "commit H"], content_sha256: ["0".repeat(64)], revision_sha256: [h.revision_sha256], task_scope: [{}, { tasks: ["T-8"] }, { tasks: ["T-9"] }], output_commit: ["commit G", "commit H"],
    output_hashes: [files, {}, { ...files, "app/src/gen/b.ts": "b".repeat(64), "app/src/other/c.ts": "c".repeat(64) }], run_manifest_id: (await q<{ i: string }>(`select id as i from run_manifests where project_id = $1`, [h.project_id])).map((r) => r.i), results: [[{ check: "c", criterion: "AC-1", outcome: "pass", evidence: "r" }]], source_hashes: [{ package: h.revision_sha256 }], contract_sha256: contract ? [contract.sha] : [], frozen_at: [PAST], seq: [900_000, -5], classification: ["governing-input", "generated"],
    unit: ["app/src/other"], last_proof_id: [null], effective_from: [PAST, FAR], effective_to: [null, PAST], subject_sha256: [h.content_sha256], subject: [{}], kind: ["open_choice"], current_approved_revision: [h.revision_id], required: [true],
  };
  const tables: Record<string, string[]> = {
    assessments: ["verdict", "criterion_id", "assessor_id", "created_at"], evidence_items: ["result", "criterion_id", "object_sha256"], findings: ["severity", "text"], submission_declarations: ["human_id", "role"], submission_runs: ["run_manifest_id"], submission_reviews: ["subject_sha256", "reviewer_id"], independent_reviews: ["subject_sha256"],
    submissions: ["submitter_id", "revision_id", "version", "project_id", "output_ref", "content_sha256", "revision_sha256", "scope_runs", "matching_runs", "created_at"], run_manifests: ["task_scope", "output_commit", "output_hashes", "results", "source_hashes", "contract_sha256", "created_by", "project_id"],
    proofs: ["verdict", "assessed_by", "created_at", "seq"], generation_contracts: ["frozen_at", "revision_id", "created_by", "contract_sha256"], coverage_units: ["classification", "unit", "created_by", "seq", "project_id"], evidence_reviewer_designations: ["user_id", "effective_from", "effective_to"],
    object_bindings: ["tombstoned_at"], approval_requests: ["raised_by", "subject", "kind"], packages: ["current_approved_revision"], approver_assignments: ["user_id"], memberships: ["effective_to"], separation_settings: ["required"],
  };
  const out: Step[] = [];
  for (const [t, columns] of Object.entries(tables)) {
    const rows = await q<{ k: string }>(`select ${t === "submission_runs" ? "submission_id || ':' || run_manifest_id" : "id::text"} as k from ${t} t where position($1 in to_jsonb(t)::text) > 0 or position($2 in to_jsonb(t)::text) > 0 or position($3 in to_jsonb(t)::text) > 0 or position($4 in to_jsonb(t)::text) > 0 ${t === "separation_settings" ? "or true" : ""}`, [s.sub.id, h.project_id, h.package_id, h.delivery_id]);
    for (const { k } of rows) {
      const key = t === "submission_runs" ? JSON.stringify({ submission_id: k.split(":")[0], run_manifest_id: k.split(":")[1] }) : k;
      for (const c of columns) for (const v of value[c]) out.push({ op: "god_change", kind: t, key, fields: { [c]: v, ...(c === "effective_to" ? { ended_by: v === null ? null : S } : {}) } });
      if (!["packages", "separation_settings"].includes(t) && !(t === "submissions" && k === s.sub.id)) out.push({ op: "god_delete", kind: t, key });
    }
  }
  // each record of the project that has a project of its own, moved to the other project: the pair with the delete of that project is always made
  for (const { t } of await q<{ t: string }>(`select relname::text as t from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'project_id' and not a.attisdropped where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace and god_kind_named(relname::text) order by 1`))
    for (const { k } of await q<{ k: string }>(`select god_row_id($2, to_jsonb(t)) as k from ${t} t where t.project_id = $1`, [h.project_id, t])) if (k && !out.some((x) => x.kind === t && x.key === k && x.fields?.project_id === other.project)) out.push({ op: "god_change", kind: t, key: k, fields: { project_id: other.project } });
  out.push({ op: "god_delete", kind: "projects", key: other.project });
  const sub = s.sub; const ordinary = (name: string, fn: () => Promise<unknown>) => out.push({ op: name, kind: "", key: "", ordinary: fn });
  ordinary("assess", () => f.assess(sub, e)); ordinary("review", () => f.deliveryReview(sub, x)); ordinary("appoint", () => rpc("appoint_approver", [h.project_id, x, S, rid()])); ordinary("reviewer", () => f.designate(h.project_id, x));
  if (s.run) { ordinary("prove", () => f.prove(s.run!, e)); ordinary("exclude", () => rpc("record_coverage_unit", [h.project_id, "app/src/gen", "excluded", "r", "{}", "eligible", S, rid()])); }
  for (const { i, n } of await q<{ i: string; n: number }>(`select id as i, seq as n from findings where submission_id = $1`, [sub.id])) ordinary(`resolve ${n}`, () => rpc("resolve_finding", [i, "resolved", "Corrected", x, rid()]));
  return out;
}
const text = (s: Step) => `${s.op} ${s.kind} ${JSON.stringify(s.fields ?? {})}`;

describe("the general rule for a delivery, by sequences of acts", () => {
  /** Applies the step, naming only what a refusal asks for: the codes named; null when the records refuse the step. */
  const apply = async (who: string, s: Step): Promise<string[] | null> => {
    await db.exec("savepoint s");
    if (s.ordinary) { try { await s.ordinary(); return []; } catch { await db.exec("rollback to savepoint s"); return null; } }
    const args = s.fields ? { p_fields: s.fields } : {}; const codes: string[] = [KEPT];
    for (let i = 0; i < 12; i++) {
      try { await act(who, s.op, codes, s.kind, s.key, args); return codes; } catch (e) {
        await db.exec("rollback to savepoint s"); const m = (e as Error).message;
        const list = / Detail: (.*)$/.exec(/sets aside rules that the act does not name/.test(m) ? m : "")?.[1].split(", ") ?? (/ \(channel:approval_needs_session\)/.test(m) ? [SESSION] : [/\[([^\]]+)\]/.exec(m)?.[1] ?? ""]);
        if (list.some((c) => !c || /^(core:in|core:record_missing)/.test(c) || codes.includes(c))) return null;
        codes.push(...list);
      }
    }
    return null;
  };
  it.each(STARTS.filter((x) => FULL || DAILY.test(x.name)))("$name", ({ make }) => withRollback(db, async () => {
    const who = id["unattended AI"]; const s = await make(who); const every = !!process.env.SEQ_ALL; const bad: string[] = []; const t0 = performance.now();
    const people = (await q<{ p: string }>(`select $2::uuid as p union select $3::uuid union select submitter_id from submissions where id = $1 union select human_id from submission_declarations where submission_id = $1
      union select raised_by from approval_requests where subject->>'submission' = $1::text`, [s.sub.id, S, who])).map((r) => r.p);
    const every1 = await steps(s); const tables = new Set<string>();
    // an ordinary run makes one move to the other project for each table, each act on a run, and each third one of the other acts
    const all = FULL ? every1 : every1.filter((x, i) => x.ordinary || x.kind === "projects" || (x.fields?.project_id ? !tables.has(x.kind) && !!tables.add(x.kind) : /run/.test(x.kind) || i % 3 === 0)); let carry = await approvers(s.sub.id, people); const start = await causes(s.sub.id, people, carry); const asks = await gateAsks(s.sub.id, people); const first: { s: Step; lost: string[]; moved: string }[] = [];
    /** Applies the step to these causes: the causes that went, or null. A GOD act that did not name the code of one is a fault. */
    const check = async (before: Set<string>, asked: Set<string>, step: Step, chain: string) => {
      const named = await apply(who, step); if (!named) return null;
      if (!(await q(`select 1 from submissions where id = $1`, [s.sub.id])).length) return null;
      const now = await causes(s.sub.id, people, carry); const lost = [...before].filter((c) => !now.has(c));
      if (!step.ordinary) { const fault = lost.filter((c) => !named.includes(code(c))); const moved = step.kind === "approver_assignments" || (step.kind === "submissions" && !!step.fields?.project_id); const after = await gateAsks(s.sub.id, people);
        // an act on the approver, and a move of the delivery to another project, change who the gate asks: their part is read in `lost`. The team codes explain C-11
        fault.push(...[...asked].filter((c) => !after.has(c) && !(moved && /C-11|team:/.test(c)) && !named.includes(code(c)) && !(c.startsWith("team:") && after.has(c.replace(/^\S+/, "C-11"))))); if (fault.length) bad.push(`${chain}${text(step)}: ${fault.join(", ")}`); }
      return { lost, moved: [...lost.map((c) => `-${code(c)}`), ...[...now].filter((c) => !before.has(c)).map((c) => `+${c.replace(/[0-9a-f-]{36}/g, "")}`)].sort().join() };
    };
    for (const step of all) {
      await db.exec("savepoint one"); const r = await check(start, asks, step, ""); if (r) first.push({ s: step, ...r }); await db.exec("rollback to savepoint one");
    }
    expect(first.length).toBeGreaterThan(10);
    // The first act of a pair moves a condition: one act for each table and move. The second one takes a cause away on its own, one for each column, or it is on the
    // table of the first one. SEQ_ALL=1 makes each pair; without it each eighth pair is made (each 24th one in an ordinary run), always the same ones.
    const oneEach = <T,>(list: T[], key: (x: T) => string) => { const seen = new Set<string>(); return list.filter((x) => every || (!seen.has(key(x)) && seen.add(key(x)))); };
    const openers = oneEach(first.filter((x) => every || x.moved), (x) => `${x.s.op} ${x.s.kind} ${x.moved}`); const column = (x: Step) => `${x.op} ${x.kind} ${Object.keys(x.fields ?? {})[0] ?? ""}`;
    const acts = all.filter((x) => !x.ordinary); const takes = oneEach(first.filter((x) => !x.s.ordinary && x.lost.length).map((x) => x.s), (x) => column(x));
    const second = (a: Step) => every ? acts : [...new Set([...takes, ...oneEach(acts.filter((x) => x.kind === a.kind), column)])];
    let pairs = 0; let turn = 0; const last = all.find((x) => x.op === "god_delete" && x.kind === "projects")!;
    for (const a of first.filter((x) => x.s.fields?.project_id === last.key)) {
      await db.exec("savepoint two"); await apply(who, a.s); const middle = await causes(s.sub.id, people, carry); const asked = await gateAsks(s.sub.id, people); if (await check(middle, asked, last, `${text(a.s)} + `)) pairs++; await db.exec("rollback to savepoint two");
    }
    for (const a of openers) {
      await db.exec("savepoint two"); await apply(who, a.s); const atStart = carry; carry = await approvers(s.sub.id, people); const middle = await causes(s.sub.id, people, carry); const middleAsks = await gateAsks(s.sub.id, people);
      for (const b of second(a.s)) { if (b === a.s || (!every && turn++ % (FULL ? 8 : 24))) continue; await db.exec("savepoint three"); if (await check(middle, middleAsks, b, `${text(a.s)} + `)) pairs++; await db.exec("rollback to savepoint three"); }
      await db.exec("rollback to savepoint two"); carry = atStart;
    }
    if (process.env.SEQ_OUT) (await import("node:fs")).appendFileSync(process.env.SEQ_OUT, `${all.length} ${first.length} ${openers.length} ${pairs} ${Math.round(performance.now() - t0)} ${bad.length}\n`);
    expect(bad.slice(0, 20)).toEqual([]); expect(pairs).toBeGreaterThan(2);
  }), 3_600_000);
});
