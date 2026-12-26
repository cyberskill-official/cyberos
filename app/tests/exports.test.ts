// T-GUI03-05 / T-PORT01-01/02/04 deciding evidence: AC-12 (export content and revision IDs match the approved
// package; editing the export cannot change the record), AC-23 (manifest retains IDs, content, decisions, explicit
// missing objects; readable without toolkit/model), AC-29 (trace policy/ADR → criterion → task → check → decision),
// U-04 (archive only by the current approver; membership still required for S).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, withRollback, type Db } from "./db";
import { overrideByAct } from "./god-override-step";
import { placedRun, runName, runPlaces } from "@/ui/outcomes";

let db: Db; let project: string; let pkg: string; let rev: any;
// a run as the blocker texts name it (0224, REQ-UI-05): its place, kind and recorder, never its id
const rn = async (run: string, submission: string) => (await db.query<{ n: string }>(`select run_name($1, $2) as n`, [run, submission])).rows[0].n;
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
  });
  // REC-AUDIT-004 F-029: the second clause was asserted by reading the record back without editing anything. There is still no
  // import path (T-PORT01-03 is outside the first Gate 2, DEC-118), so the test edits an external copy and shows that the edit is
  // detectable by digest, cannot be written into the official record, and does not reach a fresh export.
  it("AC-12 editing the export cannot change the official record: an edited copy fails its digest, cannot be written into the revision, and a fresh export returns the approved content", async () => {
    const e = await rpc("export_task_bundle", [rev.revision_id, null, U.demo, randomUUID()]);
    const original = e.files["records/package_revision.json"];
    const edited = { ...structuredClone(original), plan: { t: "plan edited in the external copy" }, criteria: [] };
    const digest = async (v: unknown) => (await db.query<{ d: string }>(`select canonical_sha256($1::jsonb) as d`, [JSON.stringify(v)])).rows[0].d;
    const recorded = e.manifest.records.find((x: any) => x.type === "package_revision").sha256;
    expect(await digest(original)).toBe(recorded);                                   // the unedited copy proves its bytes
    expect(await digest(edited)).not.toBe(recorded);                                  // the edited copy no longer does
    await expect(db.query(`update package_revisions set content = $1::jsonb, content_sha256 = $2 where id = $3`,
      [JSON.stringify(edited), await digest(edited), rev.revision_id])).rejects.toThrow(/immutable/);
    const still = await db.query<{ content: unknown; content_sha256: string; status: string }>(`select content, content_sha256, status from package_revisions where id = $1`, [rev.revision_id]);
    expect(still.rows[0]).toEqual({ content: original, content_sha256: rev.content_sha256, status: "approved" });
    const fresh = await rpc("export_task_bundle", [rev.revision_id, null, U.demo, randomUUID()]);
    expect(fresh.files["records/package_revision.json"]).toEqual(original);
    expect(fresh.manifest.records.find((x: any) => x.type === "package_revision").sha256).toBe(rev.content_sha256);
  });
  it("only an approved revision is bundled; a non-member cannot export", async () => {
    const d = await rpc("create_revision", [pkg, rev.revision_id, JSON.stringify({ spec_set: {}, policy_version: "x", criteria: [], plan: {}, tasks: [] }), U.demo, randomUUID()]);
    await expect(rpc("export_task_bundle", [d.revision_id, null, U.demo, randomUUID()])).rejects.toThrow(/only an approved revision/);
    await expect(rpc("export_task_bundle", [rev.revision_id, null, U.outsider, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

describe("AC-23 archive and explicit missing objects; U-04 boundaries", () => {
  // REC-AUDIT-005 H10, the task bundle (review of batch B, medium 1): a bundle carries records, the trace and the manifest, never
  // objects/<sha256> bytes, so every attachment the revision lists is marked missing explicitly, held or not (REQ-EXP-02, AC-23).
  it("a task bundle lists every attachment explicitly as not present and reports incompleteness", async () => {
    const e = await rpc("export_task_bundle", [rev.revision_id, null, U.stephen, randomUUID()]);
    // compared as sets: the function aggregates without an order, so the list's order is not part of the contract
    expect(e.manifest.attachments).toHaveLength(2);
    expect(e.manifest.attachments).toEqual(expect.arrayContaining([
      expect.objectContaining({ sha256: PRESENT, present: false, path: `objects/${PRESENT}` }),
      expect.objectContaining({ sha256: MISSING, present: false })]));
    expect(e.manifest.completeness).toMatchObject({ complete: false, externalOnly: [] });
    expect([...e.manifest.completeness.missing].sort()).toEqual([PRESENT, MISSING].sort());
    expect(Object.keys(e.files).some((f) => f.startsWith("objects/"))).toBe(false);   // the bytes really are not in the bundle
  });
  it("complete archive: current approver only (member refused), retains revisions, decisions, reviews and draft versions with hashes, plus history", async () => {
    await expect(rpc("export_project_archive", [project, U.demo, randomUUID()])).rejects.toThrow(/current approver/);
    const e = await rpc("export_project_archive", [project, U.stephen, randomUUID(), JSON.stringify({ source: "none" }), []]);
    const types = e.manifest.records.map((r: any) => r.type);
    expect(types).toEqual(expect.arrayContaining(["package_revision", "decision"]));
    expect(e.manifest.records.find((r: any) => r.type === "decision").version).toBe(rev.content_sha256);
    // the archive has the bytes of each bound file (T-ENT01-07; REQ-EXP-02). The unbound MISSING sha is not a project object. A file that
    // the store does not have any more is named to the export and is missing explicitly
    expect(e.manifest.attachments).toEqual([expect.objectContaining({ sha256: PRESENT, present: true })]);
    expect(e.manifest.completeness).toMatchObject({ complete: true, missing: [] });
    const gone = await rpc("export_project_archive", [project, U.stephen, randomUUID(), null, [PRESENT]]);
    expect(gone.manifest.attachments).toEqual([expect.objectContaining({ sha256: PRESENT, present: false })]);
    expect(gone.manifest.completeness).toMatchObject({ complete: false, missing: [PRESENT] });
    expect(e.history.some((h: any) => h.operation === "gate1_approve")).toBe(true);
    expect(e.manifest.schemaVersion).toBe("1.1.0");
  });
  // REC-AUDIT-004 F-029. The archive states that imported assertions remain claims (REQ-EXP-04), and a forged archive whose hashes
  // verify gives its claimed approver nothing. The one function that takes an archive in is the trusted recovery import
  // (T-PORT01-03, migration 0093), which stores claims only; its forged-authority test is tests/recovery_import.test.ts.
  it("AC-23 forged authority: a forged archive with valid hashes grants its claimed approver nothing; only the trusted recovery import takes an archive in", async () => {
    const e = await rpc("export_project_archive", [project, U.stephen, randomUUID()]);
    expect(e.manifest.note).toMatch(/Imported assertions remain claims and grant no permissions \(REQ-EXP-04\)/);
    const forgedDecision = { id: randomUUID(), project_id: project, revision_id: rev.revision_id, gate: 1, verdict: "approve", actor_id: U.demo, subject_sha256: rev.content_sha256 };
    const forgedSha = (await db.query<{ d: string }>(`select canonical_sha256($1::jsonb) as d`, [JSON.stringify(forgedDecision)])).rows[0].d;
    const forged = structuredClone(e.manifest);
    forged.records.push({ type: "decision", id: forgedDecision.id, version: rev.content_sha256, path: `records/decisions/${forgedDecision.id}.json`, sha256: forgedSha });
    forged.extensions = { approver: U.demo };                                         // the forger claims the approver role too
    // nothing else in the database accepts an archive, a manifest or a recovery
    const importers = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname ~* '(import|restore|recover)'`);
    // (the owner recovery of migration 0111 moves the owner role at a verified sign-in and takes no archive, manifest or record)
    // (0149's record_god_restore appends a restore entry, no role's, citing a backup's manifest digest; it takes no archive, manifest
    // or record: T-GOD02-06; the restore entries are read from the record in application code, v0.26.4)
    // (0177's end_maintenance_for_owner_recovery ends an open maintenance window for the installer's recovery command; it takes no
    // archive, manifest or record: T-GOD03-02)
    // (0178's installation_settings_recovery_fixed is a trigger that refuses a GOD change of the pending recovery's columns; it takes
    // no archive, manifest or record: T-GOD03-03)
    // (0202's handover_keeps_owner_recovery tells move_org_admin if a handover keeps the pending recovery; it takes no archive,
    // manifest or record: T-GOD03-02, revision v0.30, R18)
    expect(importers.rows.map((r) => r.proname).sort()).toEqual(["cancel_owner_recovery", "end_maintenance_for_owner_recovery", "handover_keeps_owner_recovery",
      "import_project_archive", "installation_settings_recovery_fixed", "owner_recovery_pending", "owner_recovery_status",
      "owner_recovery_view", "record_god_restore", "recover_owner", "recovery_imports_view", "start_owner_recovery"]);
    // the claimed authority did not arrive: no such decision, Demo is not the approver and is still refused the archive
    expect((await db.query<{ n: number }>(`select count(*)::int n from decisions where id = $1`, [forgedDecision.id])).rows[0].n).toBe(0);
    expect(await rpc("is_current_approver", [project, U.demo])).toBe(false);
    await expect(rpc("export_project_archive", [project, U.demo, randomUUID()])).rejects.toThrow(/current approver/);
  });
  it("S who is not a member of a project cannot archive it even as approver elsewhere", async () => {
    const other = (await rpc("create_project", ["Demo only", U.demo, U.stephen, randomUUID()])).project_id;
    await expect(rpc("export_project_archive", [other, U.stephen, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);   // a non-member, as for a missing project (DEC-160, migration 0087)
  });
});

describe("AC-29 trace and lessons as proposals", () => {
  it("trace runs policy/ADR → criteria (coverage) → tasks → decision; approval visible with actor and subject", async () => {
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    expect(t.policy_version).toBe("CONST-SDD-001 v0.1"); expect(t.adr_refs).toEqual(["ADR-001", "ADR-006"]);
    expect(t.criteria.every((c: any) => c.covered)).toBe(true);
    expect(t.decisions[0]).toMatchObject({ gate: 1, verdict: "approve", actor_id: U.stephen, subject_sha256: rev.content_sha256 });
    expect(t.authorization).toBe("active");
    await expect(rpc("trace_revision", [rev.revision_id, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
    // team01-wording-lows: the names of the trace's labels are refused to a non-member too, as the trace is
    expect(await rpc("trace_label_names", [rev.revision_id, U.demo])).toEqual(expect.any(Object));
    await expect(rpc("trace_label_names", [rev.revision_id, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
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
  const W = "00000000-0000-4000-8000-000000000007";   // a member who submits for someone else (DEC-134, DEC-135, 0081)
  const CHECKS = [{ check: "race test", criterion: "AC-08" }, { check: "denial matrix", criterion: "AC-02" }];
  let accepted: any; let outOfScope: any; let runIn: any; let runOut: any; let contract: any;
  const runFor = async (k: any, output: string, tasks: string[], by = U.stephen) => rpc("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration",
    JSON.stringify({ package: rev.content_sha256 }), JSON.stringify({ tasks }), "[]", "{}", "regenerate", "ws-1", "{}", output,
    JSON.stringify({ "app/src/x.ts": "a".repeat(64) }), JSON.stringify(CHECKS.map((c) => ({ ...c, outcome: "pass", evidence: "vitest.json" }))), "[]", "[]", by, randomUUID()]);
  const submit = (title: string, output: string, runs?: string[]) => rpc("submit_delivery", [pkg, null, title, rev.revision_id, rev.content_sha256, output, "d".repeat(64), "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]),
    JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "race ok", check_ref: "race test", object_sha256: PRESENT, performer: "demo", observed_at: "2026-10-12T09:00:00Z" },
                    { criterion_id: "AC-02", result: "pass", summary: "deny ok", check_ref: "denial matrix" }]), null, U.demo, randomUUID(), ...(runs ? [JSON.stringify(runs)] : [])]);

  beforeAll(async () => {
    await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
    await rpc("add_member", [project, R, U.stephen, randomUUID()]);
    await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
    await db.exec(`insert into users (id, email, admitted_at) values ('${W}', 'submitter@example.test', now())`);
    await rpc("add_member", [project, W, U.stephen, randomUUID()]);
    const k = contract = await rpc("create_generation_contract", [project, rev.revision_id, "trace-slice", "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]", JSON.stringify(CHECKS), U.stephen, randomUUID()]);
    runIn = await runFor(k, "commit X", ["T-GUI01-03", "T-GUI01-04"]);
    runOut = await runFor(k, "commit Y", ["T-ELSEWHERE-01"], U.demo);   // recorded by the delivery's declared contributor (0077)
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

  it("out-of-scope work cannot satisfy acceptance: with every criterion satisfied, Gate 2 still refuses it (AC-29, 0075)", async () => {
    for (const c of ["AC-08", "AC-02"]) await rpc("record_assessment", [outOfScope.submission_id, outOfScope.content_sha256, c, "satisfied", `${c} checked`, R, randomUUID()]);
    const blockers = (await db.query<{ b: string[] }>(`select acceptance_blockers($1) as b`, [outOfScope.submission_id])).rows[0].b;
    // the name is the run's place on the delivery page, its kind and its recorder (placedRun), with no record id (0224)
    expect(await rn(runOut.run_manifest_id, outOfScope.submission_id)).toMatch(/^1\. [a-z-]+ run recorded by \S+@\S+$/);
    expect(blockers.join(" ")).not.toContain(runOut.run_manifest_id);
    expect(blockers).toEqual([`[sdd:run_outside_revision] ${await rn(runOut.run_manifest_id, outOfScope.submission_id)} worked on task T-ELSEWHERE-01, outside the approved revision's tasks: out-of-scope work cannot satisfy acceptance (AC-29)`]);
    await expect(rpc("gate2_accept", [outOfScope.submission_id, outOfScope.content_sha256, U.stephen, randomUUID(), null,
      JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await rpc("coverage_inventory_version", [project]) })]))
      .rejects.toThrow(/not acceptable: .*outside the approved revision's tasks/);
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    const s = t.deliveries.find((x: any) => x.title === "Unbounded delivery").submissions[0];
    expect(s.acceptance_blockers).toEqual(blockers);
  });

  it("a GOD override of C-12 does not stand in for scope: C-32 lets overrides bypass process rules only (0076)", async () => {
    await rpc("grant_god", [U.stephen, U.stephen, randomUUID()]);
    const o = await overrideByAct(rpc, [project, "C-12", "delivery", outOfScope.submission_id, outOfScope.content_sha256, "test: C-12 on an out-of-scope delivery", U.stephen, randomUUID()]);
    await expect(rpc("gate2_accept", [outOfScope.submission_id, outOfScope.content_sha256, U.stephen, randomUUID(), o.override_id,
      JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"], coverage_version: await rpc("coverage_inventory_version", [project]) })]))
      .rejects.toThrow(/outside the approved revision's tasks.*the override control does not set scope aside/);
    const d = await db.query(`select 1 from decisions where submission_id = $1`, [outOfScope.submission_id]);
    expect(d.rows).toEqual([]);
  });

  const notApplicable = async (run?: string) => JSON.stringify({ applies: false, changed_units: ["app/src/x.ts"],
    coverage_version: await rpc("coverage_inventory_version", [project]), ...(run ? { run_manifest_id: run } : {}) });
  const assessed = async (title: string, output: string, runs?: string[]) => {
    const s = await submit(title, output, runs);
    for (const c of ["AC-08", "AC-02"]) await rpc("record_assessment", [s.submission_id, s.content_sha256, c, "satisfied", `${c} checked`, R, randomUUID()]);
    return s;
  };

  // placedRun (batch N2) and run_name (0224, batch D2) give one name to a run: the screen's and the database's words agree
  it("the delivery page's name of each run is the name that run_name gives (one rule for the screen and the database)", async () => {
    const q1 = await runFor(contract, "commit Q", ["T-GUI01-03"]);
    const q2 = await runFor(contract, "commit Q", ["T-GUI01-04"], R);
    const q3 = await runFor(contract, "commit Q", ["T-GUI01-03"], U.demo);
    const s = await submit("Runs named as the database names them", "commit Q", [q3.run_manifest_id, q1.run_manifest_id]);
    const v = (await rpc("delivery_view", [s.delivery_id, U.demo])).submissions[0];
    const runs = v.generated_scope.runs as Array<{ id: string; kind: string; recorded_by: string | null }>;
    expect(runs.map((r) => r.id)).toEqual([q1, q2, q3].map((x) => x.run_manifest_id));
    const place = runPlaces(runs);   // the numbers of the delivery page
    for (const r of [...runs, ...v.named_runs]) expect(placedRun(r, place(r.id))).toBe(await rn(r.id, s.submission_id));
    // a named run of another output (only through an act that sets aside sdd:run_output_mismatch; here a row written by the test,
    // in a transaction that is rolled back): no number on the screen and none in run_name (review L-1 of fb9de509f)
    const other = await runFor(contract, "commit Q-other", ["T-GUI01-03"]);
    await withRollback(db, async () => {
      await db.query(`insert into submission_runs (submission_id, project_id, run_manifest_id) values ($1, $2, $3)`, [s.submission_id, project, other.run_manifest_id]);
      const w = (await rpc("delivery_view", [s.delivery_id, U.demo])).submissions[0];
      const o = w.named_runs.find((x: { id: string }) => x.id === other.run_manifest_id);
      expect(runPlaces(w.generated_scope.runs)(o.id)).toBeNull();
      expect(placedRun(o, runPlaces(w.generated_scope.runs)(o.id))).toBe(await rn(o.id, s.submission_id));
      expect(await rn(o.id, s.submission_id)).toMatch(/^clean-regeneration run recorded by /);
    });
    // a removed account: the view gives null, the screen and run_name give the same words
    expect(runName({ kind: "clean-regeneration", recorded_by: null })).toBe("clean-regeneration run recorded by a removed account");
    expect((await db.query<{ d: string }>(`select pg_get_functiondef('run_name(uuid, uuid)'::regprocedure) d`)).rows[0].d)
      .toContain("' run recorded by ' || coalesce((select email from users where id = rm.created_by), 'a removed account')");
  });
  it("a run recorded by a member the delivery does not declare cannot block it (0077), but the approver acknowledges it to accept (DEC-136)", async () => {
    const poison = await runFor(contract, "commit P", ["T-ELSEWHERE-02"], R);   // R is a member, but neither contributor nor operator of the delivery
    const s = await assessed("Delivery another member raced", "commit P");
    expect((await db.query<{ b: string[] }>(`select acceptance_blockers($1) as b`, [s.submission_id])).rows[0].b).toEqual([]);
    const ack = async (runs?: string[]) => JSON.stringify({ ...JSON.parse(await notApplicable()), ...(runs ? { acknowledged_runs: runs } : {}) });
    // review 1b L-6 of batch D2 (0228): each refusal names the run as the screens do (run_name), never by its id
    const nameOf = async (run: string) => (await db.query<{ n: string }>(`select run_name($1, $2) as n`, [run, s.submission_id])).rows[0].n;
    const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const poisonName = await nameOf(poison.run_manifest_id);
    expect(poisonName).toMatch(/^\d+\. \S+ run recorded by \S+@\S+$/);
    const outOfScope = rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await ack()]);
    await expect(outOfScope).rejects.toThrow(new RegExp(`these runs of the delivered output .* the approver acknowledges each to accept \\(DEC-136\\): ${esc(poisonName)}`));
    await expect(outOfScope).rejects.not.toThrow(poison.run_manifest_id);
    const notNeeded = rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await ack([poison.run_manifest_id, runIn.run_manifest_id])]);
    await expect(notNeeded).rejects.toThrow(/need no acknowledgement/);
    await expect(notNeeded).rejects.not.toThrow(runIn.run_manifest_id);
    await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, JSON.stringify({ ...JSON.parse(await ack()), acknowledged_runs: "all" })]))
      .rejects.toThrow(/acknowledged_runs is a list of run manifest ids/);
    const v0 = (await rpc("delivery_view", [s.delivery_id, U.demo])).submissions[0];
    expect(v0.generated_scope.runs).toEqual([expect.objectContaining({ id: poison.run_manifest_id, named: false, to_acknowledge: true })]);
    const a = await rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await ack([poison.run_manifest_id])]);
    expect(a.status).toBe("accepted");
    expect(a.generated_scope.acknowledged_runs).toEqual([poison.run_manifest_id]);   // recorded on the decision; still not counted
    // the trace counts the runs the gate counts (0078): accepted and in scope, the other member's run shown as not counted
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    const v = t.deliveries.find((x: any) => x.title === "Delivery another member raced").submissions[0];
    expect(v).toMatchObject({ accepted: true, in_scope: true });
    expect(v.runs).toEqual([expect.objectContaining({ id: poison.run_manifest_id, counted: false, recorded_by: R, out_of_scope_tasks: ["T-ELSEWHERE-02"] })]);
  });

  // a real run of another project (scope-review-lows: the test used a random id, which proves only that an unknown id is refused)
  const foreignRun = async () => {
    const p2 = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Other project', $1) returning id`, [U.stephen])).rows[0].id;
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [p2, U.stephen]);
    const k = (await db.query<{ id: string; contract_sha256: string }>(`insert into generation_contracts (project_id, name, version, recipe_sha256, allowed_inputs, dependency_pins,
      profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_by) values ($1, 'other', 1, $2, '[]', '{}', '{}', '[]', $3, $4, now(), $5)
      returning id, contract_sha256`, [p2, "e".repeat(64), JSON.stringify(CHECKS), "f".repeat(64), U.stephen])).rows[0];
    return runFor({ contract_id: k.id, contract_sha256: k.contract_sha256 }, "commit S", ["T-GUI01-03"]);
  };

  it("a cited run that is not a run manifest of the project is refused whatever is cited (0078)", async () => {
    const other = await foreignRun();
    const s = await assessed("Delivery citing a stranger run", "commit S");
    await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await notApplicable(other.run_manifest_id)]))
      .rejects.toThrow(/the cited run is not a run manifest of this project/);
    // nor can the submission name it (DEC-133)
    await expect(submit("Delivery naming a stranger run", "commit S", [other.run_manifest_id])).rejects.toThrow(/is not a run manifest of this project/);
  });

  // review 2 H-1 of batch D2: acknowledged_runs comes from the caller, so run_name names only a run of the submission's project
  it("an acknowledged run of another project and an unknown id get the same answer: the id sent, never a kind or an address", async () => {
    const other = await foreignRun(); const unknown = randomUUID();
    const s = await assessed("Delivery acknowledging a stranger run", "commit S2");
    const nameOf = async (run: string) => (await db.query<{ n: string | null }>(`select run_name($1, $2) as n`, [run, s.submission_id])).rows[0].n;
    expect(await nameOf(other.run_manifest_id)).toBeNull();
    expect(await nameOf(unknown)).toBeNull();
    const refusal = async (run: string) => {
      const scope = JSON.stringify({ ...JSON.parse(await notApplicable()), acknowledged_runs: [run] });
      return rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, scope]).then(() => "accepted", (e: Error) => e.message);
    };
    const [a, b] = [await refusal(other.run_manifest_id), await refusal(unknown)];
    expect(a).toMatch(/need no acknowledgement/);
    expect(a).toContain(other.run_manifest_id);
    expect(a).not.toMatch(/recorded by|@/);
    expect(a.replace(other.run_manifest_id, "<id>")).toBe(b.replace(unknown, "<id>"));
  });

  it("the run an acceptance cites must be one the version names; an unnamed run is refused before anything is decided (DEC-133)", async () => {
    const s = await assessed("Delivery citing another run", "commit Q");
    await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await notApplicable(runOut.run_manifest_id)]))
      .rejects.toThrow(/the cited run is not one this version names/);
    expect((await db.query(`select 1 from decisions where submission_id = $1`, [s.submission_id])).rows).toEqual([]);
  });

  it("a run the version names counts whoever recorded it: out-of-scope work recorded by an undeclared member is refused (DEC-133)", async () => {
    const hidden = await runFor(contract, "commit H", ["T-ELSEWHERE-03"], R);   // R is neither contributor nor operator
    const s = await assessed("Delivery naming an undeclared member's run", "commit H", [hidden.run_manifest_id]);
    expect((await db.query<{ b: string[] }>(`select acceptance_blockers($1) as b`, [s.submission_id])).rows[0].b)
      .toEqual([`[sdd:run_outside_revision] ${await rn(hidden.run_manifest_id, s.submission_id)} worked on task T-ELSEWHERE-03, outside the approved revision's tasks: out-of-scope work cannot satisfy acceptance (AC-29)`]);
    await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await notApplicable(hidden.run_manifest_id)]))
      .rejects.toThrow(/T-ELSEWHERE-03, outside the approved revision's tasks.*the override control does not set scope aside/);
    const v = (await rpc("delivery_view", [s.delivery_id, U.demo])).submissions[0];
    expect(v.runs).toEqual([hidden.run_manifest_id]);
    expect(v.scope_blockers).toEqual(v.acceptance_blockers);
    expect(v.generated_scope.runs).toEqual([expect.objectContaining({ id: hidden.run_manifest_id, named: true, recorded_by: "reviewer@example.test",
      out_of_scope_tasks: ["T-ELSEWHERE-03"], source_matches: true })]);
  });

  it("a named run is a run of the project with the delivered output commit, named once; the names are part of the immutable version (DEC-133)", async () => {
    const at = await runFor(contract, "commit N", ["T-GUI01-03"], R);
    await expect(submit("Wrong output", "commit M", [at.run_manifest_id])).rejects.toThrow(/produced output commit N, not the delivered version commit M/);
    await expect(submit("Twice", "commit N", [at.run_manifest_id, at.run_manifest_id])).rejects.toThrow(/is named twice/);
    await expect(submit("Not an id", "commit N", ["run-1"])).rejects.toThrow(/every named run is a run manifest id/);
    await expect(submit("Unknown", "commit N", [randomUUID()])).rejects.toThrow(/is not a run manifest of this project/);
    const at2 = await runFor(contract, "commit N", ["T-GUI01-04"], R);
    const ids = [at.run_manifest_id, at2.run_manifest_id];
    const s = await submit("Named once", "commit N", [...ids].sort().reverse());   // given out of order on purpose
    // the digest covers the named runs, sorted, so the order they are given in does not matter and a different list differs
    const row = (await db.query<any>(`select s.*, (select jsonb_agg(jsonb_build_object('human_id', d.human_id, 'role', d.role)) from submission_declarations d where d.submission_id = s.id) decl
      from submissions s where id = $1`, [s.submission_id])).rows[0];
    const doc = (runs: string[]) => ({ delivery_id: row.delivery_id, version: row.version, package_id: row.package_id, revision_id: row.revision_id, revision_sha256: row.revision_sha256,
      output_ref: row.output_ref, output_sha256: row.output_sha256, tool_label: row.tool_label, note: row.note, submitter_id: row.submitter_id, declarations: row.decl,
      evidence: [{ criterion_id: "AC-08", result: "pass", summary: "race ok", check_ref: "race test", object_sha256: PRESENT, performer: "demo", observed_at: "2026-10-12T09:00:00Z" },
                 { criterion_id: "AC-02", result: "pass", summary: "deny ok", check_ref: "denial matrix" }], runs });
    const digest = async (v: unknown) => (await db.query<{ d: string }>(`select canonical_sha256($1::jsonb) as d`, [JSON.stringify(v)])).rows[0].d;
    expect(await digest(doc([...ids].sort()))).toBe(s.content_sha256);
    expect(await digest(doc([ids[0]]))).not.toBe(s.content_sha256);
    expect(await digest(doc([]))).not.toBe(s.content_sha256);
    for (const sql of [`update submission_runs set run_manifest_id = '${runIn.run_manifest_id}' where submission_id = '${s.submission_id}'`,
                       `delete from submission_runs where submission_id = '${s.submission_id}'`])
      await expect(db.exec(sql)).rejects.toThrow();
    expect((await db.query<{ run_manifest_id: string }>(`select run_manifest_id from submission_runs where submission_id = $1 order by run_manifest_id::text`, [s.submission_id])).rows
      .map((r) => r.run_manifest_id)).toEqual([...ids].sort());
  });

  it("the submitter's own run counts though the submitter declares someone else; a declared human's later run does not change a submitted version (DEC-134)", async () => {
    const own = await runFor(contract, "commit W", ["T-ELSEWHERE-04"], W);   // recorded by the submitter, named by nobody
    const s = await rpc("submit_delivery", [pkg, null, "Submitted for someone else", rev.revision_id, rev.content_sha256, "commit W", null, null,
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, W, randomUUID()]);
    expect((await db.query<{ b: string[] }>(`select scope_blockers($1) as b`, [s.submission_id])).rows[0].b)
      .toEqual([`[sdd:run_outside_revision] ${await rn(own.run_manifest_id, s.submission_id)} worked on task T-ELSEWHERE-04, outside the approved revision's tasks: out-of-scope work cannot satisfy acceptance (AC-29)`]);
    const later = await assessed("Delivery a contributor ran again later", "commit L");
    await runFor(contract, "commit L", ["T-ELSEWHERE-05"], U.demo);          // the declared contributor, after the submission
    expect((await db.query<{ b: string[] }>(`select scope_blockers($1) as b`, [later.submission_id])).rows[0].b).toEqual([]);
    expect((await rpc("gate2_accept", [later.submission_id, later.content_sha256, U.stephen, randomUUID(), null, await notApplicable()])).status).toBe("accepted");
  });

  it("a commit spelled another way (spaces, case, a short or full hex id) does not hide the submitter's run; a non-hex reference must match after trimming and case (DEC-135)", async () => {
    const sub = (title: string, output: string, runs: string[] = []) => rpc("submit_delivery", [pkg, null, title, rev.revision_id, rev.content_sha256, output, null, null,
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, W, randomUUID(), JSON.stringify(runs)]);
    const blockers = async (s: any) => (await db.query<{ b: string[] }>(`select scope_blockers($1) as b`, [s.submission_id])).rows[0].b;
    const spaced = await runFor(contract, "Commit V ", ["T-ELSEWHERE-06"], W);
    expect(await blockers(await sub("Spelled with a space", "commit v"))).toEqual([expect.stringMatching(/run recorded by \S+ worked on task T-ELSEWHERE-06\b/)]);
    const full = await runFor(contract, "ABCDEF0123456789abcdef0123456789abcdef01", ["T-ELSEWHERE-07"], W);
    const short = await sub("Short sha", "abcdef0");
    expect(await blockers(short)).toEqual([expect.stringMatching(/run recorded by \S+ worked on task T-ELSEWHERE-07\b/)]);
    // the trace and the run list show it too, not only the gate
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    expect(t.deliveries.find((x: any) => x.title === "Short sha").submissions[0].runs).toEqual([expect.objectContaining({ id: full.run_manifest_id, counted: true })]);
    expect((await rpc("delivery_view", [short.delivery_id, U.demo])).submissions[0].generated_scope.runs.map((r: any) => r.id)).toEqual([full.run_manifest_id]);
    // a named run must equal the version's commit after trimming and lower-casing, a prefix is not enough to name it
    await expect(sub("Named by prefix", "abcdef0", [full.run_manifest_id])).rejects.toThrow(/not the delivered version abcdef0/);
    expect((await sub("Named in another case", "commit v", [spaced.run_manifest_id])).status).toBe("submitted");
    // residual (scope-unnamed-runs): a non-hex reference spelled two ways does not match
    await runFor(contract, "release-1", ["T-ELSEWHERE-08"], W);
    expect(await blockers(await sub("Tag spelled otherwise", "release 1"))).toEqual([]);
  });

  it("same_commit: a prefix matches only when both are hexadecimal of 7 to 64 characters (DEC-135's hex guard and minimum, scope-binding-lows)", async () => {
    const same = async (a: string | null, b: string | null) => (await db.query<{ m: boolean }>(`select same_commit($1, $2) as m`, [a, b])).rows[0].m;
    const full = "abcdef0123456789abcdef0123456789abcdef01";
    expect(await same(full, "abcdef0")).toBe(true);                 // 7 characters: the minimum
    expect(await same(full, "abcdef")).toBe(false);                 // 6 characters: too short to be a prefix
    expect(await same("abcdef0123", "ABCDEF0")).toBe(true);         // case does not matter
    expect(await same("abcdefg123", "abcdefg")).toBe(false);        // not hexadecimal: no prefix rule
    expect(await same("abcdef0-x", "abcdef0")).toBe(false);         // one side not hexadecimal
    expect(await same("a".repeat(65), "a".repeat(7))).toBe(false);  // longer than 64: not a commit id
    expect(await same("release 1", "release 1")).toBe(true);        // equal after trimming and lower-casing, hex or not
    expect(await same(null, "abcdef0")).toBe(false);
  });

  it("whitespace of any kind around a commit hides no run: tabs, line breaks, no-break and zero-width spaces are trimmed; inside, only printable ASCII is accepted (0081, DEC-139)", async () => {
    const sub = (title: string, output: string, runs: string[] = []) => rpc("submit_delivery", [pkg, null, title, rev.revision_id, rev.content_sha256, output, null, null,
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, W, randomUUID(), JSON.stringify(runs)]);
    expect((await db.query<{ m: boolean }>(`select same_commit(E'\\tcommit q\\n', 'Commit Q') and same_commit('commit q' || chr(160), chr(8203) || 'COMMIT Q') as m`)).rows[0].m).toBe(true);
    const run = await runFor(contract, "\tCommit Q\u00a0\n", ["T-ELSEWHERE-09"], W);
    expect((await db.query<{ o: string }>(`select output_commit as o from run_manifests where id = $1`, [run.run_manifest_id])).rows[0].o).toBe("Commit Q");
    const s = await sub("Pasted with a line break", "commit q\r\n");
    expect((await db.query<{ b: string[] }>(`select scope_blockers($1) as b`, [s.submission_id])).rows[0].b)
      .toEqual([expect.stringMatching(/run recorded by \S+ worked on task T-ELSEWHERE-09\b/)]);
    expect((await sub("Named across whitespace", "\u200bcommit q\t", [run.run_manifest_id])).status).toBe("submitted");
    await expect(runFor(contract, "commit\u0007q", ["T-GUI01-03"], W)).rejects.toThrow(/other than printable ASCII/);
    await expect(runFor(contract, " \t ", ["T-GUI01-03"], W)).rejects.toThrow(/empty/);
    // inside the commit too (DEC-139; C-37 reviews of 7b6ecd62 and 8f82decb, low 1): only printable ASCII and plain spaces, so no
    // invisible, format or no-break character can hide the run, including those a list of forbidden characters missed
    const inside = [0x09, 0x7f, 0x85, 0xa0, 0xad, 0x34f, 0x115f, 0x180e, 0x200b, 0x200e, 0x200f, 0x202a, 0x202e, 0x2060, 0x2061, 0x2066, 0x3164, 0xfeff, 0xffa0];
    for (const c of inside)
      await expect(runFor(contract, `abc1234${String.fromCodePoint(c)}def5678`, ["T-GUI01-03"], W)).rejects.toThrow(/other than printable ASCII and plain spaces \(DEC-139\)/);
    await expect(runFor(contract, "bản-phát-hành-1", ["T-GUI01-03"], W)).rejects.toThrow(/DEC-139/);   // non-ASCII letters too (the cost DEC-139 accepts)
    expect((await runFor(contract, "release 2", ["T-GUI01-03"], W)).status).toBe("recorded");             // a plain space stays allowed
    expect((await runFor(contract, "v1.2.3-rc_1+build~2", ["T-GUI01-03"], W)).status).toBe("recorded");   // printable ASCII punctuation
  });

  it("a delivered output reference holds only printable ASCII and plain spaces, so no character hides a run from the delivery's side (DEC-140)", async () => {
    const sub = (output: string) => rpc("submit_delivery", [pkg, null, "Delivered with a hidden character", rev.revision_id, rev.content_sha256, output, null, null,
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, W, randomUUID(), "[]"]);
    for (const c of [0x09, 0x7f, 0xa0, 0xad, 0x200b, 0x200e, 0x202e, 0x2066, 0x3164, 0xfeff])
      await expect(sub(`abc1234${String.fromCodePoint(c)}def5678`)).rejects.toThrow(/outputRef .* other than printable ASCII and plain spaces \(DEC-140\)/);
    const edged = await sub("\u00a0abc1234def5678\r\n");                          // whitespace around is trimmed first (0081), then checked
    expect((await db.query<{ o: string }>(`select output_ref as o from submissions where id = $1`, [edged.submission_id])).rows[0].o).toBe("abc1234def5678");
    await expect(sub("bản-phát-hành-1")).rejects.toThrow(/DEC-140/);
    expect((await sub("  release 3  ")).status).toBe("submitted");                  // plain spaces, trimmed around
  });

  it("a task scope that is not an object with a list of task ids is refused when written, and a stored one is out of scope, never in scope (0081)", async () => {
    const runWith = (scope: unknown) => rpc("record_run_manifest", [contract.contract_id, contract.contract_sha256, "clean-regeneration",
      JSON.stringify({ package: rev.content_sha256 }), JSON.stringify(scope), "[]", "{}", "regenerate", "ws-1", "{}", "commit S",
      JSON.stringify({ "app/src/x.ts": "a".repeat(64) }), JSON.stringify(CHECKS.map((c) => ({ ...c, outcome: "pass", evidence: "vitest.json" }))), "[]", "[]", W, randomUUID()]);
    for (const bad of [["T-ELSEWHERE-10"], { tasks: "T-ELSEWHERE-10" }, { tasks: [1] }, { tasks: [{ id: "T-ELSEWHERE-10" }] }, { tasks: null }, "T-ELSEWHERE-10"])
      await expect(runWith(bad)).rejects.toThrow(/task_scope must be an object/);
    expect((await runWith({ tasks: [] })).status).toBe("recorded");
    // a run stored before the check (written here past the trigger, as a row from before 0081 would be). The trigger is disabled
    // inside one rolled-back transaction on one connection, so no other test, in PGlite or on staging, writes past it (review 5528261229)
    const id = randomUUID();
    await withRollback(db, async () => {
      await db.exec("alter table run_manifests disable trigger run_manifests_shape");
      await db.query(`insert into run_manifests (id, project_id, contract_id, contract_sha256, source_hashes, task_scope, actual_inputs, toolchain, recipe_command,
          environment_ref, output_commit, output_hashes, results, kind, request_id, created_by, created_at)
        values ($1, $2, $3, $4, $5, '{"tasks": "T-ELSEWHERE-10"}', '[]', '{}', 'regenerate', 'ws-1', 'commit S', $6, '[]', 'clean-regeneration', $7, $8, now() - interval '1 minute')`,
        [id, project, contract.contract_id, contract.contract_sha256, JSON.stringify({ package: rev.content_sha256 }), JSON.stringify({ "app/src/x.ts": "a".repeat(64) }), randomUUID(), W]);
      await db.exec("alter table run_manifests enable trigger run_manifests_shape");
      const s = await rpc("submit_delivery", [pkg, null, "Run with an unreadable scope", rev.revision_id, rev.content_sha256, "commit S", null, null,
        JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, W, randomUUID()]);
      expect((await db.query<{ b: string[] }>(`select scope_blockers($1) as b`, [s.submission_id])).rows[0].b)
        .toEqual([`[sdd:run_scope_unreadable] ${await rn(id, s.submission_id)} records a task scope that is not a list of task ids, so its scope cannot be checked: unreadable scope cannot satisfy acceptance (AC-29)`]);
      const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
      const sub0 = t.deliveries.find((x: any) => x.title === "Run with an unreadable scope").submissions[0];
      expect(sub0.in_scope).toBe(false);
      expect(sub0.runs.find((r: any) => r.id === id)).toMatchObject({ counted: true, out_of_scope_tasks: ["unreadable task scope"] });
    });
  });

  it("the runs DEC-134 counts are fixed at submission: a run committed after it does not count, whatever its transaction's start time (0081)", async () => {
    const s = await rpc("submit_delivery", [pkg, null, "Fixed at submission", rev.revision_id, rev.content_sha256, "commit F", null, null,
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, W, randomUUID()]);
    // a run of the submitter for the delivered commit, committed after the submission with an earlier transaction start
    await db.query(`insert into run_manifests (project_id, contract_id, contract_sha256, source_hashes, task_scope, actual_inputs, toolchain, recipe_command,
        environment_ref, output_commit, output_hashes, results, kind, request_id, created_by, created_at)
      values ($1, $2, $3, '{}', '{"tasks": ["T-ELSEWHERE-11"]}', '[]', '{}', 'regenerate', 'ws-1', 'commit F', '{"x": "y"}', '[]', 'clean-regeneration', $4, $5,
              (select created_at - interval '1 millisecond' from submissions where id = $6))`,
      [project, contract.contract_id, contract.contract_sha256, randomUUID(), W, s.submission_id]);
    expect((await db.query<{ b: string[] }>(`select scope_blockers($1) as b`, [s.submission_id])).rows[0].b).toEqual([]);
    expect((await db.query<{ r: string[] }>(`select scope_runs as r from submissions where id = $1`, [s.submission_id])).rows[0].r).toEqual([]);
    // the view gives the same blockers as acceptance_blockers, with scope_blockers computed once
    const v = (await rpc("delivery_view", [s.delivery_id, U.demo])).submissions[0];
    expect(v.acceptance_blockers).toEqual((await db.query<{ b: string[] }>(`select acceptance_blockers($1) as b`, [s.submission_id])).rows[0].b);
  });

  it("only uncounted out-of-scope runs recorded by the submission need acknowledging: a later run or an in-scope one does not (DEC-136)", async () => {
    await runFor(contract, "commit K", ["T-GUI01-03"], R);                 // an undeclared member's run, within the revision's tasks
    const s = await assessed("Delivery with in-scope and later runs", "commit K");
    await runFor(contract, "commit K", ["T-ELSEWHERE-12"], R);             // out of scope, but recorded after the submission
    expect((await db.query<{ r: string[] }>(`select runs_to_acknowledge($1) as r`, [s.submission_id])).rows[0].r).toEqual([]);
    const a = await rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await notApplicable()]);
    expect(a.generated_scope.acknowledged_runs).toEqual([]);
  });

  it("only a delivery's owners add a version: its creator, a version's submitter and a declared human; the approver and other members start a new delivery (DEC-137)", async () => {
    const again = (delivery: string, actor: string, decl = U.demo) => rpc("submit_delivery", [pkg, delivery, null, rev.revision_id, rev.content_sha256, "commit O", null, null,
      JSON.stringify([{ human_id: decl, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, actor, randomUUID(), "[]"]);
    const first = await rpc("submit_delivery", [pkg, null, "Owned delivery", rev.revision_id, rev.content_sha256, "commit O", null, null,
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, W, randomUUID(), "[]"]);
    for (const outsider of [R, U.stephen])   // a member, and the approver, neither creator, submitter nor declared
      await expect(again(first.delivery_id, outsider)).rejects.toThrow(/only the delivery's owners .* start a new delivery \(DEC-137\)/);
    expect((await rpc("delivery_view", [first.delivery_id, R])).can_add_version).toBe(false);
    expect((await rpc("delivery_view", [first.delivery_id, U.demo])).can_add_version).toBe(true);
    expect((await again(first.delivery_id, U.demo)).version).toBe(2);               // the declared human
    expect((await again(first.delivery_id, W, R)).version).toBe(3);                 // the creator, declaring R this time
    expect((await again(first.delivery_id, R)).version).toBe(4);                   // R, declared on version 3, is now an owner
    // an owner who has left the project adds nothing (C-37 review of 7b6ecd62, nit 2)
    const Q = "00000000-0000-4000-8000-000000000009";
    await db.exec(`insert into users (id, email, admitted_at) values ('${Q}', 'former@example.test', now())`);
    await rpc("add_member", [project, Q, U.stephen, randomUUID()]);
    expect((await again(first.delivery_id, U.demo, Q)).version).toBe(5);             // Q declared on version 5: an owner
    await rpc("remove_member", [project, Q, U.stephen, randomUUID()]);
    await expect(again(first.delivery_id, Q)).rejects.toThrow(/ERR_NOT_FOUND/);
  });

  it("no override stands in for an acknowledgement, and a run is acknowledged once (DEC-136; C-37 review of 7b6ecd62, low 2 and nit 1)", async () => {
    const foreign = await runFor(contract, "commit V2", ["T-ELSEWHERE-13"], R);
    const s = await assessed("Delivery an override cannot acknowledge", "commit V2");
    await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null,
      JSON.stringify({ ...JSON.parse(await notApplicable()), acknowledged_runs: [foreign.run_manifest_id, foreign.run_manifest_id.toUpperCase()] })]))
      .rejects.toThrow(/a run is acknowledged once \(DEC-136\)/);
    // the GOD grant and the overrides stay inside one rolled-back transaction on one connection (review 5528261229, medium 1)
    await withRollback(db, async () => {
      await rpc("grant_god", [U.stephen, U.stephen, randomUUID()]);
      for (const rule of ["C-11", "C-12"]) {
        const o = await overrideByAct(rpc, [project, rule, "delivery", s.submission_id, s.content_sha256, `test: ${rule} on an unacknowledged run`, U.stephen, randomUUID()]);
        await db.exec("savepoint a");
        await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), o.override_id, await notApplicable()]))
          .rejects.toThrow(/these runs of the delivered output .*\(DEC-136\): /);   // named by run_name (0228)
        await db.exec("rollback to savepoint a");
      }
    });
    expect((await db.query<{ n: number }>(`select count(*)::int as n from overrides where rationale like '%on an unacknowledged run'`)).rows[0].n).toBe(0);   // rolled back
  });

  it("versions submitted before 0081 and 0082 keep the time comparison for the runs they count and the runs to acknowledge (C-37 review of 7b6ecd62, low 3)", async () => {
    // one rolled-back transaction on one connection, since it disables a trigger (review 5528261229, medium 1); now() is fixed in it,
    // so the runs recorded after the submission are written with a later time
    await withRollback(db, async () => {
      await runFor(contract, "commit P0", ["T-ELSEWHERE-14"], W);
      const foreign = await runFor(contract, "commit P0", ["T-ELSEWHERE-15"], R);
      const s = await rpc("submit_delivery", [pkg, null, "Submitted before 0081", rev.revision_id, rev.content_sha256, "commit P0", null, null,
        JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-08", result: "pass", summary: "ok" }]), null, W, randomUUID()]);
      // stored as a version from before 0081 and 0082 was: no fixed run lists
      await db.exec("alter table submissions disable trigger submissions_immutable");
      await db.query(`update submissions set scope_runs = null, matching_runs = null where id = $1`, [s.submission_id]);
      await db.exec("alter table submissions enable trigger submissions_immutable");
      for (const [task, by] of [["T-ELSEWHERE-16", W], ["T-ELSEWHERE-17", R]])   // recorded after the submission: left out by the time comparison
        await db.query(`insert into run_manifests (project_id, contract_id, contract_sha256, source_hashes, task_scope, actual_inputs, toolchain, recipe_command,
            environment_ref, output_commit, output_hashes, results, kind, request_id, created_by, created_at)
          values ($1, $2, $3, '{}', $4, '[]', '{}', 'regenerate', 'ws-1', 'commit P0', '{"x": "y"}', '[]', 'clean-regeneration', $5, $6,
                  (select created_at + interval '1 second' from submissions where id = $7))`,
          [project, contract.contract_id, contract.contract_sha256, JSON.stringify({ tasks: [task] }), randomUUID(), by, s.submission_id]);
      expect((await db.query<{ b: string[] }>(`select scope_blockers($1) as b`, [s.submission_id])).rows[0].b)
        .toEqual([expect.stringMatching(/run recorded by \S+ worked on task T-ELSEWHERE-14\b/)]);
      expect((await db.query<{ r: string[] }>(`select runs_to_acknowledge($1) as r`, [s.submission_id])).rows[0].r).toEqual([foreign.run_manifest_id]);
      // one scope_blockers and one delivery_generated_scope: the counted runs are passed in, not a second overload (low 5)
      expect((await db.query<{ n: number }>(`select count(*)::int as n from pg_proc where proname in ('scope_blockers', 'delivery_generated_scope')`)).rows[0].n).toBe(2);
    });
    // the trigger changes were rolled back with the rest: both guards are enabled again
    expect((await db.query<{ e: string }>(`select string_agg(tgname || '=' || tgenabled::text, ',' order by tgname) as e from pg_trigger
      where tgname in ('submissions_immutable', 'run_manifests_shape')`)).rows[0].e).toBe("run_manifests_shape=O,submissions_immutable=O");
  });

  it("run_candidates lists the project's runs to members only, newest first, with each run's out-of-scope tasks (DEC-133)", async () => {
    const c = await rpc("run_candidates", [pkg, U.demo]);
    const all = (await db.query<{ id: string }>(`select id from run_manifests where project_id = $1 order by created_at desc, id`, [project])).rows.map((r) => r.id);
    expect(c.map((x: any) => x.id)).toEqual(all);
    expect(c.find((x: any) => x.id === runOut.run_manifest_id)).toMatchObject({ output_commit: "commit Y", out_of_scope_tasks: ["T-ELSEWHERE-01"], recorded_by: "reviewer.synthetic@example.test" });
    await expect(rpc("run_candidates", [pkg, U.outsider])).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(rpc("run_candidates", [randomUUID(), U.demo])).rejects.toThrow(/ERR_NOT_FOUND/);
  });

  it("a named, in-scope cited run is recorded on the decision even when generated scope does not apply (scope-review-lows)", async () => {
    const ok = await runFor(contract, "commit C", ["T-GUI01-03"], R);
    const s = await assessed("Delivery citing its named run", "commit C", [ok.run_manifest_id]);
    const a = await rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await notApplicable(ok.run_manifest_id)]);
    expect(a.generated_scope).toMatchObject({ applies: false, condition: "not_applicable", run_manifest_id: ok.run_manifest_id, contract_id: null });
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    const v = t.deliveries.find((x: any) => x.title === "Delivery citing its named run").submissions[0];
    expect(v).toMatchObject({ accepted: true, in_scope: true });
    expect(v.runs).toEqual([expect.objectContaining({ id: ok.run_manifest_id, counted: true })]);
  });
});
