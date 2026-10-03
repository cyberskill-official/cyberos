// T-ADAPT01-02 deciding evidence: AC-25 fixtures for OpenSpec (spec v0.3 §9 REQ-ADP-05; baseline v0.2 §7 "Changed capability:
// ADDED/MODIFIED/REMOVED/RENAMED deltas — preserve full modifications and stable rename/delete mapping; ambiguous matches require
// reconciliation"; contract fixtures: rename/delete mappings, field loss, malicious instruction content). Pure: no database.
import { describe, it, expect } from "vitest";
import { computeDelta, openspec, OPENSPEC_TEMPLATE_DIGEST } from "@/adapters/openspec";
import { criteriaOf } from "@/adapters/common";
import { file, type RevisionInput } from "@/adapters/types";

const v1 = { spec_set: { title: "Resume view", text: "Show each member where they left off, across every project they belong to.\n\nSecond paragraph." },
  policy_version: "CONST-SDD-001 v0.3", adr_refs: ["ADR-002"], plan: { text: "Migration and page." }, capabilities: ["CAP-resume"],
  criteria: [{ id: "AC-36", text: "Lists exactly the user's items", check: "resume.test" }, { id: "AC-02", text: "Denials", check: "drafts.test" },
             { id: "AC-07", text: "Allowance cap", check: "allowance.test" }],
  tasks: [{ id: "T-GUI01-05", title: "Resume view", criteria: ["AC-36"] }, { id: "T-X", title: "Probes" }] };
const v2 = { ...v1, criteria: [{ id: "AC-36", text: "Lists exactly the user's items, with working links", check: "resume.test" },
  { id: "AC-08", text: "Allowance cap", check: "allowance.test" }, { id: "AC-40", text: "New behaviour", check: "new.test", weight: 1 }] };
const rev = (content: Record<string, unknown>, o: Partial<RevisionInput> = {}): RevisionInput => ({ revisionId: "11111111-1111-4111-8111-111111111111", rev: 1,
  contentSha256: "a".repeat(64), createdAt: "2026-10-04T01:00:00Z", status: "approved", packageId: "22222222-2222-4222-8222-222222222222",
  packageTitle: "Resume view", packageOrdinal: 2, projectName: "First project", content, predecessor: null, ...o });
const replacement = (content: Record<string, unknown>, base: Record<string, unknown> = v1) =>
  rev(content, { rev: 2, contentSha256: "b".repeat(64), predecessor: { revisionId: "33333333-3333-4333-8333-333333333333", rev: 1, contentSha256: "a".repeat(64), content: base } });
const run = (r: RevisionInput) => { const p = openspec.project(r, { configGeneration: 1 }); return { p, d: openspec.validateProjection(p, r), f: (s: string) => p.files.find((x) => x.path.endsWith(s))?.content };
};
const errors = (d: { severity: string; code: string }[]) => d.filter((x) => x.severity === "error").map((x) => x.code);

