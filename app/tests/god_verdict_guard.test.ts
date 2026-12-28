// A direct GOD change names each rule code that it sets aside (REQ-GOD-05,
// REQ-GOD-04, REQ-CH-06, REQ-AGT-01; migration god_direct_verdict_codes). A god_change that approves a revision, or that changes
// the approved revision of a package, has the effect of gate1_approve. So the act names each code that gate1_approve raises for the same
// revision and holder. A god_change that puts an unattended AI account in force names agent:agent_unattended. Each case runs for a person
// holder, for a directed AI account and for an unattended AI account. Security-sensitive: access rules. Synthetic data only.
import { beforeAll, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openLocalAt, seed, U, withRollback, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";
import { act, agent, byAgent, CASES, change, CHANGED, db, digest, f, FORWARD, GATE_READS, id, KEPT, missing, NAMES, one, openGuard, OWNER, propose, q, raisedByGate1, RANGE, refusal, REV_KEPT, rpc, SESSION, STARTS, UNATTENDED, WHO, type Rev } from "./god-verdict-fixtures";

beforeAll(async () => { await openGuard(); }, 120_000);

describe.each(WHO)("%s: a direct change with the effect of the Gate 1 verdict names the rules of Gate 1", (w) => {
  it.each(CASES)("$name", ({ codes, make }) => withRollback(db, async () => {
    const who = id[w]; const { pkg, rev } = await make(who); const all = [SESSION, ...codes].sort();
    // the verdict itself raises the same codes, so the two do not differ without a failure here
    expect(await raisedByGate1(who, rev)).toEqual(all);
    // the revision: refused with the codes that are missing, and applied when the act names each one
    const approve = (named: string[]) => change(who, named, "package_revisions", rev.id, { status: "approved" });
    expect(await missing(() => approve(["C-26"]))).toEqual(all);
    expect(((await one<{ c: string[] }>(`select gate1_rule_codes($1, $2) as c`, [rev.id, who])).c).sort()).toEqual(all);
    for (const c of codes) expect(await missing(() => approve(all.filter((x) => x !== c)))).toEqual([c]);
    expect((await one<{ s: string }>(`select status as s from package_revisions where id = $1`, [rev.id])).s).not.toBe("approved");
    const a = await approve(all);
    expect(a).toMatchObject({ state: "applied" });
    for (const c of all) expect(a.statement).toContain(`\n- ${c}: `);
    expect([...(await one<{ c: string[] }>(`select rule_codes as c from god_record where act_id = $1`, [a.act_id])).c].sort()).toEqual(all);
    // the approved revision of the package: the same rules, and the revision is not ready now (C-10)
    const set = (named: string[]) => change(who, named, "packages", pkg, { current_approved_revision: rev.id });
    const replaced = (await one<{ r: string | null }>(`select current_approved_revision as r from packages where id = $1`, [pkg])).r !== null;
    const more = [...(await one<{ c: string[] }>(`select gate1_rule_codes($1, $2) as c`, [rev.id, who])).c, ...(replaced ? ["sdd:status_forward_only"] : [])].sort();
    expect(more).toEqual(expect.arrayContaining([SESSION, "C-10"]));
    expect(await missing(() => set(["C-26"]))).toEqual(more);
    expect(await set(more)).toMatchObject({ state: "applied" });
    expect((await one<{ r: string }>(`select current_approved_revision as r from packages where id = $1`, [pkg])).r).toBe(rev.id);
  }));
});

describe("which changes have the effect", () => {
  it("another change of the two records names no rule of Gate 1; new content of a draft names C-10 only when it becomes ready", () => withRollback(db, async () => {
    const who = id["person holder"]; const { pkg, rev } = await CASES[1].make(who);
    expect(await missing(() => change(who, ["C-26"], "packages", pkg, { title: "Another title" }))).toEqual([]);
    expect(await change(who, ["C-26"], "packages", pkg, { title: "Another title", current_approved_revision: null })).toMatchObject({ state: "applied" });   // it is null already
    expect(await change(who, ["sdd:record_immutable", CHANGED], "package_revisions", rev.id, { content: { text: "Other" } })).toMatchObject({ state: "applied" });   // a draft
    expect(await change(who, ["C-26"], "package_revisions", rev.id, { status: "draft" })).toMatchObject({ state: "applied" });
  }));
  it("a waiting act is stale when a rule that it does not name applies at the approval, and its page says so", () => withRollback(db, async () => {
    for (const w of ["person holder", "directed AI"] as const) {
      const { rev } = await CASES[0].make(id[w]);
      const p = await propose(id[w], "god_change", [SESSION], "package_revisions", rev.id, { p_fields: { status: "approved" } });
      const page = async () => { const v = await rpc("god_act_view", [p.act_id, p.approver_id]); return [v.can_approve, v.stale_reason]; };
      expect(await page()).toEqual([true, null]);
      await rpc("declare_contribution", [rev.id, U.stephen, "authored", null, U.stephen, rid()]);   // the approver is a contributor now: C-11
      expect(await page()).toEqual([false, "statement_stale"]);
      expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()])).toMatchObject({ status: "stale" });
      expect((await one<{ s: string }>(`select status as s from package_revisions where id = $1`, [rev.id])).s).toBe("ready");
    }
  }));
});

