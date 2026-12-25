// T-GUI04-03 deciding evidence: AC-16 (each blocker prevents acceptance), AC-17 (only an explicit approver decision accepts; a
// changed version inherits nothing), AC-10 Gate 2 part (own-contribution review), AC-14 (old-only acceptance after supersession
// fails) and AC-18 (races and retries manufacture nothing). Spec v0.3 §6 "Gate 2 accept"; Gate 1 DEC-061.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, withRollback, type Db } from "./db";
import { MACHINE_UNITS, REPO_UNITS } from "./machine-paths";

let db: Db; let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (plan = "p") => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: plan },
  tasks: [{ id: "T-GUI04-03" }], criteria: [{ id: "AC-16", text: "blockers", check: "t" }, { id: "AC-17", text: "explicit", check: "t" }] });
async function approve(pred: string | null, plan: string) {
  const r = await rpc("create_revision", [pkg, pred, content(plan), U.demo, randomUUID()]);
  await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
  return r as { revision_id: string; content_sha256: string };
}
const decl = (h: string) => JSON.stringify([{ human_id: h, role: "contributor" }]);
const ev = JSON.stringify([{ criterion_id: "AC-16", result: "pass", summary: "ok" }, { criterion_id: "AC-17", result: "pass", summary: "ok" }]);
const submit = (o: { delivery?: string | null; contributor?: string; r?: { revision_id: string; content_sha256: string }; output?: string } = {}) =>
  rpc("submit_delivery", [pkg, o.delivery ?? null, o.delivery ? null : "Delivery", (o.r ?? rev).revision_id, (o.r ?? rev).content_sha256, o.output ?? "commit 1",
    null, "Claude Code", decl(o.contributor ?? U.demo), ev, null, U.demo, randomUUID()]);
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer: neither contributor, submitter nor approver (AC-41)
const assessAll = async (s: { submission_id: string; content_sha256: string }, actor = R) => {
  for (const c of ["AC-16", "AC-17"]) await rpc("record_assessment", [s.submission_id, s.content_sha256, c, "satisfied", `${c} checked`, actor, randomUUID()]);
};
// Every Gate 2 decision states generated scope (AC-42, migration 0026); deliveries here change no generated unit, so the
// statement is "not applicable" against the current coverage-inventory version.
const notApplicable = async (units = ["app/src/hand-written.ts"]) =>
  JSON.stringify({ applies: false, changed_units: units, coverage_version: await rpc("coverage_inventory_version", [project]) });
