// The migrations of the lows-fix batch D2 (sdd/plan/ops/lows-triage-2026-12-17.md, D1 migrations): one describe for each item.
// Each test states the rule that the migration adds, against the throwaway local database.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, withRollback, type Db } from "./db";
import { probeChecks, runProbe } from "@/ops/health";
import { SCHEMA_MIGRATION } from "@/domain/export";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb results of the functions under test; the tests read their documented fields
type Json = Record<string, any>;
let db: Db; let project: string; let other: string; let pkg: string; let rev: Json; let otherPkg: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const rid = () => randomUUID();

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  other = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Other project', $1) returning id`, [U.stephen])).rows[0].id;
  await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2), ($1, $3, $2)`, [other, U.stephen, U.demo]);
  await db.query(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $2)`, [other, U.stephen]);
  pkg = (await rpc("create_package", [project, "P", U.stephen, rid()])).package_id;
  otherPkg = (await rpc("create_package", [other, "Q", U.stephen, rid()])).package_id;
  rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.1", criteria: [], plan: {}, tasks: [] }), U.demo, rid()]);
});

describe("sm-audit-lows class 4 (migration 0211)", () => {
  it("one current GOD holding for each user: a second current row is refused by the unique index", async () => {
    await withRollback(db, async () => {
      await db.query(`insert into god_holders (user_id, granted_by) values ($1, $1)`, [U.stephen]);
      await expect(db.query(`insert into god_holders (user_id, granted_by) values ($1, $1)`, [U.stephen])).rejects.toThrow(/god_holders_one_current/);
    });
    const ix = await db.query(`select indexname from pg_indexes where tablename = 'god_holders' and indexname like 'god_holders_%current%'`);
    expect(ix.rows.map((r) => (r as { indexname: string }).indexname)).toEqual(["god_holders_one_current"]);
  });
  it("a Gate 1 decision is never an acceptance: a Gate 1 accept is refused", async () => {
    await expect(db.query(`insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id)
      values ($1, $2, $3, 1, 'accept', $4, $5, $6)`, [project, pkg, rev.revision_id, rev.content_sha256, U.stephen, rid()])).rejects.toThrow(/decisions_gate1_not_acceptance/);
  });
  it("record_lesson refuses a package of another project and a revision of another package; a lesson of the project is recorded", async () => {
    await expect(rpc("record_lesson", [project, otherPkg, null, "x", U.demo, rid()])).rejects.toThrow(/ERR_NOT_FOUND: \[sdd:record_missing\].*package is not in this project/);
    await expect(rpc("record_lesson", [other, null, rev.revision_id, "x", U.demo, rid()])).rejects.toThrow(/ERR_NOT_FOUND: \[sdd:record_missing\].*revision is not in this project/);
    await expect(rpc("record_lesson", [other, otherPkg, rev.revision_id, "x", U.demo, rid()])).rejects.toThrow(/sdd:record_missing/);
    // the membership check stays first: an outsider learns nothing about the package
    await expect(rpc("record_lesson", [project, otherPkg, null, "x", U.outsider, rid()])).rejects.toThrow(/C-06-membership/);
    const l = await rpc("record_lesson", [project, pkg, rev.revision_id, "Reviews state what was examined", U.demo, rid()]);
    expect(l.status).toBe("proposed");
  });
});