// ---- Each column that Gate 1 reads ----
/** The functions that decide readiness, the verdict of Gate 1, the team case and the superseded rule. The walk below follows each function that they call. */
const GATE_ROOTS = ["readiness_blockers", "mark_ready", "gate1_approve", "gate1_rule_codes", "team_case", "revision_out_of_date"];
/** What these functions call and that decides no condition of the gate: the maintenance window, the answer of a repeated request, the question of an act, and the row that the verdict writes. */
const NO_CONDITION = ["maintenance_guard", "replay", "log_and_return", "god_set_aside", "gate_verdict_row"];
/** The functions of the walk that make SQL as text. They read the runners, which god_act_stale_reason and owner_act_runner_guard ask with the same function. */
const EXECUTES = ["agent_has_runner: execute"];
/** One row of each table of the list, and the revisions that the special values need. */
async function gateRows(holder: string) {
  const [m, r] = [await f.person(), await f.person()]; const named = await f.person("Team Named");
  const { project, pkg } = await f.project(U.stephen, [m, r]);
  const old = await f.revision(pkg, m); await f.approve(old, U.stephen);
  const sub = await f.submit(pkg, old, m); await f.deliveryReview(sub, r);
  const rev = await f.revision(pkg, m, { predecessor: old.id });
  const review = await rpc("record_review", [rev.id, rev.sha, "the whole revision", JSON.stringify([{ text: "Not correct", severity: "blocking" }]), 1, r, rid()]);
  await rpc("resolve_review_finding", [review.review_id, 1, "Corrected", r, rid()]);
  const single = await f.project(U.stephen); const own = await f.revision(single.pkg, U.stephen);
  const independent = await f.independentReview(single.project, own, U.stephen, "Reviewer Team Named");
  await q(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ('gate1', $1, $2, $3, 'r', 'g', 'd', $4)`,
    [project, JSON.stringify({ revision: rev.id }), rev.sha, holder]);
  await f.setting(true); await q(`select pg_sleep(0.003)`); await f.setting(false);
  const covered = await f.revision(pkg, m, { ready: false, predecessor: old.id });   // the content of a revision with an override stays, so it is not the one of the list
  const override = (await one<{ id: string }>(`insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
    values ($1, 'C-11', 'revision', $2, $3, $4, 'r', $5) returning id`, [project, covered.id, covered.sha, U.stephen, rid()])).id;
  const ofRev = async (t: string, where: string, p: unknown[]) => (await one<{ id: string }>(`select * from ${t} where ${where} limit 1`, p)).id;
  const rows: Record<string, string> = {
    overrides: override, projects: project,
    packages: single.pkg, "packages.current_approved_revision": pkg, package_revisions: rev.id, reviews: review.review_id, users: named, independent_reviews: independent, submissions: sub.id, service_identities: id["directed AI"],
    contributions: await ofRev("contributions", "revision_id = $1", [rev.id]), review_finding_resolutions: await ofRev("review_finding_resolutions", "review_id = $1", [review.review_id]),
    object_bindings: await ofRev("object_bindings", "project_id = $1", [single.project]), memberships: await ofRev("memberships", "project_id = $1 and user_id = $2", [project, m]),
    approver_assignments: await ofRev("approver_assignments", "project_id = $1", [project]), decisions: await ofRev("decisions", "revision_id = $1", [old.id]),
    submission_declarations: await ofRev("submission_declarations", "submission_id = $1", [sub.id]), submission_reviews: await ofRev("submission_reviews", "submission_id = $1", [sub.id]),
    approval_requests: await ofRev("approval_requests", "raised_by = $1", [holder]), separation_settings: await ofRev("separation_settings", "not required", []),
    god_holders: await ofRev("god_holders", "user_id = $1", [id["directed AI"]]), org_admins: await ofRev("org_admins", "user_id = $1", [U.stephen]),
    service_credentials: await ofRev("service_credentials", "identity = $1", [id["directed AI"]]),
  };
  return { rows, project, pkg, m, r, old, rev };
}
/** The codes that an act must name: the act names C-26 only, and then each code that a refusal gives, until the act applies or a fact of the records refuses it. */
async function mustName(who: string, op: string, kind: string, subject: string, args: object): Promise<string[]> {
  const codes: string[] = [];
  for (let i = 0; i < 12; i++) {
    const m = await refusal(() => act(who, op, ["C-26", ...codes], kind, subject, args));
    if (m === null || (op === "god_change" && /\[core:invariant\]/.test(m))) return codes.sort();   // a delete ends only when it applies
    const list = /sets aside rules that the act does not name; .* Detail: (.*)$/.exec(m)?.[1].split(", ") ?? (/ \(channel:approval_needs_session\)/.test(m) ? [SESSION] : [/\[([^\]]+)\]/.exec(m)?.[1] ?? ""]);
    if (list.length === 1 && codes.includes(list[0])) return codes.sort();   // the act names the code and the change is still refused: a trigger asks for the new id
    if (/ is not made in one GOD act\. | only to the row that its gate writes now\. /.test(m)) return ["core:input_shape"];
    if (list.some((c) => !c || c === "core:input_shape" || codes.includes(c))) throw new Error(m);
    codes.push(...list);
  }
  throw new Error("the act did not end");
}

describe("each column that Gate 1 reads has its codes", () => {
  it("the list holds each table and each column that the functions read, so a new one fails here", async () => {
    const fns = await q<{ n: string; s: string; t: string | null }>(`select p.proname as n, string_agg(p.prosrc, E'\n') as s, max(c.relname) as t from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      left join pg_type y on y.oid = p.prorettype left join pg_class c on c.oid = y.typrelid and c.relkind = 'r' where n.nspname = 'public' group by p.proname`);
    const body = new Map(fns.map((x) => [x.n, x.s.replace(/--[^\n]*/g, "").replace(/'(?:[^']|'')*'/g, "''")])); const gives = new Map(fns.map((x) => [x.n, x.t]));
    const columns = new Map<string, string[]>();
    for (const c of await q<{ t: string; c: string }>(`select table_name as t, column_name as c from information_schema.columns join information_schema.tables using (table_schema, table_name)
      where table_schema = 'public' and table_type = 'BASE TABLE'`)) columns.set(c.t, [...(columns.get(c.t) ?? []), c.c]);
    const views = (await q<{ t: string }>(`select table_name as t from information_schema.views where table_schema = 'public'`)).map((x) => x.t);
    const hidden: string[] = []; const read = new Map<string, Set<string>>(); const seen = new Set(NO_CONDITION); const todo = [...GATE_ROOTS];
    for (let n = todo.pop(); n; n = todo.pop()) {
      if (seen.has(n)) continue;
      seen.add(n); const b = body.get(n)!; const calls = [...b.matchAll(/\b(\w+)\s*\(/g)].map((x) => x[1]).filter((x) => body.has(x)); todo.push(...calls);
      const tables = new Set([...[...b.matchAll(/\b(?:from|join|update|into)\s+(?:only\s+)?(?:public\.)?(\w+)/gi)].map((x) => x[1]), ...calls.map((x) => gives.get(x) ?? "")]);
      // what the walk cannot follow: a view, a second table after a comma, and SQL that a function makes as text
      for (const v of views) if (tables.has(v)) hidden.push(`${n}: view ${v}`);
      for (const x of b.matchAll(/\b(?:from|join)\s[^;]*?,\s*(?:lateral\s+)?(?:public\.)?(\w+)\s+(?:as\s+)?\w+/gi)) if (columns.has(x[1]) && !tables.has(x[1])) hidden.push(`${n}: comma ${x[1]}`);
      if (/\bexecute\b/i.test(b)) hidden.push(`${n}: execute`);
      for (const t of tables) if (columns.has(t)) for (const c of [...columns.get(t)!, ""]) if (!c || new RegExp(`\\b${c}\\b`).test(b)) read.set(t, (read.get(t) ?? new Set()).add(c));
    }
    const free: string[] = []; expect(hidden).toEqual(EXECUTES);
    expect(Object.keys(GATE_READS).sort()).toEqual([...read.keys()].sort());
    for (const [t, l] of Object.entries(GATE_READS)) {
      expect([...Object.keys(l.read), ...l.free].sort(), t).toEqual([...columns.get(t)!].sort());
      free.push(...l.free.filter((c) => read.get(t)!.has(c)).map((c) => `${t}.${c}`));
    }
    expect(free, "read, and in the list of the free ones").toEqual([]);
  });
  it("a direct change of each one, and a delete of each record, names its codes and no other", () => withRollback(db, async () => {
    const who = id["person holder"]; const { rows } = await gateRows(who);
    const types = new Map((await q<{ k: string; t: string }>(`select table_name || '.' || column_name as k, data_type as t from information_schema.columns where table_schema = 'public'`)).map((x) => [x.k, x.t]));
    const other = (k: string) => ({ uuid: rid(), text: "0".repeat(64), integer: 7, jsonb: {}, "timestamp with time zone": "2001-01-01T00:00:00Z" })[types.get(k)!];
    const found = new Map<string, string[]>(); const listed = new Map<string, string[]>();
    for (const [t, l] of Object.entries(GATE_READS)) {
      for (const [c, x] of Object.entries(l.read)) { listed.set(`${t}.${c}`, [...x.codes].sort()); found.set(`${t}.${c}`, await mustName(who, "god_change", t, rows[`${t}.${c}`] ?? rows[t], { p_fields: { [c]: "to" in x ? x.to : other(`${t}.${c}`) } })); }
      listed.set(`${t}: delete`, [...l.del].sort()); found.set(`${t}: delete`, await mustName(who, "god_delete", t, rows[t], {}));
    }
    expect(Object.fromEntries(found)).toEqual(Object.fromEntries(listed));
  }), 300_000);   // about 50 s when the machine is busy
});

describe.each(WHO)("%s: each act names the condition that it takes away", (w) => {
  const ready = (by: string) => ({ status: "ready", ready_at: "2026-12-27T00:00:00Z", ready_by: by });
  const draft = async (content: object, pred: string | null = null) => {
    const m = await f.person(); const y = await f.project(U.stephen, [m, await f.person()]);
    const r = await rpc("create_revision", [y.pkg, pred, JSON.stringify(content), m, rid()]);
    await rpc("declare_contribution", [r.revision_id, m, "authored", null, m, rid()]);
    return { m, ...y, rev: { id: r.revision_id as string, sha: r.content_sha256 as string } };
  };
  it("a draft that becomes ready names what mark_ready refuses", () => withRollback(db, async () => {
    const who = id[w]; const { m, pkg, rev } = await draft({ nothing: true }); const set = (codes: string[], by = who) => change(who, codes, "package_revisions", rev.id, ready(by));
    expect((await rpc("mark_ready", [rev.id, rev.sha, m, rid()])).status).toBe("blocked");
    expect(await missing(() => set(["C-26"]))).toEqual(["C-06-membership", "C-10"]);
    expect(await missing(() => set(["C-26"], m))).toEqual(["C-06-membership", "C-10", REV_KEPT]);   // another person as the one who marked it
    for (const c of ["C-06-membership", "C-10"]) expect(await missing(() => set([c]))).toEqual(["C-06-membership", "C-10"].filter((x) => x !== c));
    expect(await set(["C-06-membership", "C-10"])).toMatchObject({ state: "applied" });
    // the holder marked it ready, so the holder has a part (C-11); the approval reads the content again (C-10), and so does gate1_approve
    expect(await missing(() => change(who, ["C-26"], "package_revisions", rev.id, { status: "approved" }))).toEqual(["C-10", "C-11", SESSION]);
    expect(await raisedByGate1(who, rev)).toEqual(["C-10", "C-11", SESSION]);
    // another person, or none, as the one who marked it: the act names that too
    for (const by of [m, null]) expect([await missing(() => change(who, [FORWARD], "package_revisions", rev.id, { ready_by: by })), await missing(() => change(who, [FORWARD, REV_KEPT], "package_revisions", rev.id, { ready_by: by }))]).toEqual([[REV_KEPT], ["C-11"]]);
    const empty = await f.revision(pkg, m, { ready: false });
    expect(await missing(() => change(who, ["C-06-membership", FORWARD], "package_revisions", empty.id, { status: "ready", ready_at: "2026-12-27T00:00:00Z" }))).toEqual([REV_KEPT]);
    // a complete draft names no C-10; one that does not build on the approved revision names that
    const full = await f.revision(pkg, m, { ready: false }); const late = await f.revision(pkg, m, { ready: false });
    expect(await missing(() => change(who, ["C-26"], "package_revisions", late.id, ready(who)))).toEqual(["C-06-membership"]);
    await rpc("mark_ready", [full.id, full.sha, m, rid()]); await f.approve(full, U.stephen);
    const wants = ["C-06-membership", "sdd:revision_superseded"];
    expect(await missing(() => change(who, ["C-26"], "package_revisions", late.id, ready(who)))).toEqual(wants);
    for (const c of wants) expect(await refusal(() => act(who, "mark_ready", wants.filter((x) => x !== c), "package_revisions", late.id, { p_subject_sha256: late.sha }))).toContain(`[${c}]`);
  }));
  it("new content of a ready revision names C-10 when it is not complete, and the changed subject when it keeps the fingerprint that a review names", () => withRollback(db, async () => {
    const who = id[w]; const { rev } = await CASES[0].make(who);
    const none = { nothing: true };
    expect(await missing(() => change(who, [REV_KEPT], "package_revisions", rev.id, { content: none }))).toEqual(["C-10", CHANGED]);   // the fingerprint of the old content
    expect(await missing(async () => change(who, [REV_KEPT], "package_revisions", rev.id, { content: none, content_sha256: await digest(none) }))).toEqual(["C-10"]);
    const content = (await one<{ c: object }>(`select content as c from package_revisions where id = $1`, [rev.id])).c;
    expect(await change(who, [REV_KEPT], "package_revisions", rev.id, { content: { ...content, note: "n" }, content_sha256: await digest({ ...content, note: "n" }) })).toMatchObject({ state: "applied" });
  }));
  it("the approved revision that becomes empty or another one, or that is no longer approved, names that the approval is taken back", () => withRollback(db, async () => {
    const who = id[w]; const m = await f.person(); const { pkg } = await f.project(U.stephen, [m, await f.person()]);
    const old = await f.revision(pkg, m); const first = await f.revision(pkg, m); await f.approve(first, U.stephen); const cur = await f.revision(pkg, m, { predecessor: first.id }); await f.approve(cur, U.stephen);
    const point = (codes: string[], r: string | null) => change(who, codes, "packages", pkg, { current_approved_revision: r });
    expect(await missing(() => change(who, ["C-26"], "package_revisions", old.id, { status: "approved" }))).toEqual([SESSION, "sdd:revision_superseded"]);
    expect(await missing(() => point(["C-26"], null))).toEqual([FORWARD]);
    expect(await missing(() => point([SESSION, "C-10"], first.id))).toEqual([FORWARD]);
    for (const status of ["superseded", "ready", "draft"]) expect(await missing(() => change(who, ["C-26"], "package_revisions", cur.id, { status }))).toEqual([FORWARD]);
    expect(await point(["C-26"], cur.id)).toMatchObject({ state: "applied" });   // the same one: nothing is taken back
    // with no approved revision, the older one is not out of date now: the act names that too
    expect(await missing(() => point([FORWARD], null))).toEqual(["sdd:revision_superseded"]);
    expect(await point([FORWARD, "sdd:revision_superseded"], null)).toMatchObject({ state: "applied" });
  }));
  it("the time and the project of a package decide who is counted", () => withRollback(db, async () => {
    const who = id[w]; const { pkg } = await CASES[5].make(who); const { project } = await f.project(U.stephen);
    for (const c of [{ created_at: "2099-01-01T00:00:00Z" }, { project_id: project }]) expect(await missing(() => change(who, ["C-26"], "packages", pkg, c))).toEqual([REV_KEPT]);
    // the person is not counted then: another case of the team applies, and C-11 stays
    expect(await change(who, [REV_KEPT], "packages", pkg, { created_at: "2099-01-01T00:00:00Z" })).toMatchObject({ state: "applied" });
  }));
  it("a membership names the refusals of remove_member and add_member, and an end in the past names that it changes what is recorded", () => withRollback(db, async () => {
    const who = id[w]; const m = await f.person(); const { project, pkg } = await f.project(U.stephen, [m]);
    const row = async (u: string) => (await one<{ id: string }>(`select id from memberships where project_id = $1 and user_id = $2`, [project, u])).id;
    const [mine, approver] = [await row(m), await row(U.stephen)]; const counted = async () => (await one<{ c: { case: string } }>(`select team_case($1) as c`, [pkg])).c.case;
    const end = (codes: string[], r: string, at: string) => change(who, codes, "memberships", r, { effective_to: at, ended_by: U.stephen }); const LOWER = ["team:not_owner"];   // the holder is not the approver: the refusals of remove_member_by_owner
    expect(await missing(() => end([SESSION], mine, "2099-01-01T00:00:00Z"))).toEqual(LOWER);
    expect(await missing(() => end([SESSION], approver, "2099-01-01T00:00:00Z"))).toEqual(["sdd:approver_removal", ...LOWER]);
    expect(await missing(() => end([SESSION], mine, "2001-01-01T00:00:00Z"))).toEqual([KEPT, ...LOWER]);
    expect(await missing(() => act(who, "god_delete", [SESSION, KEPT], "memberships", mine, {}))).toEqual(LOWER);
    expect(await missing(() => act(who, "god_delete", [SESSION, KEPT, OWNER], "users", m, {}))).toEqual(LOWER);   // the delete of the person takes the membership with it
    if (w === "person holder") {   // the approver: the refusals of remove_member
      const own = await f.project(who, [m]); const other = (await one<{ id: string }>(`select id from memberships where project_id = $1 and user_id = $2`, [own.project, m])).id;
      expect(await missing(() => act(who, "god_delete", [SESSION, KEPT], "memberships", other, {}))).toEqual(["team:removal_lowers_case"]);
    }
    expect(await counted()).toBe("two"); await end([SESSION, KEPT, ...LOWER], mine, "2001-01-01T00:00:00Z"); expect(await counted()).toBe("one");
    expect(await missing(() => change(who, [SESSION, RANGE], "memberships", mine, { effective_to: null, ended_by: null }))).toEqual(["C-06-membership", "sdd:not_approver"]);
    const waiting = rid(); await q(`insert into users (id, email) values ($1, 'waiting.synthetic@example.test')`, [waiting]);
    const assigned = (await one<{ id: string }>(`select id from approver_assignments where project_id = $1`, [project])).id;
    expect(await missing(() => change(who, [SESSION, RANGE], "approver_assignments", assigned, { user_id: waiting }))).toEqual(["core:not_owner", "sdd:person_not_admitted"]);
  }));
  it("a person whom an independent review names keeps the name, and a gate request keeps who raised it, or the act names it", () => withRollback(db, async () => {
    const who = id[w]; const { project, pkg } = await f.project(U.stephen); const rev = await f.revision(pkg, U.stephen);
    const named = await f.person("Team Named"); const other = await f.person("Other Name"); await f.independentReview(project, rev, U.stephen, "Reviewer Team Named");
    expect(await missing(() => change(who, ["C-26"], "users", named, { display_name: "New" }))).toEqual([NAMES]);
    for (const c of [{ display_name: "TEAM  named" }, { email: "new.synthetic@example.test" }]) expect(await missing(() => change(who, ["C-26"], "users", named, c))).toEqual([]);   // the review names the person still
    await db.exec("savepoint n"); await f.approve(rev, U.stephen); expect(await missing(() => change(who, ["C-26"], "users", named, { display_name: "New" }))).toEqual([]); await db.exec("rollback to savepoint n");   // the verdict is recorded
    expect(await change(who, ["C-26"], "users", other, { display_name: "New" })).toMatchObject({ state: "applied" });
    const own = await CASES[3].make(who); const request = (await one<{ id: string }>(`select id from approval_requests where raised_by = $1`, [who])).id;
    expect(await missing(() => change(who, ["C-26"], "package_revisions", own.rev.id, { status: "approved" }))).toEqual(["C-11", SESSION]);
    expect(await missing(() => change(who, [OWNER], "approval_requests", request, { raised_by: other }))).toEqual([KEPT]);
    expect(await missing(() => act(who, "god_delete", [OWNER], "approval_requests", request, {}))).toEqual([KEPT]);
  }));
});

it("each holder: an approval that is taken back and made again names what the content lacks", () => withRollback(db, async () => {
  for (const w of WHO) {
    const who = id[w]; const { pkg, rev } = await STARTS.find((x) => x.name === "approved with content that is not complete")!.make(who); const again = (codes: string[]) => change(who, codes, "package_revisions", rev.id, { status: "ready" });
    expect(await missing(() => again(["C-26"]))).toEqual(["C-10", FORWARD]); await change(who, [FORWARD], "packages", pkg, { current_approved_revision: null });
    await again([FORWARD, "C-10"]); expect(await missing(() => change(who, [SESSION], "package_revisions", rev.id, { status: "approved" }))).toEqual(["C-10"]);
  }
}));
describe("each person with a part, and only what an act sets aside", () => {
  it("the contribution of a former GOD holder names C-11, so the holder cannot approve their own part after a new grant", () => withRollback(db, async () => {
    for (const w of WHO) {
      const who = id[w]; const [x, m] = [await f.person("Second Holder"), await f.person()]; const { pkg } = await f.project(U.stephen, [m, x, await f.person()]); const rev = await f.revision(pkg, m);
      await rpc("grant_god", [x, U.stephen, rid()]); await rpc("declare_contribution", [rev.id, x, "authored", null, x, rid()]);
      const row = async (t: string, u: string, v: string) => (await one<{ id: string }>(`select id from ${t} where ${u} = $1 ${v}`, [x])).id;
      const [grant, part] = [await row("god_holders", "user_id", ""), await row("contributions", "human_id", "")];
      await change(who, [OWNER, SESSION], "god_holders", grant, { effective_to: new Date().toISOString(), revoked_by: U.stephen });
      expect(await missing(() => change(who, [KEPT], "contributions", part, { human_id: U.demo }))).toEqual(["C-11"]);
      expect(await missing(() => act(who, "god_delete", [KEPT], "contributions", part, {}))).toEqual(["C-11"]);
    }
  }));
  it("the contribution of a person who is not the approver names C-11, so the person cannot approve it after an appointment", () => withRollback(db, async () => {
    const who = id["person holder"]; const [m, x] = [await f.person(), await f.person()]; const { project, pkg } = await f.project(U.stephen, [m, x]); const rev = await f.revision(pkg, x);
    const part = (await one<{ id: string }>(`select id from contributions where revision_id = $1`, [rev.id])).id;
    expect(await missing(() => change(who, [KEPT], "contributions", part, { human_id: m }))).toEqual(["C-11"]);
    await rpc("appoint_approver", [project, x, U.stephen, rid()]); expect(await refusal(() => f.approve(rev, x))).toContain("[C-11]");
  }));
  it("a change of what an override covers names the rule that it stands in for", () => withRollback(db, async () => {
    const m = await f.person(); const { project, pkg } = await f.project(U.stephen, [m, await f.person()]); const [rev, next] = [await f.revision(pkg, U.stephen), await f.revision(pkg, U.stephen)]; const other = await f.project(U.stephen);
    const o = (await one<{ id: string }>(`insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id) values ($1, 'C-10', 'revision', $2, $3, $4, 'r', $5) returning id`, [project, rev.id, rev.sha, U.stephen, rid()])).id;
    for (const w of WHO) {
      const set = (codes: string[], c: object) => change(id[w], codes, "overrides", o, c);
      expect(await missing(() => set([REV_KEPT], { rule_id: "C-11" }))).toEqual(["C-11"]);
      for (const c of [{ subject_id: next.id }, { subject_sha256: next.sha }, { subject_kind: "delivery" }, { project_id: other.project }]) expect(await missing(() => set([REV_KEPT], c)), JSON.stringify(c)).toEqual(["C-10"]);
      expect(await missing(() => set([REV_KEPT], { rationale: "x" }))).toEqual([]);
      await db.exec("savepoint v"); expect(await set([REV_KEPT, "C-11"], { rule_id: "C-11" })).toMatchObject({ state: "applied" }); expect(await f.approve(rev, U.stephen, o)).toMatchObject({ status: "approved", override_rule: "C-11" }); await db.exec("rollback to savepoint v");
    }
  }));
  it("a condition that is met, or that another case replaces, is not set aside", () => withRollback(db, async () => {
    for (const w of WHO) {
      await db.exec("savepoint four"); const who = id[w]; const m = await f.person();
      // full separation is turned on: the codes of set_full_separation and of the kept row only; turned off, the act takes away what it takes away
      const alone = await f.project(U.stephen); const own = await f.revision(alone.pkg, U.stephen); await f.setting(true); await q(`select pg_sleep(0.003)`); await f.setting(false);
      const setting = (await one<{ id: string }>(`select id from separation_settings order by effective_from desc limit 1`)).id;
      expect(await missing(() => change(who, [SESSION, KEPT, "team:not_owner"], "separation_settings", setting, { required: true }))).toEqual([]);
      // a member comes back, and one person becomes two; the same when the package has its verdict
      const { project } = await f.project(U.stephen, [m]); await q(`update memberships set effective_to = clock_timestamp(), ended_by = $3 where project_id = $1 and user_id = $2`, [project, m, U.stephen]);
      const pkg = (await one<{ id: string }>(`insert into packages (project_id, title, created_by, created_at) values ($1, 'later', $2, clock_timestamp() + interval '1 second') returning id`, [project, U.stephen])).id;
      const rev = await f.revision(pkg, U.stephen); const member = (await one<{ id: string }>(`select id from memberships where project_id = $1 and user_id = $2`, [project, m])).id;
      const back = () => missing(() => change(who, [SESSION, RANGE, "C-06-membership", "sdd:not_approver"], "memberships", member, { effective_to: null, ended_by: null }));
      expect((await one<{ c: { case: string } }>(`select team_case($1) as c`, [pkg])).c.case).toBe("one"); expect(await back()).toEqual([]);
      await act(who, "gate1_approve", [SESSION, "C-11", "team:independent_review_missing"], "package_revisions", rev.id, { p_subject_sha256: rev.sha }); expect(await back()).toEqual([]);
      // a draft gets complete content with its own fingerprint; with an open finding, the finding goes with the old content
      const full = (await one<{ c: object }>(`select content as c from package_revisions where id = $1`, [own.id])).c; const two = await f.project(U.stephen, [m, await f.person()]);
      const r = await rpc("create_revision", [two.pkg, null, JSON.stringify({ nothing: true }), m, rid()]); const fill = { content: { ...full, n: w }, content_sha256: await digest({ ...full, n: w }) };
      expect(await missing(() => change(who, [REV_KEPT], "package_revisions", r.revision_id, fill))).toEqual([]);
      expect(await missing(() => change(who, [REV_KEPT], "package_revisions", r.revision_id, { content: fill.content }))).toEqual([CHANGED]);
      const blocked = await CASES[6].make(who); expect(await missing(() => change(who, [REV_KEPT], "package_revisions", blocked.rev.id, fill))).toEqual(["C-10"]);
      await db.exec("rollback to savepoint four");
    }
  }));
  it("a creator who did not contribute does not carry the review of the team case, so a stricter gate names no code", () => withRollback(db, async () => {
    for (const w of WHO) {
      await db.exec("savepoint five"); const who = id[w]; const { rev } = await byAgent(await CASES[4].make(who)); await f.setting(true); await q(`select pg_sleep(0.003)`); await f.setting(false);
      const setting = (await one<{ id: string }>(`select id from separation_settings order by effective_from desc limit 1`)).id;
      expect(await missing(() => change(who, [SESSION, KEPT, "team:not_owner"], "separation_settings", setting, { required: true }))).toEqual([]);
      const part = (await one<{ id: string }>(`select id from contributions where revision_id = $1`, [rev.id])).id;   // the part of the approver still names it
      expect(await missing(() => change(who, [KEPT], "contributions", part, { human_id: U.demo }))).toEqual(["C-11", "team:independent_review_missing"]);
      await db.exec("rollback to savepoint five");
    }
  }));
  it("a new draft of another package makes no waiting act stale; a new condition of an older revision does", () => withRollback(db, async () => {
    for (const w of ["person holder", "directed AI"] as const) {
      await db.exec("savepoint six"); const who = id[w]; const [m, e] = [await f.person(), await f.person()]; const { project, pkg } = await f.project(U.stephen, [m, e]); const old = await f.revision(pkg, m); await f.setting(true);
      const member = (await one<{ id: string }>(`select id from memberships where project_id = $1 and user_id = $2`, [project, m])).id; const setting = (await one<{ id: string }>(`select id from separation_settings order by effective_from desc limit 1`)).id;
      const acts = [await propose(who, "god_change", ["C-26"], "users", m, { p_fields: { display_name: "New" } }), await propose(who, "god_change", ["C-26"], "memberships", member, { p_fields: { role: "member" } }),
        await propose(who, "god_change", [SESSION, KEPT, "team:not_owner"], "separation_settings", setting, { p_fields: { required: false } })];
      const pages = async () => { const out = []; for (const a of acts) { const v = await rpc("god_act_view", [a.act_id, a.approver_id]); out.push(v.can_approve); } return out; };
      expect(await pages()).toEqual([true, true, true]);
      const other = (await one<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'other', $2) returning id`, [project, U.stephen])).id; const draft = await f.revision(other, U.stephen, { ready: false, declare: false });
      await db.exec("set local session_replication_role = replica"); await q(`update package_revisions set created_at = now() + interval '1 second' where id = $1`, [draft.id]); await db.exec("set local session_replication_role = origin");   // one transaction has one time
      expect(await pages()).toEqual([true, true, true]);
      for (const a of acts) { await db.exec("savepoint apply"); expect(await rpc("approve_god_act", [a.act_id, a.statement_sha256, a.approver_id, rid()])).toMatchObject({ state: "applied" }); await db.exec("rollback to savepoint apply"); }
      await rpc("record_review", [old.id, old.sha, "all", JSON.stringify([{ severity: "blocking", text: "Not correct" }]), 1, e, rid()]); expect(await pages()).toEqual([false, false, false]);
      await db.exec("rollback to savepoint six");
    }
  }));
  it("at Gate 2 too, a holder who is not the approver names C-11 for each kind of part", () => withRollback(db, async () => {
    for (const w of WHO) {
      const who = id[w]; const [approver, m, e] = [await f.person(), await f.person(), await f.person()]; const { project, pkg } = await f.project(approver, [m, e]);
      const rev = await f.revision(pkg, m); await f.approve(rev, approver); const sub = await f.submit(pkg, rev, m); const coverage = await rpc("coverage_inventory_version", [project]);
      const names = async (): Promise<string[]> => {
        const codes = [SESSION]; const args = { p_submission_sha256: sub.sha, p_generated_scope: { changed_units: ["src/x.ts"], applies: false, coverage_version: coverage } };
        for (let i = 0; i < 12; i++) { const r = await refusal(() => act(who, "gate2_accept", codes, "submissions", sub.id, args)); if (r === null) return codes; const c = /\[([^\]]+)\]/.exec(r)?.[1] ?? ""; if (!c || codes.includes(c) || c === "core:input_shape") throw new Error(r); codes.push(c); }
        throw new Error("no end");
      };
      const base = await names(); expect(base).toContain("sdd:not_approver"); expect(base).not.toContain("C-11");
      const request = (kind: string) => `insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) select '${kind}', project_id, jsonb_build_object('submission', id), content_sha256, 'r', 'g', 'd', $2 from submissions where id = $1`;
      const parts = [`update submissions set submitter_id = $2 where id = $1`, `update submission_declarations set human_id = $2 where submission_id = $1`, request("gate2"), request("acceptance")];
      for (const sql of parts) {
        await db.exec("savepoint part"); await db.exec("set local session_replication_role = replica"); await q(sql, [sub.id, who]); await db.exec("set local session_replication_role = origin");
        expect(await names(), sql).toEqual(expect.arrayContaining([...base, "C-11"]));
        await f.deliveryReview(sub, e); expect(await names(), sql).toEqual(base);   // a review by another person meets it
        await db.exec("rollback to savepoint part");
      }
    }
  }));
  it("a cause that goes is named, also while another cause keeps the code", () => withRollback(db, async () => {
    for (const w of WHO) {
      await db.exec("savepoint seven"); const who = id[w]; const { pkg, rev } = await CASES[4].make(who); const project = (await one<{ p: string }>(`select project_id as p from packages where id = $1`, [pkg])).p; const m = await f.person();
      // one person: the review is missing for that reason too. When a second person joins, only the contribution of the approver asks for it
      const part = (await one<{ id: string }>(`select id from contributions where revision_id = $1`, [rev.id])).id; const away = (codes: string[]) => act(who, "god_delete", [KEPT, ...codes], "contributions", part, {});
      expect(await missing(() => away([]))).toEqual(["C-11"]); expect(await away(["C-11"])).toMatchObject({ state: "applied" });
      await rpc("add_member", [project, m, U.stephen, rid()]); await rpc("declare_contribution", [rev.id, m, "authored", null, m, rid()]); expect(await refusal(() => f.approve(rev, U.stephen))).toBeNull();
      await db.exec("rollback to savepoint seven");
      // a finding on a draft whose content is not complete: two causes of C-10
      const c = await CASES[1].make(who); await db.exec("set local session_replication_role = replica"); await q(`update package_revisions set content = '{"nothing": true}' where id = $1`, [c.rev.id]);
      const review = await one<{ id: string }>(`insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined) select id, project_id, created_by, content_sha256, '[{"text":"Not correct","severity":"blocking"}]', 1, 'all' from package_revisions where id = $1 returning id`, [c.rev.id]);
      await db.exec("set local session_replication_role = origin"); expect(await missing(() => act(who, "god_delete", [KEPT], "reviews", review.id, {}))).toEqual(["C-10"]);
      await db.exec("rollback to savepoint seven");
    }
  }));
  it("each cause that is a record is named when it goes, also while another record keeps the code", () => withRollback(db, async () => {
    const two = JSON.stringify([{ text: "First", severity: "blocking" }, { text: "Second", severity: "blocking" }]); const single = (t: string) => JSON.stringify([{ text: t, severity: "blocking" }]);
    for (const w of WHO) {
      await db.exec("savepoint e"); const who = id[w]; const [m, a, b] = [await f.person(), await f.person(), await f.person()]; const { pkg } = await f.project(U.stephen, [m, a, b]); const rev = await f.revision(pkg, m);
      const review = async (by: string, list: string, n: number) => { await rpc("record_review", [rev.id, rev.sha, "all", list, n, by, rid()]); return (await one<{ id: string }>(`select id from reviews where revision_id = $1 and reviewer_id = $2`, [rev.id, by])).id; };
      const resolve = (r: string, seq: number, by: string) => rpc("resolve_review_finding", [r, seq, "Corrected", by, rid()]);
      await db.exec("savepoint i");
      // two reviews: the delete of one, then the ordinary resolution of the other, and an approval that needs no code
      const [r1, r2] = [await review(a, single("First"), 1), await review(b, single("Second"), 1)]; const away = (codes: string[]) => act(who, "god_delete", [KEPT, ...codes], "reviews", r1, {});
      expect(await missing(() => away([]))).toEqual(["C-10"]); expect(await away(["C-10"])).toMatchObject({ state: "applied" }); await resolve(r2, 1, b); expect(await refusal(() => f.approve(rev, U.stephen))).toBeNull();
      await db.exec("rollback to savepoint i");
      // two findings in one review: one goes, or says another thing
      const r = await review(a, two, 2); const [first, second] = (await one<{ f: unknown[] }>(`select findings as f from reviews where id = $1`, [r])).f as { text: string }[];
      for (const fields of [{ findings: [first], blocking_count: 1 }, { findings: [second], blocking_count: 1 }, { findings: [first, { ...second, text: "Nothing" }] }, { findings: [first, { ...second, severity: "non_blocking" }], blocking_count: 1 }]) {
        expect(await missing(() => change(who, [KEPT], "reviews", r, fields)), JSON.stringify(fields)).toEqual(["C-10"]); }
      expect(await missing(() => change(who, [KEPT], "reviews", r, { examined: "Other" }))).toEqual([]);
      await db.exec("rollback to savepoint i");
      // two contributions of one person, and a person who created the revision and contributed
      await rpc("declare_contribution", [rev.id, U.stephen, "authored", null, U.stephen, rid()]); await rpc("declare_contribution", [rev.id, U.stephen, "directed", null, U.stephen, rid()]);
      const parts = await q<{ id: string }>(`select id from contributions where revision_id = $1 and human_id = $2`, [rev.id, U.stephen]); expect(parts.length).toBe(2);
      for (const p of parts) expect(await missing(() => act(who, "god_delete", [KEPT], "contributions", p.id, {}))).toEqual(["C-11"]);
      expect(await missing(() => change(who, [REV_KEPT], "package_revisions", rev.id, { created_by: a }))).toEqual(["C-11"]);
      await db.exec("rollback to savepoint e");
    }
  }));
  it("one more finding does not make a waiting act stale", () => withRollback(db, async () => {
    const who = id["directed AI"]; const [m, a, b] = [await f.person(), await f.person(), await f.person()]; const { pkg } = await f.project(U.stephen, [m, a, b]); const rev = await f.revision(pkg, m);
    const review = (by: string) => rpc("record_review", [rev.id, rev.sha, "all", JSON.stringify([{ text: "Not correct", blocking: true }]), 1, by, rid()]);
    await review(a); const part = (await one<{ id: string }>(`select id from contributions where revision_id = $1`, [rev.id])).id;
    const p = await propose(who, "god_delete", [KEPT, "sdd:attribution_missing"], "contributions", part, {}); await review(b);
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()])).toMatchObject({ status: "applied" });
  }));
  it("the columns that the comparison leaves out are free columns of the list", async () => {
    const [{ b }] = await q<{ b: string }>(`select pg_get_functiondef('god_gate_conditions(god_acts)'::regprocedure) as b`);
    const out = [...b.matchAll(/when '(\w+)' then array\[([^\]]*)\]/g)].map((x) => [x[1], [...x[2].matchAll(/'(\w+)'/g)].map((y) => y[1])] as const);
    expect(out.map((x) => x[0])).toEqual(["packages", "users"]); for (const [t, c] of out) expect(GATE_READS[t].free).toEqual(expect.arrayContaining([...c]));
  });
});
it("a waiting act that takes away a condition that came after its proposal is stale, and changes nothing", () => withRollback(db, async () => {
  for (const w of ["person holder", "directed AI"] as const) {
    const who = id[w]; const { rev } = await CASES[3].make(who); const other = await f.person(); const request = (await one<{ id: string }>(`select id from approval_requests where raised_by = $1 and subject->>'revision' = $2`, [who, rev.id])).id;
    const reviewer = (await one<{ u: string }>(`select m.user_id as u from memberships m join package_revisions r on r.project_id = m.project_id and r.created_by <> m.user_id where r.id = $1 and m.user_id <> $2 limit 1`, [rev.id, U.stephen])).u;
    const { review_id } = await f.review(rev, reviewer);   // the review of the holder's part: C-11 is met
    const p = await propose(who, "god_change", [OWNER, KEPT], "approval_requests", request, { p_fields: { raised_by: other } });
    const page = async () => { const v = await rpc("god_act_view", [p.act_id, p.approver_id]); return [v.can_approve, v.stale_reason]; };
    expect(await page()).toEqual([true, null]); await act(who, "god_delete", [KEPT], "reviews", review_id, {}); expect(await page()).toEqual([false, "statement_stale"]);   // the page and the approval give one answer
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()])).toMatchObject({ status: "stale", reason: "statement_stale" });
    expect((await one<{ u: string }>(`select raised_by as u from approval_requests where id = $1`, [request])).u).toBe(who);
    expect(await missing(() => change(who, [OWNER, KEPT], "approval_requests", request, { raised_by: other }))).toEqual(["C-11"]);
  }
}));
describe.each(WHO)("a GOD delete of a record whose trigger asks for a code, %s", (w) => {
  const left = async (t: string, r: string) => (await q(`select 1 from ${t} where id = $1`, [r])).length;
  const gone = async (who: string, t: string, r: string, codes: string[]) => {
    for (const c of codes) expect(await refusal(() => act(who, "god_delete", ["C-26", ...codes.filter((x) => x !== c)], t, r, {})), `${t} without ${c}`).toContain(c);
    await db.exec("savepoint g"); expect(await act(who, "god_delete", codes, t, r, {}), t).toMatchObject({ state: "applied" }); expect(await left(t, r), t).toBe(0); await db.exec("rollback to savepoint g");
  };
  it("a revision in each state goes with its rows, and so do its package and its project", () => withRollback(db, async () => {
    const who = id[w]; const [m, e, h] = [await f.person(), await f.person(), await f.person()]; const { project, pkg } = await f.project(U.stephen, [m, e, h]);
    const old = await f.revision(pkg, m); await f.approve(old, U.stephen); const cur = await f.revision(pkg, m, { predecessor: old.id }); await f.approve(cur, U.stephen);
    const ready = await f.revision(pkg, m, { predecessor: cur.id }); const draft = await f.revision(pkg, m, { predecessor: cur.id, ready: false, declare: false });
    await f.deliveryReview(await f.submit(pkg, cur, m), e);
    await gone(who, "package_revisions", draft.id, [REV_KEPT]);   // only the rule of the row itself: a delete is no move of the status
    for (const r of [ready, cur, old]) await gone(who, "package_revisions", r.id, [REV_KEPT, KEPT]);
    await gone(who, "packages", pkg, [REV_KEPT, KEPT]);
    await db.exec("savepoint g"); await act(who, "god_delete", [REV_KEPT, KEPT, SESSION], "projects", project, {}); expect(await left("projects", project) + await left("packages", pkg)).toBe(0); await db.exec("rollback to savepoint g");
    // the delete takes a draft only: the package and its other revisions stay
    await act(who, "god_delete", [REV_KEPT], "package_revisions", draft.id, {});
    expect(await one(`select current_approved_revision as r, (select count(*)::int from package_revisions where package_id = $1) as n from packages where id = $1`, [pkg])).toEqual({ r: cur.id, n: 3 });
    expect(await refusal(() => q(`delete from package_revisions where id = $1`, [ready.id]))).toContain(`[${REV_KEPT}]`);   // no act
  }));
  it("a chain of revisions goes in few tries", () => withRollback(db, async () => {
    const who = id[w]; const m = await f.person(); const { pkg } = await f.project(U.stephen, [m, await f.person()]); let prev: Rev | null = null;
    for (let i = 0; i < 10; i++) { const r: Rev = await f.revision(pkg, m, prev ? { predecessor: prev.id } : {}); await f.approve(r, U.stephen); prev = r; }
    const rows = (await one<{ n: number }>(`select jsonb_array_length(god_dependents('packages', $1)) as n`, [pkg])).n;
    await db.exec(`create sequence zz_tries; alter function god_delete_row(text, text) rename to zz_delete_row;
      create function god_delete_row(p_kind text, p_key text) returns void language plpgsql as $$ begin perform nextval('zz_tries'); perform zz_delete_row(p_kind, p_key); end $$;`);
    await act(who, "god_delete", [REV_KEPT, KEPT], "packages", pkg, {}); const tries = (await one<{ n: number }>(`select last_value::int as n from zz_tries`)).n;
    expect(rows).toBeGreaterThan(20); expect(tries).toBeLessThanOrEqual(3 * rows);   // a waiting act runs two times: at the proposal and at the approval
  }));
  it("a designation of an evidence reviewer, current or ended, and an override; a change of an override applies too", () => withRollback(db, async () => {
    const who = id[w]; const [m, e, e2] = [await f.person(), await f.person(), await f.person()]; const { project, pkg } = await f.project(U.stephen, [m, e, e2]); const rev = await f.revision(pkg, m);
    await f.designate(project, e); await f.designate(project, e2);
    const rows = await q<{ id: string; ended: boolean }>(`select id, effective_to is not null as ended from evidence_reviewer_designations where project_id = $1 order by effective_from`, [project]);
    expect(rows.map((x) => x.ended)).toEqual([true, false]);
    await gone(who, "evidence_reviewer_designations", rows[0].id, [REV_KEPT]); await gone(who, "evidence_reviewer_designations", rows[1].id, [REV_KEPT, SESSION]);
    const o = (await one<{ id: string }>(`insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
      values ($1, 'C-11', 'revision', $2, $3, $4, 'r', $5) returning id`, [project, rev.id, rev.sha, U.stephen, rid()])).id;
    await gone(who, "overrides", o, [REV_KEPT]);
    expect(await refusal(() => change(who, ["C-26"], "overrides", o, { rationale: "x" }))).toContain(`[${REV_KEPT}]`);
    await change(who, [REV_KEPT], "overrides", o, { rationale: "x" }); expect((await one<{ r: string }>(`select rationale as r from overrides where id = $1`, [o])).r).toBe("x");
    for (const t of ["overrides", "evidence_reviewer_designations"]) expect(await refusal(() => q(`delete from ${t} where project_id = $1`, [project])), t).toContain(`[${REV_KEPT}]`);
  }));
});
it("each trigger before a delete that an act can set aside gives the old row back", async () => {
  const fns = await q<{ n: string; s: string }>(`select distinct p.proname as n, p.prosrc as s from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_class c on c.oid = t.tgrelid
    where not t.tgisinternal and c.relnamespace = 'public'::regnamespace and (t.tgtype & 1) = 1 and (t.tgtype & 2) = 2 and (t.tgtype & 8) = 8`);
  expect(fns.map((x) => x.n)).toEqual(expect.arrayContaining(["package_revision_guard", "evidence_reviewer_history_guard", "overrides_immutable", "range_end_guard", "forbid_change", "object_guard"]));
  // a function with no return refuses each delete; each other one returns the old row for a delete
  expect(fns.filter((x) => /\breturn\b|god_set_aside/.test(x.s) && !/\breturn (old|case when tg_op = 'DELETE' then old else new end);/.test(x.s)).map((x) => x.n)).toEqual([]);
});

