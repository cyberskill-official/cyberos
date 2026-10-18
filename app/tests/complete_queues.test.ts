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

let sub: Record<string, string>; let deliveryHref: string;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  await db.exec(`insert into users (id, email, admitted_at) values ('${R}', 'reviewer@cyberskill.world', now())`);
  await rpc("add_member", [project, R, U.stephen, rid()]);
  await rpc("designate_evidence_reviewer", [project, R, U.stephen, rid()]);
  pkg = (await rpc("create_package", [project, "Queues", U.stephen, rid()])).package_id;
  const rev = await readyRev(pkg, "approved");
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

  it("the evidence reviewer sees each run awaiting a proof (not their own); a proof removes it", async () => {
    const contract = await rpc("create_generation_contract", [project, null, "gen-q", "e".repeat(64), JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]),
      JSON.stringify({}), JSON.stringify({}), JSON.stringify([]), JSON.stringify([{ check: "c", criterion: "AC-47" }]), U.demo, rid()]);
    const run = await rpc("record_run_manifest", [contract.contract_id, contract.contract_sha256, "clean-regeneration", JSON.stringify({}), JSON.stringify({}),
      JSON.stringify([{ ref: "spec.md", sha256: "a".repeat(64) }]), JSON.stringify({}), "agent", "env", JSON.stringify({}), "deadbeef",
      JSON.stringify({ "x.ts": "d".repeat(64) }), JSON.stringify([{ check: "c", criterion: "AC-47", outcome: "pass", evidence: "r" }]), JSON.stringify([]), JSON.stringify([]), U.demo, rid()]);
    const [w] = await ofKind(R, "proof");
    expect(w.label).toContain(run.run_manifest_id.slice(0, 8)); expect(w.href).toBe(`/projects/${project}/coverage`);
    expect(await ofKind(U.demo, "proof")).toEqual([]);                   // the run's creator cannot prove it
    await rpc("record_proof", [run.run_manifest_id, "pass", null, "[]", R, rid()]);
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
});