describe("keys01-review-lows L4: ending an admission rewrites no attribution (migration 0213)", () => {
  it("end_admission keeps admitted_by; a new admission records its own admitter", async () => {
    const p = randomUUID();
    await rpc("admit_user", [p, `l4.${p.slice(0, 8)}@example.test`, U.stephen, rid()]);
    const by = async () => (await db.query<{ a: string | null; t: string | null }>(`select admitted_by a, admitted_at t from users where id = $1`, [p])).rows[0];
    expect((await by()).a).toBe(U.stephen);
    expect((await rpc("end_admission", [p, "left the team", U.stephen, rid()])).status).toBe("ended");
    expect(await by()).toEqual({ a: U.stephen, t: null });
    // review 1a L-2: another owner gives the new admission, so the kept admitter and the new one differ
    await withRollback(db, async () => {
      await db.exec(`alter table org_admins disable trigger user; update org_admins set effective_to = now() where effective_to is null; alter table org_admins enable trigger user;`);
      await db.query(`insert into org_admins (user_id, created_by) values ($1, $2)`, [U.demo, U.stephen]);
      await rpc("admit_user", [p, `l4.${p.slice(0, 8)}@example.test`, U.demo, rid()]);
      const again = await by(); expect(again.a).toBe(U.demo); expect(again.t).not.toBeNull();
      // a repeated admission of a current admission keeps its admitter
      await db.exec(`alter table org_admins disable trigger user; update org_admins set effective_to = now() where effective_to is null; alter table org_admins enable trigger user;`);
      await db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [U.stephen]);
      await rpc("admit_user", [p, `l4.${p.slice(0, 8)}@example.test`, U.stephen, rid()]);
      expect((await by()).a).toBe(U.demo);
    });
  });
});

describe("sm2-god-batch DB2-12: the core-write mark covers the writes only (migration 0215)", () => {
  const mark = async () => (await db.query<{ w: string }>(`select coalesce(current_setting('cyberos.core_write', true), '') as w`)).rows[0].w;
  it("after end_admission and after a refused hand_over_org_admin, the transaction carries no mark", async () => {
    const p = randomUUID();
    await rpc("admit_user", [p, `db212.${p.slice(0, 8)}@example.test`, U.stephen, rid()]);
    await withRollback(db, async () => {
      expect((await rpc("end_admission", [p, "left the team", U.stephen, rid()])).status).toBe("ended");
      expect(await mark()).toBe("");
      expect((await rpc("hand_over_org_admin", [U.stephen, U.stephen, rid()])).cause).toBe("self");
      expect(await mark()).toBe("");
    });
  });
});

describe("team01-audit2-lows: the home item reads the review condition from its one function (migration 0216)", () => {
  it("resume_view's Gate 2 item calls review_condition_met and keeps no copy of the condition", async () => {
    const src = (await db.query<{ d: string }>(`select pg_get_functiondef('resume_view(uuid)'::regprocedure) d`)).rows[0].d;
    expect(src).toContain("review_condition_met('delivery', s.id, p_actor, tc.c)");
    expect(src).not.toContain("independent_review_ok('delivery', s.id, s.content_sha256)");
    expect(src).not.toMatch(/not approver_contributed_to\(s\.id\) or own_review_present\(s\.id\)/);
  });
});