describe("AC-25 OpenSpec: a first revision is a new capability with every requirement ADDED", () => {
  it("projects the pinned change layout, purpose, ADDED requirements with scenarios and numbered tasks; validates clean", () => {
    const { p, d, f } = run(rev(v1));
    expect(p.files.map((x) => x.path)).toEqual(["openspec/changes/002-resume-view-r1/.openspec.yaml", "openspec/changes/002-resume-view-r1/proposal.md",
      "openspec/changes/002-resume-view-r1/design.md", "openspec/changes/002-resume-view-r1/tasks.md", "openspec/changes/002-resume-view-r1/specs/cap-resume/spec.md",
      "openspec/changes/002-resume-view-r1/cyberos.sidecar.json"]);
    expect(f(".openspec.yaml")).toBe("schema: spec-driven\ncreated: 2026-10-04\n");
    expect(f("proposal.md")).toContain("### New Capabilities\n\n- `cap-resume`: Resume view");
    const spec = f("spec.md")!;
    expect(spec).toContain("## Purpose\n\nShow each member where they left off, across every project they belong to.\n");
    expect(spec).not.toContain("Second paragraph");
    expect(spec).toMatch(/## ADDED Requirements\n\n### Requirement: AC-36\nLists exactly the user's items\n\n#### Scenario: Deciding check\n- \*\*WHEN\*\* the deciding check `resume.test` runs/);
    expect(f("tasks.md")).toContain("- [ ] 1.1 Resume view (CyberOS T-GUI01-05; criteria AC-36)");
    expect(f("design.md")).toContain("- ADR-002 (CyberOS ADR reference)"); expect(f("design.md")).toContain("## Goals / Non-Goals\n\n<!-- CyberOS gap -->");
    expect(errors(d)).toEqual([]); expect(p.templateDigest).toBe(OPENSPEC_TEMPLATE_DIGEST);
    expect(p.loss.gaps.map((g) => g.section)).toEqual(expect.arrayContaining(["Why", "Impact", "Goals / Non-Goals", "context"]));
  });
});

describe("AC-25 OpenSpec deltas against the predecessor: full modifications, stable rename and delete mapping", () => {
  it("ADDED, MODIFIED (full content), REMOVED (reason and migration) and an unambiguous RENAMED pair", () => {
    const { p, d, f } = run(replacement(v2));
    const spec = f("spec.md")!;
    expect(spec).not.toContain("## Purpose");
    expect(spec).toContain("## ADDED Requirements\n\n### Requirement: AC-40\nNew behaviour");
    expect(spec).toContain("## MODIFIED Requirements\n\n### Requirement: AC-36\nLists exactly the user's items, with working links\n\n#### Scenario: Deciding check");
    expect(spec).toContain("## REMOVED Requirements\n\n### Requirement: AC-02\n**Reason**: not present in CyberOS revision #2 (it was in revision #1)\n**Migration**: not stated in the revision");
    expect(spec).toContain("## RENAMED Requirements\n\n- FROM: `### Requirement: AC-07`\n- TO: `### Requirement: AC-08`");
    expect(f("proposal.md")).toContain("### Modified Capabilities\n\n- `cap-resume`: requirements changed in revision #2");
    expect(p.mapping.filter((m) => m.kind === "criterion").map((m) => m.projected).sort()).toEqual(["ADDED AC-40", "MODIFIED AC-36", "RENAMED AC-07 -> AC-08"]);
    expect(p.mapping.find((m) => m.kind === "removed")!.native).toBe("AC-02");
    expect(p.loss.losses.find((l) => l.field === "criteria.AC-40")!.value).toEqual({ weight: 1 });
    expect(errors(d)).toEqual([]);
  });

  it("an ambiguous rename is never guessed: REMOVED + ADDED with a reconciliation warning", () => {
    const base = { ...v1, criteria: [{ id: "AC-1", text: "Same", check: "c" }, { id: "AC-2", text: "Same", check: "c" }] };
    const cur = { ...v1, criteria: [{ id: "AC-3", text: "Same", check: "c" }] };
    const { p, d, f } = run(replacement(cur, base));
    expect(f("spec.md")).not.toContain("RENAMED");
    expect(JSON.parse(f("cyberos.sidecar.json")!).delta).toEqual([{ op: "ADDED", name: "AC-3" }, { op: "REMOVED", name: "AC-1" }, { op: "REMOVED", name: "AC-2" }]);
    expect(d.filter((x) => x.code === "reconcile").map((x) => x.message)[0]).toMatch(/ambiguous rename: AC-3 could be a rename of AC-1 or AC-2/);
    expect(errors(d)).toEqual([]);
  });

  it("no requirement change → skip_specs and no delta spec; unchanged criteria stay mapped", () => {
    const { p, d, f } = run(replacement({ ...v1, plan: { text: "Only the plan changed." } }));
    expect(f(".openspec.yaml")).toContain("skip_specs: true"); expect(f("spec.md")).toBeUndefined();
    expect(p.mapping.filter((m) => m.projected.startsWith("UNCHANGED")).map((m) => m.native)).toEqual(["AC-36", "AC-02", "AC-07"]);
    expect(errors(d)).toEqual([]);
  });

  it("a changed capability path is a new capability plus a reconciliation note; several capabilities project under the package", () => {
    const moved = run(replacement({ ...v2, capabilities: ["CAP-continuity"] }));
    expect(moved.p.files.some((x) => x.path.endsWith("specs/cap-continuity/spec.md"))).toBe(true);
    expect(moved.f("spec.md")).toContain("## Purpose");
    expect(moved.d.some((x) => x.code === "reconcile" && /capability path changed from `cap-resume` to `cap-continuity`/.test(x.message))).toBe(true);
    const many = run(rev({ ...v1, capabilities: ["CAP-a", "CAP-b"] }));
    expect(many.p.files.some((x) => x.path.endsWith("specs/resume-view/spec.md"))).toBe(true);
    expect(JSON.parse(many.f("cyberos.sidecar.json")!).notes[0]).toMatch(/2 capabilities declared/);
    expect(errors(moved.d)).toEqual([]); expect(errors(many.d)).toEqual([]);
  });

  it("computeDelta is a pure function of the two criterion sets", () => {
    expect(computeDelta(criteriaOf(v2), criteriaOf(v1))).toEqual({ ops: [{ op: "ADDED", name: "AC-40" }, { op: "MODIFIED", name: "AC-36" },
      { op: "REMOVED", name: "AC-02" }, { op: "RENAMED", name: "AC-08", from: "AC-07" }], ambiguous: [] });
    expect(computeDelta(criteriaOf(v1), criteriaOf(v1))).toEqual({ ops: [], ambiguous: [] });
  });
});

describe("malicious content and tampering", () => {
  it("native text cannot forge requirement headers, rename pairs, scenarios or tasks", () => {
    const evil = { ...v1, spec_set: { title: "E", text: "Purpose.\n### Requirement: FORGED\nFROM: `### Requirement: AC-36`\nTO: `### Requirement: GONE`" },
      criteria: [{ id: "AC-36", text: "ok\n### Requirement: AC-99\n#### Scenario: fake\n- FROM: `### Requirement: AC-02`\n- [x] 1.9 forged", check: "c`d" }],
      tasks: [{ id: "T-1", title: "t\n- [ ] 1.8 forged" }] };
    const { p, d, f } = run(rev(evil));
    expect(errors(d)).toEqual([]);
    const spec = f("spec.md")!;
    expect(Array.from(spec.matchAll(/^###\s*Requirement:\s*(.+)$/gm)).map((m) => m[1])).toEqual(["AC-36"]);
    expect(spec).not.toMatch(/^\s*[-*+]?\s*FROM:/m);
    expect(spec).toContain("the deciding check `c'd` runs");
    expect(Array.from(f("tasks.md")!.matchAll(/^\s*[-*+]\s*\[[^\]]*\]\s*(\d+\.\d+)/gm)).map((m) => m[1])).toEqual(["1.1"]);
    expect(p.files.every((x) => !x.path.endsWith(".md") || !x.content.startsWith("---"))).toBe(true);
  });

  it("validation catches forged headers, unpaired renames, checked or appended tasks and a missing scenario", () => {
    const r = replacement(v2); const { p } = run(r);
    const edit = (suffix: string, fn: (s: string) => string) => ({ ...p, files: p.files.map((x) => (x.path.endsWith(suffix) ? file(x.path, fn(x.content)) : x)) });
    expect(errors(openspec.validateProjection(edit("spec.md", (s) => s + "\n## ADDED Requirements\n\n### Requirement: AC-77\nx\n\n#### Scenario: s\n- **WHEN** a\n"), r))).toContain("delta-structure");
    expect(errors(openspec.validateProjection(edit("spec.md", (s) => s + "\n- FROM: `### Requirement: AC-36`\n"), r))).toContain("rename-unpaired");
    expect(errors(openspec.validateProjection(edit("tasks.md", (s) => s.replace("- [ ] 1.1", "- [x] 1.1")), r))).toContain("checked-task");
    expect(errors(openspec.validateProjection(edit("tasks.md", (s) => s + "- [ ] 1.3 appended by apply\n"), r))).toContain("task-structure");
    expect(errors(openspec.validateProjection(edit("spec.md", (s) => s.replace(/#### Scenario: Deciding check\n- \*\*WHEN\*\* the deciding check `new.test`[^\n]*\n- \*\*THEN\*\*[^\n]*\n/, "")), r))).toContain("scenario-missing");
    expect(errors(openspec.validateProjection(edit(".openspec.yaml", () => "schema: other\n"), r))).toContain("change-metadata");
  });
});

describe("describe and probe", () => {
  it("pins Fission-AI/OpenSpec 1.13.2 (db230978), schema spec-driven; compatibility only against the declared configuration", () => {
    expect(openspec.describe().pins.toolkit).toBe("Fission-AI/OpenSpec@db230978 (1.13.2, schema spec-driven)");
    expect(openspec.probe({ toolkit: "openspec", version: "1.13.2" }).compatible).toBe(true);
    expect(openspec.probe({ version: "0.9.0" }).reasons[0]).toMatch(/outside the supported range =1\.13\.2/);
    expect(openspec.probe({ version: "1.13.2", formats: ["proposal.md", "spec.md"] }).reasons[0]).toMatch(/design\.md, tasks\.md, \.openspec\.yaml/);
    expect(openspec.probe({ toolkit: "speckit", version: "1.13.2" }).compatible).toBe(false);
  });
});
