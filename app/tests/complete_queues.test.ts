// T-PILOT01-07 deciding evidence: AC-47 (REQ-J01-05; migration 0084). The evidence reviewer's home lists each delivery awaiting
// assessment and each run awaiting a proof; a submitter's home lists findings and assessments on their deliveries; a revision with
// an unresolved blocking finding is listed as blocked, not ready; each "last action" links to its record.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let pkg: string;
const rid = () => randomUUID();
type W = { kind: string; label: string; href: string };
type View = { projects: Array<{ project_id: string; waiting: W[]; recent: Array<{ operation: string; href: string }> }> };
const rpc = async <T = Record<string, string>>(fn: string, args: unknown[]) => (await db.query<{ r: T }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const R = "00000000-0000-4000-8000-000000000005";   // the evidence reviewer: neither contributor, submitter nor approver
const content = (n: string) => JSON.stringify({ spec_set: { title: n, text: "..." }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: { text: n },
  tasks: [{ id: "T-PILOT01-07" }], criteria: [{ id: "AC-47", text: "queues", check: "t" }, { id: "AC-36", text: "resume", check: "t" }] });
const readyRev = async (p: string, n: string) => {
  const r = await rpc("create_revision", [p, null, content(n), U.demo, rid()]);
  await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  return r as { revision_id: string; content_sha256: string };
};
const waiting = async (actor: string) => (await rpc<View>("resume_view", [actor])).projects.find((p) => p.project_id === project)?.waiting ?? [];
const ofKind = async (actor: string, kind: string) => (await waiting(actor)).filter((w) => w.kind === kind);

let sub: Record<string, string>; let deliveryHref: string; let rev: { revision_id: string; content_sha256: string };

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@example.test', now())`);
  await rpc("add_member", [project, R, U.stephen, rid()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, rid()]);
  pkg = (await rpc("create_package", [project, "Queues", U.stephen, rid()])).package_id;
  rev = await readyRev(pkg, "approved");
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
  const ev = JSON.stringify([{ criterion_id: "AC-47", result: "pass", summary: "ok" }, { criterion_id: "AC-36", result: "pass", summary: "ok" }]);
  sub = await rpc("submit_delivery", [pkg, null, "Queue delivery", rev.revision_id, rev.content_sha256, "commit q1", null, "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), ev, null, U.demo, rid()]);
  deliveryHref = `/projects/${project}/packages/${pkg}/deliveries/${sub.delivery_id}`;
});

describe("AC-47 complete queues", () => {
  it("the evidence reviewer sees each delivery awaiting assessment until every criterion is assessed; nobody else does", async () => {
    const [a] = await ofKind(R, "assess");
    expect(a).toMatchObject({ href: deliveryHref }); expect(a.label).toContain("Queue delivery");
    for (const u of [U.demo, U.stephen]) expect(await ofKind(u, "assess")).toEqual([]);
    await rpc("record_assessment", [sub.submission_id, sub.content_sha256, "AC-47", "satisfied", "checked", R, rid()]);
    expect(await ofKind(R, "assess")).toHaveLength(1);                  // AC-36 still unassessed
    await rpc("record_assessment", [sub.submission_id, sub.content_sha256, "AC-36", "not_satisfied", "missing link", R, rid()]);
    expect(await ofKind(R, "assess")).toEqual([]);
  });

  it("the submitter sees the assessments and findings recorded on their delivery, each linking to it", async () => {
    await rpc("raise_finding", [sub.submission_id, sub.content_sha256, "blocking", "AC-36", "last actions have no links", R, rid()]);
    const assessed = await ofKind(U.demo, "assessment");
    expect(assessed.map((w) => w.label).sort()).toEqual([expect.stringContaining("AC-36: not satisfied"), expect.stringContaining("AC-47: satisfied")]);
    const [f] = await ofKind(U.demo, "finding");
    expect(f.label).toContain("last actions have no links"); expect(f.label).toContain("blocking");
    for (const w of [...assessed, f]) expect(w.href).toBe(deliveryHref);
    expect(await ofKind(R, "finding")).toEqual([]);                      // only the submitter's queue
  });

  // REQ-J05-08 (AC-61, T-STATE01-05): a run awaits a proof while the latest version of a delivery names it, that version has no Gate 2
  // decision and no proof by the evidence reviewer of that time exists; the item opens that delivery page. Before 0107 every run
  // without any proof was listed, linking to the coverage page, and a proof by any member removed it.
  it("the evidence reviewer sees each run the latest undecided version of a delivery names (not their own) until the evidence reviewer proves it; the item opens that delivery", async () => {
    const contract = await rpc("create_generation_contract", [project, rev.revision_id, "gen-q", "e".repeat(64), JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]),
      JSON.stringify({}), JSON.stringify({}), JSON.stringify([]), JSON.stringify([{ check: "c", criterion: "AC-47" }]), U.stephen, rid()]);   // bound by the approver (AC-95)
    const runOf = (output: string) => rpc("record_run_manifest", [contract.contract_id, contract.contract_sha256, "clean-regeneration", JSON.stringify({}), JSON.stringify({}),
      JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]), JSON.stringify({}), "agent", "env", JSON.stringify({}), output,
      JSON.stringify({ "x.ts": "d".repeat(64) }), JSON.stringify([{ check: "c", criterion: "AC-47", outcome: "pass", evidence: "r" }]), JSON.stringify([]), JSON.stringify([]), U.demo, rid()]);
    const deliver = (delivery: string | null, title: string, output: string, runs: string[]) => rpc("submit_delivery", [pkg, delivery, title, rev.revision_id, rev.content_sha256, output, null, "Claude Code",
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-47", result: "pass", summary: "ok" }, { criterion_id: "AC-36", result: "pass", summary: "ok" }]),
      null, U.stephen, rid(), JSON.stringify(runs)]);   // submitted by the approver, so the submitter's last actions below stay as they were
    const run = await runOf("deadbeef");
    expect(await ofKind(R, "proof")).toEqual([]);                        // a run no delivery names is not listed
    const named = await deliver(null, "Proof delivery", "deadbeef", [run.run_manifest_id]);
    const [w] = await ofKind(R, "proof");
    // the item names the run by run_name (0224; review 1b M-1 of batch D2), never by its id
    expect(w.label).toMatch(/^Run awaiting a proof: 1\. clean-regeneration run recorded by \S+@\S+ for deadbeef /);
    expect(w.label).not.toContain(run.run_manifest_id.slice(0, 8));
    expect(w.href).toBe(`/projects/${project}/packages/${pkg}/deliveries/${named.delivery_id}`);
    expect(await ofKind(U.demo, "proof")).toEqual([]);                   // the run's creator cannot prove it
    await rpc("record_proof", [run.run_manifest_id, "pass", null, "[]", U.stephen, rid()]);
    expect(await ofKind(R, "proof")).toHaveLength(1);                    // a proof by a member who is not the evidence reviewer does not count
    await rpc("record_proof", [run.run_manifest_id, "pass", null, "[]", R, rid()]);
    expect(await ofKind(R, "proof")).toEqual([]);
    // a newer version of the delivery that no longer names the run ends the item
    const other = await runOf("cafebabe");
    const first = await deliver(null, "Renamed delivery", "cafebabe", [other.run_manifest_id]);
    expect(await ofKind(R, "proof")).toHaveLength(1);
    await deliver(first.delivery_id, "Renamed delivery", "cafebabe", []);
    expect(await ofKind(R, "proof")).toEqual([]);
  });

  it("a ready revision with an unresolved blocking finding is listed as blocked, not ready for the Gate 1 decision", async () => {
    const pkg2 = (await rpc("create_package", [project, "Blocked", U.stephen, rid()])).package_id;
    const r = await readyRev(pkg2, "blocked");
    const href = `/projects/${project}/packages/${pkg2}/revisions/${r.revision_id}`;
    const decide = async () => (await ofKind(U.stephen, "decide")).filter((w) => w.href === href);
    expect(await decide()).toHaveLength(1);
    const rv = await rpc("record_review", [r.revision_id, r.content_sha256, "read it", JSON.stringify([{ severity: "blocking", text: "no tests" }]), 1, R, rid()]);
    expect(await decide()).toEqual([]);
    const [b] = (await ofKind(U.stephen, "blocked")).filter((w) => w.href === href);
    expect(b.label).toMatch(/Blocked .*1 unresolved blocking finding/);
    await rpc("resolve_review_finding", [rv.review_id, 1, "tests added", R, rid()]);
    expect(await decide()).toHaveLength(1);
    expect((await ofKind(U.stephen, "blocked")).filter((w) => w.href === href)).toEqual([]);
  });

  it("each last action links to its record", async () => {
    const recent = (await rpc<View>("resume_view", [U.demo])).projects.find((p) => p.project_id === project)!.recent;
    expect(recent.length).toBeGreaterThan(0);
    for (const r of recent) expect(r.href).toMatch(new RegExp(`^/projects/${project}(/|$)`));
    const all = (await db.query<{ operation: string; href: string }>(
      `select operation, record_href(project_id, response) as href from request_log where actor_id = $1 and project_id = $2`, [U.demo, project])).rows;
    const by = (op: string) => all.filter((x) => x.operation === op).map((x) => x.href);
    expect(by("submit_delivery")).toEqual([deliveryHref]);
    expect(by("create_revision").every((h) => /\/revisions\/[0-9a-f-]{36}$/.test(h))).toBe(true);
  });

  // AC-61 clauses (review round 1): a Gate 2 decision on the version that names the run ends the item; a proof by the evidence
  // reviewer of that time keeps it ended after the designation moves to another member. Last in this file: it adds deliveries
  // and changes the designation.
  describe("a run awaiting a proof (AC-61)", () => {
    const R2 = "00000000-0000-4000-8000-000000000006";
    let contract: Record<string, string>;
    const runOf = async (output: string) => (await rpc("record_run_manifest", [contract.contract_id, contract.contract_sha256, "clean-regeneration", "{}", "{}",
      JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]), "{}", "agent", "env", "{}", output, JSON.stringify({ "x.ts": "d".repeat(64) }),
      JSON.stringify([{ check: "c", criterion: "AC-47", outcome: "pass", evidence: "r" }]), "[]", "[]", U.demo, rid()])).run_manifest_id;
    const deliver = (title: string, output: string, run: string) => rpc("submit_delivery", [pkg, null, title, rev.revision_id, rev.content_sha256, output, null, "Claude Code",
      JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-47", result: "pass", summary: "ok" }, { criterion_id: "AC-36", result: "pass", summary: "ok" }]),
      null, U.demo, rid(), JSON.stringify([run])]);
    // the item names the run by run_name (0224), so it is found by the output commit of the run, which each test gives once
    const listed = async (actor: string, run: string) => {
      const output = (await db.query<{ o: string }>(`select output_commit as o from run_manifests where id = $1`, [run])).rows[0].o;
      return (await ofKind(actor, "proof")).filter((w) => w.label.includes(` for ${output} `));
    };
    beforeAll(async () => {
      contract = await rpc("create_generation_contract", [project, rev.revision_id, "gen-q2", "f".repeat(64), JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]),
        "{}", "{}", "[]", JSON.stringify([{ check: "c", criterion: "AC-47" }]), U.stephen, rid()]);
    });

    it("a Gate 2 decision on the version that names the run removes the evidence reviewer's item", async () => {
      const run = await runOf("a1a1a1a1");
      const s = await deliver("Decided delivery", "a1a1a1a1", run);
      expect(await listed(R, run)).toHaveLength(1);
      for (const c of ["AC-47", "AC-36"]) await rpc("record_assessment", [s.submission_id, s.content_sha256, c, "satisfied", `${c} checked`, R, rid()]);
      await rpc("gate2_accept", [s.submission_id, s.content_sha256, U.stephen, rid(), null,
        JSON.stringify({ applies: false, changed_units: ["app/src/hand-written.ts"], coverage_version: await rpc("coverage_inventory_version", [project]) })]);
      expect(await listed(R, run)).toEqual([]);
    });

    it("a proof by the evidence reviewer of that time keeps the item absent for a newly designated evidence reviewer", async () => {
      const run = await runOf("b2b2b2b2");
      await deliver("Proved delivery", "b2b2b2b2", run);
      await rpc("record_proof", [run, "pass", null, "[]", R, rid()]);
      expect(await listed(R, run)).toEqual([]);
      await db.exec(`insert into users (id, email, admitted_at) values ('${R2}', 'reviewer2@example.test', now())`);
      await rpc("add_member", [project, R2, U.stephen, rid()]);
      await rpc("designate_evidence_reviewer", [project, R2, U.stephen, rid()]);
      expect(await listed(R2, run)).toEqual([]);
    });
  });
});