describe("db-gates-2 #2: the revision page names past reviewers and deciders by address (migration 0218)", () => {
  it("revision_view's decisions carry actor_email and its reviews reviewer_email, read from users and not from the current members", async () => {
    const r = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { t: "g2" }, policy_version: "CONST-SDD-001 v0.1", criteria: [{ id: "AC-1", text: "t", check: "c" }], plan: { t: "p" }, tasks: [{ id: "T-1", criteria: ["AC-1"] }] }), U.demo, rid()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
    await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid()]);
    const v = await rpc("revision_view", [r.revision_id, U.stephen]);
    expect(v.decisions).toEqual([expect.objectContaining({ actor_id: U.stephen, actor_email: "approver.synthetic@example.test" })]);
    const src = (await db.query<{ d: string }>(`select pg_get_functiondef('revision_view(uuid, uuid, text)'::regprocedure) d`)).rows[0].d;
    expect(src).toContain("'reviewer_email', (select email from users where id = rv.reviewer_id)");
  });
  it("revision_view's unresolved_blocking_findings is the count the Gate 1 guard reads: the view and gate1_approve agree", async () => {
    const make = async (t: string) => {
      const pred = (await db.query<{ id: string }>(`select id from package_revisions where package_id = $1 and status = 'approved' order by rev desc limit 1`, [pkg])).rows[0]?.id ?? null;
      const r = await rpc("create_revision", [pkg, pred, JSON.stringify({ spec_set: { t }, policy_version: "CONST-SDD-001 v0.1", criteria: [{ id: "AC-1", text: "t", check: "c" }], plan: { t: "p" }, tasks: [{ id: "T-1", criteria: ["AC-1"] }] }), U.demo, rid()]);
      await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
      await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
      return r as { revision_id: string; content_sha256: string };
    };
    const blocked = await make("ubf-blocked");
    const proj = (await db.query<{ p: string }>(`select project_id as p from package_revisions where id = $1`, [blocked.revision_id])).rows[0].p;
    await db.query(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined) values ($1, $2, $3, $4, $5, 1, 'all')`,
      [blocked.revision_id, proj, U.stephen, blocked.content_sha256, JSON.stringify([{ severity: "blocking", text: "AC-1 has no negative case" }])]);
    const vb = await rpc("revision_view", [blocked.revision_id, U.stephen]);
    expect(vb.unresolved_blocking_findings).toBe(1);
    await expect(rpc("gate1_approve", [blocked.revision_id, blocked.content_sha256, U.stephen, rid()])).rejects.toThrow(/\[C-10\]/);
    const clear = await make("ubf-clear");
    expect((await rpc("revision_view", [clear.revision_id, U.stephen])).unresolved_blocking_findings).toBe(0);
    await rpc("gate1_approve", [clear.revision_id, clear.content_sha256, U.stephen, rid()]);
    const src = (await db.query<{ d: string }>(`select pg_get_functiondef('revision_view(uuid, uuid, text)'::regprocedure) d`)).rows[0].d;
    // the view counts the rows of open_blocking_findings, as unresolved_blocking_findings does (migration 0227)
    expect(src).toContain("into v_open_n, v_open\n    from open_blocking_findings(p_revision, v_sha) o");
    expect(src).toContain("'unresolved_blocking_findings', v_open_n,");
  });
});

describe("blocking-count-reader: one rule says who resolves a finding (finding_resolver_refusals; migration 0227)", () => {
  const F = "00000000-0000-4000-8000-0000000000f1";   // a member who raises findings and stays
  const X = "00000000-0000-4000-8000-0000000000f2";   // a member who raises a finding and is then removed
  const G = "00000000-0000-4000-8000-0000000000f3";   // a GOD holder who is not a member
  const refusals = async (raiser: string, actor: string) =>
    (await db.query<{ r: string[] }>(`select finding_resolver_refusals($1, $2, $3) as r`, [project, raiser, actor])).rows[0].r;
  it("the view's can_resolve, the refusals and resolve_review_finding agree for the approver, the raiser, another member, a former member and a GOD holder", async () => {
    await db.query(`insert into users (id, email, admitted_at) values ($1, 'raiser.synthetic@example.test', now()), ($2, 'former.synthetic@example.test', now()),
      ($3, 'holder.synthetic@example.test', now())`, [F, X, G]);
    for (const u of [F, X]) await rpc("add_member", [project, u, U.stephen, rid()]);
    await db.query(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [G, U.stephen]);
    // built on the current approved revision: mark_ready refuses an out-of-date one (T-PILOT01-13)
    const approved = (await db.query<{ r: string | null }>(`select current_approved_revision as r from packages where id = $1`, [pkg])).rows[0].r;
    const r = await rpc("create_revision", [pkg, approved, JSON.stringify({ spec_set: { t: "frr" }, policy_version: "CONST-SDD-001 v0.1", criteria: [{ id: "AC-1", text: "t", check: "c" }], plan: { t: "p" }, tasks: [{ id: "T-1", criteria: ["AC-1"] }] }), U.demo, rid()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
    const review = async (by: string, sha: string, n: number) => (await db.query<{ id: string }>(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined)
      values ($1, $2, $3, $4, $5, $6, 'all') returning id`, [r.revision_id, project, by, sha, JSON.stringify(Array.from({ length: n }, (_, i) => ({ severity: "blocking", text: `finding ${i + 1}` }))), n])).rows[0].id;
    const byF = await review(F, r.content_sha256, 2);
    const byX = await review(X, r.content_sha256, 1);
    await review(F, "f".repeat(64), 1);   // a review of an old text: not in the count of the current text
    expect((await rpc("remove_member", [project, X, U.stephen, rid()])).status).toBe("removed");
    expect((await rpc("revision_view", [r.revision_id, U.stephen])).unresolved_blocking_findings).toBe(3);
    const canResolve = async (viewer: string) => Object.fromEntries((await rpc("revision_view", [r.revision_id, viewer])).reviews
      .map((x: Json) => [x.reviewer_id === F ? (x.subject_sha256 === r.content_sha256 ? "F" : "F-old") : "X", x.items.every((i: Json) => i.can_resolve)]));
    expect(await canResolve(U.stephen)).toEqual({ F: true, "F-old": true, X: true });     // the approver resolves each
    expect(await canResolve(F)).toEqual({ F: true, "F-old": true, X: false });           // the raiser resolves their own only
    expect(await canResolve(U.demo)).toEqual({ F: false, "F-old": false, X: false });    // another member resolves none
    // raiser_can_resolve: whether the raiser may resolve the finding now, the same for each viewer (review of fb9de509f)
    const raiserCan = async (viewer: string) => Object.fromEntries((await rpc("revision_view", [r.revision_id, viewer])).reviews
      .map((x: Json) => [x.reviewer_id === F ? (x.subject_sha256 === r.content_sha256 ? "F" : "F-old") : "X", x.items.map((i: Json) => i.raiser_can_resolve)]));
    for (const viewer of [U.stephen, U.demo, F]) expect(await raiserCan(viewer)).toEqual({ F: [true, true], "F-old": [true], X: [false] });
    expect((await rpc("revision_view", [r.revision_id, U.demo])).reviews.flatMap((x: Json) => x.items.map((i: Json) => typeof i.raiser_can_resolve))).toEqual(Array(4).fill("boolean"));
    expect(await refusals(X, X)).toEqual(["C-06-membership"]);                           // the former member who raised it
    expect(await refusals(F, G)).toEqual(["C-06-membership", "sdd:not_resolver"]);      // the GOD holder who is no member
    expect(await refusals(F, U.stephen)).toEqual([]);
    expect(await refusals(F, F)).toEqual([]);
    expect(await refusals(F, U.demo)).toEqual(["sdd:not_resolver"]);
    // the operation refuses as the refusals say, and resolves where they are empty
    await expect(rpc("resolve_review_finding", [byX, 1, "fixed", X, rid()])).rejects.toThrow(/\[C-06-membership\]/);
    await expect(rpc("resolve_review_finding", [byF, 1, "fixed", G, rid()])).rejects.toThrow(/\[C-06-membership\]/);
    await expect(rpc("resolve_review_finding", [byF, 1, "fixed", U.demo, rid()])).rejects.toThrow(/\[sdd:not_resolver\]/);
    expect((await rpc("resolve_review_finding", [byF, 1, "fixed by the raiser", F, rid()])).status).toBe("resolved");
    expect((await rpc("resolve_review_finding", [byX, 1, "fixed by the approver", U.stephen, rid()])).status).toBe("resolved");
    expect((await rpc("revision_view", [r.revision_id, U.stephen])).unresolved_blocking_findings).toBe(1);
    // the operations and the views read the one function; nobody but the owner runs it
    const def = async (f: string) => (await db.query<{ d: string }>(`select pg_get_functiondef($1::regprocedure) d`, [f])).rows[0].d;
    // one call for each different raiser, not for each review or finding
    expect(await def("revision_view(uuid, uuid, text)")).toContain("cardinality(finding_resolver_refusals(v_project, d.reviewer_id, p_actor)) = 0 as can_resolve");
    expect(await def("revision_view(uuid, uuid, text)")).toContain("cardinality(finding_resolver_refusals(v_project, d.reviewer_id, d.reviewer_id)) = 0 as raiser_can_resolve");
    expect(await def("revision_view(uuid, uuid, text)")).toContain("from (select distinct x.reviewer_id from reviews x where x.revision_id = p_revision) d offset 0) cr");
    expect(await def("delivery_view(uuid, uuid, text)")).toContain("cardinality(finding_resolver_refusals(s.project_id, d.raised_by, p_actor)) = 0 as can_resolve");
    expect(await def("delivery_view(uuid, uuid, text)")).toContain("from (select distinct x.raised_by from findings x where x.submission_id = s.id) d offset 0) fr");
    expect(await def("resolve_review_finding(uuid, integer, text, uuid, uuid)")).toContain("finding_resolver_refusals(rv.project_id, rv.reviewer_id, p_actor)");
    expect(await def("resolve_finding(uuid, text, text, uuid, uuid)")).toContain("finding_resolver_refusals(f.project_id, f.raised_by, p_actor)");
    for (const f of ["revision_view(uuid, uuid, text)", "delivery_view(uuid, uuid, text)"]) expect(await def(f)).not.toMatch(/'can_resolve', is_current_approver/);
    const grants = (await db.query<{ r: string }>(`select grantee as r from information_schema.routine_privileges where routine_name = 'finding_resolver_refusals'
      and grantee <> (select rolname from pg_roles r join pg_proc p on p.proowner = r.oid where p.proname = 'finding_resolver_refusals')`)).rows;
    expect(grants).toEqual([]);
    // the screen reads the count of the view: Approve is not the primary act while a blocking finding is open
    const { readFileSync } = await import("node:fs");
    const screen = readFileSync(new URL("../src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx", import.meta.url), "utf8");
    expect(screen).toContain("const approveIsPrimary = decides && decidable && v.unresolved_blocking_findings === 0 && ");
  });
});