const MIXED = /\[core:input_shape\] .* not made in one GOD act\. Detail: an approval is an act of its own: /;
const APPROVED = /\[core:input_shape\] .* not made in one GOD act\. Detail: the record holds an approval: /;
const PLACE = /\[core:input_shape\] .* not made in one GOD act\. Detail: the revision is not a revision of this package in the project of the package$/;
/** A revision of project Y, where S is the approver, and a package of project X, where another person is. */
async function twoProjects() {
  const m = await f.person(); const y = await f.project(U.stephen, [m, await f.person()]); const rev = await f.revision(y.pkg, m);
  return { m, y, rev, x: await f.project(await f.person(), [await f.person(), await f.person()]) };
}

describe.each(WHO)("%s: the codes are those of the state after the change", (w) => {
  const many = [SESSION, "sdd:record_immutable", "sdd:status_forward_only", "C-10"];
  it("an approval with another field of the revision is refused; in two acts, the second one names the rules of the target", () => withRollback(db, async () => {
    const who = id[w]; const { rev, x } = await twoProjects(); const move = { package_id: x.pkg, project_id: x.project, rev: 77 };
    for (const more of [move, { content: { other: true }, content_sha256: "0".repeat(64) }, { created_by: U.demo }, { predecessor_id: rev.id }, { ready_at: "2026-01-01T00:00:00Z" }])
      expect(await refusal(() => change(who, many, "package_revisions", rev.id, { status: "approved", ...more })), JSON.stringify(more)).toMatch(MIXED);
    expect(await change(who, ["sdd:record_immutable"], "package_revisions", rev.id, move)).toMatchObject({ state: "applied" });
    expect(await missing(() => change(who, [SESSION], "package_revisions", rev.id, { status: "approved" }))).toEqual(["C-06-membership", "sdd:not_approver"]);
  }));
  it("a revision that is approved, by its status or by its package, is not moved or changed", () => withRollback(db, async () => {
    const who = id[w]; const { rev, x, y } = await twoProjects(); await f.approve(rev, U.stephen);
    const fields = [{ package_id: x.pkg, project_id: x.project, rev: 77 }, { project_id: x.project }, { content: { other: true } }, { content_sha256: "0".repeat(64) }, { predecessor_id: rev.id }, { id: rid() }];
    for (const c of fields) expect(await refusal(() => change(who, many, "package_revisions", rev.id, c)), JSON.stringify(c)).toMatch(APPROVED);
    expect(await refusal(() => change(who, many, "package_revisions", rev.id, { status: "draft", content: { other: true } }))).toMatch(APPROVED);
    expect(await change(who, ["sdd:record_immutable"], "package_revisions", rev.id, { rev: 78 })).toMatchObject({ state: "applied" });   // not a part of what is approved
    // the way that stays open: each step is an act that names its own codes
    expect(await missing(() => change(who, ["C-26"], "packages", y.pkg, { current_approved_revision: null }))).toEqual([FORWARD]);
    await change(who, [FORWARD], "packages", y.pkg, { current_approved_revision: null });
    expect(await refusal(() => change(who, many, "package_revisions", rev.id, { content: { other: true } }))).toMatch(APPROVED);
    await change(who, ["sdd:status_forward_only"], "package_revisions", rev.id, { status: "draft" });
    await change(who, ["sdd:record_immutable"], "package_revisions", rev.id, { content: { other: true }, content_sha256: await digest({ other: true }) });
    expect(await missing(() => change(who, ["C-26"], "package_revisions", rev.id, { status: "approved" }))).toEqual(["C-10", SESSION]);
  }));
  it("a package takes only a revision of its own, in an act of its own, and does not move while it has one", () => withRollback(db, async () => {
    const who = id[w]; const { m, rev, x, y } = await twoProjects(); const more = ["C-06-membership", "sdd:not_approver", ...many];
    expect(await refusal(() => change(who, more, "packages", x.pkg, { current_approved_revision: rev.id }))).toMatch(PLACE);
    expect(await refusal(() => change(who, more, "packages", y.pkg, { current_approved_revision: rid() }))).toMatch(PLACE);
    for (const c of [{ project_id: x.project }, { title: "Other" }, { created_at: "2020-01-01T00:00:00Z" }])
      expect(await refusal(() => change(who, more, "packages", y.pkg, { current_approved_revision: rev.id, ...c })), JSON.stringify(c)).toMatch(MIXED);
    await f.approve(rev, U.stephen);
    expect(await refusal(() => change(who, more, "packages", x.pkg, { current_approved_revision: rev.id }))).toMatch(PLACE);
    expect(await refusal(() => change(who, more, "packages", y.pkg, { project_id: x.project }))).toMatch(APPROVED);
    expect(await change(who, ["C-26"], "packages", y.pkg, { title: "Other" })).toMatchObject({ state: "applied" });
    // the package moves without its revisions: no approval has effect there, by the package or by a revision
    const next = await f.revision(y.pkg, m, { predecessor: rev.id });
    const empty = { current_approved_revision: null, project_id: x.project };
    expect(await missing(() => change(who, ["C-26"], "packages", y.pkg, empty))).toEqual([REV_KEPT, FORWARD]);
    await change(who, [REV_KEPT, FORWARD], "packages", y.pkg, empty);
    expect(await refusal(() => change(who, more, "packages", y.pkg, { current_approved_revision: rev.id }))).toMatch(PLACE);
    expect(await refusal(() => change(who, more, "package_revisions", next.id, { status: "approved" }))).toMatch(PLACE);
  }));
});

