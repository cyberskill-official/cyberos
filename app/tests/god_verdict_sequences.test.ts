// The general rule of migration god_direct_verdict_codes, by sequences of GOD acts (REQ-GOD-05): from a start state, each act on the records that Gate 1
// reads, and pairs of them. The codes that the acts name, with those of the approval at the end, hold each code that the approval needed at the start.
// An ordinary run has one state, because CI gives 15 minutes to all tests. Before the merge of a migration that changes a function of these rules, run
// SEQ_STATES=all (each state, about 25 minutes for the two files) and give the result in the progress row.
// Security-sensitive: access rules. Synthetic data only.
import { beforeAll, describe, expect, it } from "vitest";
import { U, withRollback } from "./db";
import { rid } from "./team-fixtures";
import { act, db, digest, f, GATE_READS, id, one, openGuard, q, rpc, SESSION, STARTS, type Rev } from "./god-verdict-fixtures";

beforeAll(async () => { await openGuard(); }, 120_000);

// ---- The general rule: a chain of acts that ends in an approval names each code that the approval needed at the start ----
/** A step is a direct GOD act, or an ordinary function of the owner that gives a right to decide (`rpc`). */
type Step = { op: "god_change" | "god_delete" | "grant_god" | "revoke_god" | "appoint_approver"; kind: string; id: string; fields?: Record<string, unknown> };
/** The acts on the records of one start state: for each column of GATE_READS that can hold another value, a value that can take a condition away; and each delete. */
/** S and each person who has a part in the revision at the start. */
const persons = async (rev: string) => (await q<{ p: string }>(`select $1::uuid as p union select human_id from contributions where revision_id = $2
  union select r.p from package_revisions x cross join lateral (values (x.created_by), (x.ready_by)) r (p) where x.id = $2 and r.p is not null union select raised_by from approval_requests where subject->>'revision' = $2::text`, [U.stephen, rev])).map((x) => x.p);