describe("blocking-count-reader: one rule says which findings stop Gate 1 (open_blocking_findings; migration 0227)", () => {
  // the rule as it was before open_blocking_findings: the old body of unresolved_blocking_findings, to compare the counts
  const OLD = `select count(*)::integer as n from reviews rv cross join lateral review_findings_of(rv.id) f
   where rv.revision_id = $1 and rv.subject_sha256 = $2 and f.severity = 'blocking'
     and not exists (select 1 from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)`;
  it("blocks_gate1 of each item, the count, the queue and gate1_approve agree: older text, non-blocking, resolved, more than one review", async () => {
    const pk = (await rpc("create_package", [project, "Open blocking findings", U.stephen, rid()])).package_id;
    const r = await rpc("create_revision", [pk, null, JSON.stringify({ spec_set: { t: "obf" }, policy_version: "CONST-SDD-001 v0.1", criteria: [{ id: "AC-1", text: "t", check: "c" }], plan: { t: "p" }, tasks: [{ id: "T-1", criteria: ["AC-1"] }] }), U.demo, rid()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
    const review = async (by: string, sha: string, items: Array<[string, string]>, blocking: number) => (await db.query<{ id: string }>(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined)
      values ($1, $2, $3, $4, $5, $6, 'all') returning id`, [r.revision_id, project, by, sha, JSON.stringify(items.map(([severity, text]) => ({ severity, text }))), blocking])).rows[0].id;
    const a = await review(U.stephen, r.content_sha256, [["blocking", "a1"], ["non_blocking", "a2"], ["blocking", "a3"]], 2);
    const b = await review(U.demo, r.content_sha256, [["blocking", "b1"]], 1);
    const old = await review(U.demo, "e".repeat(64), [["blocking", "an older text"]], 1);   // a review of an older text stops nothing
    const minor = await review(U.demo, r.content_sha256, [["blocking", "marked blocking, but the review counts none"]], 0);   // non-blocking for review_findings_of
    await rpc("resolve_review_finding", [a, 3, "a3 fixed", U.stephen, rid()]);
    const href = `/projects/${project}/packages/${pk}/revisions/${r.revision_id}`;
    const state = async () => {
      const v = await rpc("revision_view", [r.revision_id, U.demo]);
      const blocks = Object.fromEntries(v.reviews.map((x: Json) => [x.id, x.items.map((i: Json) => i.blocks_gate1)]));
      const marked = v.reviews.flatMap((x: Json) => x.items.filter((i: Json) => i.blocks_gate1)).length;
      const fn = (await db.query<{ n: number }>(`select unresolved_blocking_findings($1, $2) as n`, [r.revision_id, r.content_sha256])).rows[0].n;
      const before = (await db.query<{ n: number }>(OLD, [r.revision_id, r.content_sha256])).rows[0].n;
      const rows = (await db.query(`select * from open_blocking_findings($1, $2)`, [r.revision_id, r.content_sha256])).rows.length;
      const queue = ((await rpc("resume_view", [U.stephen])).projects.find((p: Json) => p.project_id === project)?.waiting ?? []).filter((w: Json) => w.href === href && ["blocked", "decide"].includes(w.kind));   // the Gate 1 items of the queue
      return { blocks, marked, view: v.unresolved_blocking_findings, fn, before, rows, queue };
    };
    const s1 = await state();
    expect(s1.blocks).toEqual({ [a]: [true, false, false], [b]: [true], [old]: [false], [minor]: [false] });
    // the number of items with blocks_gate1 is the view's count, the count of the function, its rows and the old rule's count
    expect([s1.marked, s1.view, s1.fn, s1.rows, s1.before]).toEqual([2, 2, 2, 2, 2]);
    expect(s1.queue.map((w: Json) => [w.kind, w.label.match(/\d+ unresolved blocking findings?/)?.[0]])).toEqual([["blocked", "2 unresolved blocking findings"]]);
    await expect(rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid()])).rejects.toThrow(/\[C-10\]/);
    await rpc("resolve_review_finding", [a, 1, "a1 fixed", U.stephen, rid()]);
    const s2 = await state();
    expect(s2.blocks[a]).toEqual([false, false, false]);
    expect([s2.marked, s2.view, s2.fn, s2.rows, s2.before]).toEqual([1, 1, 1, 1, 1]);
    expect(s2.queue.map((w: Json) => w.label.match(/\d+ unresolved blocking findings?/)?.[0])).toEqual(["1 unresolved blocking finding"]);
    await expect(rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid()])).rejects.toThrow(/\[C-10\]/);
    await rpc("resolve_review_finding", [b, 1, "b1 fixed", U.stephen, rid()]);
    const s3 = await state();
    expect(Object.values(s3.blocks).flat().every((x) => x === false)).toBe(true);
    expect([s3.marked, s3.view, s3.fn, s3.rows, s3.before]).toEqual([0, 0, 0, 0, 0]);
    expect(s3.queue.map((w: Json) => w.kind)).toEqual(["decide"]);
    expect((await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid()])).status).toBe("approved");
  });
  it("revision_view reads open_blocking_findings one time; unresolved_blocking_findings counts its rows; only the owner runs it", async () => {
    const def = async (f: string) => (await db.query<{ d: string }>(`select pg_get_functiondef($1::regprocedure) d`, [f])).rows[0].d;
    const view = await def("revision_view(uuid, uuid, text)");
    expect(view.match(/open_blocking_findings\(/g)).toHaveLength(1);
    expect(view).toContain("'unresolved_blocking_findings', v_open_n,");
    expect(view).toContain("'blocks_gate1', v_open ? (rv.id::text || ':' || f.seq)");
    expect(await def("unresolved_blocking_findings(uuid, text)")).toContain("select count(*)::integer from open_blocking_findings(p_revision, p_sha);");
    // resume_view calls the count one time for each revision (offset 0), not one time for each use of ub.n (sixth review of D2)
    expect(await def("resume_view(uuid)")).toContain("cross join lateral (select unresolved_blocking_findings(r.id, r.content_sha256) as n offset 0) ub");
    const grants = async (fn: string) => (await db.query<{ r: string }>(`select grantee as r from information_schema.routine_privileges where routine_name = $1
      and grantee <> (select rolname from pg_roles r join pg_proc p on p.proowner = r.oid where p.proname = $1)`, [fn])).rows.map((x) => x.r);
    expect(await grants("open_blocking_findings")).toEqual([]);
    expect(await grants("unresolved_blocking_findings")).toEqual(["service_role"]);
    // the screen labels a finding from blocks_gate1, not from its severity
    const { readFileSync } = await import("node:fs");
    const screen = readFileSync(new URL("../src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx", import.meta.url), "utf8");
    expect(screen).toContain(`{f.blocks_gate1 ? "open (blocks plan approval, Gate 1)" : "open"}`);
    expect(screen).not.toContain(`f.severity === "blocking" ? "open (blocks plan approval`);
  });
});

describe("review of N2b, L-4: one function adds the amounts of the shared AI budget (migration 0222)", () => {
  it("allowance_sum is the sum that allowance_status, reserve_allowance and shared_ai_budget_reached read; only service_role runs it", async () => {
    const period = (await db.query<{ p: string }>(`select current_period() as p`)).rows[0].p;
    const sum = async (s: string[]) => Number((await db.query<{ n: string }>(`select allowance_sum($1, $2) as n`, [period, s])).rows[0].n);
    const status = await rpc("allowance_status", []);
    expect(await sum(["reserved"])).toBe(Number(status.reserved_usd));
    expect(await sum(["settled"])).toBe(Number(status.settled_usd));
    expect(await sum([])).toBe(0);
    for (const fn of ["allowance_status()", "reserve_allowance(uuid, numeric, uuid, uuid)", "shared_ai_budget_reached()"]) {
      const src = (await db.query<{ d: string }>(`select pg_get_functiondef($1::regprocedure) d`, [fn])).rows[0].d;
      expect(src, fn).toContain("allowance_sum(current_period(), array[");
      expect(src, fn).not.toMatch(/sum\(amount_usd\)/);
    }
    const grants = (await db.query<{ r: string }>(`select grantee as r from information_schema.routine_privileges where routine_name = 'allowance_sum' and grantee <> (select rolname from pg_roles r join pg_proc p on p.proowner = r.oid where p.proname = 'allowance_sum')`)).rows.map((x) => x.r);
    expect(grants).toEqual(["service_role"]);
  });
  it("n2b-reserved-sum-ts: the server reads the reserved amount from allowance_sum, not from a list of rows", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../src/domain/providers/index.ts", import.meta.url), "utf8");
    const fn = src.slice(src.indexOf("export async function answerWithoutKeks"), src.indexOf("export type SweepReport"));
    expect(fn).toContain(`db.rpc("allowance_sum", { p_period: r.allowance.period, p_statuses: ["reserved"] })`);
    expect(src).not.toContain(`from("allowance_reservations")`);
  });
  it("review 1b L-8: allowance_sum adds only the period and the statuses given", async () => {
    const period = (await db.query<{ p: string }>(`select current_period() as p`)).rows[0].p;
    const sum = async (p: string, s: string[]) => Number((await db.query<{ n: string }>(`select allowance_sum($1, $2) as n`, [p, s])).rows[0].n);
    await withRollback(db, async () => {
      const base = { reserved: await sum(period, ["reserved"]), settled: await sum(period, ["settled"]), released: await sum(period, ["released"]) };
      // rows of this period in each status, and rows of another period. The sum does not need the job rows. So the
      // foreign keys are off, in this transaction only.
      await db.exec(`alter table allowance_reservations disable trigger all`);
      for (const [p, status, amount] of [[period, "reserved", "1.25"], [period, "reserved", "2.00"], [period, "settled", "4.50"], [period, "released", "8.00"], ["1999-01", "reserved", "16.00"], ["1999-01", "settled", "32.00"]] as const)
        await db.query(`insert into allowance_reservations (job_id, period, amount_usd, status, request_id, created_by) values ($1, $2, $3, $4, $5, $6)`, [randomUUID(), p, amount, status, randomUUID(), U.stephen]);
      await db.exec(`alter table allowance_reservations enable trigger all`);
      expect(await sum(period, ["reserved"])).toBeCloseTo(base.reserved + 3.25, 6);
      expect(await sum(period, ["settled"])).toBeCloseTo(base.settled + 4.5, 6);
      expect(await sum(period, ["reserved", "settled"])).toBeCloseTo(base.reserved + base.settled + 7.75, 6);
      expect(await sum(period, ["released"])).toBeCloseTo(base.released + 8, 6);
      expect(await sum("1999-01", ["reserved", "settled"])).toBeCloseTo(48, 6);
      const status = await rpc("allowance_status", []);
      expect(Number(status.reserved_usd)).toBeCloseTo(base.reserved + 3.25, 6);
      expect(Number(status.settled_usd)).toBeCloseTo(base.settled + 4.5, 6);
    });
  });
});

describe("drill-lows D2: the health probe fails when the application and the database schema differ (migration 0223)", () => {
  it("ops_schema_migration answers the newest applied migration, or null when the database keeps no record", async () => {
    expect((await db.query<{ v: string | null }>(`select ops_schema_migration() as v`)).rows[0].v).toBeNull();
    await withRollback(db, async () => {
      await db.exec(`create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, name text);
        insert into supabase_migrations.schema_migrations (version, name) values ('0221', 'a'), ('0222', 'b')`);
      expect((await db.query<{ v: string | null }>(`select ops_schema_migration() as v`)).rows[0].v).toBe("0222");
    });
  });
  it("the schema check: ok when equal, fail when the database is ahead or behind, left out when there is no record", async () => {
    const probe = async (v: string | null) => {
      const client = { rpc: async (fn: string) => (fn === "ops_schema_migration" ? { data: v, error: null } : { data: null, error: null }) } as never;
      const c = probeChecks(() => client, {});
      return runProbe({ database: async () => undefined, auth: async () => undefined, schema: c.schema });
    };
    expect(await probe(SCHEMA_MIGRATION)).toMatchObject({ status: "ok", checks: { schema: "ok" } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await probe("9999")).toMatchObject({ status: "fail", checks: { schema: "fail" } });
    expect(await probe("0001")).toMatchObject({ status: "fail", checks: { schema: "fail" } });
    expect((await probe(null)).checks).not.toHaveProperty("schema");
    const failing = { rpc: async () => ({ data: null, error: { message: "connection refused" } }) } as never;
    expect((await runProbe({ database: async () => undefined, auth: async () => undefined, schema: probeChecks(() => failing, {}).schema })).checks).not.toHaveProperty("schema");
    // review 1b L-4: a missing function or a missing right fails the check; the database check alone does not show it
    for (const code of ["PGRST202", "42883", "42501"]) {
      const refused = { rpc: async () => ({ data: null, error: { code, message: "refused" } }) } as never;
      expect(await runProbe({ database: async () => undefined, auth: async () => undefined, schema: probeChecks(() => refused, {}).schema }), code)
        .toMatchObject({ status: "fail", checks: { schema: "fail" } });
    }
  });
});

describe("item n2-run-names of batch N2: the database names a run by place, kind and recorder, never by its id (REQ-UI-05 (4); migration 0224)", () => {
  it("scope_blockers, generated_scope_proof and resume_view's proof item call run_name; run_name runs for the owner only", async () => {
    const def = async (f: string) => (await db.query<{ d: string }>(`select pg_get_functiondef($1::regprocedure) d`, [f])).rows[0].d;
    expect(await def("scope_blockers(uuid, uuid, uuid[])")).toContain("run_name(o.id, p_submission)");
    expect(await def("scope_blockers(uuid, uuid, uuid[])")).not.toMatch(/'run %s/);
    expect(await def("generated_scope_proof(uuid, text[], uuid, uuid)")).toContain("run_name(r.id, s.id)");
    const rv = await def("resume_view(uuid)");
    expect(rv).toContain("'Run awaiting a proof: ' || run_name(rm.id, nd.submission_id)");
    expect(rv).not.toContain("left(rm.id::text, 8)");
    expect(await def("delivery_generated_scope(uuid, uuid[])")).toContain("order by r.created_at, r.id)");
    const grants = (await db.query<{ r: string }>(`select grantee as r from information_schema.routine_privileges where routine_name = 'run_name'
      and grantee <> (select rolname from pg_roles r join pg_proc p on p.proowner = r.oid where p.proname = 'run_name')`)).rows;
    expect(grants).toEqual([]);
  });
});