describe("a revision and its package, and the locks of a direct change", () => {
  it("the database refuses a revision of another package for each writer; a delete still names the package of a revision", () => withRollback(db, async () => {
    const { rev, x, y } = await twoProjects();
    expect(await refusal(() => q(`update packages set current_approved_revision = $1 where id = $2`, [rev.id, x.pkg]))).toMatch(/packages_current_of_package_fk/);
    await f.approve(rev, U.stephen);
    expect((await one<{ d: { kind: string; key: string }[] }>(`select god_dependents('package_revisions', $1) as d`, [rev.id])).d).toContainEqual(expect.objectContaining({ kind: "packages", key: y.pkg }));
  }));
  it("a waiting approval is stale when the package moves before the approval", () => withRollback(db, async () => {
    const who = id["person holder"]; const { rev, x, y } = await twoProjects();
    const p = await propose(who, "god_change", [SESSION], "package_revisions", rev.id, { p_fields: { status: "approved" } });
    await change(who, [REV_KEPT], "packages", y.pkg, { project_id: x.project });
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, who, rid()])).toMatchObject({ status: "stale" });
  }));
  it("a direct change locks the project, then the package, then the row, as gate1_approve does", () => withRollback(db, async () => {
    const [{ b }] = await q<{ b: string }>(`select pg_get_functiondef('god_act_subject_lock(text, text, text, text, boolean)'::regprocedure) as b`);
    const at = [/perform 1 from projects where id = \(v_row->>'project_id'\)::uuid for no key update;/, /perform 1 from packages where id = coalesce\(v_row->>'package_id', v_row->>'id'\)::uuid for update;/,
      /execute format\('select 1 from public\.%I t, /].map((r) => b.search(r));
    expect(at[0]).toBeGreaterThan(0); expect(at).toEqual([...at].sort((m, n) => m - n));
    const { rev, y } = await twoProjects(); await db.exec("savepoint l");
    const held = async () => (await one<{ a: boolean; b: boolean }>(`select (select xmax::text::bigint <> 0 from projects where id = $1) as a, (select xmax::text::bigint <> 0 from packages where id = $2) as b`, [y.project, y.pkg]));
    await rpc("god_act_subject_lock", ["god_change", "change", "package_revisions", rev.id, false]);
    expect(await held()).toEqual({ a: true, b: true });
    // an act on a membership or on the approver waits for remove_member and appoint_approver, which lock the project
    for (const [t, fn] of [["memberships", "god_change"], ["approver_assignments", "god_delete"]]) {
      await db.exec("rollback to savepoint l");
      const row = (await one<{ id: string }>(`select id from ${t} where project_id = $1 limit 1`, [y.project])).id;
      await rpc("god_act_subject_lock", [fn, fn === "god_change" ? "change" : "delete", t, row, false]);
      expect((await held()).a, t).toBe(true);
    }
  }));
});

