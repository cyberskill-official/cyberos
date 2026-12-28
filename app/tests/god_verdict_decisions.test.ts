// A direct GOD change of a verdict, and of what a verdict is about (REQ-GOD-04, REQ-GOD-05, REQ-CH-06; migration god_direct_verdict_codes). A
// change of a decision that makes a verdict, or gives it another subject, names each code that the gate raises for that subject and holder. The
// content that an acceptance or an override is about does not change while it is there. Each case runs for a person holder, a directed AI account
// and an unattended AI account. Security-sensitive: access rules. Synthetic data only.
import { beforeAll, describe, expect, it } from "vitest";
import { U, withRollback } from "./db";
import { rid } from "./team-fixtures";
import { act, change, db, f, id, KEPT, missing, one, openGuard, propose, q, refusal, rpc, SESSION, WHO } from "./god-verdict-fixtures";

beforeAll(async () => { await openGuard(); }, 120_000);
const S = U.stephen; type Sub = { id: string; sha: string; delivery: string }; type Obj = Record<string, unknown>;
const ONE_STEP = /\[core:input_shape\] .* a GOD act changes a verdict only to the row that its gate writes now\. Detail: /; const HELD = /Detail: an acceptance or an override is about this exact delivery/;
const HAND = { applies: false, changed_units: ["app/src/hand.ts"] };
const version = (project: string) => rpc("coverage_inventory_version", [project]) as Promise<string>;
const projectOf = async (sub: Sub) => (await one<{ p: string }>(`select project_id as p from submissions where id = $1`, [sub.id])).p;
const row = async (sql: string, p: unknown[] = []) => (await one<{ id: string }>(sql, p)).id;
const accepted = async (sub: Sub) => (await q(`select 1 from accepted_submissions($1) where submission_id = $2`, [await projectOf(sub), sub.id])).length === 1;
const acceptance = (sub: Sub) => row(`select id from decisions where submission_id = $1 and gate = 2`, [sub.id]);
const gate1 = async (sub: Sub) => row(`select d.id from decisions d join submissions s on s.revision_id = d.revision_id where d.gate = 1 and s.id = $1`, [sub.id]);
/** Three members and an approved revision, and one delivered version: the evidence and its assessment as given. */
const base = async (o: { approver?: string; submitter?: string; declared?: string[]; verdict?: string; runs?: string[] } = {}) => {
  const [m, e, x] = [await f.person(), await f.person(), await f.person()]; const approver = o.approver ?? S; const { project, pkg } = await f.project(approver, [m, e, x]);
  const rev = await f.revision(pkg, m); await f.approve(rev, approver); const sub: Sub = await f.submit(pkg, rev, m, { declared: o.declared }); await f.designate(project, e);
  if (o.verdict !== "none") await f.assess(sub, e, o.verdict ?? "satisfied");
  return { project, pkg, rev, sub, m, e, x, scope: HAND as Obj };
};
const override = (project: string, rule: string, kind: string, on: { id: string; sha: string }) => row(`insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
  values ($1, $2, $3, $4, $5, $6, 'r', $7) returning id`, [project, rule, kind, on.id, on.sha, S, rid()]);
const raw = async (sql: string, p: unknown[]) => { await db.exec("set local session_replication_role = replica"); await q(sql, p); await db.exec("set local session_replication_role = origin"); };
/** The codes that gate2_accept itself raises for this holder: the act names one more code after each refusal, until it applies. */
async function raisedByGate2(who: string, sub: Sub, scope: Obj): Promise<string[]> {
  const codes = [SESSION]; const args = { p_submission_sha256: sub.sha, p_generated_scope: { ...scope, coverage_version: await version(await projectOf(sub)) } };
  for (let i = 0; i < 12; i++) {
    const m = await refusal(() => act(who, "gate2_accept", codes, "submissions", sub.id, args)); if (m === null) return codes.sort();
    const c = /\[([^\]]+)\]/.exec(m)?.[1] ?? ""; if (!c || c === "core:input_shape" || codes.includes(c)) throw new Error(m);
    codes.push(c);
  }
  throw new Error("gate2_accept did not apply");
}
const now = async () => (await one<{ t: string }>(`select clock_timestamp()::text as t`)).t;
/** The fields of a decision row for this verdict: the row that the gate itself writes for this holder, without its two keys. */
async function written(who: string, op: "gate1_approve" | "gate2_accept", on: { id: string; sha: string }, codes: string[], args: Obj = {}): Promise<Obj> {
  await db.exec("savepoint w"); const two = op === "gate2_accept";
  expect(await act(who, op, codes, two ? "submissions" : "package_revisions", on.id, { [two ? "p_submission_sha256" : "p_subject_sha256"]: on.sha, ...args })).toMatchObject({ state: "applied" });
  const { id: key, request_id, ...row } = await one<Obj>(`select * from decisions where gate = $1 and ${two ? "submission_id" : "revision_id"} = $2`, [two ? 2 : 1, on.id]); void key; void request_id;
  await db.exec("rollback to savepoint w"); return { ...row, decided_at: await now() };
}
const fields = async (who: string, sub: Sub, scope: Obj, codes: string[]) => {
  const v = { ...scope, coverage_version: await version(await projectOf(sub)) }; return written(who, "gate2_accept", sub, codes, { p_generated_scope: v });
};

