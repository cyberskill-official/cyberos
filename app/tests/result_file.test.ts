// T-PILOT01-05 (REQ-J05-06, AC-51; DEC-154; plan section 11; PR #314 review RV9-01): the handoff tells the agent to
// write sdd-result.json and carries its schema; the result form imports it, fills its fields and submits nothing by itself; a file
// for another package or revision, or off the schema, is refused with the reason.
// T-PILOT01-11 (revision v0.36, DEC-546; plan section 11 sdd-result/2): the four results, declared once and stored apart; no result is
// filled in for the person; a row stored before the migration is marked and shown as either value.
import { describe, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { parseResultFile, resultWords, RESULTS, RESULT_FILE, RESULT_SCHEMA } from "@/handoff/result";
import { renderHandoff, type HandoffSource } from "@/handoff/render";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { SubmitForm, incompleteEvidence } from "@/app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm";
import { CriterionTable } from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/CriterionTable";
import { TraceView, type Trace } from "@/ui/TraceView";
import { openLocalAt, seed, U } from "./db";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const PKG = "11111111-1111-4111-8111-111111111111"; const REV = "22222222-2222-4222-8222-222222222222"; const SHA = "a".repeat(64);
const RUN = "33333333-3333-4333-8333-333333333333";
const expected = { packageId: PKG, revisionId: REV, revisionSha256: SHA, criteria: ["AC-51", "AC-53"] };
const good = (over: Record<string, unknown> = {}) => ({
  schema: "sdd-result/2", package_id: PKG, revision_id: REV, revision_sha256: SHA, delivered_commit: "abc1234", output_sha256: "B".repeat(64), tool: "Claude Code",
  runs: [RUN.toUpperCase()], evidence: [
    { criterion_id: "AC-51", result: "pass", summary: "import fills the form", attachments: [{ path: "reports/vitest.json", sha256: "c".repeat(64) }] },
    { criterion_id: "AC-53", result: "not-applicable", summary: "no zip in this change" }], ...over });
const parse = (v: unknown) => parseResultFile(typeof v === "string" ? v : JSON.stringify(v), expected);
const reason = (v: unknown) => { const r = parse(v); expect(r.ok).toBe(false); return r.ok ? "" : r.reason; };

/** One evidence entry for AC-51 with `over` in place of its fields. */
const entry = (over: Record<string, unknown>) => good({ evidence: [{ criterion_id: "AC-51", result: "pass", summary: "s", ...over }] });
const source = () => ({ revision: { id: REV, rev: 1, status: "approved", content: { criteria: [{ id: "AC-51", text: "t", check: "c" }, { id: "AC-53", text: "t", check: "c" }], tasks: [{ id: "T-1", criteria: ["AC-51", "AC-53"] }] }, content_sha256: SHA, created_at: "" },
  is_current: true, package: { id: PKG, title: "P", project_id: "p" }, project: { id: "p", name: "Pr" }, authorization: "active", gate1: null, handoffs: [], submissions: [], open_findings: [], progress: [] }) as HandoffSource;
const handoff = () => renderHandoff(source(), { taskIds: ["T-1"], baseRef: "main", patchRef: null, fromAgent: null, toAgent: null, previousId: null });

describe("sdd-result/2 import (AC-51)", () => {
  it("a file for the right package and revision fills the fields; not-applicable is stored as not_applicable (DEC-546)", () => {
    const r = parse(good()); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.fill).toEqual({ outputRef: "abc1234", outputSha256: "b".repeat(64), tool: "Claude Code", runs: [RUN], evidence: [
      { criterion_id: "AC-51", result: "pass", summary: "import fills the form", attachments: [{ path: "reports/vitest.json", sha256: "c".repeat(64) }] },
      { criterion_id: "AC-53", result: "not_applicable", summary: "no zip in this change", attachments: [] }] });
    const min = parse(good({ output_sha256: undefined, runs: [], evidence: [] })); expect(min.ok).toBe(true);
    if (min.ok) expect(min.fill.outputSha256).toBe("");
  });
  it("refuses a file for another package, revision or revision content, naming which", () => {
    expect(reason(good({ package_id: "44444444-4444-4444-8444-444444444444" }))).toMatch(/another package/);
    expect(reason(good({ revision_id: "44444444-4444-4444-8444-444444444444" }))).toMatch(/another revision/);
    expect(reason(good({ revision_sha256: "d".repeat(64) }))).toMatch(/revision_sha256/);
  });
  it("refuses a file off the schema, with the reason", () => {
    expect(reason("{not json")).toMatch(/not JSON/);
    expect(reason([])).toMatch(/object/);
    expect(reason(good({ schema: "sdd-result/3" }))).toMatch(/schema must be "sdd-result\/2"/);
    expect(reason(good({ extra: 1 }))).toMatch(/unknown field extra/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-51", result: "pass", summary: "s", score: 3 }] }))).toMatch(/unknown field score/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-51", result: "pass", summary: "s", attachments: [{ path: "a", sha256: "c".repeat(64), size: 1 }] }] }))).toMatch(/unknown field size/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-51", result: "not_run", summary: "s" }] }))).toMatch(/result must be pass, fail, not-run or not-applicable/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-99", result: "pass", summary: "s" }] }))).toMatch(/AC-99 is not a criterion/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-51", result: "pass", summary: "s" }, { criterion_id: "AC-51", result: "fail", summary: "t" }] }))).toMatch(/twice/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-51", result: "pass", summary: "s", attachments: [{ path: "a", sha256: "xyz" }] }] }))).toMatch(/sha256/);
    expect(reason(good({ output_sha256: "123" }))).toMatch(/output_sha256/);
    expect(reason(good({ delivered_commit: "abcé" }))).toMatch(/delivered_commit/);
    expect(reason(good({ delivered_commit: "  " }))).toMatch(/delivered_commit/);
    expect(reason(good({ tool: undefined }))).toMatch(/tool/);
    expect(reason(good({ runs: ["not-a-run-id"] }))).toMatch(/runs/);
    expect(reason(good({ evidence: undefined }))).toMatch(/evidence/);
  });
  it("the handoff tells the agent to write sdd-result.json and carries the schema and a template that imports for this package and revision when it is filled", () => {
    const { checkpoint, files } = handoff();
    const md = files.find((f) => f.path === "HANDOFF.md")!.content;
    for (const s of [RESULT_FILE, RESULT_SCHEMA, ...RESULTS.map((r) => `\`result\` ${r.file}: ${r.meaning}`), "Unknown fields are refused", PKG, REV, SHA]) expect(md).toContain(s);
    const ret = (checkpoint.expectedReturn as { resultFile: { name: string; schema: string; template: unknown } }).resultFile;
    expect(ret).toMatchObject({ name: RESULT_FILE, schema: RESULT_SCHEMA });
    const t = ret.template as { evidence: Array<Record<string, unknown>> };
    const r = parse({ ...t, delivered_commit: "abc1234", tool: "Claude Code", evidence: t.evidence.map((e) => ({ ...e, result: "not-run", summary: "nobody ran it" })) });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.fill.evidence.map((e) => [e.criterion_id, e.result])).toEqual([["AC-51", "not_run"], ["AC-53", "not_run"]]);
  });
  it("HANDOFF.md and handoff.json carry the three working rules of REQ-HND-03 after the five rules of the record (T-PILOT01-12)", () => {
    const { files } = handoff();
    const rules = JSON.parse(files.find((f) => f.path === "handoff.json")!.content).rules as string[];
    expect(rules[0]).toMatch(/^This package grants nothing/);
    expect(rules.slice(5)).toEqual([
      "Make the smallest change that completes the tasks in scope, and use what the repository has before you add new code.",
      "Do not remove or weaken validation, authorization, security, protection against data loss, error handling or accessibility.",
      "In the result file give pass only for a check that you ran and saw pass, give not-run for a check that you did not run, and say in the summary what you ran and what you saw."]);
    const md = files.find((f) => f.path === "HANDOFF.md")!.content;
    expect(/^## Rules\n\n((?:- .*\n)+)/m.exec(md)![1].trimEnd().split("\n")).toEqual(rules.map((r) => `- ${r}`));
  });
  it("each of the four values imports as its stored value", () => {
    const stored = RESULTS.map((x) => { const r = parse(entry({ result: x.file })); return r.ok ? r.fill.evidence[0].result : r.reason; });
    expect(stored).toEqual(["pass", "fail", "not_run", "not_applicable"]);
  });
  it("a file of sdd-result/1 is refused: the schema is retired, and the reason says what to do", () => {
    expect(reason(good({ schema: "sdd-result/1" }))).toBe("the schema sdd-result/1 is retired; export the handoff again, or fill the form by hand");
  });
  it("the template gives no result, and the unchanged template is refused", () => {
    const { template } = (handoff().checkpoint.expectedReturn as { resultFile: { template: { evidence: Array<{ result: unknown }> } } }).resultFile;
    expect(template.evidence.map((e) => e.result)).toEqual(["", ""]);
    expect(reason(template)).toBe("delivered_commit is still the template text <commit id>");
  });
  it("an entry with no result is refused: the empty text, null and a missing result alike", () => {
    for (const result of ["", null, undefined]) expect(reason(entry({ result }))).toBe("evidence AC-51 has no result; give pass, fail, not-run or not-applicable");
  });
  it("a slot of the template left in delivered_commit, tool or a summary is refused; other text in angle brackets is not", () => {
    expect(reason(good({ delivered_commit: "<commit id>" }))).toMatch(/^delivered_commit is still the template text/);
    expect(reason(good({ tool: "<agent label>" }))).toMatch(/^tool is still the template text/);
    expect(reason(entry({ summary: "<what was observed>" }))).toMatch(/^evidence AC-51: summary is still the template text/);
    expect(parse(entry({ summary: "the page starts with <html>" })).ok).toBe(true);
  });
  it("the result form offers a labelled import control and says the import submits nothing", () => {
    const html = renderToStaticMarkup(createElement(SubmitForm, { projectId: "p", packageId: PKG, revisionId: REV, revisionSha: SHA, criteria: [{ id: "AC-51", text: "t" }],
      members: [{ user_id: "u", email: "u@x" }], runs: [], actorId: "u", delivery: null }));
    expect(html).toMatch(/<label>Import result file \(sdd-result\.json\)[^<]*<input[^>]*type="file"/);
    expect(html).toContain("fills the form only");
  });
  it("the result form starts with no result chosen and offers the four values in words", () => {
    const html = renderToStaticMarkup(createElement(SubmitForm, { projectId: "p", packageId: PKG, revisionId: REV, revisionSha: SHA, criteria: [{ id: "AC-51", text: "t" }],
      members: [{ user_id: "u", email: "u@x" }], runs: [], actorId: "u", delivery: null }));
    const select = /<select aria-label="result for AC-51">([\s\S]*?)<\/select>/.exec(html)![1];
    expect([...select.matchAll(/<option value="([^"]*)"( selected="")?>([^<]*)</g)].map((m) => [m[1], !!m[2], m[3]])).toEqual([
      ["", true, "choose a result"], ["pass", false, "pass"], ["fail", false, "fail"], ["not_run", false, "not run"], ["not_applicable", false, "not applicable"]]);
  });
  it("the form refuses to submit a criterion with a summary and no result, or a result and no summary, and names each, before it sends anything", () => {
    const row = (criterion_id: string, result: "" | "pass", summary: string) => ({ criterion_id, result, summary });
    expect(incompleteEvidence([row("AC-51", "", "seen"), row("AC-53", "pass", "seen"), row("AC-54", "", " ")])).toBe("choose a result for AC-51.");
    expect(incompleteEvidence([row("AC-51", "pass", ""), row("AC-53", "pass", "seen")])).toBe("write a summary for AC-51, or clear its result.");
    expect(incompleteEvidence([row("AC-51", "pass", " \n"), row("AC-53", "pass", "")])).toBe("write a summary for AC-51, AC-53, or clear their results.");
    expect(incompleteEvidence([row("AC-51", "", "seen"), row("AC-53", "pass", "")])).toBe("choose a result for AC-51; write a summary for AC-53, or clear its result.");
    expect(incompleteEvidence([row("AC-51", "pass", "seen"), row("AC-54", "", "")])).toBeNull();   // a row with neither is not submitted
    // the component runs no browser here (e2e/j05.smoke.spec.ts presses the button), so the order in submit() is read from the source
    const src = readFileSync(join(__dirname, "../src/app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx"), "utf8");
    const submit = src.slice(src.indexOf("async function submit("));
    expect(submit).toMatch(/const incomplete = incompleteEvidence\(ev\);\s*if \(incomplete\) \{ s\.fail\(`Not submitted: \$\{incomplete\}`\); return; \}/);
    expect(submit.indexOf("incompleteEvidence(ev)")).toBeLessThan(submit.indexOf("await send("));
    // a file whose entry has no summary fills the form, and the import says in the same words what is missing
    const filled = parse(entry({ summary: "" })); expect(filled.ok && incompleteEvidence(filled.fill.evidence)).toBe("write a summary for AC-51, or clear its result.");
    expect(src).toMatch(/const incomplete = incompleteEvidence\(f\.evidence\);[\s\S]*?setImported\(`Filled from[^`]*\$\{incomplete \? ` Before you submit: \$\{incomplete\}`/);
  });
});

