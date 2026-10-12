// REC-AUDIT-004 F-032: AC-22 (B, REQ-ADP-01, REQ-J02-05; plan section 6 row 22 "Both toolkits and AI disabled; complete native
// policy, trace, gates, archive, manual work"). Before this file no test named the criterion; the only exercise was the
// "neither enabled" case of the AC-24 toggle test, which touches neither policy references, traceability, a manual submission
// nor an AI outage. This is the database half of the loop on the shipped code; the integrated candidate's run of it stays with
// T-READY01-01 (milestone F), which this file does not replace.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition or view function; the assertions read its documented fields
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer (AC-41)

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@cyberskill.world', now())`);
  await rpc("add_member", [project, R, U.stephen, randomUUID()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
  // an approved local profile, so an AI request can be made at all; no workstation is ever paired in this file (AI outage)
  const profile = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm', 'lmstudio', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, profile, U.stephen]);
});

describe("AC-22: with both toolkits disabled and AI unavailable, the native loop is complete", () => {
  it("AC-22 native loop: manual work during an AI outage, policy and ADR references, both gates with a manual submission, traceability and the archive, with no adapter configured", async () => {
    // both toolkits disabled: nothing configured, nothing projected
    const adapters = await rpc("project_adapters", [project, U.demo]);
    expect(adapters.adapters.map((a: { adapter: string; enabled?: boolean }) => [a.adapter, Boolean(a.enabled)])).toEqual([["speckit", false], ["openspec", false]]);

    // manual work during an AI outage: the request is unavailable with its reason, and the draft still saves by hand
    const draft = (await rpc("create_draft", [project, "Native intent", U.demo, randomUUID()])).draft_id;
    await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
    const profile = (await db.query<{ id: string }>(`select profile_id as id from project_profiles where project_id = $1`, [project])).rows[0].id;
    const conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
    const job = (await rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).job_id;
    expect(await rpc("inference_job_view", [job, U.demo])).toMatchObject({ state: "unavailable", manual_work_available: true });
    expect((await rpc("save_draft", [project, draft, 1, JSON.stringify({ intent: "written by hand while AI is unavailable" }), U.demo, randomUUID()])).status).toBe("saved");

    // policy and ADR references, criteria with checks, tasks; Gate 1
    const pkg = (await rpc("create_package", [project, "Native loop", U.stephen, randomUUID()])).package_id;
    const rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "Native", text: "written by hand" }, policy_version: "CONST-SDD-001 v0.6",
      adr_refs: ["ADR-001", "ADR-006"], plan: { text: "p" }, tasks: [{ id: "T-NATIVE-01", criteria: ["AC-22"] }],
      criteria: [{ id: "AC-22", text: "native loop", check: "ac22_native_loop.test" }] }), U.demo, randomUUID()]);
    await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
    expect((await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null])).status).toBe("approved");

    // a manual submission (no tool label), assessed by the evidence reviewer; Gate 2
    const s = await rpc("submit_delivery", [pkg, null, "Hand-made delivery", rev.revision_id, rev.content_sha256, "commit native", null, null,
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-22", result: "pass", summary: "run by hand", check_ref: "ac22_native_loop.test" }]),
      null, U.demo, randomUUID()]);
    await rpc("record_assessment", [s.submission_id, s.content_sha256, "AC-22", "satisfied", "AC-22 checked", R, randomUUID()]);
    const g2 = await rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null,
      JSON.stringify({ applies: false, changed_units: ["app/src/native.ts"], coverage_version: await rpc("coverage_inventory_version", [project]) })]);
    expect(g2.status).toBe("accepted");

    // traceability: policy and ADRs, criterion to check, task, both decisions
    const t = await rpc("trace_revision", [rev.revision_id, U.demo]);
    expect(t.policy_version).toBe("CONST-SDD-001 v0.6");
    expect(t.adr_refs).toEqual(["ADR-001", "ADR-006"]);
    expect(t.criteria).toEqual([{ id: "AC-22", check: "ac22_native_loop.test", covered: true }]);
    expect(t.decisions).toEqual(expect.arrayContaining([expect.objectContaining({ gate: 1, verdict: "approve", subject_sha256: rev.content_sha256 }),
      expect.objectContaining({ gate: 2, verdict: "accept", id: g2.decision_id })]));
    const sub = t.deliveries[0].submissions[0];
    expect(sub).toMatchObject({ id: s.submission_id, accepted: true });
    expect(sub.criteria[0]).toMatchObject({ criterion_id: "AC-22", tasks: ["T-NATIVE-01"], check: "ac22_native_loop.test" });
    expect(sub.decision).toMatchObject({ gate: 2, verdict: "accept", subject_sha256: s.content_sha256 });

    // the archive retains the revision and both decisions
    const a = await rpc("export_project_archive", [project, U.stephen, randomUUID()]);
    const records = a.manifest.records;
    expect(records).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "package_revision", id: rev.revision_id, sha256: rev.content_sha256 }),
      expect.objectContaining({ type: "decision", version: rev.content_sha256 }),
      expect.objectContaining({ type: "decision", id: g2.decision_id })]));

    // and none of it went through a toolkit
    expect((await db.query<{ n: number }>(`select count(*)::int n from projections where project_id = $1`, [project])).rows[0].n).toBe(0);
  });
});