const accept = async (s: { submission_id: string; content_sha256: string }, actor = U.stephen, req = randomUUID(), sha = s.content_sha256) =>
  rpc("gate2_accept", [s.submission_id, sha, actor, req, null, await notApplicable()]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  // the project's evidence reviewer records assessments (REQ-ACC-07, AC-41; migration 0027)
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await rpc("add_member", [project, R, U.stephen, randomUUID()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
  pkg = (await rpc("create_package", [project, "Gate 2", U.stephen, randomUUID()])).package_id;
  rev = await approve(null, "v1");
});

describe("Gate 2 — accept one exact delivery", () => {
  it("AC-16: each blocker prevents acceptance — unassessed criterion, not-satisfied criterion, open blocking finding, missing attribution", async () => {
    const s = await submit();
    await expect(accept(s)).rejects.toThrow(/criterion AC-16 not yet assessed/);
    await assessAll(s);
    await rpc("record_assessment", [s.submission_id, s.content_sha256, "AC-17", "not_satisfied", "fails on retry", R, randomUUID()]);
    await expect(accept(s)).rejects.toThrow(/AC-17 assessed as not satisfied/);
    await rpc("record_assessment", [s.submission_id, s.content_sha256, "AC-17", "satisfied", "fixed evidence", R, randomUUID()]);
    const f = await rpc("raise_finding", [s.submission_id, s.content_sha256, "blocking", null, "missing race test", U.demo, randomUUID()]);
    await expect(accept(s)).rejects.toThrow(/blocking finding F-1 open/);
    await rpc("resolve_finding", [f.finding_id, "resolved", "race test added to evidence", U.demo, randomUUID()]);
    const ok = await accept(s);
    expect(ok.status).toBe("accepted"); expect(ok.subject_sha256).toBe(s.content_sha256);
    const noAttr = await rpc("submit_delivery", [pkg, null, "No attribution", rev.revision_id, rev.content_sha256, "commit 2", null, null, "[]", ev, null, U.demo, randomUUID()]);
    await assessAll(noAttr);
    await expect(accept(noAttr)).rejects.toThrow(/no accountable contributor/);
  });

  it("AC-17: only the current approver accepts; stale digest refused; a retry returns the one decision; a new version inherits nothing", async () => {
    const s = await submit(); await assessAll(s);
    await expect(accept(s, U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(accept(s, U.stephen, randomUUID(), "f".repeat(64))).rejects.toThrow(/ERR_STALE/);
    const req = randomUUID(); const a = await accept(s, U.stephen, req);
    expect(await accept(s, U.stephen, req)).toEqual(a);                         // same request id: same answer
    const again = await accept(s);                                               // new request: the existing decision
    expect(again.status).toBe("already_decided"); expect(again.decision_id).toBe(a.decision_id);
    const v2 = await submit({ delivery: s.delivery_id, output: "commit 2-changed" });
    const view = await rpc("delivery_view", [s.delivery_id, U.stephen]);
    expect(view.submissions.map((x: any) => [x.version, x.decision?.verdict ?? null])).toEqual([[2, null], [1, "accept"]]);
    await expect(accept(v2)).rejects.toThrow(/not yet assessed/);               // v2 has none of v1's assessments
  });

  it("only the latest version of a delivery can be accepted", async () => {
    const v1 = await submit(); await assessAll(v1);
    await submit({ delivery: v1.delivery_id, output: "commit 3" });
    await expect(accept(v1)).rejects.toThrow(/only the latest version/);
  });

  it("AC-10 at Gate 2: when the approver contributed, another member's review of that exact submission is required", async () => {
    const s = await submit({ contributor: U.stephen }); await assessAll(s);
    await expect(accept(s)).rejects.toThrow(/review required/);
    await expect(rpc("record_submission_review", [s.submission_id, s.content_sha256, "read diff", U.stephen, randomUUID()])).rejects.toThrow(/approver cannot review/);
    await expect(rpc("record_submission_review", [s.submission_id, s.content_sha256, " ", U.demo, randomUUID()])).rejects.toThrow(/what was examined/);
    const r = await rpc("resume_view", [U.demo]);
    expect(r.projects[0].waiting.map((w: any) => w.kind)).toContain("delivery_review_needed");
    await rpc("record_submission_review", [s.submission_id, s.content_sha256, "read the diff and the evidence for AC-16/17", U.demo, randomUUID()]);
    expect((await rpc("resume_view", [U.stephen])).projects[0].waiting.map((w: any) => w.kind)).toContain("accept");
    expect((await accept(s)).status).toBe("accepted");
  });

  // REC-AUDIT-005 db-delivery-1#10 (C-11; 0109 own_review_present): the review Gate 2 counts is one by someone other than the current
  // approver; the queues and the delivery view ask the same function as the gate
  it("AC-10 at Gate 2: a member who reviewed and was then appointed approver is not offered the decision; another member is offered the review", async () => {
    const s = await rpc("submit_delivery", [pkg, null, "Reviewer becomes approver", rev.revision_id, rev.content_sha256, "commit reviewer becomes approver", null, null,
      JSON.stringify([{ human_id: U.stephen, role: "contributor" }, { human_id: U.demo, role: "contributor" }]), ev, null, U.demo, randomUUID()]);
    await assessAll(s);
    await rpc("record_submission_review", [s.submission_id, s.content_sha256, "read the diff", U.demo, randomUUID()]);
    const items = async (who: string, kind: string) =>
      (await rpc("resume_view", [who])).projects[0].waiting.filter((w: any) => w.kind === kind && w.href.endsWith(`/deliveries/${s.delivery_id}`));
    expect(await items(U.stephen, "accept")).toHaveLength(1);              // S approver: the demo member's review counts
    await rpc("appoint_approver", [project, U.demo, U.stephen, randomUUID()]);
    try {
      expect(await rpc("own_review_present", [s.submission_id])).toBe(false);
      expect(await items(U.demo, "accept")).toEqual([]);
      expect(await items(R, "delivery_review_needed")).toHaveLength(1);
      expect((await rpc("delivery_view", [s.delivery_id, U.demo])).submissions[0]).toMatchObject({ approver_contributed: true, review_present: false });
      await expect(accept(s, U.demo)).rejects.toThrow(/review required/);
      await rpc("record_submission_review", [s.submission_id, s.content_sha256, "read the diff and the evidence", R, randomUUID()]);
      expect(await items(R, "delivery_review_needed")).toEqual([]);
      expect(await items(U.demo, "accept")).toHaveLength(1);
      expect((await accept(s, U.demo)).status).toBe("accepted");
    } finally {
      await rpc("appoint_approver", [project, U.stephen, U.stephen, randomUUID()]);
    }
  });

  // REC-AUDIT-004 F-023: plan section 6 row 10 also names mere upload and AI-assisted contribution.
  it("AC-10 at Gate 2, mere upload does not trigger: the approver submits a delivery whose sole declared contributor is another member, and acceptance needs no review", async () => {
    const s = await rpc("submit_delivery", [pkg, null, "Uploaded by the approver", rev.revision_id, rev.content_sha256, "commit upload", null, null,
      decl(U.demo), ev, null, U.stephen, randomUUID()]);
    await assessAll(s);
    expect((await db.query<{ submitter_id: string }>(`select submitter_id from submissions where id = $1`, [s.submission_id])).rows[0].submitter_id).toBe(U.stephen);
    expect(await rpc("approver_contributed_to", [s.submission_id])).toBe(false);
    expect((await db.query<{ n: number }>(`select count(*)::int n from submission_reviews where submission_id = $1`, [s.submission_id])).rows[0].n).toBe(0);
    expect((await accept(s)).status).toBe("accepted");
  });

  it("AC-10 at Gate 2, AI-assisted contribution: the approver operated an agent for the delivery, and acceptance requires another member's review", async () => {
    const declarations = JSON.stringify([{ human_id: U.demo, role: "contributor" }, { human_id: U.stephen, role: "operator", agent_label: "Claude Code" }]);
    const s = await rpc("submit_delivery", [pkg, null, "AI-assisted by the approver", rev.revision_id, rev.content_sha256, "commit ai", null, "Claude Code",
      declarations, ev, null, U.demo, randomUUID()]);
    await assessAll(s);
    await expect(accept(s)).rejects.toThrow(/review required/);
    await rpc("record_submission_review", [s.submission_id, s.content_sha256, "read the agent's diff and the evidence", U.demo, randomUUID()]);
    expect((await accept(s)).status).toBe("accepted");
  });

  it("AC-14: after a replacement Gate 1 approval, an old-only submission can no longer be accepted; earlier acceptances stay", async () => {
    const old = await submit(); await assessAll(old);
    const accepted = await submit(); await assessAll(accepted); await accept(accepted);
    rev = await approve(rev.revision_id, "v2");
    await expect(accept(old)).rejects.toThrow(/superseded revision/);
    const d = await db.query<{ n: number }>(`select count(*)::int n from decisions where submission_id = $1 and gate = 2`, [accepted.submission_id]);
    expect(d.rows[0].n).toBe(1);
    const fresh = await submit(); await assessAll(fresh);
    expect((await accept(fresh)).status).toBe("accepted");
  });

  it("AC-18: concurrent acceptances of one submission yield one decision; acceptance racing a replacement approval resolves by order", async () => {
    const s = await submit(); await assessAll(s);
    const results = await Promise.allSettled([accept(s), accept(s), accept(s)]);
    const ids = new Set(results.filter((r) => r.status === "fulfilled").map((r: any) => r.value.decision_id));
    expect(ids.size).toBe(1);
    expect((await db.query<{ n: number }>(`select count(*)::int n from decisions where submission_id = $1`, [s.submission_id])).rows[0].n).toBe(1);

    const t = await submit(); await assessAll(t);
    const replacement = await rpc("create_revision", [pkg, rev.revision_id, content("v3"), U.demo, randomUUID()]);
    await rpc("declare_contribution", [replacement.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [replacement.revision_id, replacement.content_sha256, U.demo, randomUUID()]);
    const [g2, g1] = await Promise.allSettled([accept(t), rpc("gate1_approve", [replacement.revision_id, replacement.content_sha256, U.stephen, randomUUID(), null])]);
    expect(g1.status).toBe("fulfilled");
    if (g2.status === "fulfilled") expect(g2.value.status).toBe("accepted");      // committed first: stays historical
    else expect(String(g2.reason)).toMatch(/superseded revision/);               // ordered after the supersession: refused
    rev = replacement;
  });

  it("reassignment before the decision: the former approver is refused", async () => {
    const s = await submit(); await assessAll(s);
    await rpc("appoint_approver", [project, U.demo, U.stephen, randomUUID()]);
    await expect(accept(s, U.stephen)).rejects.toThrow(/ERR_FORBIDDEN/);
    await rpc("appoint_approver", [project, U.stephen, U.stephen, randomUUID()]);
  });

  it("anon and authenticated cannot execute Gate 2 or record a review", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select gate2_accept($1,$2,$3,$4)`, [randomUUID(), "a".repeat(64), U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select record_submission_review($1,$2,'x',$3,$4)`, [randomUUID(), "a".repeat(64), U.demo, randomUUID()])).rejects.toThrow(/permission denied/);
      });
    }
  });
});