type Case = { name: string; codes: string[]; condition?: string; make: (who: string) => Promise<{ sub: Sub; scope: Obj }> };
const generated = async (o: { proof?: boolean; named?: boolean }) => {
  const b = await base({ verdict: "none" }); const k = await f.generated(b.project, b.rev, S); const run = await f.run(k, b.rev, b.m); if (o.proof) await f.prove(run, b.e);
  const sub: Sub = await f.submit(b.pkg, b.rev, b.m, { runs: o.named === false ? [] : [run] }); await f.assess(sub, b.e);
  return { ...b, sub, run, contract: k.contract_id, scope: { applies: true, changed_units: ["app/src/gen/a.ts"], contract_id: k.contract_id, run_manifest_id: run } as Obj };
};
const GATE2: Case[] = [
  { name: "each condition is met", codes: [], make: () => base() },
  { name: "the criterion is not assessed", codes: ["C-12"], make: () => base({ verdict: "none" }) },
  { name: "an open blocking finding", codes: ["C-12"], make: async () => { const b = await base(); await rpc("raise_finding", [b.sub.id, b.sub.sha, "blocking", null, "Not correct", b.x, rid()]); return b; } },
  { name: "the approver contributed and no member reviewed", codes: ["C-11"], make: () => base({ declared: [S] }) },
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
    const b = await base({ verdict: "none" }); const k = await f.generated(b.project, b.rev, S);
    await rpc("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration", JSON.stringify({ package: b.rev.sha }), JSON.stringify({ tasks: ["T-9"] }), "[]", "{}", "r", "ws", "{}", "commit G",
      JSON.stringify({ "app/src/gen/a.ts": "a".repeat(64) }), JSON.stringify([{ check: "c", criterion: "AC-1", outcome: "pass", evidence: "r" }]), "[]", "[]", b.x, rid()]);
    const sub: Sub = await f.submit(b.pkg, b.rev, b.m); await f.assess(sub, b.e); return { sub, scope: HAND }; } },
  { name: "no accountable contributor", codes: ["C-12", "sdd:attribution_missing"], make: async () => {
    const b = await base(); await raw(`update submission_declarations set role = 'operator' where submission_id = $1`, [b.sub.id]); return b; } },
  { name: "the proof of generated scope", codes: [], condition: "proof", make: () => generated({ proof: true }) },
  { name: "generated scope with no proof", codes: ["C-12"], condition: "god_act", make: () => generated({}) },
  { name: "the run is not one that the delivery names", codes: ["sdd:run_not_named"], condition: "proof", make: () => generated({ proof: true, named: false }) },
];