describe("the upgrade with a package that names a revision of another package", () => {
  it("goes on, names the package in a notice, keeps the row, and refuses each new wrong value", async () => {
    const old = await openLocalAt("0274");
    try {
      await seed(old as unknown as Db); const g = teamFixtures(() => old as unknown as Db);
      const x = await g.project(U.stephen); const y = await g.project(U.stephen); const r = await g.revision(y.pkg, U.stephen);
      await old.query(`update packages set current_approved_revision = $1 where id = $2`, [r.id, x.pkg]);
      const sql = readFileSync(join(__dirname, "..", "supabase", "migrations", readdirSync(join(__dirname, "..", "supabase", "migrations")).find((n) => n.endsWith("_god_direct_verdict_codes.sql"))!), "utf8");
      const notices: string[] = [];
      await old.transaction(async (tx) => { await tx.exec(sql, { onNotice: (n) => notices.push(n.message ?? "") }); });
      expect(notices.join("\n")).toMatch(new RegExp(`is a revision of another package: ${x.pkg}\\. The rows stay as they are`));
      const current = async (pkg: string) => (await old.query<{ r: string | null }>(`select current_approved_revision as r from packages where id = $1`, [pkg])).rows[0].r;
      expect(await current(x.pkg)).toBe(r.id);
      expect((await old.query<{ v: boolean }>(`select convalidated as v from pg_constraint where conname = 'packages_current_of_package_fk'`)).rows).toEqual([{ v: false }]);
      await old.query(`update packages set title = 'Other' where id = $1`, [x.pkg]);   // the old row takes another change
      const z = await g.project(U.stephen);
      await expect(old.query(`update packages set current_approved_revision = $1 where id = $2`, [r.id, z.pkg])).rejects.toThrow(/packages_current_of_package_fk/);
      await old.query(`update packages set current_approved_revision = null where id = $1`, [x.pkg]);   // and it is corrected
      await old.query(`update packages set current_approved_revision = $1 where id = $2`, [(await g.revision(x.pkg, U.stephen)).id, x.pkg]);
    } finally { await old.close(); }
  }, 120_000);
});