const EITHER = "not run or not applicable (recorded before revision v0.36)";
describe("the results on the screens (T-PILOT01-11)", () => {
  it("each value in words; a not_run row that is not of schema 2 as either value; an older pass or fail as before", () => {
    expect(RESULTS.map((r) => resultWords(r.stored, 2))).toEqual(["pass", "fail", "not run", "not applicable"]);
    expect([1, null, undefined].map((v) => resultWords("not_run", v))).toEqual([EITHER, EITHER, EITHER]);
    expect([resultWords("pass", 1), resultWords("fail", 1)]).toEqual(["pass", "fail"]);
  });
  const evidence = [["AC-1", "not_run", 1], ["AC-2", "not_run", 2], ["AC-3", "not_applicable", 2]].map(([criterion_id, result, result_schema]) =>
    ({ id: String(criterion_id), criterion_id: String(criterion_id), result: String(result), result_schema: Number(result_schema), summary: "s", check_ref: null, object_sha256: null }));
  const words = [["AC-1", EITHER], ["AC-2", "not run"], ["AC-3", "not applicable"]];
  it("the delivery screen and the trace show the words, never the stored code", () => {
    const table = renderToStaticMarkup(createElement(CriterionTable, { projectId: "p", submissionId: "s", submissionSha: SHA, criteria: ["AC-1", "AC-2", "AC-3"], evidence, assessments: [],
      assessmentRefusal: "x", primaryCriterion: null, provenance: {} }));
    const trace: Trace = { criteria: [], tasks: [], deliveries: [{ id: "d", title: "D", submissions: [{ id: "s", version: 1, is_latest: true, stale: false, accepted: false, decision: null,
      criteria: evidence.map((e) => ({ criterion_id: e.criterion_id, check: "c", tasks: [], evidence: [e], assessment: null })) }] }] };
    const view = renderToStaticMarkup(createElement(TraceView, { trace, projectId: "p" }));
    for (const [c, w] of words) { expect(table).toContain(`<td>${c}</td><td><div>${w} — s`); expect(view).toMatch(new RegExp(`data-criterion="${c}"[\\s\\S]*?<li>${w.replace(/[().]/g, "\\$&")}: s`)); }
    expect(table + view).not.toMatch(/not_run|not_applicable/);
  });
});