describe.each(WHO)("%s: a change of a decision names the codes of the gate", (w) => {
  it.each(GATE2)("Gate 2: $name", ({ codes, condition, make }) => withRollback(db, async () => {
    const who = id[w]; const { sub, scope } = await make(who); const all = [SESSION, ...codes].sort(); const to = await fields(who, sub, scope, [...await raisedByGate2(who, sub, scope)]);
    expect((to.generated_scope as Obj).condition).toBe(condition ?? "not_applicable");
    // the row acknowledges each run that needs it, so the codes are those of an acceptance with this statement
    const wants = await raisedByGate2(who, sub, to.generated_scope as Obj); expect(wants).toEqual(all); const d = await gate1(sub);
    const set = (named: string[]) => change(who, [KEPT, ...named], "decisions", d, to);
    expect(await missing(() => set([]))).toEqual(wants);
    for (const c of wants) expect(await missing(() => set(wants.filter((x) => x !== c)))).toEqual([c]);
    expect(await accepted(sub)).toBe(false); const a = await set(wants); expect(a).toMatchObject({ state: "applied" }); expect(await accepted(sub)).toBe(true);
    for (const c of wants) expect(a.statement).toContain(`\n- ${c}: `);
  }));
  it("an acceptance that moves to another delivery, also of another project, names the codes for that delivery", () => withRollback(db, async () => {
    const who = id[w]; const a = await base(); await f.accept(a.sub, S); const d = await acceptance(a.sub);
    const second: Sub = await f.submit(a.pkg, a.rev, a.m); await rpc("raise_finding", [second.id, second.sha, "blocking", null, "Not correct", a.x, rid()]); const far = await base({ verdict: "none" });
    for (const sub of [second, far.sub]) {
      expect(await refusal(() => change(who, [KEPT], "decisions", d, { submission_id: sub.id }))).toMatch(ONE_STEP);   // the row says the place and the fingerprint of the first one
      const to = await fields(who, sub, HAND, ["C-12", SESSION]); expect(await missing(() => change(who, [KEPT], "decisions", d, to))).toEqual(["C-12", SESSION]);
      await db.exec("savepoint m"); expect(await change(who, [KEPT, "C-12", SESSION], "decisions", d, to)).toMatchObject({ state: "applied" }); expect([await accepted(sub), await accepted(a.sub)]).toEqual([true, false]);
      await db.exec("rollback to savepoint m");
    }
  }));
  it("the verdict that the change makes is a true record: its place, its person, its label, its override and its generated scope", () => withRollback(db, async () => {
    const who = id[w]; const b = await base(); const far = await base();
    for (const p of [b.project, far.project]) await rpc("add_member", [p, who, S, rid()]);   // a member sees the values of a refusal
    const d = await gate1(b.sub); const to = await fields(who, b.sub, HAND, [SESSION]); const scope = to.generated_scope as Obj;
    const other = await override(far.project, "C-12", "delivery", far.sub);
    const run = await f.run(await f.generated(far.project, far.rev, S), far.rev, far.m); to.generated_scope = { ...scope, coverage_version: await version(b.project) };
    const wrong: [Obj, RegExp][] = [...([{ project_id: far.project }, { package_id: far.pkg }, { revision_id: far.rev.id }, { subject_sha256: b.rev.sha }, { actor_id: b.m }, { holder_id: null }, { team_label: null },
      { team_label: { ...(to.team_label as Obj), reviewed_by: [b.x] } }, { generated_scope: null }, { rationale: " x " },
      // each part of the generated scope, and each shape that gate2_accept refuses
      ...([{ coverage_version: "0".repeat(64) }, { applies: true }, { condition: "proof" }, { condition: "god_act" }, { overridden_conditions: ["x"] }, { proof_id: rid() }, { generated_units: ["x"] }, { generated_changes: ["x"] },
        { acknowledged_runs: [rid()] }, { contract_id: rid() }, { override_id: rid() }, { run_manifest_id: rid() }, { run_manifest_id: run }, { extra: 1 }, { changed_units: [] }, { changed_units: [" "] }, { changed_units: [5] }, { changed_units: ["/etc/x"] },
        { changed_units: ["b", "a"] }] as Obj[]).map((x): Obj => ({ generated_scope: { ...(to.generated_scope as Obj), ...x } }))] as Obj[]).map((x): [Obj, RegExp] => [x, new RegExp(`gives the complete row .* the gate writes .*${Object.keys(x)[0]}: |${Object.keys(x)[0]} is not of the shape`)]),
      [{ override_id: other }, /the override that a verdict names/], [{ submission_id: rid() }, /that exists/],
      ...["2020-01-01T00:00:00Z", "2999-01-01T00:00:00Z"].map((x): [Obj, RegExp] => [{ decided_at: x }, /a decided_at from .* to now/])];
    for (const [x, text] of wrong) { const m = await refusal(() => change(who, [KEPT, SESSION], "decisions", d, { ...to, ...x })); expect(m, JSON.stringify(x)).toMatch(ONE_STEP); expect(m, JSON.stringify(x)).toMatch(text); }
    const { decided_at, ...old } = to; void decided_at; expect(await refusal(() => change(who, [KEPT, SESSION], "decisions", d, old))).toMatch(/a decided_at from \d{4}-/);
    const { rationale, ...none } = to; void rationale; expect(await refusal(() => change(who, [KEPT, SESSION], "decisions", d, none))).toMatch(/give the rationale, or null/);
    expect(await change(who, [KEPT, SESSION], "decisions", d, to)).toMatchObject({ state: "applied" });
    expect(await one(`select actor_id, holder_id, team_label, rationale from decisions where id = $1`, [d])).toEqual({ actor_id: S, holder_id: who, team_label: to.team_label, rationale: null });
    expect(await one(`select generated_scope from decisions where id = $1`, [d])).toEqual({ generated_scope: to.generated_scope });
  }));
  it("an override that the new verdict names stands in for its own rule only", () => withRollback(db, async () => {
    const who = id[w]; const b = await base({ verdict: "none", declared: [S] }); const d = await gate1(b.sub); const to = await fields(who, b.sub, HAND, [SESSION, "C-11", "C-12"]);
    const o = (rule: string) => override(b.project, rule, "delivery", b.sub);
    expect(await missing(() => change(who, [KEPT], "decisions", d, to))).toEqual(["C-11", "C-12", SESSION]);
    for (const [rule, left] of [["C-11", "C-12"], ["C-12", "C-11"]]) { const x = await o(rule); expect(await missing(() => change(who, [KEPT], "decisions", d, { ...to, override_id: x }))).toEqual([left, SESSION]); }
  }));
  it("Gate 1: a decision that becomes the verdict of another revision names the codes for that revision", () => withRollback(db, async () => {
    const who = id[w]; const b = await base(); const d = await gate1(b.sub); const draft = await f.revision(b.pkg, S, { predecessor: b.rev.id, ready: false });
    const to = await written(who, "gate1_approve", draft, [SESSION, "C-10", "C-11"]);
    expect(await refusal(() => change(who, [KEPT], "decisions", d, { revision_id: draft.id }))).toMatch(ONE_STEP);
    expect(await missing(() => change(who, [KEPT], "decisions", d, to))).toEqual(["C-10", "C-11", SESSION]);
    const o = (rule: string) => override(b.project, rule, "revision", draft);
    for (const [rule, left] of [["C-11", "C-10"], ["C-10", "C-11"]]) { const x = await o(rule); expect(await missing(() => change(who, [KEPT], "decisions", d, { ...to, override_id: x }))).toEqual([left, SESSION]); }
    // an acceptance becomes the verdict of Gate 1 of the draft
    await f.accept(b.sub, S); expect(await missing(async () => change(who, [KEPT], "decisions", await acceptance(b.sub), { ...to, decided_at: await now() }))).toEqual(["C-10", "C-11", SESSION]);
    // a change that makes no verdict names no code of a gate
    expect(await change(who, [KEPT], "decisions", d, { rationale: "Another text" })).toMatchObject({ state: "applied" });
  }));
});