describe.each(WHO)("%s: a direct change that puts an unattended AI account in force names agent:agent_unattended", (w) => {
  const named = ["god:not_owner", SESSION];
  it("the mark, the purpose and the end of a retirement", () => withRollback(db, async () => {
    const who = id[w]; const a = await agent(); const job = await agent("job", true);
    const now = new Date().toISOString();
    for (const [subject, fields] of [[a, { unattended: true }], [a, { unattended: "yes" }], [job, { purpose: "agent" }]] as const) {
      expect(await missing(() => change(who, named, "service_identities", subject, fields))).toEqual([UNATTENDED]);
      expect(await refusal(async () => expect(await change(who, [...named, UNATTENDED], "service_identities", subject, fields)).toMatchObject({ state: "applied" }))).toBeNull();
    }
    // a retired account is not in force: the act that ends the retirement names the code
    await change(who, named, "service_identities", a, { retired_at: now, retired_by: U.stephen });
    expect(await change(who, named, "service_identities", a, { unattended: true })).toMatchObject({ state: "applied" });
    expect(await missing(() => change(who, named, "service_identities", a, { retired_at: null, retired_by: null }))).toEqual([UNATTENDED]);
  }));
  it("a change with another result does not name it", () => withRollback(db, async () => {
    const who = id[w]; const a = await agent(); const job = await agent("job", false);
    // a value that is not of its type names no code: the change itself fails
    expect((await one<{ c: string[] }>(`select god_act_unnamed_codes('god_change', 'service_identities', $1, '{"p_fields": {"unattended": "maybe"}}', $2, '{}') as c`, [a, who])).c).toEqual([]);
    for (const [subject, fields] of [[job, { unattended: true }], [a, { name: "Other name" }], [a, { unattended: false }]] as const)
      expect(await change(who, named, "service_identities", subject, fields)).toMatchObject({ state: "applied" });
    await change(who, [...named, UNATTENDED], "service_identities", a, { unattended: true });
    expect(await change(who, named, "service_identities", a, { name: "New name" })).toMatchObject({ state: "applied" });
    expect(await change(who, named, "service_identities", a, { unattended: false })).toMatchObject({ state: "applied" });
  }));
});
