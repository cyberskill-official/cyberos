// Who accepts a delivery (REQ-TEAM-03, REQ-GOD-05, C-11; migration owner_access). Not the person who assessed its evidence, in a project of two or more
// counted people. When the approver answered for an agent or service identity that did a part, only after a review by another person. Never an identity that
// did a part or assessed. Security-sensitive: access rules. Synthetic data only.
import { beforeAll, describe, expect, it } from "vitest";
import { withRollback, withSessions } from "./db";
import { rid } from "./team-fixtures";
import { act, agent, change, db, f, id, mustName, one, openGuard, propose, q, refusal, rpc, SESSION, UNATTENDED, type Who } from "./god-verdict-fixtures";
import { base, FILES, HAND, override, projectOf, raisedByGate2, raw, row, runOf, S, version, type Obj, type Sub } from "./god-delivery-fixtures";

beforeAll(async () => { await openGuard(); }, 120_000);
const TAKE = "only a GOD act of a person takes away an assessment that counts";
const SOD = "sdd:separation_of_duties"; const OWN = "[agent:own_delivery]"; const AIS = ["directed AI", "unattended AI"] as const;
const accept = (sub: Sub, who: string) => refusal(() => f.accept(sub, who));
const member = (project: string, user: string) => raw(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3) on conflict do nothing`, [project, user, S]);
const args = async (sub: Sub, scope: Obj = HAND) => ({ p_submission_sha256: sub.sha, p_generated_scope: { ...scope, coverage_version: await version(await projectOf(sub)) } });
/** A test is one transaction, so each row gets the time of the clock here, as a row of a later transaction has. */
const tick = async (sql: string, on: string) => { await new Promise((r) => setTimeout(r, 3)); await raw(sql, [on]); await new Promise((r) => setTimeout(r, 3)); };
const clock = (identity: string) => tick(`update service_identity_answerable_changes set changed_at = clock_timestamp() where identity = $1 and changed_at = now()`, identity);
/** `by` recorded an assessment of this version, as the evidence reviewer of that time. */
const assessed = (sub: Sub, by: string) => raw(`insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id)
  select s.id, s.project_id, 'AC-1', 1 + (select count(*) from assessments where submission_id = s.id), 'satisfied', 'r', $2, $3 from submissions s where s.id = $1`, [sub.id, by, rid()]);
const answers = async (identity: string, person: string) => { await rpc("set_answerable_person", [identity, person, S, rid(), "session"]); await clock(identity); };
/** The act names each code that a refusal gives, until it applies or until a code that no act sets aside comes: the codes, and the last refusal. */
async function named(run: (codes: string[]) => Promise<unknown>): Promise<{ codes: string[]; last: string | null }> {
  const codes = ["C-26"];
  for (let i = 0; i < 14; i++) {
    const m = await refusal(() => run(codes)); const more = [...(m ?? "").matchAll(/\b(?:god|core|channel|team|agent|sdd|module):[a-z_]+|\bC-\d\d(?:-membership)?\b/g)].map((x) => x[0]).filter((c) => !codes.includes(c) && c !== "core:input_shape");
    if (m === null || m.includes(OWN) || !more.length) return { codes, last: m };
    codes.push(...new Set(more));
  }
  throw new Error("the act did not end");
}
/** The complete row of an acceptance of this delivery, as its gate writes it for this holder. */
const accepting = async (holder: string, b: { sub: Sub; pkg: string; project: string; rev: { id: string } }) => {
  const { sub } = b; await db.exec("savepoint w"); await rpc("gate2_accept", [sub.id, sub.sha, S, rid(), null, JSON.stringify((await args(sub)).p_generated_scope)]);
  const { id: key, request_id, ...fields } = await one<Obj>(`select * from decisions where gate = 2 and submission_id = $1`, [sub.id]); void key; void request_id; await db.exec("rollback to savepoint w");
  return { d: await row(`select id from decisions where gate = 1 and revision_id = $1`, [b.rev.id]), fields: { ...fields, holder_id: holder, decided_at: (await one<{ t: string }>(`select clock_timestamp()::text as t`)).t } };
};
/** A project with an identity as a member, and a delivery in which it has the part that `part` names. */
type Part = "submitted" | "declared" | "a named run";
const PARTS: Part[] = ["submitted", "declared", "a named run"];
const made = async (a: string, part: Part) => {
  const b = await base({ bare: true }); await member(b.project, a); let runs: string[] = [];
  if (part === "a named run") { const k = await f.generated(b.project, b.rev, S); const run = await runOf(k, b.rev, a, FILES); await f.prove(run, b.e); runs = [run]; }
  const sub: Sub = await f.submit(b.pkg, b.rev, part === "submitted" ? a : b.m, { declared: [b.m], runs }); await tick(`update submissions set created_at = clock_timestamp() where id = $1`, sub.id);
  if (part === "declared") await raw(`insert into submission_declarations (submission_id, project_id, human_id, role) values ($1, $2, $3, 'contributor')`, [sub.id, b.project, a]);
  await f.assess(sub, b.e); return { ...b, sub };
};

describe("the person who accepts did not assess the evidence", () => {
  it("in a project of two or more people the acceptance is refused, until another person records the assessment again", () => withRollback(db, async () => {
    const b = await base(); expect(await accept(b.sub, S)).toBeNull(); await assessed(b.sub, S); expect(await accept(b.sub, S)).toContain("was assessed by the current approver");
    await f.assess(b.sub, b.e); expect(await accept(b.sub, S)).toBeNull();
    // a holder who accepts in the place of the approver
    const who = id["person holder"]; const c = await base(); await member(c.project, who); await assessed(c.sub, who); expect(await accept(c.sub, who)).toContain(`[${SOD}]`);
    await f.assess(c.sub, c.e); expect(await accept(c.sub, who)).toBeNull();
  }));
  it("the newest assessment of each criterion counts, also when the newest one of another criterion is of another person", () => withRollback(db, async () => {
    const who = id["person holder"]; const b = await base(); await member(b.project, who); await assessed(b.sub, who);
    await raw(`insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id) values ($1, $2, 'AC-2', 9, 'satisfied', 'r', $3, $4)`, [b.sub.id, b.project, b.e, rid()]);
    expect(await accept(b.sub, who)).toContain(`[${SOD}]`);
  }));
  it("a cited override of C-12 does not set the rule aside", () => withRollback(db, async () => {
    const b = await base(); await assessed(b.sub, S); const over = await override(b.project, "C-12", "delivery", b.sub);
    expect(await refusal(async () => rpc("gate2_accept", [b.sub.id, b.sub.sha, S, rid(), over, JSON.stringify((await args(b.sub)).p_generated_scope)]))).toContain(`[${SOD}]`);
  }));
  it("an assessment of an earlier version, or of another person, refuses nothing", () => withRollback(db, async () => {
    const b = await base(); await assessed(b.sub, S); const next: Sub = await f.submit(b.pkg, b.rev, b.m, { delivery: b.sub.delivery }); await f.assess(next, b.e); expect(await accept(next, S)).toBeNull();
  }));
  it("one person alone keeps the rule of one person", () => withRollback(db, async () => {
    const { project, pkg } = await f.project(S); const rev = await f.revision(pkg, S); await f.independentReview(project, rev, S); await f.approve(rev, S);
    const sub: Sub = await f.submit(pkg, rev, S); await f.assess(sub, S); await f.independentReview(project, sub, S, "Reviewer Bot 2.1", "delivery"); expect(await accept(sub, S)).toBeNull();
  }));
  it("the second copy of an acceptance that was done gets its answer", () => withRollback(db, async () => {
    const b = await base(); const request = rid(); const go = async () => rpc("gate2_accept", [b.sub.id, b.sub.sha, S, request, null, JSON.stringify((await args(b.sub)).p_generated_scope)]);
    const first = await go(); await assessed(b.sub, S); expect(await go()).toEqual(first);
  }));
  it("a GOD act of a person names the rule, for the acceptance and for a direct change of a decision", () => withRollback(db, async () => {
    const who = id["person holder"]; const b = await base(); await member(b.project, who); await assessed(b.sub, who); expect(await raisedByGate2(who, b.sub, HAND)).toContain(SOD);
    const c = await base(); await member(c.project, who); const { d, fields } = await accepting(who, c); await assessed(c.sub, who);
    expect((await named((codes) => change(who, codes, "decisions", d, fields))).codes).toContain(SOD);
  }));
  it("a GOD act that takes the assessment away from its person names the rule", () => withRollback(db, async () => {
    const b = await base(); await assessed(b.sub, S); const key = await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [b.sub.id, S]);
    expect(await named((codes) => change(id["person holder"], codes, "assessments", key, { assessor_id: b.x }))).toMatchObject({ codes: expect.arrayContaining([SOD]), last: null });
    // an earlier assessment does not count for a person when another person recorded it again, so its change takes no rule away
    const o = await base(); await assessed(o.sub, S); await f.assess(o.sub, o.e); const old = await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [o.sub.id, S]);
    const free = await named((codes) => change(id["person holder"], codes, "assessments", old, { assessor_id: o.x })); expect(free.last).toBeNull(); expect(free.codes).not.toContain(SOD);
    // a person who is not the approver now can be the one who accepts later
    const c = await base(); await assessed(c.sub, c.x); const other = await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [c.sub.id, c.x]);
    expect(await named((codes) => change(id["person holder"], codes, "assessments", other, { assessor_id: c.e }))).toMatchObject({ codes: expect.arrayContaining([SOD]), last: null });
  }));
});

describe("when a holder records the acceptance for S, the rule reads both people", () => {
  const codes = async (sub: Sub, holder: string) => (await one<{ c: string[] }>(`select gate2_rule_codes($1, $2, $3, null) as c`, [sub.id, holder, JSON.stringify((await args(sub)).p_generated_scope)])).c;
  it("S assessed: the holder's acceptance for S is refused, until the evidence reviewer records it again", () => withRollback(db, async () => {
    const who = id["person holder"]; const b = await base(); await member(b.project, who); await assessed(b.sub, S);
    // the cited override of C-12 passes the blocker of an assessment by the approver, so the rule itself answers
    const o = await override(b.project, "C-12", "delivery", b.sub);
    expect(await refusal(async () => rpc("gate2_accept", [b.sub.id, b.sub.sha, who, rid(), o, JSON.stringify((await args(b.sub)).p_generated_scope)]))).toContain(`[${SOD}]`);
    expect(await accept(b.sub, who)).toContain("[C-12]");
    await f.assess(b.sub, b.e); expect(await accept(b.sub, who)).toBeNull();
  }));
  it("the holder assessed: refused as before", () => withRollback(db, async () => {
    const who = id["person holder"]; const b = await base(); await member(b.project, who); await assessed(b.sub, who); expect(await accept(b.sub, who)).toContain(`[${SOD}]`);
  }));
  it("the rule codes of the gate name the rule when S or the holder assessed, and not otherwise", () => withRollback(db, async () => {
    const who = id["person holder"]; const b = await base(); await member(b.project, who); expect(await codes(b.sub, who)).not.toContain(SOD);
    await assessed(b.sub, S); expect(await codes(b.sub, who)).toContain(SOD);
    const c = await base(); await member(c.project, who); await assessed(c.sub, who); expect(await codes(c.sub, who)).toContain(SOD);
  }));
  it("a GOD act of a person that names the rule accepts for S; one that leaves it out is refused", () => withRollback(db, async () => {
    const who = id["person holder"]; const b = await base(); await member(b.project, who); await assessed(b.sub, S);
    const all = await raisedByGate2(who, b.sub, HAND); expect(all).toContain(SOD);
    const c = await base(); await member(c.project, who); await assessed(c.sub, S); const without = all.filter((x) => x !== SOD);
    expect(await refusal(async () => act(who, "gate2_accept", without, "submissions", c.sub.id, await args(c.sub)))).toContain(`[${SOD}]`);
  }));
  it.each(AIS)("%s: an act that names the rule for an acceptance or for a change that gives a verdict is refused, for the assessment of S and of the holder", (kind) => withRollback(db, async () => {
    const who = id[kind]; const b = await base(); await member(b.project, who); await assessed(b.sub, S);
    const m = await refusal(async () => act(who, "gate2_accept", ["channel:approval_needs_session", "C-26", SOD], "submissions", b.sub.id, await args(b.sub)));
    expect(m).toContain(`[${SOD}]`); expect(m).toContain("only a GOD act of a person sets this aside");
    const c = await base(); await member(c.project, id["person holder"]); const { d, fields } = await accepting(id["person holder"], c);
    const n = await refusal(() => change(who, ["C-26", SOD], "decisions", d, fields)); expect(n).toContain("only a GOD act of a person sets this aside");
  }));
  /** The act names each code that a refusal asks for, until it would apply or a refusal asks for no new code. The answer is the last refusal, or null and the
   * codes; each try is undone. */
  const named = async (who: string, op: string, kind: string, key: string, a: object) => {
    const codes = ["C-26"];
    for (let i = 0; i < 14; i++) {
      const m = await refusal(() => act(who, op, codes, kind, key, a)); if (m === null) return { m, codes };
      const list = /sets aside rules that the act does not name; .* Detail: (.*)$/.exec(m)?.[1].split(", ") ?? [...m.matchAll(/\[([a-z]+:[a-z_]+|C-\d\d)\]/g)].map((x) => x[1]);
      if (/ \(channel:approval_needs_session\)/.test(m)) list.push(SESSION);
      const more = list.filter((c) => !codes.includes(c) && c !== "core:input_shape"); if (!more.length) return { m, codes }; codes.push(...more);
    }
    throw new Error(`${op} did not end`);
  };
  /** The ways that take away the assessment of S that counts: its row, and the count of the people of the project. */
  const WAYS = [
    ["a change of the assessor", async (b: Awaited<ReturnType<typeof base>>) => ["god_change", "assessments", await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [b.sub.id, S]), { p_fields: { assessor_id: b.e } }]],
    ["a delete of the assessment", async (b: Awaited<ReturnType<typeof base>>) => ["god_delete", "assessments", await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [b.sub.id, S]), {}]],
    ["a newer assessment of another person", async (b: Awaited<ReturnType<typeof base>>) => ["god_change", "assessments", await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [b.sub.id, b.e]), { p_fields: { version: 9 } }]],
    ["a newer assessment that the identity records", async (b: Awaited<ReturnType<typeof base>>) => ["record_assessment", "submissions", b.sub.id,
      { p_submission_sha256: b.sub.sha, p_criterion: "AC-1", p_verdict: "satisfied", p_rationale: "Checked again." }]],
    ["a delete of the last other counted member", async (b: Awaited<ReturnType<typeof base>>) => {
      // two counted people stay: S, and one person who is only a member
      await raw(`delete from memberships where project_id = $1 and user_id = any($2::uuid[])`, [b.project, [b.e, b.x]]);
      await raw(`delete from contributions where revision_id = $1`, [b.rev.id]); await raw(`delete from submission_declarations where submission_id = $1`, [b.sub.id]);
      return ["god_delete", "memberships", await row(`select id from memberships where project_id = $1 and user_id = $2`, [b.project, b.m]), {}];
    }],
    ["a move of the submission to a package of one counted person", async (b: Awaited<ReturnType<typeof base>>) => {
      await raw(`delete from submission_declarations where submission_id = $1`, [b.sub.id]);
      return ["god_change", "submissions", b.sub.id, { p_fields: { package_id: (await f.project(S)).pkg } }];
    }],
  ] as const;
  it.each(AIS.flatMap((k) => WAYS.map(([w]) => [k, w] as const)))("%s: %s that takes away the assessment of S that counts is refused, also when the act names the rule; the acceptance for S stays refused", (kind, way) => withRollback(db, async () => {
    const who = id[kind]; const b = await base(); await member(b.project, who); await assessed(b.sub, S);
    const [op, k, key, a] = await WAYS.find(([w]) => w === way)![1](b) as [string, string, string, object];
    const before = await codes(b.sub, who); expect(before).toContain(SOD);
    const { m, codes: c } = await named(who, op, k, key, a); expect(m).toContain(TAKE);
    expect(await refusal(async () => propose(who, op, c, k, key, a))).toContain(TAKE);   // at the proposal, so nobody is asked to approve it
    expect(await codes(b.sub, who)).toEqual(before);   // nothing changed, so the acceptance for S still names the rule
    expect(await refusal(async () => act(who, "gate2_accept", [SESSION, "C-26"], "submissions", b.sub.id, await args(b.sub)))).not.toBeNull();
  }));
  it("a GOD act of a person that names the rule takes the assessment of S away, and the acceptance passes that rule", () => withRollback(db, async () => {
    const who = id["person holder"]; const b = await base(); await member(b.project, who); await assessed(b.sub, S);
    const key = await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [b.sub.id, S]);
    const { m, codes: c } = await named(who, "god_delete", "assessments", key, {}); expect(m).toBeNull(); expect(c).toContain(SOD);
    await act(who, "god_delete", c, "assessments", key, {}); expect(await codes(b.sub, who)).not.toContain(SOD);
  }));
  // The approved text limits AI holders only: "No act of an AI or service account sets aside the two limits of a part of the work and of an assessment, or takes
  // such a part or assessment away, for its own account or for another one." (spec.md, REQ-GOD-05). No sentence limits a person who holds GOD here, so the
  // act of a person that records a newer assessment is not compared: it needs no code, as a new assessment by another person ends the old one.
  it("a GOD act of a person that records a newer assessment needs no code of the rule, and the assessment of S stops counting", () => withRollback(db, async () => {
    const who = id["person holder"]; const b = await base(); await member(b.project, who); await assessed(b.sub, S); expect(await codes(b.sub, who)).toContain(SOD);
    const a = { p_submission_sha256: b.sub.sha, p_criterion: "AC-1", p_verdict: "satisfied", p_rationale: "Checked again." };
    const { m, codes: c } = await named(who, "record_assessment", "submissions", b.sub.id, a); expect(m).toBeNull(); expect(c).not.toContain(SOD);
    const counts = async (by: string) => (await one<{ a: boolean }>(`select delivery_assessed_by($1, $2) as a`, [b.sub.id, by])).a;
    expect(await counts(S)).toBe(true); await act(who, "record_assessment", c, "submissions", b.sub.id, a);
    expect([await counts(S), await counts(who)]).toEqual([false, true]);   // now the assessment of the holder counts, so the holder does not accept
  }));
  it.each(AIS)("%s: an act that records the first assessment of a criterion takes no assessment of a person away, and names no rule of the acceptance", (kind) => withRollback(db, async () => {
    const who = id[kind]; const b = await base({ verdict: "none" }); await member(b.project, who);
    const a = { p_submission_sha256: b.sub.sha, p_criterion: "AC-1", p_verdict: "satisfied", p_rationale: "Checked." };
    const { m, codes: c } = await named(who, "record_assessment", "submissions", b.sub.id, a); expect(m).toBeNull();
    expect(c.filter((x) => x === "C-12" || x === SOD)).toEqual([]);   // its record says no rule of the acceptance was set aside
  }));
  it("an acceptance that an identity stored with the rule named, before the refusal at the proposal, is refused by the acceptance itself", () => withRollback(db, async () => {
    const who = id["directed AI"]; const b = await base(); await member(b.project, who); await assessed(b.sub, S);
    const p = await propose(who, "gate2_accept", [SESSION, "C-26"], "submissions", b.sub.id, await args(b.sub)); expect(p.state).toBe("proposed");
    // as an act that waited from before the upgrade: the rule is named, and the statement says so
    await q(`alter table god_acts disable trigger user`); await q(`update god_acts set rule_codes = rule_codes || $2::text[] where id = $1`, [p.act_id, [SOD, "C-12"]]);
    const { sha } = await one<{ sha: string }>(`update god_acts g set (statement, statement_sha256) = (select x.s, encode(sha256(convert_to(x.s, 'UTF8')), 'hex')
        from (select god_statement(g.holder, g.operation, g.rule_codes, g.subject_kind, g.subject_id, g.subject_sha256, g.args, g.directing_user_id, g.unattended, g.operation_input) as s) x)
      where g.id = $1 returning g.statement_sha256 as sha`, [p.act_id]);
    await q(`alter table god_acts enable trigger user`);
    let out: unknown = null; const m = await refusal(async () => { out = await rpc("approve_god_act", [p.act_id, sha, p.approver_id, rid()]); }); expect(m, JSON.stringify(out)).toContain(`[${SOD}]`);
  }));
});

describe("the work of an identity is the work of the person who answered for it (C-11)", () => {
  it.each(PARTS)("%s: the approver answered for it, so a member reviews the version first", (part) => withRollback(db, async () => {
    const a = await agent(); const b = await made(a, part); expect(await accept(b.sub, S)).toContain("[C-11]");
    await f.deliveryReview(b.sub, b.x); expect(await accept(b.sub, S)).toBeNull();
  }));
  it("another person answered for it: no review is needed", () => withRollback(db, async () => {
    const a = await agent(); const p = await f.person("Answers"); await answers(a, p); const b = await made(a, "submitted"); expect(await accept(b.sub, S)).toBeNull();
  }));
  it("a holder who accepts in the place of the approver, and who answered for the identity, needs the review too", () => withRollback(db, async () => {
    const a = await agent(); const who = id["person holder"]; await answers(a, who); const b = await made(a, "submitted"); await member(b.project, who);
    expect(await accept(b.sub, who)).toContain("[C-11]"); await f.deliveryReview(b.sub, b.x); expect(await accept(b.sub, who)).toBeNull();
  }));
  it("a run that the acceptance cites counts too, also when the version does not name it", () => withRollback(db, async () => {
    const a = await agent(); const b = await base({ bare: true }); await member(b.project, a); const k = await f.generated(b.project, b.rev, S); const run = await runOf(k, b.rev, a, FILES); await f.prove(run, b.e);
    const sub: Sub = await f.submit(b.pkg, b.rev, b.m); await f.assess(sub, b.e); const who = id["person holder"]; const scope = { applies: true, changed_units: [FILES[0]], contract_id: k.contract_id, run_manifest_id: run };
    expect(await raisedByGate2(who, sub, scope)).toEqual(expect.arrayContaining(["C-11", "sdd:run_not_named"]));   // the approver answered for the maker of the run
    const all = async (p: string) => (await one<{ c: string[] }>(`select gate2_rule_codes($1, $2, $3, null) as c`, [sub.id, p, JSON.stringify((await args(sub, scope)).p_generated_scope)])).c; expect(await all(who)).toContain("C-11");
    const p = await f.person("Answers"); await raw(`update service_identities set answerable_user_id = $2 where user_id = $1`, [a, p]); expect(await raisedByGate2(who, sub, scope)).not.toContain("C-11");
    await raw(`update service_identities set answerable_user_id = $2 where user_id = $1`, [a, who]); expect(await raisedByGate2(who, sub, scope)).toContain("C-11"); expect(await all(who)).toContain("C-11");   // the holder answered for it
  }));
  it("a run that the version counts but does not name counts too (AC-LAD-22)", () => withRollback(db, async () => {
    const a = await agent(); const b = await base({ bare: true }); await member(b.project, a); const k = await f.generated(b.project, b.rev, S); const run = await runOf(k, b.rev, a, FILES); await f.prove(run, b.e);
    const sub: Sub = await f.submit(b.pkg, b.rev, b.m); await raw(`update submissions set scope_runs = array[$2::uuid] where id = $1`, [sub.id, run]); await f.assess(sub, b.e);
    expect(await one<{ named: boolean; counted: boolean }>(`select exists (select 1 from submission_runs where submission_id = $1 and run_manifest_id = $2) as named, $2::uuid = any(counted_scope_runs($1)) as counted`, [sub.id, run]))
      .toEqual({ named: false, counted: true });
    expect(await accept(sub, S)).toContain("[C-11]"); await f.deliveryReview(sub, b.x); expect(await accept(sub, S)).toBeNull();
  }));
  it("two people: the acceptance that cites such a run says who reviewed", () => withRollback(db, async () => {
    const m = await f.person(); const a = await agent(); const { project, pkg } = await f.project(S, [m]); const rev = await f.revision(pkg, m); await f.approve(rev, S); await f.designate(project, m); await member(project, a);
    const k = await f.generated(project, rev, S); const run = await runOf(k, rev, a, FILES); await f.prove(run, m); const sub: Sub = await f.submit(pkg, rev, m); await f.assess(sub, m); await f.deliveryReview(sub, m);
    const label = (cited: string | null) => one<{ r: string[] }>(`select (gate_verdict_row(2, $1, $2, null, null, null, null, $3, $4)).team_label->'reviewed_by' as r`, [sub.id, S, JSON.stringify({ ...HAND, coverage_version: "0".repeat(64), ...(cited ? { run_manifest_id: cited } : {}) }), rid()]);
    expect((await label(run)).r).toEqual([m]); expect((await label(null)).r).toEqual([]);
  }));
  it("the person of the time of the work counts, also after one or more changes", () => withRollback(db, async () => {
    const [a, p, r] = [await agent(), await f.person("Second"), await f.person("Third")]; const b = await made(a, "submitted");
    await answers(a, p); expect(await accept(b.sub, S)).toContain("[C-11]"); await answers(a, r); expect(await accept(b.sub, S)).toContain("[C-11]");
    const c = await made(a, "submitted"); await answers(a, S); expect(await accept(c.sub, S)).toBeNull();
  }));
  it("a GOD act that ends one part of the answer of a person names C-11, also when the person still answers for the other part", () => withRollback(db, async () => {
    const a = await agent(); const p = await f.person("Answers"); await answers(a, p); const b = await made(a, "a named run"); await raw(`update run_manifests set created_at = clock_timestamp() where created_by = $1`, [a]);
    await answers(a, b.m); await answers(a, p); await raw(`update submissions set submitter_id = $2, created_at = clock_timestamp() where id = $1`, [b.sub.id, a]);
    const change1 = await row(`select id from service_identity_answerable_changes where identity = $1 and from_user = $2`, [a, p]);
    expect(await mustName(id["person holder"], "god_change", "service_identity_answerable_changes", change1, { p_fields: { from_user: b.x } })).toContain("C-11");
  }));
  it("two people, and the other one is no member now: a GOD act that ends the part of the person who answered names this rule too", () => withRollback(db, async () => {
    const p = await f.person("Answers"); const a = await agent(); await answers(a, p); const { project, pkg } = await f.project(S, [p]); const rev = await f.revision(pkg, p); await f.approve(rev, S);
    const sub: Sub = await f.submit(pkg, rev, S); await raw(`update submissions set submitter_id = $2, created_at = clock_timestamp() where id = $1`, [sub.id, a]); await raw(`update submission_declarations set human_id = $2 where submission_id = $1`, [sub.id, S]);
    const key = await row(`select id from memberships where project_id = $1 and user_id = $2`, [project, S]); await raw(`update memberships set effective_to = clock_timestamp() + interval '1 second', ended_by = $2 where id = $1`, [key, S]);
    expect((await one<{ c: string }>(`select team_case($1)->>'case' as c`, [pkg])).c).toBe("two");
    expect(await mustName(id["person holder"], "god_change", "submissions", sub.id, { p_fields: { submitter_id: S } })).toEqual(expect.arrayContaining(["C-11", "team:other_person_not_member"]));
  }));
  it("a direct change of the person by a GOD act keeps its history, one row for each change", () => withRollback(db, async () => {
    const a = await agent(); const p = await f.person("Second"); const b = await made(a, "submitted"); const who = id["person holder"];
    const history = () => q(`select from_user, to_user, changed_by from service_identity_answerable_changes where identity = $1 order by changed_at`, [a]);
    const { codes } = await named((c) => change(who, c, "service_identities", a, { answerable_user_id: p })); await change(who, codes, "service_identities", a, { answerable_user_id: p }); await clock(a);
    expect(await history()).toEqual([{ from_user: S, to_user: p, changed_by: who }]); expect(await accept(b.sub, S)).toContain("[C-11]");
    await answers(a, S); expect(await history()).toHaveLength(2);
  }));
  it("a GOD act that takes the condition away names C-11", () => withRollback(db, async () => {
    const a = await agent(); const b = await made(a, "submitted"); expect(await named((codes) => change(id["person holder"], codes, "submissions", b.sub.id, { submitter_id: b.m }))).toMatchObject({ codes: expect.arrayContaining(["C-11"]), last: null });
    // the same for a person who is not the approver now
    const p = await f.person("Answers"); await answers(a, p); const c = await made(a, "submitted");
    expect(await named((codes) => change(id["person holder"], codes, "submissions", c.sub.id, { submitter_id: c.m }))).toMatchObject({ codes: expect.arrayContaining(["C-11"]), last: null });
    // each part counts: an act that takes one of two parts of the identity off the version names C-11 too
    const e = await made(a, "submitted"); const part = await row(`insert into submission_declarations (submission_id, project_id, human_id, role) values ($1, $2, $3, 'contributor') returning id`, [e.sub.id, e.project, a]);
    expect(await mustName(id["person holder"], "god_delete", "submission_declarations", part, {})).toContain("C-11");
    // the review that this person gave does not count for them, and an act that makes it the review of another person names C-11
    const d = await made(a, "submitted"); await member(d.project, p); await f.deliveryReview(d.sub, p); const review = await row(`select id from submission_reviews where submission_id = $1`, [d.sub.id]);
    expect(await named((codes) => change(id["person holder"], codes, "submission_reviews", review, { reviewer_id: d.x }))).toMatchObject({ codes: expect.arrayContaining(["C-11"]), last: null });
  }));
});
/** A change that takes the part of `a` off the delivery `b`, or its assessment. */
const TAKES: Record<Part | "assessed", (a: string, b: { sub: Sub; m: string; e: string; x: string }) => Promise<[string, string, Obj]>> = {
  submitted: async (_a, b) => ["submissions", b.sub.id, { submitter_id: b.m }],
  declared: async (a, b) => ["submission_declarations", await row(`select id from submission_declarations where submission_id = $1 and human_id = $2`, [b.sub.id, a]), { human_id: b.x }],
  "a named run": async (_a, b) => ["run_manifests", await row(`select run_manifest_id as id from submission_runs where submission_id = $1`, [b.sub.id]), { created_by: b.m }],
  assessed: async (a, b) => ["assessments", await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [b.sub.id, a]), { assessor_id: b.e }],
};
describe.each([...PARTS, "assessed"] as const)("the part or assessment of an identity stays, also for an act of another account: %s", (part) => {
  const start = async () => { const a = id["directed AI"]; if (part !== "assessed") return { a, b: await made(a, part) }; const b = await base(); await assessed(b.sub, a); await f.assess(b.sub, b.e); return { a, b }; };
  it("an act of an identity is refused, for its own account and for another one, also when it names the code", () => withRollback(db, async () => {
    const { a, b } = await start(); const [kind, key, to] = await TAKES[part](a, b);
    for (const who of AIS) {
      const r = await named((codes) => change(id[who], codes, kind, key, to)); expect(r.last, who).toContain(OWN); expect(r.codes, who).not.toContain("agent:own_delivery"); expect(await refusal(() => change(id[who], ["C-26", "agent:own_delivery"], kind, key, to)), who).toContain(OWN);
      expect((await named((codes) => act(id[who], "god_delete", codes, kind, key, {}))).last ?? "", who).toMatch(part === "submitted" ? /^/ : /\[agent:own_delivery\]/);   // a delete of the version leaves no delivery to accept
    }
  }));
  it("an act of a person names the code, its record says so, and then the identity is not refused for this reason", () => withRollback(db, async () => {
    const { a, b } = await start(); const [kind, key, to] = await TAKES[part](a, b); const p = id["person holder"]; const accepts = () => refusal(async () => act(a, "gate2_accept", [SESSION], "submissions", b.sub.id, await args(b.sub)));
    expect(await accepts()).toContain(OWN); const n = await mustName(p, "god_change", kind, key, { p_fields: to }); expect(n).toContain("agent:own_delivery");
    const without = await refusal(() => change(p, ["C-26", ...n.filter((c) => c !== "agent:own_delivery")], kind, key, to)); expect(without).toContain("agent:own_delivery"); expect(without).not.toContain(OWN);
    await change(p, ["C-26", ...n], kind, key, to); expect((await accepts()) ?? "").not.toContain(OWN);
    expect(await one(`select 'agent:own_delivery' = any(rule_codes) as named, holder_id, holder_kind, subject_kind, subject_id from god_record where operation = 'god_change' order by seq desc limit 1`)).toEqual({ named: true, holder_id: p, holder_kind: "person", subject_kind: kind, subject_id: key });
  }));
});
/** A run that `maker` recorded, and that no version names: `version` false when no version exists yet. */
const spareRun = async (maker: string, version: boolean) => {
  const b = await base({ bare: true }); if (maker !== b.m) await member(b.project, maker); const k = await f.generated(b.project, b.rev, S); const run = await runOf(k, b.rev, maker, FILES); await f.prove(run, b.e);
  const sub: Sub | null = version ? await f.submit(b.pkg, b.rev, b.m) : null; if (sub) await f.assess(sub, b.e); return { ...b, sub, run, k };
};
describe("the maker and the time of a run that an identity recorded", () => {
  const maker = async (run: string) => (await one<{ c: string }>(`select created_by as c from run_manifests where id = $1`, [run])).c;
  it.each([["a version exists and does not name the run", true], ["no version exists yet", false]] as const)("no act of an identity changes the maker, its own or of another identity, and it is refused at the proposal: %s", (_n, version) => withRollback(db, async () => {
    for (const who of AIS) for (const by of [id[who], await agent()]) {
      const b = await spareRun(by, version); const to = { created_by: b.m }; const codes = ["C-26", "core:record_immutable", "C-11"];
      for (const c of [["C-26"], codes]) expect(await refusal(() => propose(id[who], "god_change", c, "run_manifests", b.run, { p_fields: to })), who).toContain(OWN);
      expect(await maker(b.run)).toBe(by);
      // the maker is refused with the citation of this run, as before the act
      if (b.sub && by === id[who]) expect(await refusal(async () => act(by, "gate2_accept", [SESSION, "sdd:run_not_named"], "submissions", b.sub!.id, await args(b.sub!, { applies: true, changed_units: [FILES[0]], contract_id: b.k.contract_id, run_manifest_id: b.run })))).toContain(OWN);
    }
  }));
  it("an act that waits goes stale when the maker is an identity at the approval", () => withRollback(db, async () => {
    const m = await f.person("Maker"); const b = await spareRun(m, false); await raw(`update memberships set effective_to = now() where user_id = $1`, [m]); const p = await propose(id["directed AI"], "god_change", ["C-26", "core:record_immutable", "C-11"], "run_manifests", b.run, { p_fields: { created_by: b.m } });
    await raw(`update users set kind = 'service', admitted_at = null, admitted_by = null where id = $1`, [m]); expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()])).toMatchObject({ status: "stale" }); expect(await maker(b.run)).toBe(m);
  }));
  it("another change of the run, a value that stays, and a run that a person made are not refused for this reason", () => withRollback(db, async () => {
    for (const who of AIS) {
      const b = await spareRun(id[who], true); const free = async (to: Obj, run = b.run) => { await db.exec("savepoint free"); const r = await named((codes) => change(id[who], codes, "run_manifests", run, to)); await db.exec("rollback to savepoint free"); return r; };
      for (const to of [{ environment_ref: "other" }, { created_by: id[who], environment_ref: "other" }]) { const r = await free(to); expect(r.last).toBeNull(); expect(r.codes).not.toContain("C-11"); }
      const c = await spareRun((await f.person("Maker")), true); const r = await free({ created_by: c.m }, c.run); expect(r.last).toBeNull(); expect(r.codes).not.toContain("C-11");
    }
  }));
  it("an act that changes the maker or the time names C-11: a person for both, an identity for the time", () => withRollback(db, async () => {
    for (const version of [true, false]) for (const who of ["person holder", ...AIS] as const) for (const field of who === "person holder" ? ["created_by", "created_at"] : ["created_at"]) {
      const b = await spareRun(await agent(), version); const to = field === "created_by" ? { created_by: b.m } : { created_at: "2020-01-01T00:00:00+00:00" }; const n = await mustName(id[who], "god_change", "run_manifests", b.run, { p_fields: to });
      expect(n, `${who} ${field}`).toContain("C-11"); expect(await refusal(() => change(id[who], ["C-26", ...n.filter((c) => c !== "C-11")], "run_manifests", b.run, to))).toContain("Detail: C-11"); expect(await refusal(() => change(id[who], ["C-26", ...n], "run_manifests", b.run, to))).toBeNull();
    }
  }));
  it("a change of the maker, the time and the files names each code of it", () => withRollback(db, async () => {
    const b = await spareRun(await agent(), false); const sub = await f.submit(b.pkg, b.rev, b.m, { runs: [b.run] }); await f.assess(sub, b.e); const to = { created_at: "2020-01-01T00:00:00+00:00", output_hashes: Object.fromEntries([...FILES, "app/src/gen/other.ts"].map((x) => [x, "0".repeat(64)])) };
    const n = await mustName(id["person holder"], "god_change", "run_manifests", b.run, { p_fields: to }); expect(n).toContain("C-11"); expect(n).toContain("C-12");
    const both = await refusal(() => change(id["person holder"], ["C-26", ...n.filter((c) => c !== "C-11" && c !== "C-12")], "run_manifests", b.run, to)); expect(both).toContain("C-11"); expect(both).toContain("C-12");   // one refusal gives both
  }));
});
it("a person who deletes the identity record and then changes the kind of the account names agent:own_delivery, for a delivery that the identity only assessed", () => withRollback(db, async () => {
  const a = await agent(); const b = await base(); await assessed(b.sub, a); await f.assess(b.sub, b.e); const p = id["person holder"];
  const first = await mustName(p, "god_delete", "service_identities", a, {}); expect(first).not.toContain("agent:own_delivery"); await act(p, "god_delete", ["C-26", ...first], "service_identities", a, {});
  const n = await mustName(p, "god_change", "users", a, { p_fields: { kind: "person" } }); expect(n).toContain("agent:own_delivery");
  expect(await refusal(() => change(p, ["C-26", ...n.filter((c) => c !== "agent:own_delivery")], "users", a, { kind: "person" }))).toContain("agent:own_delivery"); expect(await refusal(() => change(p, ["C-26", ...n], "users", a, { kind: "person" }))).toBeNull();
}));
it.each([...PARTS, "assessed"] as const)("a directed identity whose act takes a part or an assessment away is refused at the proposal, so nobody is asked to approve it: %s", (part) => withRollback(db, async () => {
  const a = id["directed AI"]; const b = part === "assessed" ? await base() : await made(a, part); if (part === "assessed") { await assessed(b.sub, a); await f.assess(b.sub, b.e); } const [kind, key, to] = await TAKES[part](a, b);
  const n = (await mustName(id["person holder"], "god_change", kind, key, { p_fields: to })).filter((c) => c !== "agent:own_delivery"); expect(await refusal(() => propose(a, "god_change", ["C-26", ...n], kind, key, { p_fields: to }))).toContain(OWN);
}));
describe.each(AIS)("%s: an identity that holds GOD", (w) => {
  const who = () => id[w as Who]; const op = async (sub: Sub, codes: string[], scope: Obj = HAND) => act(who(), "gate2_accept", codes, "submissions", sub.id, await args(sub, scope));
  it.each(PARTS)("never accepts a delivery in which it has a part: %s", (part) => withRollback(db, async () => {
    const b = await made(who(), part); for (const codes of [[SESSION], [SESSION, UNATTENDED, "C-11", SOD, "C-12", "sdd:not_approver", "C-06-membership"]]) expect(await refusal(() => op(b.sub, codes))).toContain(OWN);
    expect(await refusal(() => op(b.sub, [SESSION, "agent:own_delivery"]))).not.toBeNull();
  }));
  it("never accepts with the citation of its own run, also when the delivery does not name the run", () => withRollback(db, async () => {
    const b = await base({ bare: true }); await member(b.project, who()); const k = await f.generated(b.project, b.rev, S); const run = await runOf(k, b.rev, who(), FILES); await f.prove(run, b.e);
    const sub: Sub = await f.submit(b.pkg, b.rev, b.m); await f.assess(sub, b.e);
    expect(await refusal(() => op(sub, [SESSION, "sdd:run_not_named"], { applies: true, changed_units: [FILES[0]], contract_id: k.contract_id, run_manifest_id: run }))).toContain(OWN);
  }));
  it("never accepts a delivery whose evidence it assessed", () => withRollback(db, async () => { const b = await base(); await assessed(b.sub, who()); expect(await refusal(() => op(b.sub, [SESSION, SOD]))).toContain(OWN);
    await f.assess(b.sub, b.e); expect(await refusal(() => op(b.sub, [SESSION, SOD]))).toContain(OWN); }));
  it("never accepts a delivery whose evidence it assessed, also in a project of one person", () => withRollback(db, async () => {
    const { project, pkg } = await f.project(S); const rev = await f.revision(pkg, S); await f.independentReview(project, rev, S); await f.approve(rev, S);
    const sub: Sub = await f.submit(pkg, rev, S); await assessed(sub, who()); await f.assess(sub, S); await f.independentReview(project, sub, S, "Reviewer Bot 2.1", "delivery"); expect((await one<{ c: string }>(`select team_case($1)->>'case' as c`, [pkg])).c).toBe("one");
    expect(await refusal(() => op(sub, [SESSION, SOD]))).toContain(OWN); const key = await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [sub.id, who()]);
    expect((await named((codes) => change(who(), codes, "assessments", key, { assessor_id: S }))).last).toContain("agent:own_delivery");
  }));
  it("accepts the delivery of another person, and of another identity for which the same person answers", () => withRollback(db, async () => {
    const b = await base(); expect(await raisedByGate2(who(), b.sub, HAND)).toEqual(expect.not.arrayContaining(["agent:own_delivery"]));
    const c = await made(await agent(), "submitted"); expect(await raisedByGate2(who(), c.sub, HAND)).toContain("C-11");
  }));
  it("a direct change that gives the acceptance is refused for the same reason", () => withRollback(db, async () => {
    const b = await made(who(), "submitted"); await f.deliveryReview(b.sub, b.x); const { d, fields } = await accepting(who(), b);
    expect((await named((codes) => change(who(), codes, "decisions", d, fields))).last).toContain(OWN);
  }));
  it("no act of the identity takes its own part off a delivery that waits for the acceptance", () => withRollback(db, async () => {
    const b = await made(who(), "submitted"); expect((await named((codes) => change(who(), codes, "submissions", b.sub.id, { submitter_id: b.m }))).last).toContain("agent:own_delivery");
    expect(await refusal(() => change(who(), ["C-26", "agent:own_delivery"], "submissions", b.sub.id, { submitter_id: b.m }))).not.toBeNull();
  }));
  it("no act of the identity takes its own run from it, for a delivery that names the run", () => withRollback(db, async () => {
    const b = await made(who(), "a named run"); const key = await row(`select run_manifest_id as id from submission_runs where submission_id = $1`, [b.sub.id]);
    expect((await named((codes) => change(who(), codes, "run_manifests", key, { created_by: b.m }))).last).toContain("agent:own_delivery");
  }));
  it("an act of the identity that leaves its part on the delivery is not refused for this reason", () => withRollback(db, async () => {
    const b = await made(who(), "submitted"); const key = await row(`select id from assessments where submission_id = $1`, [b.sub.id]);
    expect((await named((codes) => change(who(), codes, "assessments", key, { rationale: "Read again" }))).last).toBeNull();
  }));
  it("no act of the identity takes away its earlier assessment, also when another person recorded it again", () => withRollback(db, async () => {
    const b = await base(); await assessed(b.sub, who()); await f.assess(b.sub, b.e); const key = await row(`select id from assessments where submission_id = $1 and assessor_id = $2`, [b.sub.id, who()]);
    expect((await named((codes) => change(who(), codes, "assessments", key, { assessor_id: b.x }))).last).toContain("agent:own_delivery");
  }));
  it("the gate itself refuses it, also when an act that runs names each rule", () => withRollback(db, async () => {
    const b = await made(who(), "submitted"); const key = rid(); await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await raw(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, applying_txid, approved_by, request_id)
      values ($1, $2, 'agent:fixture', 'gate2_accept', $3, 'submissions', $4, $5, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $6)`, [key, who(), [SESSION, SOD, "C-11", "C-06-membership", "sdd:not_approver"], b.sub.id, "0".repeat(64), rid()]);
    await q(`select set_config('cyberos.core_write', '', true)`); await q(`select set_config('cyberos.god_act', $1, true)`, [key]); expect(await accept(b.sub, who())).toContain(OWN);
  }));
  it("with no GOD it accepts nothing", () => withRollback(db, async () => { const b = await base(); await raw(`delete from god_holders where user_id = $1`, [who()]); expect(await refusal(() => op(b.sub, [SESSION]))).not.toBeNull(); expect(await accept(b.sub, who())).not.toBeNull(); }));
});
it("an act of a directed AI that waits is not approved after the AI got a part", () => withRollback(db, async () => {
  const who = id["directed AI"]; const b = await base(); const p = await propose(who, "gate2_accept", [SESSION], "submissions", b.sub.id, await args(b.sub)); expect(p.state).toBe("proposed"); await assessed(b.sub, who);
  expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()])).toMatchObject({ state: "stale" }); expect((await one<{ n: number }>(`select count(*)::int as n from decisions where submission_id = $1`, [b.sub.id])).n).toBe(0);
}));