describe.each(WHO)("%s: what a refusal shows, and the time of a verdict", (w) => {
  it("a holder who is not a member sees the names of the fields and no value; a member sees the values, and the code of the membership alone shows none", () => withRollback(db, async () => {
    const who = id[w]; const b = await base(); await f.accept(b.sub, S); const d = await acceptance(b.sub); const secret = "app/src/hand.ts"; const values = [secret, S, b.sub.id, b.sub.sha, b.project, b.rev.id];
    const say = async (codes: string[], x: Obj) => (await refusal(() => change(who, [KEPT, SESSION, ...codes], "decisions", d, x))) ?? "";
    const wrong = { actor_id: b.m, team_label: null, decided_at: await now(), rationale: null }; const to = await one<Obj>(`select team_label, generated_scope from decisions where id = $1`, [d]);
    const scope = { generated_scope: { changed_units: [secret], extra: 1 }, decided_at: await now(), rationale: null };
    for (const x of [wrong, scope]) {
      for (const codes of [[], ["C-06-membership"]]) {
        const m = await say(codes, x); expect(m).toMatch(ONE_STEP); expect(m).toMatch(/These fields are different: [a-z_, ]+\. Only a member of the project sees the values$/);
        for (const v of values) expect(m).not.toContain(v);
      }
    }
    for (const codes of [[], ["C-06-membership"]]) expect(await say(codes, { holder_id: who, team_label: to.team_label, decided_at: "2020-01-01T00:00:00Z", rationale: null })).toMatch(/a decided_at from the last record that the verdict reads to now/);
    await db.exec("savepoint v"); await rpc("add_member", [b.project, who, S, rid()]); expect(await say([], wrong)).toMatch(new RegExp(`the gate writes actor_id: "${S}"`));
    // the delivery of the decision and the place where it goes: a member of one of them only sees no value
    const far = await base({ verdict: "none" }); expect(await say([], { submission_id: far.sub.id, project_id: far.project, decided_at: await now(), rationale: null })).toMatch(/These fields are different: /);
    await db.exec("rollback to savepoint v");
    // the way of a holder who is not a member: an act of its own adds the membership and stays in the GOD record
    const a = await act(who, "add_member", [SESSION, "C-06-membership", "sdd:not_approver"], "projects", b.project, { p_user: who }); expect(a).toMatchObject({ state: "applied" });
    expect((await q(`select 1 from god_record where act_id = $1`, [a.act_id])).length).toBeGreaterThan(0); expect(await say([], wrong)).toMatch(new RegExp(`the gate writes actor_id: "${S}"`));
    await db.exec("rollback to savepoint v");
  }));
  it("the refusal of Gate 1 for content that is not complete shows the parts to a member only", () => withRollback(db, async () => {
    const who = id[w]; const b = await base(); const r = await f.revision(b.pkg, b.m, { predecessor: b.rev.id }); await raw(`update package_revisions set content = '{"criteria": [{"id": "AC-ONLY-HERE"}]}' where id = $1`, [r.id]);
    const say = async () => refusal(() => act(who, "gate1_approve", [SESSION], "package_revisions", r.id, { p_subject_sha256: r.sha }));
    const hidden = await say(); expect(hidden).toMatch(/\[C-10\] .* Detail: the content of the revision is not complete$/); expect(hidden).not.toContain("AC-ONLY-HERE");
    await rpc("add_member", [b.project, who, S, rid()]); expect(await say()).toMatch(/not complete: .*AC-ONLY-HERE/);
  }));
  it("the time is not before the assessments, the reviews, the cited run and the contract that the verdict reads", () => withRollback(db, async () => {
    const who = id[w]; const g = await generated({}); await rpc("record_submission_review", [g.sub.id, g.sub.sha, "all", g.x, rid()]); await rpc("add_member", [g.project, who, S, rid()]); const d = await gate1(g.sub);
    const mid = (await one<{ t: string }>(`select (clock_timestamp() - interval '1 hour')::text as t`)).t;
    // everything is one day older, and then one record after the other is newer than the time of the verdict. There is no proof: a proof is newer than its run
    const records: [string, string, string, string][] = [["submissions", "created_at", "id", g.sub.id], ["package_revisions", "created_at", "id", g.rev.id], ["decisions", "decided_at", "id", d],
      ["submission_reviews", "created_at", "submission_id", g.sub.id], ["assessments", "created_at", "submission_id", g.sub.id], ["run_manifests", "created_at", "id", g.run], ["generation_contracts", "created_at", "id", g.contract], ["generation_contracts", "frozen_at", "id", g.contract]];
    for (const [t, c, k, v] of records) await raw(`update ${t} set ${c} = ${c} - interval '1 day' where ${k} = $1`, [v]);
    const row = async () => { const to = await fields(who, g.sub, g.scope, [SESSION, "C-12"]); return refusal(() => change(who, [KEPT, SESSION, "C-12"], "decisions", d, { ...to, decided_at: mid })); };
    await db.exec("savepoint e"); expect(await row()).toBeNull(); await db.exec("rollback to savepoint e");
    for (const [t, c, k, v] of records) {
      if (t === "package_revisions") continue;
      await db.exec("savepoint e"); await raw(`update ${t} set ${c} = clock_timestamp() where ${k} = $1`, [v]); expect(await row(), `${t}.${c}`).toMatch(/a decided_at from \d{4}-/); await db.exec("rollback to savepoint e");
    }
  }));
});
describe.each(WHO)("%s: a second act on a verdict that stands", (w) => {
  it("each change of it gives the verdict again: the complete row and the codes of the gate; the rationale is free", () => withRollback(db, async () => {
    const who = id[w]; const b = await base(); await rpc("raise_finding", [b.sub.id, b.sub.sha, "blocking", null, "Not correct", b.x, rid()]);
    await act(who, "gate2_accept", [SESSION, "C-12"], "submissions", b.sub.id, { p_submission_sha256: b.sub.sha, p_generated_scope: { ...HAND, coverage_version: await version(b.project) } }); const d = await acceptance(b.sub);
    const far = await base(); const other = await override(far.project, "C-12", "delivery", far.sub); const o = await one<Obj>(`select * from decisions where id = $1`, [d]); expect(o).toMatchObject({ actor_id: S, holder_id: who });
    for (const x of [{ holder_id: null }, { actor_id: b.m }, { team_label: null }, { override_id: other }, { generated_scope: { ...(o.generated_scope as Obj), changed_units: ["other"] } }, { decided_at: "2020-01-01T00:00:00Z" }, { decided_at: await now() }]) {
      expect(await refusal(() => change(who, [KEPT, SESSION, "C-12"], "decisions", d, x)), JSON.stringify(x)).toMatch(ONE_STEP);
    }
    expect(await missing(async () => change(who, [KEPT], "decisions", d, { decided_at: await now(), rationale: null }))).toEqual(["C-12", SESSION]);
    expect(await change(who, [KEPT], "decisions", d, { rationale: "Another text" })).toMatchObject({ state: "applied" });
    const g1 = await gate1(b.sub); expect(await refusal(() => change(who, [KEPT, SESSION], "decisions", g1, { actor_id: b.m }))).toMatch(ONE_STEP);
  }));
});
it("an agent account that has a runner gives no verdict and no approval by a direct change, and no act sets that aside", () => withRollback(db, async () => {
  for (const w of ["directed AI", "unattended AI"] as const) {
    await db.exec("savepoint z"); const who = id[w]; const b = await base(); const ready = await f.revision(b.pkg, b.m, { predecessor: b.rev.id }); const d = await gate1(b.sub); const to = await fields(who, b.sub, HAND, [SESSION]);
    const gives: [string, string, Obj][] = [["decisions", d, to], ["package_revisions", ready.id, { status: "approved" }], ["packages", b.pkg, { current_approved_revision: ready.id }]]; const RUNNER = /\[agent:runner_owner_act\]/;
    for (const [k, i, x] of gives) expect(await refusal(() => change(who, [KEPT], k, i, x)), k).not.toMatch(RUNNER);
    const p = await propose(id["directed AI"], "god_change", [SESSION], "package_revisions", ready.id, { p_fields: { status: "approved" } });
    for (const a of new Set([who, id["directed AI"]])) await q(`insert into runners (agent_account, name, created_by) values ($1, $2, $3)`, [a, `Runner ${a}`, S]);
    for (const [k, i, x] of gives) expect(await refusal(() => change(who, [KEPT, SESSION, "C-10", "sdd:status_forward_only"], k, i, x)), k).toMatch(RUNNER);
    expect(await refusal(() => change(who, [KEPT, "agent:runner_owner_act"], "decisions", d, to))).toMatch(/runner_owner_act|input_shape/);
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()])).toMatchObject({ status: "stale" });   // the runner came after the proposal
    expect(await refusal(() => change(who, ["C-26"], "packages", b.pkg, { title: "Other" }))).toBeNull();   // a change that gives no approval
    await db.exec("rollback to savepoint z");
  }
}));

