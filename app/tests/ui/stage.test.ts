// T-STATE02-06 deciding evidence, plan row 101 (AC-101; spec REQ-J05-02; finding L-1 of REC-AUDIT-006; migration
// acceptance_blocker_codes): each blocker that acceptance returns starts with a declared code, and the stage of a package decides
// whose turn a blocker is by that code. When the sentence of a blocker changes, the screens give it to the same person. Also
// pr566-review-lows L4: the stage follows the delivery whose version is the newest.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { ACCEPTANCE_BLOCKERS, blockerOf } from "@/domain/deliveries";
import { deliveryFacts, loadPackageStage } from "@/ui/stage";
import { REVIEW_FINDING, stageOf } from "@/ui/steps";

const rid = () => randomUUID();
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]): Promise<any> => (await state.db!.query<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const SOURCES = ["submission_blockers", "acceptance_blockers_unscoped", "scope_blockers"];
const definition = async (fn: string) => (await state.db!.query<{ d: string }>(`select pg_get_functiondef(oid) as d from pg_proc where proname = $1`, [fn])).rows[0].d;
const R = "00000000-0000-4000-8000-000000000006";

/** An approved revision with two criteria, by U.demo. */
async function plan(title: string) {
  const pkg = (await q("create_package", [state.project, title, U.stephen, rid()])).package_id as string;
  const rev = await q("create_revision", [pkg, null, JSON.stringify({ spec_set: { title, text: "..." }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: { text: "p" },
    tasks: [{ id: "T-1" }], criteria: [{ id: "AC-1", text: "one", check: "t" }, { id: "AC-2", text: "two", check: "t" }] }), U.demo, rid()]);
  await q("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]); await q("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
  return { pkg, rev };
}
type Plan = Awaited<ReturnType<typeof plan>>;
const submit = (p: Plan, o: { delivery?: string; results?: string[]; contributor?: boolean } = {}) =>
  q("submit_delivery", [p.pkg, o.delivery ?? null, o.delivery ? null : `Delivery ${rid().slice(0, 4)}`, p.rev.revision_id, p.rev.content_sha256, `commit ${rid().slice(0, 7)}`, null, "Claude Code",
    JSON.stringify([o.contributor === false ? { human_id: U.demo, role: "operator", agent_label: "Claude Code" } : { human_id: U.demo, role: "contributor" }]),
    JSON.stringify((o.results ?? ["pass", "pass"]).map((result, i) => ({ criterion_id: `AC-${i + 1}`, result, summary: "ok" }))), null, U.demo, rid(), "[]"]);
const assess = async (s: { submission_id: string; content_sha256: string }, verdicts: string[]) => {
  for (const [i, v] of verdicts.entries()) await q("record_assessment", [s.submission_id, s.content_sha256, `AC-${i + 1}`, v, "checked", R, rid()]); };
const stage = async (pkg: string) => { as(U.stephen); const s = await loadPackageStage(pkg); return { stage: s!.stage.stage, actor: s!.stage.actor, next: s!.stage.next, delivery: s!.facts.delivery!.id, facts: s!.facts }; };
beforeAll(async () => {
  await boot(); await state.db!.query(`insert into users (id, email, admitted_at) values ($1, 'stage.reviewer@example.test', now())`, [R]);
  await q("add_member", [state.project, R, U.stephen, rid()]); await q("designate_evidence_reviewer", [state.project, R, U.stephen, rid()]);
});

describe("the declared codes (AC-101)", () => {
  it("equal the codes that acceptance_blockers returns, and each blocker that its functions add has one", async () => {
    expect([...(await definition("acceptance_blockers")).matchAll(/\b([a-z_]*blockers[a-z_]*)\(p_submission\)/g)].map((m) => m[1]).sort()).toEqual(["acceptance_blockers_unscoped", "scope_blockers"]);
    const codes: string[] = [];
    for (const fn of SOURCES) {
      const src = (await definition(fn)).replace(/--[^\n]*/g, "");
      // each sentence is the first argument of to_jsonb or of format, never a value made elsewhere
      for (const m of src.matchAll(/to_jsonb\((?:format\()?('(?:[^']|'')*'|\w+)/g)) { const code = /^'\[((?:sdd|team):[a-z_]+)\] /.exec(m[1])?.[1]; expect(code, `${fn}: ${m[1]}`).toBeDefined(); codes.push(code!); }
      expect((src.match(/v_out := v_out \|\|/g) ?? []).length, fn).toBeGreaterThan(0);
      expect((src.match(/v_out := v_out \|\|/g) ?? []).length, fn).toBe((src.match(/to_jsonb\(/g) ?? []).length);
    }
    expect([...new Set(codes)].sort()).toEqual(Object.keys(ACCEPTANCE_BLOCKERS).sort());
  });
  it("only the code at the start decides; a text with no declared code is the evidence reviewer's, never nothing left", () => {
    expect(blockerOf("[sdd:evidence_missing] any words").turn).toBe("submitter");
    for (const b of ["criterion AC-1 has no evidence", "[sdd:not_declared] x", "words, then [sdd:evidence_missing] a code", ""])
      expect([b, blockerOf(b)]).toEqual([b, { turn: "evidence reviewer" }]);
    expect(blockerOf("[sdd:finding_open] blocking finding F-1 open: [sdd:evidence_missing] no passing evidence")).toEqual({ turn: "finding resolver" });
    const f = deliveryFacts("d", { revision_id: "r", is_latest: true, blockers: [], acceptance_blockers: ["[sdd:not_declared] x"], decision: null });
    expect(stageOf({ revisions: [], currentApproved: "r", authorization: "allowed", delivery: f }).stage).toBe("delivery-review");
  });
  it("work outside the revision's tasks is the submitter's: a new version clears it, and no act of the evidence reviewer does (ux01-05-review-lows)", () => {
    for (const code of ["run_outside_revision", "run_scope_unreadable"]) {
      const f = deliveryFacts("d", { revision_id: "r", is_latest: true, blockers: [], acceptance_blockers: [`[sdd:${code}] a run`], decision: null });
      expect(f).toMatchObject({ blockedOnSubmitter: true, assessmentOpen: false, criterionOpen: false });
      expect(stageOf({ revisions: [], currentApproved: "r", authorization: "allowed", delivery: f }).stage).toBe("new-version");
    }
  });
});

describe("a changed sentence keeps the person (AC-101)", () => {
  it("each state of a delivery has the same stage after the words of every blocker changed in the database", async () => {
    const states: Array<[string, string, string]> = [];
    const add = async (name: string, expected: string, o: Parameters<typeof submit>[1], verdicts: string[], finding = false) => {
      const p = await plan(name); const s = await submit(p, o); await assess(s, verdicts);
      if (finding) await q("raise_finding", [s.submission_id, s.content_sha256, "blocking", null, "no passing evidence of the contributor", R, rid()]);
      states.push([name, p.pkg, expected]);
    };
    await add("not assessed", "delivery-review", {}, []);
    await add("a criterion without evidence, each assessed", "new-version", { results: ["pass"] }, ["satisfied", "satisfied"]);
    await add("evidence that did not pass, each assessed", "new-version", { results: ["pass", "fail"] }, ["satisfied", "satisfied"]);
    await add("no contributor", "new-version", { contributor: false }, ["satisfied", "satisfied"]);
    await add("not satisfied", "new-version", {}, ["satisfied", "not_satisfied"]);
    await add("an open finding whose words name the submitter", "delivery-review", {}, ["satisfied", "satisfied"], true);
    await add("an open finding and a criterion not assessed", "delivery-review", {}, ["satisfied"], true);
    await add("nothing open", "delivery-acceptance", {}, ["satisfied", "satisfied"]);
    const read = async () => Promise.all(states.map(async ([name, pkg]) => { const s = await stage(pkg); return [name, s.stage, s.facts.delivery]; }));
    const before = await read(); expect(before.map((x) => x.slice(0, 2))).toEqual(states.map(([name, , expected]) => [name, expected]));
    // REQ-J05-02: the approver or the raiser resolves a finding, so the evidence reviewer is not named when only a finding is open
    const actor = async (name: string) => { const s = await stage(states.find((x) => x[0] === name)![1]); return { actor: s.actor, next: s.next }; };
    expect(await actor("an open finding whose words name the submitter")).toEqual({ actor: "project approver", next: REVIEW_FINDING.next });
    expect((await actor("an open finding and a criterion not assessed")).actor).not.toBe(null);
    expect((await actor("an open finding and a criterion not assessed")).next).not.toBe(REVIEW_FINDING.next);
    const kept = await Promise.all(SOURCES.map(definition)); let changed = 0;
    try {
      // the words of each sentence are replaced by words that named another person before this task; the code and the values stay
      for (const d of kept) await state.db!.exec(d.replace(/'(\[(?:sdd|team):[a-z_]+\] )((?:[^']|'')*)'/g, (m, code: string, words: string) => {
        if (/^\[sdd:record_missing\]/.test(code)) return m; changed++; return `'${code}contributor: ${"%s ".repeat((words.match(/%s/g) ?? []).length)}no passing evidence, not yet assessed'`; }));
      expect(changed).toBeGreaterThan(12);
      const p = await q("acceptance_blockers", [(await state.db!.query<{ id: string }>(`select id from submissions order by created_at limit 1`)).rows[0].id]); expect(p[0]).toMatch(/^\[sdd:[a-z_]+\] contributor: /);
      expect(await read()).toEqual(before);
    } finally { for (const d of kept) await state.db!.exec(d); }
  });
});

describe("a package with more than one delivery (pr566-review-lows L4)", () => {
  it("the stage follows the delivery whose version is the newest, also when another delivery was created later", async () => {
    const p = await plan("Two deliveries"); const wait = () => new Promise((r) => setTimeout(r, 2));
    const first = await submit(p); await wait(); const second = await submit(p);
    expect(await stage(p.pkg)).toMatchObject({ stage: "delivery-review", delivery: second.delivery_id });
    await assess(second, ["satisfied", "satisfied"]); expect((await stage(p.pkg)).stage).toBe("delivery-acceptance");
    await wait(); await submit(p, { delivery: first.delivery_id });
    expect(await stage(p.pkg)).toMatchObject({ stage: "delivery-review", delivery: first.delivery_id });
  });
});
