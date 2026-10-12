// T-GUI03-05 / T-PORT01-01/02/04 deciding evidence: AC-12 (export content and revision IDs match the approved
// package; editing the export cannot change the record), AC-23 (manifest retains IDs, content, decisions, explicit
// missing objects; readable without toolkit/model), AC-29 (trace policy/ADR → criterion → task → check → decision),
// U-04 (archive only by the current approver; membership still required for S).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let pkg: string; let rev: any;
const PRESENT = "1".repeat(64); const MISSING = "2".repeat(64);
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', $2, $3)`, [PRESENT, `evidence/${project}/${PRESENT}`, U.stephen]);
  await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [PRESENT, project, U.stephen]);
  pkg = (await rpc("create_package", [project, "P", U.stephen, randomUUID()])).package_id;
  rev = await rpc("create_revision", [pkg, null, JSON.stringify({
    spec_set: { t: "spec" }, policy_version: "CONST-SDD-001 v0.1", adr_refs: ["ADR-001", "ADR-006"],
    criteria: [{ id: "AC-08", text: "race", check: "race test" }, { id: "AC-02", text: "deny", check: "denial matrix" }],
    plan: { t: "plan" }, tasks: [{ id: "T-GUI01-03", criteria: ["AC-08"] }, { id: "T-GUI01-04", criteria: ["AC-02"] }], attachments: [PRESENT, MISSING] }), U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID()]);
});

