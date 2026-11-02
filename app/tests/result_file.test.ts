// T-PILOT01-05 (REQ-J05-06, AC-51; DEC-154; plan section 11 sdd-result/1; PR #314 review RV9-01): the handoff tells the agent to
// write sdd-result.json and carries its schema; the result form imports it, fills its fields and submits nothing by itself; a file
// for another package or revision, or off the schema, is refused with the reason. not-applicable maps to the database's not_run.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { parseResultFile, RESULT_FILE, RESULT_SCHEMA } from "@/handoff/result";
import { renderHandoff, type HandoffSource } from "@/handoff/render";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { SubmitForm } from "@/app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const PKG = "11111111-1111-4111-8111-111111111111"; const REV = "22222222-2222-4222-8222-222222222222"; const SHA = "a".repeat(64);
const RUN = "33333333-3333-4333-8333-333333333333";
const expected = { packageId: PKG, revisionId: REV, revisionSha256: SHA, criteria: ["AC-51", "AC-53"] };
const good = (over: Record<string, unknown> = {}) => ({
  schema: "sdd-result/1", package_id: PKG, revision_id: REV, revision_sha256: SHA, delivered_commit: "abc1234", output_sha256: "B".repeat(64), tool: "Claude Code",
  runs: [RUN.toUpperCase()], evidence: [
    { criterion_id: "AC-51", result: "pass", summary: "import fills the form", attachments: [{ path: "reports/vitest.json", sha256: "c".repeat(64) }] },
    { criterion_id: "AC-53", result: "not-applicable", summary: "no zip in this change" }], ...over });
const parse = (v: unknown) => parseResultFile(typeof v === "string" ? v : JSON.stringify(v), expected);
const reason = (v: unknown) => { const r = parse(v); expect(r.ok).toBe(false); return r.ok ? "" : r.reason; };

describe("sdd-result/1 import (AC-51)", () => {
  it("a file for the right package and revision fills the fields; not-applicable becomes not_run (RV9-01)", () => {
    const r = parse(good()); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.fill).toEqual({ outputRef: "abc1234", outputSha256: "b".repeat(64), tool: "Claude Code", runs: [RUN], evidence: [
      { criterion_id: "AC-51", result: "pass", summary: "import fills the form", attachments: [{ path: "reports/vitest.json", sha256: "c".repeat(64) }] },
      { criterion_id: "AC-53", result: "not_run", summary: "no zip in this change", attachments: [] }] });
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
    expect(reason(good({ schema: "sdd-result/2" }))).toMatch(/schema/);
    expect(reason(good({ extra: 1 }))).toMatch(/unknown field extra/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-51", result: "pass", summary: "s", score: 3 }] }))).toMatch(/unknown field score/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-51", result: "pass", summary: "s", attachments: [{ path: "a", sha256: "c".repeat(64), size: 1 }] }] }))).toMatch(/unknown field size/);
    expect(reason(good({ evidence: [{ criterion_id: "AC-51", result: "not_run", summary: "s" }] }))).toMatch(/pass, fail or not-applicable/);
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
  it("the handoff tells the agent to write sdd-result.json and carries the schema and a template that imports for this package and revision", () => {
    const src = { revision: { id: REV, rev: 1, status: "approved", content: { criteria: [{ id: "AC-51", text: "t", check: "c" }, { id: "AC-53", text: "t", check: "c" }], tasks: [{ id: "T-1", criteria: ["AC-51", "AC-53"] }] }, content_sha256: SHA, created_at: "" },
      is_current: true, package: { id: PKG, title: "P", project_id: "p" }, project: { id: "p", name: "Pr" }, authorization: "active", gate1: null, handoffs: [], submissions: [], open_findings: [], progress: [] } as HandoffSource;
    const { checkpoint, files } = renderHandoff(src, { taskIds: ["T-1"], baseRef: "main", patchRef: null, fromAgent: null, toAgent: null, previousId: null });
    const md = files.find((f) => f.path === "HANDOFF.md")!.content;
    for (const s of [RESULT_FILE, RESULT_SCHEMA, "not-applicable", "Unknown fields are refused", PKG, REV, SHA]) expect(md).toContain(s);
    const ret = (checkpoint.expectedReturn as { resultFile: { name: string; schema: string; template: unknown } }).resultFile;
    expect(ret).toMatchObject({ name: RESULT_FILE, schema: RESULT_SCHEMA });
    const r = parse(ret.template); expect(r.ok).toBe(true);
    if (r.ok) expect(r.fill.evidence.map((e) => e.criterion_id)).toEqual(["AC-51", "AC-53"]);
  });
  it("the result form offers a labelled import control and says the import submits nothing", () => {
    const html = renderToStaticMarkup(createElement(SubmitForm, { projectId: "p", packageId: PKG, revisionId: REV, revisionSha: SHA, criteria: [{ id: "AC-51", text: "t" }],
      members: [{ user_id: "u", email: "u@x" }], runs: [], actorId: "u", delivery: null }));
    expect(html).toMatch(/<label>Import result file \(sdd-result\.json\)[^<]*<input[^>]*type="file"/);
    expect(html).toContain("fills the form only");
  });
});