const REMOTE = !!process.env.STAGING_DATABASE_URL;
describe.skipIf(!REMOTE)("an act of an identity that records an assessment, while a person records one (NOT RUN without STAGING_DATABASE_URL: PGlite has one session)", () => {
  it("the act waits for the lock of the assessment, then reads the person's assessment, and is refused", async () => {
    const who = id["unattended AI"]; const b = await base({ verdict: "none" }); await member(b.project, who);
    const a = { p_submission_sha256: b.sub.sha, p_criterion: "AC-1", p_verdict: "satisfied", p_rationale: "Checked." };
    let codes: string[] = []; await withRollback(db, async () => { const r = await named((c) => act(who, "record_assessment", c, "submissions", b.sub.id, a)); expect(r.last).toBeNull(); codes = r.codes; });
    const s = (await one<{ s: string }>(`select god_act_subject_sha256('record_assessment', 'submissions', $1, god_operation_input('record_assessment', $2::jsonb, $1)) as s`, [b.sub.id, JSON.stringify(a)])).s;
    await withSessions(db, 2, async ([x, y]) => {
      // the evidence reviewer records the assessment and holds its lock; the act of the identity comes at the same time
      await x.query("begin"); await x.query(`select record_assessment($1, $2, 'AC-1', 'satisfied', 'The evidence holds.', $3, $4)`, [b.sub.id, b.sub.sha, b.e, rid()]);
      const pending = y.query(`select propose_god_act('record_assessment', $1, 'submissions', $2, $3, $4, null, null, $5, $6, 'agent') as r`, [JSON.stringify(codes), b.sub.id, s, JSON.stringify(a), who, rid()]);
      pending.catch(() => {});
      for (let i = 0; !(await q<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [x.pid, y.pid]))[0].w; i++) { if (i > 300) throw new Error("the act did not wait"); await new Promise((r) => setTimeout(r, 50)); }
      await x.query("commit");
      const m = await pending.then(() => null, (e: Error) => e.message); expect(m ?? "the act was not refused", JSON.stringify(codes)).toContain(TAKE);
    });
    expect((await one<{ n: number }>(`select count(*)::int as n from assessments where submission_id = $1`, [b.sub.id])).n).toBe(1);
  }, 120_000);
});