describe("the migration evidence_not_applicable (T-PILOT01-11)", () => {
  it("marks each row stored before it with schema 1 and each later row with 2, and stores and returns the four values", async () => {
    const dir = join(__dirname, "..", "supabase", "migrations"); const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const at = files.findIndex((f) => f.endsWith("_evidence_not_applicable.sql")); expect(at).toBeGreaterThan(0);
    const db = await openLocalAt(files[at - 1].slice(0, 4));
    try {
      const { project } = await seed(db);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the test reads its documented fields
      const rpc = async (fn: string, args: unknown[]) => (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
      const pkg = (await rpc("create_package", [project, "P", U.stephen, randomUUID()])).package_id;
      const ids = ["AC-1", "AC-2", "AC-3", "AC-4"];
      const r = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T" }], criteria: ids.map((id) => ({ id, text: "t", check: "c" })) }), U.demo, randomUUID()]);
      await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
      await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
      await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
      const submit = (results: string[], delivery: string | null = null) => rpc("submit_delivery", [pkg, delivery, delivery ? null : "D", r.revision_id, r.content_sha256, "commit 1", null, null,
        JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify(results.map((result, i) => ({ criterion_id: ids[i], result, summary: "s" }))), null, U.demo, randomUUID()]);
      const old = await submit(["pass", "fail", "not_run"]);
      await expect(submit(["not_applicable"])).rejects.toThrow(/result must be/);
      const digest = async () => (await db.query<{ content_sha256: string }>(`select content_sha256 from submissions where id = $1`, [old.submission_id])).rows[0].content_sha256;
      const before = await digest();
      await db.exec(readFileSync(join(dir, files[at]), "utf8"));
      const later = await submit(["pass", "fail", "not_run", "not_applicable"], old.delivery_id);
      expect(await digest()).toBe(before);
      const shape = (e: Array<{ result: string; result_schema: number }>) => e.map((x) => [x.result, x.result_schema]);
      const stored = [["pass", 2], ["fail", 2], ["not_run", 2], ["not_applicable", 2]]; const marked = [["pass", 1], ["fail", 1], ["not_run", 1]];
      const v = await rpc("delivery_view", [old.delivery_id, U.demo]);
      expect(v.submissions.map((s: { evidence: Array<{ result: string; result_schema: number }> }) => shape(s.evidence))).toEqual([stored, marked]);
      const t = await rpc("trace_revision", [r.revision_id, U.demo]) as Trace;
      const byVersion = Object.fromEntries(t.deliveries[0].submissions!.map((s) => [s.version, s.criteria.flatMap((c) => shape(c.evidence as Array<{ result: string; result_schema: number }>))]));
      expect(byVersion).toEqual({ 1: marked, 2: stored });
      // the two values that are no pass and no fail are no passing evidence (C-12)
      expect(later.blockers).toEqual(expect.arrayContaining(["criterion AC-3 has no passing evidence", "criterion AC-4 has no passing evidence"]));
      await expect(db.query(`update evidence_items set result_schema = 2`)).rejects.toThrow(/immutable/);
    } finally { await db.close(); }
  });
});