/** Complete content with its own fingerprint. */
const filled = async () => { const content = { policy_version: "p", criteria: [{ id: "AC-1", check: "c" }], tasks: [{ id: "T-1" }] }; return { content, content_sha256: await digest(content) }; };
async function steps(who: string, pkg: string, rev: Rev, x: { person: string; project: string; rev: string }): Promise<Step[]> {
  const now = "2026-12-27T00:00:00Z"; const project = (await one<{ p: string }>(`select project_id as p from packages where id = $1`, [pkg])).p;
  const value: Record<string, Record<string, unknown>[]> = {
    status: [{ status: "draft" }, { status: "superseded" }, { status: "ready", ready_at: now, ready_by: who }, { status: "ready", ready_at: now }], ready_by: [{ ready_by: x.person }, { ready_by: null }],
    content: [{ content: { nothing: true } }], content_sha256: [{ content_sha256: "0".repeat(64) }], predecessor_id: [{ predecessor_id: null }], created_by: [{ created_by: x.person }], created_at: [{ created_at: "2099-01-01T00:00:00Z" }],
    current_approved_revision: [{ current_approved_revision: null }], project_id: [{ project_id: x.project }], revision_id: [{ revision_id: x.rev }], human_id: [{ human_id: x.person }], user_id: [{ user_id: x.person }], reviewer_id: [{ reviewer_id: x.person }],
    raised_by: [{ raised_by: x.person }], subject: [{ subject: {} }], subject_sha256: [{ subject_sha256: "0".repeat(64) }], blocking_count: [{ blocking_count: 0, findings: [] }, { blocking_count: 1, findings: [{ text: "Another finding", severity: "blocking" }] }], effective_to: [{ effective_to: "2001-01-01T00:00:00Z", ended_by: U.stephen }, { effective_to: null, ended_by: null }],
    required: [{ required: true }], admitted_at: [{ admitted_at: null }], display_name: [{ display_name: "New" }], identity: [{ identity: "Nobody" }],
  };
  // the persons with a part in the revision, and the ordinary functions that give one of them the right to decide
  const parts = (await persons(rev.id)).filter((p) => p !== who && p !== U.stephen);
  const out: Step[] = parts.flatMap((p): Step[] => [{ op: "grant_god", kind: "users", id: p }, { op: "revoke_god", kind: "users", id: p }, { op: "appoint_approver", kind: "users", id: p, fields: { project } }]);
  if (!(await q(`select 1 from approver_assignments where project_id = $1 and effective_to is null`, [project])).length) out.push({ op: "appoint_approver", kind: "users", id: U.stephen, fields: { project } });
  value.content.push(await filled());
  for (const [t, l] of Object.entries(GATE_READS)) {
    if (["submissions", "submission_declarations", "submission_reviews", "org_admins", "service_identities", "service_credentials", "projects"].includes(t)) continue;   // no record of these states, or the accounts of S and of the holder
    const rows = await q<{ id: string }>(t === "users" ? `select u.id from users u where u.id <> $4 and u.id <> $5 and (exists (select 1 from memberships m where m.user_id = u.id and m.project_id = $2)) and $1::text <> $3`
      : t === "god_holders" ? `select h.id from god_holders h where h.user_id <> $4 and h.user_id in (select c.human_id from contributions c where c.revision_id = $3) and $1::text <> $2 and $5::text <> $4::text`
      : `select t.id from ${t} t where (position($1 in to_jsonb(t)::text) > 0 or position($2 in to_jsonb(t)::text) > 0 or position($3 in to_jsonb(t)::text) > 0) and $4::text <> $5`, [pkg, project, rev.id, who, U.stephen]);
    for (const { id: r } of rows) {
      for (const c of [...Object.keys(l.read)]) for (const fields of value[c] ?? []) out.push({ op: "god_change", kind: t, id: r, fields });
      out.push({ op: "god_delete", kind: t, id: r });
    }
  }
  // each record of the project that has a project of its own, moved to the other project: the pair with the delete of that project is always made
  for (const { t } of await q<{ t: string }>(`select relname::text as t from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'project_id' and not a.attisdropped where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace and god_kind_named(relname::text) order by 1`))
    for (const { k } of await q<{ k: string }>(`select god_row_id($2, to_jsonb(t)) as k from ${t} t where t.project_id = $1`, [project, t])) if (k && !out.some((o) => o.kind === t && o.id === k && o.fields?.project_id === x.project)) out.push({ op: "god_change", kind: t, id: k, fields: { project_id: x.project } });
  out.push({ op: "god_delete", kind: "projects", id: x.project });
  return out;
}
/** The state of an ordinary run: it found the most faults, and CI gives 15 minutes to all tests together. SEQ_STATES=all makes each state, and SEQ_ALL=1 also each pair: hours. */
const FULL = !!(process.env.SEQ_ALL || process.env.SEQ_STATES); const DAILY = /^a newer approved revision exists/;
describe("the general rule, by sequences of acts", () => {
  /** Applies the step, naming only what a refusal asks for: the codes named; null when the records refuse the step. */
  const apply = async (who: string, s: Step): Promise<string[] | null> => {
    if (s.op !== "god_change" && s.op !== "god_delete") {
      await db.exec("savepoint s");
      try { await rpc(s.op, s.op === "appoint_approver" ? [s.fields!.project, s.id, U.stephen, rid()] : [s.id, U.stephen, rid()]); return []; } catch { await db.exec("rollback to savepoint s"); return null; }
    }
    const args = s.fields ? { p_fields: s.fields } : {};
    const codes = (await one<{ c: string[] }>(`select god_act_unnamed_codes($1, $2, $3, $4::jsonb, $5, '{}') as c`, [s.op, s.kind, s.id, JSON.stringify(args), who])).c;   // the list of the first refusal
    for (let i = 0; i < 12; i++) {
      await db.exec("savepoint s");
      try { await act(who, s.op, ["C-26", ...codes], s.kind, s.id, args); return codes; } catch (e) {
        await db.exec("rollback to savepoint s"); const m = (e as Error).message;
        const list = / Detail: (.*)$/.exec(/sets aside rules that the act does not name/.test(m) ? m : "")?.[1].split(", ") ?? (/ \(channel:approval_needs_session\)/.test(m) ? [SESSION] : [/\[([^\]]+)\]/.exec(m)?.[1] ?? ""]);
        if (list.some((c) => !c || c.startsWith("core:in") || codes.includes(c))) return null;
        codes.push(...list);
      }
    }
    return null;
  };
  // the open findings and the causes of C-11 are read here from their records: this list does not depend on the marks of god_gate_codes
  /** The conditions for each person, as "<person> <code>", as if each one could be the approver later. The codes of the right to decide come for the holder only. */
  const needs = async (rev: string, who: string, people: string[]) => (await one<{ c: string[] }>(`select array(select g.person::text || ' ' || c from god_gate_codes((select jsonb_agg(jsonb_build_object('revision', $1::uuid, 'person', p, 'approver', true)) from unnest($2::uuid[]) p), false) g
    cross join lateral unnest(g.codes) c where c not like 'C-11#%' union all select p::text || ' C-10#open-' || o.review_id || '-' || o.seq from unnest($2::uuid[]) p, open_blocking_findings($1::uuid, (select content_sha256 from package_revisions where id = $1::uuid)) o
    union all select k.p::text || ' C-11#' || k.cause from (
      select t.human_id as p, 'holder-contribution-' || t.id as cause from contributions t where t.revision_id = $1::uuid union all select r.created_by, 'holder-created' from package_revisions r where r.id = $1::uuid
      union all select r.ready_by, 'holder-ready' from package_revisions r where r.id = $1::uuid
      union all select a.raised_by, 'holder-request-' || a.id from approval_requests a where a.kind = 'gate1' and a.subject->>'revision' = $1::text) k where k.p = any($2::uuid[]) and not holder_review_condition_met('revision', $1::uuid, k.p)
    union all select t.human_id::text || ' C-11#contributor-' || t.id from contributions t join package_revisions r on r.id = t.revision_id where r.id = $1::uuid and t.human_id = any($2::uuid[])
      and not review_condition_met('revision', r.id, t.human_id, 'full') and not review_condition_met('revision', r.id, t.human_id, team_case(r.package_id)->>'case')
    union all select $3::text || ' ' || c from unnest(gate_right_codes((select r.project_id from package_revisions r where r.id = $1), $3::uuid)) c order by 1) as c`, [rev, people, who])).c;
  const code = (x: string) => x.slice(37).split("#")[0]; const RIGHT = ["C-06-membership", "sdd:not_approver"]; const TEAM = ["team:independent_review_missing", "team:other_person_not_member"];
  /** The tables and the functions that give or end a right to decide: they name the refusals of the ordinary function, so the codes of the right can go. */
  const gives = (s: Step) => ["memberships", "approver_assignments", "god_holders", "users"].includes(s.kind);
  const there = async (rev: string) => (await q(`select 1 from package_revisions where id = $1`, [rev])).length > 0;
  it.each(STARTS.filter((x) => FULL || DAILY.test(x.name)))("$name", ({ make }) => withRollback(db, async () => {
    const t0 = performance.now(); const who = id["unattended AI"]; const { pkg, rev } = await make(who); const people = await persons(rev.id); const start = await needs(rev.id, who, people); expect(start.length).toBeGreaterThan(0);
    const findings = (await one<{ n: number }>(`select unresolved_blocking_findings($1, $2) as n`, [rev.id, rev.sha])).n; const starts = new Set(start.map(code));
    // the persons who carry the review of the team case: the approver at the start and each contributor; each person while the project has no approver
    const carry = (await q<{ p: string }>(`select human_id as p from contributions where revision_id = $1 union select z.user_id from approver_assignments z join package_revisions r on r.project_id = z.project_id where r.id = $1 and z.effective_to is null`, [rev.id])).map((r) => r.p);
    const noApprover = async () => !(await q(`select 1 from approver_assignments z join package_revisions r on r.project_id = z.project_id where r.id = $1 and z.effective_to is null`, [rev.id])).length;
    let none = await noApprover(); const atStart = none;   // before the last act of the chain
    const o = await f.project(U.stephen, [await f.person()]); const x = { person: await f.person(), project: o.project, rev: (await f.revision(o.pkg, U.stephen)).id };
    const every1 = await steps(who, pkg, rev, x); const tables = new Set<string>(); const all = FULL ? every1 : every1.filter((y) => y.fields?.project_id !== x.project || (!tables.has(y.kind) && !!tables.add(y.kind))); const bad: string[] = []; const first: { s: Step; named: string[]; loses: string; moves: string }[] = []; let pairs = 0;
    const text = (s: Step) => `${s.op} ${s.kind} ${JSON.stringify(s.fields ?? {})}`;
    /** What the chain did not name and the approval does not need now. The approval itself is made too when `end`. */
    const check = async (chain: Step[], named: string[], end: boolean) => {
      const now = await needs(rev.id, who, people); const forS = !now.includes(`${who} sdd:not_approver`);
      // the holder records the verdict of S while S is the approver, and else in their own name
      const mine = now.filter((c) => (c.startsWith(who) && (!forS || c.includes("#holder"))) || (forS && c.startsWith(U.stephen) && !c.includes("#holder"))).map(code);
      // a condition that is met is not set aside: the content is complete with its own fingerprint, or another case of the team applies and C-11 stays or is named
      const met = async (c: string) => (code(c) === "C-10" && !findings && chain.some((s) => "content" in (s.fields ?? {}))
          && (await one<{ m: boolean }>(`select content_sha256 = canonical_sha256(content) and gate1_content_gaps(id) = '[]' as m from package_revisions where id = $1`, [rev.id])).m)
        || (TEAM.includes(code(c)) && (now.includes(`${c.slice(0, 36)} C-11`) || (chain.length > 1 && named.includes("C-11"))))
        || (RIGHT.includes(code(c)) && chain.some(gives))
        // a person who did not contribute and is not the approver: another case of the team applies, and it asks for no
        // review of this person as an approver. Without an approver, only an ordinary function can do this (an appointment adds a member)
        || ((!none || !/^god_(change|delete)$/.test(chain.at(-1)!.op)) && !carry.includes(c.slice(0, 36)) && !c.includes("#") && ["C-11", ...TEAM].includes(code(c)) && (await one<{ m: boolean }>(`select team_case(package_id)->>'case' <> 'one' as m from package_revisions where id = $1`, [rev.id])).m);
      const lost: string[] = []; for (const c of start) if (!named.includes(code(c)) && !now.includes(c) && !(await met(c))) lost.push(c);
      if (end && !(await one<{ a: boolean }>(`select status = 'approved' as a from package_revisions where id = $1`, [rev.id])).a) { const a = await apply(who, { op: "god_change", kind: "package_revisions", id: rev.id, fields: { status: "approved" } }); if (a) lost.push(...mine.filter((c) => !a.includes(c))); }
      if (lost.length) bad.push(`${chain.map(text).join(" + ")}: ${lost.join(", ")}`);
    };
    const every = !!process.env.SEQ_ALL; const state = (x: Step) => x.fields && "status" in x.fields ? text(x) : "";
    for (const s of all) {
      await db.exec("savepoint one"); const named = await apply(who, s);
      if (named && await there(rev.id)) {
        const loses = named.filter((c) => starts.has(c)).join(); const now = await needs(rev.id, who, people);
        const moves = loses + now.filter((c) => !start.includes(c)).map(code).join() + (/^god_(change|delete)$/.test(s.op) ? "" : s.op);
        first.push({ s, named, loses, moves }); await check([s], named, every || !!moves || !!state(s));
      }
      await db.exec("rollback to savepoint one");
    }
    expect(first.length).toBeGreaterThan(5);
    // The first act of a pair moves a condition or the status: one act for each set of conditions. The second one takes a condition away, or moves the
    // status after an act that takes one away: one act for each table and set of conditions. SEQ_ALL=1 makes each pair, which takes an hour.
    const oneEach = (key: (x: (typeof first)[number]) => string) => { const seen = new Set<string>(); return first.filter((x) => every || ((x.moves || state(x.s)) && !seen.has(key(x)) && seen.add(key(x)))); };
    const last = all.find((s) => s.kind === "projects")!;
    for (const a of first.filter((y) => y.s.fields?.project_id === x.project)) {
      await db.exec("savepoint two"); await apply(who, a.s); none = await noApprover(); const named = await apply(who, last); if (named && await there(rev.id)) { pairs++; await check([a.s, last], [...a.named, ...named], false); } await db.exec("rollback to savepoint two"); none = atStart;
    }
    const second = oneEach((x) => `${x.s.kind} ${x.moves} ${state(x.s)}`);
    for (const a of oneEach((x) => `${x.moves} ${state(x.s)}`)) {
      await db.exec("savepoint two"); await apply(who, a.s); none = await noApprover();
      for (const b of second) {
        if (a === b || (!every && !b.loses && !(state(b.s) && a.loses))) continue;
        await db.exec("savepoint three"); const named = await apply(who, b.s);
        if (named && await there(rev.id)) { pairs++; await check([a.s, b.s], [...a.named, ...named], false); }
        await db.exec("rollback to savepoint three");
      }
      await db.exec("rollback to savepoint two"); none = atStart;
    }
    if (process.env.SEQ_OUT) (await import("node:fs")).appendFileSync(process.env.SEQ_OUT, `${all.length} ${first.length} ${pairs} ${Math.round(performance.now() - t0)} ${bad.length}\n`);
    expect(bad).toEqual([]); expect(pairs).toBeGreaterThan(5);
  }), process.env.SEQ_ALL ? 3_600_000 : 300_000);
});