describe("AC-12 identified task bundle", () => {
  it("matches the approved revision's digest and IDs, scoped to the requested tasks; export is an immutable identified row", async () => {
    const e = await rpc("export_task_bundle", [rev.revision_id, JSON.stringify(["T-GUI01-03"]), U.demo, randomUUID()]);
    expect(e.manifest.kind).toBe("task-bundle");
    const r = e.manifest.records.find((x: any) => x.type === "package_revision");
    expect(r).toMatchObject({ id: rev.revision_id, sha256: rev.content_sha256 });
    expect(e.files["records/tasks.json"].map((t: any) => t.id)).toEqual(["T-GUI01-03"]);
    expect(e.files["records/package_revision.json"].policy_version).toBe("CONST-SDD-001 v0.1");
    const row = await db.query<{ manifest_sha256: string; created_by: string }>(`select manifest_sha256, created_by from exports where id = $1`, [e.export_id]);
    expect(row.rows[0]).toEqual({ manifest_sha256: e.manifest_sha256, created_by: U.demo });
    // "editing the export cannot change the official record": there is no import path; the record is still what Gate 1 approved
    const still = await db.query<{ content_sha256: string; status: string }>(`select content_sha256, status from package_revisions where id = $1`, [rev.revision_id]);
    expect(still.rows[0]).toEqual({ content_sha256: rev.content_sha256, status: "approved" });
  });
  it("only an approved revision is bundled; a non-member cannot export", async () => {
    const d = await rpc("create_revision", [pkg, rev.revision_id, JSON.stringify({ spec_set: {}, policy_version: "x", criteria: [], plan: {}, tasks: [] }), U.demo, randomUUID()]);
    await expect(rpc("export_task_bundle", [d.revision_id, null, U.demo, randomUUID()])).rejects.toThrow(/only an approved revision/);
    await expect(rpc("export_task_bundle", [rev.revision_id, null, U.outsider, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});

describe("AC-23 archive and explicit missing objects; U-04 boundaries", () => {
  it("lists present and missing attachments explicitly and reports incompleteness", async () => {
    const e = await rpc("export_task_bundle", [rev.revision_id, null, U.stephen, randomUUID()]);
    expect(e.manifest.attachments).toEqual(expect.arrayContaining([
      expect.objectContaining({ sha256: PRESENT, present: true, path: `objects/${PRESENT}` }),
      expect.objectContaining({ sha256: MISSING, present: false })]));
    expect(e.manifest.completeness).toEqual({ complete: false, missing: [MISSING], externalOnly: [] });
  });
  it("complete archive: current approver only (member refused), retains revisions, decisions, reviews and draft versions with hashes, plus history", async () => {
    await expect(rpc("export_project_archive", [project, U.demo, randomUUID()])).rejects.toThrow(/current approver/);
    const e = await rpc("export_project_archive", [project, U.stephen, randomUUID()]);
    const types = e.manifest.records.map((r: any) => r.type);
    expect(types).toEqual(expect.arrayContaining(["package_revision", "decision"]));
    expect(e.manifest.records.find((r: any) => r.type === "decision").version).toBe(rev.content_sha256);
    expect(e.manifest.completeness.complete).toBe(true);   // archive lists live bindings; the unbound MISSING sha is not a project object
    expect(e.history.some((h: any) => h.operation === "gate1_approve")).toBe(true);
    expect(e.manifest.schemaVersion).toBe("1.0.0");
  });
  it("S who is not a member of a project cannot archive it even as approver elsewhere", async () => {
    const other = (await rpc("create_project", ["Demo only", U.demo, U.stephen, randomUUID()])).project_id;
    await expect(rpc("export_project_archive", [other, U.stephen, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});

describe("AC-29 trace and lessons as proposals", () => {
  it("trace runs policy/ADR → criteria (coverage) → tasks → decision; approval visible with actor and subject", async () => {
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    expect(t.policy_version).toBe("CONST-SDD-001 v0.1"); expect(t.adr_refs).toEqual(["ADR-001", "ADR-006"]);
    expect(t.criteria.every((c: any) => c.covered)).toBe(true);
    expect(t.decisions[0]).toMatchObject({ gate: 1, verdict: "approve", actor_id: U.stephen, subject_sha256: rev.content_sha256 });
    expect(t.authorization).toBe("active");
    await expect(rpc("trace_revision", [rev.revision_id, U.outsider])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
  it("missing coverage is visible in the trace (not hidden)", async () => {
    const d = await rpc("create_revision", [pkg, rev.revision_id, JSON.stringify({ spec_set: {}, policy_version: "x", criteria: [{ id: "AC-99", text: "no check" }], plan: {}, tasks: [] }), U.demo, randomUUID()]);
    const t = await rpc("trace_revision", [d.revision_id, U.demo]);
    expect(t.criteria).toEqual([{ id: "AC-99", check: null, covered: false }]);
  });
  it("a lesson is recorded as a proposal and changes nothing in the approved revision", async () => {
    const l = await rpc("record_lesson", [project, pkg, rev.revision_id, "Reviews must state what was examined", U.demo, randomUUID()]);
    expect(l.status).toBe("proposed");
    const still = await db.query<{ content_sha256: string }>(`select content_sha256 from package_revisions where id = $1`, [rev.revision_id]);
    expect(still.rows[0].content_sha256).toBe(rev.content_sha256);
  });
});

// REC-AUDIT-004 F-022: AC-29 and plan row 29 trace policy/ADR → criterion → task → check → run → exact delivery. The trace
// used to stop at Gate 1 (deliveries was a hard-coded empty array); migration 0050 follows the delivery records.
describe("AC-29 trace reaches check, run and the exact accepted delivery (audit4-F022)", () => {
  const R = "00000000-0000-4000-8000-000000000005";
  const CHECKS = [{ check: "race test", criterion: "AC-08" }, { check: "denial matrix", criterion: "AC-02" }];
  let accepted: any; let outOfScope: any; let runIn: any; let runOut: any;
  const runFor = async (k: any, output: string, tasks: string[]) => rpc("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration",
    JSON.stringify({ package: rev.content_sha256 }), JSON.stringify({ tasks }), "[]", "{}", "regenerate", "ws-1", "{}", output,
    JSON.stringify({ "app/src/x.ts": "a".repeat(64) }), JSON.stringify(CHECKS.map((c) => ({ ...c, outcome: "pass", evidence: "vitest.json" }))), "[]", "[]", U.stephen, randomUUID()]);
  const submit = (title: string, output: string) => rpc("submit_delivery", [pkg, null, title, rev.revision_id, rev.content_sha256, output, "d".repeat(64), "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
    JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "race ok", check_ref: "race test", object_sha256: PRESENT, performer: "demo", observed_at: "2026-10-12T09:00:00Z" },
                    { criterion_id: "AC-02", result: "pass", summary: "deny ok", check_ref: "denial matrix" }]), null, U.demo, randomUUID()]);

  beforeAll(async () => {
    await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@cyberskill.world', now())`);
    await rpc("add_member", [project, R, U.stephen, randomUUID()]);
    await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
    const k = await rpc("create_generation_contract", [project, rev.revision_id, "trace-slice", "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]", JSON.stringify(CHECKS), U.stephen, randomUUID()]);
    runIn = await runFor(k, "commit X", ["T-GUI01-03", "T-GUI01-04"]);
    runOut = await runFor(k, "commit Y", ["T-ELSEWHERE-01"]);
    accepted = await submit("Bounded delivery", "commit X");
    for (const c of ["AC-08", "AC-02"]) await rpc("record_assessment", [accepted.submission_id, accepted.content_sha256, c, "satisfied", `${c} checked`, R, randomUUID()]);
    await rpc("gate2_accept", [accepted.submission_id, accepted.content_sha256, U.stephen, randomUUID(), null,
      JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await rpc("coverage_inventory_version", [project]) })]);
    outOfScope = await submit("Unbounded delivery", "commit Y");
  });

  it("each delivery lists its exact version, per-criterion task → check → evidence → assessment, the runs that produced it and the Gate 2 decision", async () => {
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    expect(t.deliveries).toHaveLength(2);
    const d = t.deliveries.find((x: any) => x.title === "Bounded delivery");
    expect(d.submissions).toHaveLength(1);
    const s = d.submissions[0];
    expect(s).toMatchObject({ id: accepted.submission_id, version: 1, is_latest: true, output_ref: "commit X", output_sha256: "d".repeat(64),
      content_sha256: accepted.content_sha256, revision_sha256: rev.content_sha256, stale: false, in_scope: true, accepted: true });
    const ac08 = s.criteria.find((c: any) => c.criterion_id === "AC-08");
    expect(ac08.tasks).toEqual(["T-GUI01-03"]);
    expect(ac08.check).toBe("race test");
    expect(ac08.evidence).toEqual([expect.objectContaining({ result: "pass", check_ref: "race test", object_sha256: PRESENT })]);
    expect(ac08.assessment).toMatchObject({ verdict: "satisfied", version: 1, assessor_id: R });
    expect(ac08.run_results).toEqual([expect.objectContaining({ run_manifest_id: runIn.run_manifest_id, check: "race test", outcome: "pass" })]);
    expect(s.runs).toEqual([expect.objectContaining({ id: runIn.run_manifest_id, output_commit: "commit X", all_checks_passed: true, out_of_scope_tasks: [] })]);
    expect(s.decision).toMatchObject({ gate: 2, verdict: "accept", actor_id: U.stephen, subject_sha256: accepted.content_sha256 });
  });

  it("an output produced for tasks outside the revision's bounded tasks is shown as out of scope and not accepted", async () => {
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    const s = t.deliveries.find((x: any) => x.title === "Unbounded delivery").submissions[0];
    expect(s).toMatchObject({ id: outOfScope.submission_id, output_ref: "commit Y", in_scope: false, accepted: false, decision: null });
    expect(s.runs).toEqual([expect.objectContaining({ id: runOut.run_manifest_id, out_of_scope_tasks: ["T-ELSEWHERE-01"] })]);
  });
});