it("an act takes the locks of gate2_accept: the package of each part that a delete takes along, and for a decision the team and the inventory", () => withRollback(db, async () => {
  const g = await generated({ proof: true }); const d = await gate1(g.sub);
  const fresh = async () => { await db.exec("savepoint k"); await raw(`create temp table k on commit drop as select * from packages where id = $1`, [g.pkg]);
    await raw(`delete from packages where id = $1`, [g.pkg]); await raw(`insert into packages select * from k`, []); expect(await locked()).toBe(false); };   // the row is new: the lock of the fixture is gone
  const locked = async () => (await one<{ a: boolean }>(`select xmax::text::bigint <> 0 as a from packages where id = $1`, [g.pkg])).a;
  const human = await row(`select human_id as id from submission_declarations where submission_id = $1`, [g.sub.id]);
  for (const [k, i, taken] of [["run_manifests", g.run, true], ["users", human, true], ["generation_contracts", g.contract, true], ["memberships", await row(`select id from memberships where project_id = $1 limit 1`, [g.project]), false]] as [string, string, boolean][]) {
    await fresh(); await rpc("god_act_delivery_lock", ["god_delete", k, i, {}]); expect(await locked(), k).toBe(taken); await db.exec("rollback to savepoint k");
  }
  await fresh(); await rpc("god_act_delivery_lock", ["god_change", "decisions", d, { p_fields: {} }]); expect(await locked()).toBe(true);
  // the fixture holds the two advisory locks already, so the bodies show them: the same keys, in the same order
  const [accept, lock] = await Promise.all(["gate2_accept", "god_act_delivery_lock"].map(async (n) => (await one<{ b: string }>(`select prosrc as b from pg_proc where proname = $1`, [n])).b));
  for (const b of [accept, lock]) {
    const at = [/from packages .*for update/, /pg_advisory_xact_lock_shared\(hashtextextended\('team:separation', 0\)\)/, /pg_advisory_xact_lock\(hashtextextended\('coverage:' \|\| /].map((r) => b.search(r));
    expect(at[0]).toBeGreaterThan(0); expect(at).toEqual([...at].sort((m, n) => m - n));
  }
}));

describe.each(WHO)("%s: what an acceptance or an override is about does not change under it", (w) => {
  it("the delivery, its declarations, its evidence and its runs, and the revision that it implements", () => withRollback(db, async () => {
    const who = id[w]; const g = await generated({ proof: true }); const other: Sub = await f.submit(g.pkg, g.rev, g.m); const free = await generated({ proof: true });
    const declaration = await row(`select id from submission_declarations where submission_id = $1`, [g.sub.id]); const evidence = await row(`select id from evidence_items where submission_id = $1`, [g.sub.id]);
    const run = JSON.stringify({ submission_id: g.sub.id, run_manifest_id: g.run }); const outside = await row(`select id from evidence_items where submission_id = $1`, [other.id]);
    const changes: [string, string, Obj][] = [
      ...([{ output_ref: "commit OTHER" }, { output_sha256: "1".repeat(64) }, { tool_label: "x" }, { note: "x" }, { submitter_id: g.x }, { version: 9 }, { revision_id: free.rev.id }, { project_id: free.project }, { package_id: free.pkg },
        { delivery_id: free.sub.delivery }, { content_sha256: "0".repeat(64) }, { revision_sha256: "0".repeat(64) }] as Obj[]).map((x): [string, string, Obj] => ["submissions", g.sub.id, x]),
      ["submission_declarations", declaration, { human_id: g.x }], ["submission_declarations", declaration, { role: "operator" }], ["submission_declarations", declaration, { submission_id: other.id }],
      ["evidence_items", evidence, { result: "fail" }], ["evidence_items", evidence, { summary: "x" }], ["evidence_items", outside, { submission_id: g.sub.id }], ["submission_runs", run, { submission_id: other.id }]];
    const deletes: [string, string][] = [["submission_declarations", declaration], ["evidence_items", evidence], ["submission_runs", run], ["run_manifests", g.run]];
    const revised = { ...(await one<{ c: Obj }>(`select content as c from package_revisions where id = $1`, [g.rev.id])).c, note: "n" };
    // nothing decided and no override: each one is possible
    expect(await refusal(() => change(who, [KEPT], "submissions", g.sub.id, { output_ref: "commit OTHER" }))).toBeNull();
    const held = async () => {
      for (const [k, i, x] of changes) expect(await refusal(() => change(who, [KEPT], k, i, x)), `${k} ${JSON.stringify(x)}`).toMatch(HELD);
      for (const [k, i] of deletes) { const m = await refusal(() => act(who, "god_delete", [KEPT, "C-06-membership"], k, i, {})); expect(m, k).toMatch(HELD); expect(m, k).toMatch(/The deliveries: 1 in a project that you are not a member of$/); }
      await db.exec("savepoint u"); await rpc("add_member", [g.project, who, S, rid()]);
      for (const [k, i] of deletes) expect(await refusal(() => act(who, "god_delete", [KEPT], k, i, {})), k).toContain(`The deliveries: ${g.sub.id}`);
      await db.exec("rollback to savepoint u");
      expect(await refusal(() => change(who, [KEPT], "submissions", g.sub.id, { matching_runs: [] }))).toBeNull();   // the digest does not cover it
      await db.exec("savepoint s"); await raw(`update package_revisions set status = 'superseded' where id = $1`, [g.rev.id]); await raw(`update packages set current_approved_revision = null where id = $1`, [g.pkg]);
      expect(await refusal(() => change(who, ["sdd:record_immutable", "sdd:subject_changed"], "package_revisions", g.rev.id, { content: revised }))).toMatch(HELD); await db.exec("rollback to savepoint s");
    };
    await db.exec("savepoint o"); await override(g.project, "C-12", "delivery", g.sub); await held(); await db.exec("rollback to savepoint o");
    const { sub, contract, run: r } = g; await f.accept(sub, S, { contract, run: r }); await held(); expect(await accepted(sub)).toBe(true);
    // the way: the acceptance goes in an act of its own, then the change
    expect(await act(who, "god_delete", [KEPT], "decisions", await acceptance(sub), {})).toMatchObject({ state: "applied" });
    expect(await change(who, [KEPT], "submissions", sub.id, { output_ref: "commit OTHER" })).toMatchObject({ state: "applied" }); expect(await accepted(sub)).toBe(false);
  }));
  it("an override of a revision: its content stays; a delete of the delivery takes the acceptance with it", () => withRollback(db, async () => {
    const who = id[w]; const b = await base(); const draft = await f.revision(b.pkg, b.m, { predecessor: b.rev.id, ready: false }); const other = await f.revision(b.pkg, b.m, { predecessor: b.rev.id, ready: false });
    await override(b.project, "C-10", "revision", draft);
    const write = (r: string) => refusal(() => change(who, ["sdd:record_immutable", "sdd:subject_changed", "C-10"], "package_revisions", r, { content: { nothing: true } }));
    expect(await write(draft.id)).toMatch(/Detail: an override is about this exact revision/); expect(await write(other.id)).toBeNull();
    await f.accept(b.sub, S); expect(await act(who, "god_delete", [KEPT], "submissions", b.sub.id, {})).toMatchObject({ state: "applied" }); expect(await q(`select 1 from decisions where submission_id = $1`, [b.sub.id])).toHaveLength(0);
  }));
  it("an act sets the evidence of generated scope aside, and the decision says that an act did it", () => withRollback(db, async () => {
    const who = id[w]; const g = await generated({}); const scope = { ...g.scope, coverage_version: await version(g.project) };
    const accept = (codes: string[], s: Obj) => act(who, "gate2_accept", [SESSION, "C-12", ...codes], "submissions", g.sub.id, { p_submission_sha256: g.sub.sha, p_generated_scope: s });
    expect(await refusal(() => accept([], { ...scope, applies: false }))).toMatch(/\[sdd:generated_scope_mismatch\]/);
    await db.exec("savepoint a"); expect(await accept(["sdd:generated_scope_mismatch"], { ...scope, applies: false })).toMatchObject({ state: "applied" }); await db.exec("rollback to savepoint a");
    const a = await accept([], scope); expect(a).toMatchObject({ state: "applied" }); expect(a.statement).toContain("No ordinary function changes or deletes a recorded verdict. Only a later GOD act can.");
    const s = (await one<{ g: Obj }>(`select generated_scope as g from decisions where submission_id = $1`, [g.sub.id])).g;
    expect(s).toMatchObject({ applies: true, condition: "god_act", override_id: null }); expect(s.overridden_conditions).not.toEqual([]);
    expect((await rpc("record_release", [g.project, "v1", "ref-1", "s1", "a".repeat(64), JSON.stringify([g.sub.id]), null, S, rid()])).status).toBeTruthy();
  }));
});
it("a waiting act on a decision is stale when a condition of the gate goes away before the approval", () => withRollback(db, async () => {
  for (const w of ["person holder", "directed AI"] as const) {
    const who = id[w]; const b = await base(); const to = await fields(who, b.sub, HAND, [SESSION]);
    const p = await propose(who, "god_change", [KEPT, SESSION], "decisions", await gate1(b.sub), { p_fields: to }); const can = async () => (await rpc("god_act_view", [p.act_id, p.approver_id])).can_approve;
    expect(await can()).toBe(true); await rpc("raise_finding", [b.sub.id, b.sub.sha, "blocking", null, "Not correct", b.x, rid()]); expect(await can()).toBe(false);
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()])).toMatchObject({ status: "stale" }); expect(await accepted(b.sub)).toBe(false);
  }
}));