describe("W4 in the database (wt-unit-path-sql, 0101): gate2_accept refuses a machine path in the changed units exactly as parseGeneratedScope does", () => {
  const acceptUnits = async (s: { submission_id: string; content_sha256: string }, u: string) =>
    rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), null, await notApplicable([u])]);
  it("refuses every machine form, names a refused ~/ alias, and accepts repository paths, aliases and names", async () => {
    const s = await submit({ output: "commit W4" }); await assessAll(s);
    for (const u of MACHINE_UNITS)
      await withRollback(db, async () => { await expect(acceptUnits(s, u), u).rejects.toThrow(/ERR_UNPROCESSABLE: .*repository-relative/); });
    await withRollback(db, async () => { await expect(acceptUnits(s, "~/components/Button.tsx")).rejects.toThrow(/~\/ import alias is refused too/); });
    for (const u of REPO_UNITS)
      await withRollback(db, async () => { expect((await acceptUnits(s, u)).status, u).toBe("accepted"); });
  });
});

// ---------------------------------------------------------------------------------------------------------------------------
// T-EVID01-01 deciding evidence: AC-42 (spec v0.4 §6 Gate 2 row; REC-AUDIT-002 F-08), migration 0026 — the generated-scope
// condition. A delivery that changes a unit the coverage inventory classifies as generated is accepted only with a generation
// manifest and regeneration/check evidence for the exact delivered output, matching the approved source and generation contract,
// with the checks independently assessed; otherwise the decision records non-applicability with the inventory version.
describe("AC-42 Gate 2 generated-scope condition", () => {
  let gpkg: string; let grev: { revision_id: string; content_sha256: string }; let k: any; let other: any;
  const CHECKS = [{ check: "regenerated slice passes AC-16", criterion: "AC-16" }];
  const contract = (revision: string | null, name = "gen-slice") => rpc("create_generation_contract", [project, revision, name, "e".repeat(64), "[]",
    JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]", JSON.stringify(CHECKS), U.stephen, randomUUID()]);
  const run = (o: { contract?: any; source?: string; output?: string | null; outputs?: Record<string, string>; outcome?: string } = {}) =>
    rpc("record_run_manifest", [(o.contract ?? k).contract_id, (o.contract ?? k).contract_sha256, "clean-regeneration",
      JSON.stringify({ package: o.source ?? grev.content_sha256 }), "{}", "[]", "{}", "regenerate", "isolated-ws-1", "{}",
      o.output === undefined ? "commit G" : o.output, JSON.stringify(o.outputs ?? { "app/src/gen/a.ts": "a".repeat(64) }),
      JSON.stringify(CHECKS.map((c) => ({ ...c, outcome: o.outcome ?? "pass", evidence: "vitest.json" }))), "[]", "[]", U.stephen, randomUUID()]);
  const proof = (runId: string, actor = R, verdict = "pass") => rpc("record_proof", [runId, verdict, "checks re-run in a clean workspace", "[]", actor, randomUUID()]);
  // DEC-133: a delivery names the runs that produced it when it is submitted, and an acceptance cites one of them
  const gsubmit = (output = "commit G", runs: string[] = []) => rpc("submit_delivery", [gpkg, null, "Generated delivery", grev.revision_id, grev.content_sha256, output,
    null, "Claude Code", decl(U.demo), ev, null, U.demo, randomUUID(), JSON.stringify(runs)]);
  const version = () => rpc("coverage_inventory_version", [project]);
  const stmt = async (o: Record<string, unknown>) => JSON.stringify({ applies: true, changed_units: ["app/src/gen/a.ts"], coverage_version: await version(), ...o });
  const acceptGs = (s: { submission_id: string; content_sha256: string }, gs: string | null, override: string | null = null) =>
    rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID(), override, gs]);
  const ready = async (output = "commit G", runs: string[] = []) => { const s = await gsubmit(output, runs); await assessAll(s, R); return s; };
  // the proof's own checks, for a run no acceptance can cite any more (a version names only runs of its own output commit, DEC-133)
  const proofBlockers = async (s: { submission_id: string }, runId: string, units = ["app/src/gen/a.ts"]) =>
    (await db.query<{ b: any }>(`select generated_scope_proof($1, $2::text[], $3, $4) as b`, [s.submission_id, units, k.contract_id, runId])).rows[0].b.blockers as string[];

  beforeAll(async () => {
    gpkg = (await rpc("create_package", [project, "Generated slice", U.stephen, randomUUID()])).package_id;
    const r = await rpc("create_revision", [gpkg, null, content("generated"), U.demo, randomUUID()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
    await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
    grev = r;
    await rpc("record_coverage_unit", [project, "app/src/gen", "generated", "demonstrated generated scope (proof slice)", "{}", "eligible", U.stephen, randomUUID()]);
    await rpc("record_coverage_unit", [project, "app/src/hand", "transitional", "hand-maintained", "{}", "eligible", U.stephen, randomUUID()]);
    k = await contract(grev.revision_id);
    other = await contract(null, "gen-other");                         // a contract that is not the approved revision's
  });

  it("in scope, refused: no manifest; a manifest but no regeneration/check evidence for the exact output; checks not independently assessed", async () => {
    const s = await ready();
    await expect(acceptGs(s, await stmt({}))).rejects.toThrow(/no generation manifest is attached/);
    await expect(acceptGs(s, await stmt({ contract_id: k.contract_id }))).rejects.toThrow(/no regeneration\/check evidence attached for the exact delivered output commit G/);
    const r1 = await run(); const s1 = await ready("commit G", [r1.run_manifest_id]);
    await expect(acceptGs(s1, await stmt({ contract_id: k.contract_id, run_manifest_id: r1.run_manifest_id }))).rejects.toThrow(/lack an independent assessment/);
    await proof(r1.run_manifest_id, U.demo);                            // the contributor and submitter: not independent
    await expect(acceptGs(s1, await stmt({ contract_id: k.contract_id, run_manifest_id: r1.run_manifest_id }))).rejects.toThrow(/lack an independent assessment/);
    // 0027 (T-EVID01-05): independent means the evidence reviewer designated when the proof was recorded, not just any other member
    const M = "00000000-0000-4000-8000-000000000006";
    await db.exec(`insert into users (id, email, admitted_at) values ('${M}', 'member@example.test', now())`);
    await rpc("add_member", [project, M, U.stephen, randomUUID()]);
    await proof(r1.run_manifest_id, M);
    await expect(acceptGs(s1, await stmt({ contract_id: k.contract_id, run_manifest_id: r1.run_manifest_id }))).rejects.toThrow(/lack an independent assessment/);
    const r2 = await run({ outcome: "fail" }); await proof(r2.run_manifest_id); const s2 = await ready("commit G", [r2.run_manifest_id]);
    await expect(acceptGs(s2, await stmt({ contract_id: k.contract_id, run_manifest_id: r2.run_manifest_id }))).rejects.toThrow(/not every approved deciding check of the regeneration passed/);
    const r3 = await run(); await proof(r3.run_manifest_id, R, "fail"); const s3 = await ready("commit G", [r3.run_manifest_id]);
    await expect(acceptGs(s3, await stmt({ contract_id: k.contract_id, run_manifest_id: r3.run_manifest_id }))).rejects.toThrow(/independent assessment of the regeneration failed/);
    for (const x of [s, s1, s2, s3])
      expect((await db.query<{ n: number }>(`select count(*)::int n from decisions where submission_id = $1`, [x.submission_id])).rows[0].n).toBe(0);
  });

  it("in scope, refused: a manifest whose generation contract or approved source does not match; a proof for another configuration or output; a code-only patch", async () => {
    const ro = await run({ contract: other }); await proof(ro.run_manifest_id);
    const src = await run({ source: "f".repeat(64) }); await proof(src.run_manifest_id);
    const good = await run(); await proof(good.run_manifest_id);
    const s = await ready("commit G", [ro.run_manifest_id, src.run_manifest_id, good.run_manifest_id]);
    await expect(acceptGs(s, await stmt({ contract_id: other.contract_id, run_manifest_id: ro.run_manifest_id }))).rejects.toThrow(/does not match the approved generation contract/);
    await expect(acceptGs(s, await stmt({ contract_id: k.contract_id, run_manifest_id: src.run_manifest_id }))).rejects.toThrow(/ran from another source/);
    await expect(acceptGs(s, await stmt({ contract_id: k.contract_id, run_manifest_id: ro.run_manifest_id }))).rejects.toThrow(/for another configuration/);
    // a run of another output cannot be named (DEC-133), so it cannot be cited; the proof still refuses it on its own
    const out = await run({ output: "commit H" }); await proof(out.run_manifest_id);
    await expect(gsubmit("commit G", [out.run_manifest_id])).rejects.toThrow(/produced output commit H, not the delivered version commit G/);
    await expect(acceptGs(s, await stmt({ contract_id: k.contract_id, run_manifest_id: out.run_manifest_id }))).rejects.toThrow(/the cited run is not one this version names/);
    expect(await proofBlockers(s, out.run_manifest_id)).toContain("generated scope (AC-42): the regeneration evidence is for another output (commit H), not the delivered output commit G");
    await expect(acceptGs(s, await stmt({ changed_units: ["app/src/gen/a.ts", "app/src/gen/patched.ts"], contract_id: k.contract_id, run_manifest_id: good.run_manifest_id })))
      .rejects.toThrow(/code-only patch — generated unit app\/src\/gen\/patched.ts changed but the regeneration did not produce it/);
    const patchOnly = await ready("commit P");                           // delivered output is a hand patch; the only proof is for the generator's output
    await expect(acceptGs(patchOnly, await stmt({ contract_id: k.contract_id, run_manifest_id: good.run_manifest_id }))).rejects.toThrow(/the cited run is not one this version names/);
    expect(await proofBlockers(patchOnly, good.run_manifest_id)).toContain("generated scope (AC-42): the regeneration evidence is for another output (commit G), not the delivered output commit P");
  });

  it("in scope, accepted with a matching, independently assessed proof; the decision records the proof and the inventory version", async () => {
    const r = await run({ output: "commit OK", outputs: { "app/src/gen/a.ts": "a".repeat(64), "app/src/gen/b.ts": "b".repeat(64) } }); const p = await proof(r.run_manifest_id);
    const s = await ready("commit OK", [r.run_manifest_id]);
    const v = await version();
    const a = await acceptGs(s, JSON.stringify({ applies: true, changed_units: ["app/src/gen/a.ts", "app/src/gen/b.ts", "app/src/hand/x.ts"], coverage_version: v, contract_id: k.contract_id, run_manifest_id: r.run_manifest_id }));
    expect(a.status).toBe("accepted");
    expect(a.generated_scope).toMatchObject({ applies: true, condition: "proof", coverage_version: v, generated_units: ["app/src/gen"], generated_changes: ["app/src/gen/a.ts", "app/src/gen/b.ts"], contract_id: k.contract_id,
      run_manifest_id: r.run_manifest_id, proof_id: p.proof_id, override_id: null, overridden_conditions: [] });
    const row = (await db.query<any>(`select generated_scope from decisions where id = $1`, [a.decision_id])).rows[0];
    expect(row.generated_scope.condition).toBe("proof");
    // DEC-135: a named run spelled in another case and with spaces is the delivered output for the proof too
    const rc = await run({ output: " Commit CASE " }); await proof(rc.run_manifest_id);
    const sc = await ready("commit case", [rc.run_manifest_id]);
    expect((await acceptGs(sc, await stmt({ contract_id: k.contract_id, run_manifest_id: rc.run_manifest_id }))).generated_scope).toMatchObject({ condition: "proof", run_manifest_id: rc.run_manifest_id });
  });

  it("out of scope: accepted only with a non-applicability record naming the inventory version; refused when it lacks it or contradicts the inventory", async () => {
    const s = await ready("commit N");
    const v = await version();
    await expect(acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src/hand/x.ts"] }))).rejects.toThrow(/names the coverage-inventory version it was checked against/);
    await expect(acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src/hand/x.ts"], coverage_version: "nope" }))).rejects.toThrow(/coverage-inventory version/);
    await expect(acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src/gen/a.ts"], coverage_version: v }))).rejects.toThrow(/generated scope applies — the delivery changes generated unit\(s\) app\/src\/gen/);
    await expect(acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src"], coverage_version: v }))).rejects.toThrow(/generated scope applies/);   // a directory containing generated scope
    await expect(acceptGs(s, JSON.stringify({ applies: true, changed_units: ["app/src/hand/x.ts"], coverage_version: v }))).rejects.toThrow(/does not apply/);
    await expect(acceptGs(s, JSON.stringify({ applies: false, changed_units: [], coverage_version: v }))).rejects.toThrow(/names the units the delivery changes/);
    const a = await acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src/hand/x.ts", "docs/guide/approver.md"], coverage_version: v }));
    expect(a.generated_scope).toMatchObject({ applies: false, condition: "not_applicable", coverage_version: v, generated_units: [], contract_id: null, run_manifest_id: null });
  });

  it("a Gate 2 decision silent on generated scope cannot be recorded — by the function or by a direct insert", async () => {
    const s = await ready("commit S");
    await expect(acceptGs(s, null)).rejects.toThrow(/silent on generated scope cannot be recorded/);
    await expect(rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, randomUUID()])).rejects.toThrow(/silent on generated scope/);
    await expect(db.query(`insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id)
      values ($1, $2, $3, $4, 2, 'accept', $5, $6, $7)`, [project, gpkg, grev.revision_id, s.submission_id, s.content_sha256, U.stephen, randomUUID()])).rejects.toThrow(/decisions_gate2_states_generated_scope/);
    await expect(db.query(`insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, generated_scope)
      values ($1, $2, $3, $4, 2, 'accept', $5, $6, $7, $8)`, [project, gpkg, grev.revision_id, s.submission_id, s.content_sha256, U.stephen, randomUUID(),
      JSON.stringify({ applies: false, condition: "not_applicable" })])).rejects.toThrow(/decisions_gate2_states_generated_scope/);   // no inventory version
    // REC-AUDIT-005 db-delivery-1#0 (DEC-144, 0109): the database records Gate 2 acceptance only, so a Gate 2 decision is an acceptance
    await expect(db.query(`insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, generated_scope)
      values ($1, $2, $3, $4, 2, 'reject', $5, $6, $7, $8)`, [project, gpkg, grev.revision_id, s.submission_id, s.content_sha256, U.stephen, randomUUID(),
      JSON.stringify({ applies: false, condition: "not_applicable", changed_units: ["app/src/hand/x.ts"], coverage_version: await version() })]))
      .rejects.toThrow(/decisions_gate2_is_acceptance/);
  });

  it("race with a coverage reclassification: a decision citing the inventory before the reclassification is refused as stale; ordering decides", async () => {
    const s = await ready("commit R");
    const before = await version();
    await rpc("record_coverage_unit", [project, "app/src/hand", "generated", "now regenerated", "{}", "eligible", U.stephen, randomUUID()]);
    await expect(acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src/hand/x.ts"], coverage_version: before }))).rejects.toThrow(/ERR_STALE: \[[^\]]+\] .*(?:Detail: |: )the coverage inventory changed since version/);
    await expect(acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src/hand/x.ts"], coverage_version: await version() }))).rejects.toThrow(/generated scope applies/);
    await rpc("record_coverage_unit", [project, "app/src/hand", "transitional", "back to hand-maintained", "{}", "eligible", U.stephen, randomUUID()]);
    // concurrent: the decision and the reclassification take the same lock; either the decision commits first (recorded against the
    // version it cites) or it sees the reclassification and is refused as stale — never a decision against an inventory it did not check
    const t = await ready("commit R2"); const cited = await version();
    const [g2, rc] = await Promise.allSettled([acceptGs(t, JSON.stringify({ applies: false, changed_units: ["app/src/hand/y.ts"], coverage_version: cited })),
      rpc("record_coverage_unit", [project, "app/src/hand", "generated", "regenerated again", "{}", "eligible", U.stephen, randomUUID()])]);
    expect(rc.status).toBe("fulfilled");
    if (g2.status === "fulfilled") expect(g2.value.generated_scope.coverage_version).toBe(cited);
    else expect(String(g2.reason)).toMatch(/ERR_STALE/);
    await rpc("record_coverage_unit", [project, "app/src/hand", "transitional", "hand-maintained", "{}", "eligible", U.stephen, randomUUID()]);
  });

  it("the delivery view shows the condition: inventory version, generated units, contracts and runs for the exact output, and the recorded decision", async () => {
    const r = await run({ output: "commit V" }); await proof(r.run_manifest_id); const s = await ready("commit V", [r.run_manifest_id]);
    const v = await rpc("delivery_view", [s.delivery_id, U.demo]);
    const gs = v.submissions[0].generated_scope;
    expect(gs.coverage_version).toBe(await version()); expect(gs.generated_units).toEqual(["app/src/gen"]);
    expect(gs.contracts.map((c: any) => c.id)).toEqual([k.contract_id]);
    expect(gs.runs).toEqual([expect.objectContaining({ id: r.run_manifest_id, output_commit: "commit V", all_checks_passed: true, outputs: ["app/src/gen/a.ts"],
      named: true, source_matches: true, contract_sha256: k.contract_sha256, out_of_scope_tasks: [],
      assessment: expect.objectContaining({ verdict: "pass", assessor: "reviewer@example.test" }) })]);
    await acceptGs(s, await stmt({ contract_id: k.contract_id, run_manifest_id: r.run_manifest_id }));
    const after = await rpc("delivery_view", [s.delivery_id, U.demo]);
    expect(after.submissions[0].decision.generated_scope).toMatchObject({ applies: true, condition: "proof", run_manifest_id: r.run_manifest_id });
  });
  it("REC-AUDIT-005 H8: a proof assessed by the person who now holds the gate no longer counts for an undecided version", async () => {
    const R2 = "00000000-0000-4000-8000-000000000006";
    await db.exec(`insert into users (id, email, admitted_at) values ('${R2}', 'reviewer2@example.test', now()) on conflict do nothing`);
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3) on conflict do nothing`, [project, R2, U.stephen]);
    const r = await run({ output: "commit H8 proof" }); await proof(r.run_manifest_id); const s = await ready("commit H8 proof", [r.run_manifest_id]);
    expect(await proofBlockers(s, r.run_manifest_id)).toEqual([]);
    await rpc("designate_evidence_reviewer", [project, R2, U.stephen, randomUUID()]);
    await rpc("appoint_approver", [project, R, U.stephen, randomUUID()]);
    try {
      expect((await proofBlockers(s, r.run_manifest_id)).join(" ")).toMatch(/lack an independent assessment/);
    } finally {
      await rpc("appoint_approver", [project, U.stephen, U.stephen, randomUUID()]);
      await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
    }
    expect(await proofBlockers(s, r.run_manifest_id)).toEqual([]);
  });

  // REC-AUDIT-005 H5 (REQ-SRC-08, AC-59; migration 0103): a unit counts as generated scope unless the version that took it out was
  // recorded by the approver of that time, however that version was written.
  it("REC-AUDIT-005 H5: a unit a non-approver took out of generated scope, written directly, still needs the proof; a not-applicable decision is refused", async () => {
    const rec = (unit: string, cls: string, actor: string) => rpc("record_coverage_unit", [project, unit, cls, "h5", "{}", "eligible", actor, randomUUID()]);
    await rec("app/src/h5", "generated", U.stephen);
    await expect(rec("app/src/h5", "excluded", U.demo)).rejects.toThrow(/ERR_FORBIDDEN/);
    await db.query(`insert into coverage_units (project_id, unit, classification, rationale, eligibility, created_by) values ($1, 'app/src/h5', 'excluded', 'written directly', 'eligible', $2)`, [project, U.demo]);
    await rec("app/src/h5", "transitional", U.demo);                     // already out: a member's later version does not take it out
    const s = await ready("commit H5"); const v = await version();
    await expect(acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src/h5/x.ts"], coverage_version: v }))).rejects.toThrow(/generated scope applies — the delivery changes generated unit\(s\) app\/src\/h5/);
    await expect(acceptGs(s, JSON.stringify({ applies: true, changed_units: ["app/src/h5/x.ts"], coverage_version: v }))).rejects.toThrow(/no generation manifest is attached/);
    expect((await rpc("delivery_view", [s.delivery_id, U.demo])).submissions[0].generated_scope.generated_units).toContain("app/src/h5");
    // the approver's version takes a unit out: the delivery changing it records non-applicability
    await rec("app/src/h5b", "generated", U.stephen); await rec("app/src/h5b", "transitional", U.stephen);
    const a = await acceptGs(s, JSON.stringify({ applies: false, changed_units: ["app/src/h5b/x.ts"], coverage_version: await version() }));
    expect(a.generated_scope).toMatchObject({ applies: false, condition: "not_applicable", generated_units: [] });
  });

  // REC-AUDIT-005 H6 (REQ-SRC-09, AC-60; migration 0104): the contract an acceptance cites is one the approver of that time bound to
  // the delivered revision; an unbound contract or one bound by anyone else, however it was written, does not meet the condition.
  it("REC-AUDIT-005 H6: an unbound contract, or one bound by anyone but the approver of that time, fails the condition; the approver's passes", async () => {
    await expect(rpc("create_generation_contract", [project, grev.revision_id, "gen-h6-member", "e".repeat(64), "[]", "{}", "{}", "[]", JSON.stringify(CHECKS), U.demo, randomUUID()]))
      .rejects.toThrow(/ERR_FORBIDDEN/);
    const unbound = await rpc("create_generation_contract", [project, null, "gen-h6-unbound", "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]", JSON.stringify(CHECKS), U.demo, randomUUID()]);
    const direct = async (name: string, by: string, at = "now()") => (await db.query<{ contract_id: string; contract_sha256: string }>(
      `insert into generation_contracts (project_id, revision_id, name, version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_at, created_by)
       select project_id, revision_id, $2, 1, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, md5($2) || md5($2), ${at}, ${at}, $3
         from generation_contracts where id = $1 returning id as contract_id, contract_sha256`, [k.contract_id, name, by])).rows[0];
    const byMember = await direct("gen-h6-direct", U.demo);
    const beforeApprover = await direct("gen-h6-early", U.stephen, "'2000-01-01'");                     // S, but before S was the approver
    const cases: Array<{ c: { contract_id: string; contract_sha256: string }; r: string }> = [];
    for (const c of [unbound, byMember, beforeApprover, k]) { const r = await run({ contract: c, output: "commit H6" }); await proof(r.run_manifest_id); cases.push({ c, r: r.run_manifest_id }); }
    const s = await ready("commit H6", cases.map((x) => x.r));
    const withVersion = async (i: number) => acceptGs(s, await stmt({ contract_id: cases[i].c.contract_id, run_manifest_id: cases[i].r }));
    await expect(withVersion(0)).rejects.toThrow(/does not match the approved generation contract/);
    await expect(withVersion(1)).rejects.toThrow(/was not bound to the approved revision by the approver of that time/);
    await expect(withVersion(2)).rejects.toThrow(/was not bound to the approved revision by the approver of that time/);
    const shown = (await rpc("delivery_view", [s.delivery_id, U.demo])).submissions[0].generated_scope.contracts.map((c: any) => c.id);
    expect(shown).toContain(k.contract_id); expect(shown).not.toContain(byMember.contract_id); expect(shown).not.toContain(beforeApprover.contract_id);
    expect((await withVersion(3)).generated_scope).toMatchObject({ condition: "proof", contract_id: k.contract_id });
  });
});

// REC-AUDIT-004 F-028: spec section 7 step 3 ("missing bytes ... block acceptance"), AC-16. Evidence whose attachment binding was
// tombstoned (or is missing) after submission no longer counts: Gate 2 lists it as a blocker and refuses.
describe("Gate 2 rechecks evidence attachments (audit4-F028)", () => {
  it("an attachment tombstoned between submission and acceptance blocks acceptance; the blockers list it", async () => {
    const SHA = "7".repeat(64);
    await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 3, 'text/plain', $2, $3)`, [SHA, `evidence/${project}/${SHA}`, U.demo]);
    await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [SHA, project, U.demo]);
    const apkg = (await rpc("create_package", [project, "Attachments", U.stephen, randomUUID()])).package_id;
    const r = await rpc("create_revision", [apkg, null, content("att"), U.demo, randomUUID()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
    await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
    const s = await rpc("submit_delivery", [apkg, null, "With report", r.revision_id, r.content_sha256, "commit att", "d".repeat(64), null, decl(U.demo),
      JSON.stringify([{ criterion_id: "AC-16", result: "pass", summary: "report", object_sha256: SHA, performer: "demo", observed_at: "2026-10-12T09:00:00Z" },
                      { criterion_id: "AC-17", result: "pass", summary: "ok" }]), null, U.demo, randomUUID()]);
    await assessAll(s);
    await db.query(`update object_bindings set tombstoned_at = now() where sha256 = $1 and project_id = $2`, [SHA, project]);
    expect(await rpc("acceptance_blockers", [s.submission_id])).toContain(`[sdd:attachment_not_bound] criterion AC-16 evidence attachment ${SHA.slice(0, 12)} is no longer bound to this project (tombstoned or missing)`);
    await expect(accept(s)).rejects.toThrow(/no longer bound to this project/);
  });
});

// REC-AUDIT-005 H8 (REQ-ACC-07 "never the approver"; migration 0102). record_assessment refuses the approver when an assessment is
// written; roles change afterwards, so the same independence is checked again where the assessment is used, at the gate.
describe("Gate 2 — an acceptance does not rest on assessments its approver recorded (REC-AUDIT-005 H8)", () => {
  const R2 = "00000000-0000-4000-8000-000000000006";
  it("the former evidence reviewer, appointed approver, cannot accept on their own assessments; the evidence reviewer's reassessment clears it; an accepted version reads as before", async () => {
    await db.exec(`insert into users (id, email, admitted_at) values ('${R2}', 'reviewer2@example.test', now()) on conflict do nothing`);
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3) on conflict do nothing`, [project, R2, U.stephen]);
    const before = await submit({ output: "commit h8 accepted before the role change" }); await assessAll(before);
    expect((await accept(before)).status).toBe("accepted");
    const s = await submit({ output: "commit h8" }); await assessAll(s);
    expect(await rpc("acceptance_blockers", [s.submission_id])).toEqual([]);
    // S designates another evidence reviewer, then appoints R approver: R now holds the gate over deliveries R assessed
    await rpc("designate_evidence_reviewer", [project, R2, U.stephen, randomUUID()]);
    await rpc("appoint_approver", [project, R, U.stephen, randomUUID()]);
    try {
      const own = ["AC-16", "AC-17"].map((c) => `[sdd:assessed_by_approver] criterion ${c} was assessed by the current approver; the evidence reviewer reassesses it (REQ-ACC-07)`);
      expect(await rpc("acceptance_blockers", [s.submission_id])).toEqual(own);
      await expect(accept(s, R)).rejects.toThrow(/criterion AC-16 was assessed by the current approver/);
      expect(await rpc("acceptance_blockers", [before.submission_id])).toEqual([]);   // decided before: history reads the same
      await assessAll(s, R2);
      expect(await rpc("acceptance_blockers", [s.submission_id])).toEqual([]);
      expect((await accept(s, R)).status).toBe("accepted");
    } finally {
      await rpc("appoint_approver", [project, U.stephen, U.stephen, randomUUID()]);
      await rpc("designate_evidence_reviewer", [project, R, U.stephen, randomUUID()]);
    }
  });
});
