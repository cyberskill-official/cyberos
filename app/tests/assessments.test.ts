// T-GUI04-02 deciding evidence: AC-16, assessment half (spec v0.3 REQ-J05-02; Gate 1 DEC-061). Findings, resolutions and
// per-criterion assessments are recorded against one exact submission with versioned history; an unsatisfied or unassessed
// criterion and an unresolved blocking finding are listed as acceptance blockers (Gate 2, T-GUI04-03, refuses on them).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string; let pkg: string; let sub: { submission_id: string; delivery_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" }, tasks: [{ id: "T-GUI04-02" }],
  criteria: [{ id: "AC-15", text: "form", check: "t1" }, { id: "AC-16", text: "assess", check: "t2" }] });
const assess = (c: string, verdict: string, actor = U.stephen, sha = sub.content_sha256, rationale = `${c} checked against evidence`) =>
  rpc("record_assessment", [sub.submission_id, sha, c, verdict, rationale, actor, randomUUID()]);
const blockers = () => rpc("acceptance_blockers", [sub.submission_id]);
const view = async (actor = U.stephen) => (await rpc("delivery_view", [sub.delivery_id, actor])).submissions[0];

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Assessed", U.stephen, randomUUID()])).package_id;
  const r = await rpc("create_revision", [pkg, null, content, U.demo, randomUUID()]);
  await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
  sub = await rpc("submit_delivery", [pkg, null, "Result", r.revision_id, r.content_sha256, "commit abc", null, "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-15", result: "pass", summary: "ok" }, { criterion_id: "AC-16", result: "pass", summary: "ok" }]),
    null, U.demo, randomUUID()]);
});

describe("AC-16 assessments, findings and resolutions (versioned; block acceptance until satisfied)", () => {
  it("an unassessed criterion is an acceptance blocker; the submission's own blockers are separate", async () => {
    expect(await blockers()).toEqual(["criterion AC-15 not yet assessed", "criterion AC-16 not yet assessed"]);
    expect((await view()).blockers).toEqual([]);
  });

  it("assessing every criterion satisfied clears them; re-assessing makes version 2 and keeps the history", async () => {
    await assess("AC-15", "satisfied"); await assess("AC-16", "satisfied");
    expect(await blockers()).toEqual([]);
    const r = await assess("AC-15", "not_satisfied", U.demo, sub.content_sha256, "rerun shows a failing case");
    expect(r.version).toBe(2);
    expect(await blockers()).toEqual(["criterion AC-15 assessed as not satisfied"]);
    const a = (await view()).assessments.find((x: any) => x.criterion_id === "AC-15");
    expect([a.version, a.verdict, a.versions, a.assessor]).toEqual([2, "not_satisfied", 2, "demo@cyberskill.world"]);
    await assess("AC-15", "satisfied");
    expect(await blockers()).toEqual([]);
  });

  it("a blocking finding blocks until resolved; a non-blocking one never does; reopen restores it; history is kept", async () => {
    const nb = await rpc("raise_finding", [sub.submission_id, sub.content_sha256, "non_blocking", null, "naming nit", U.demo, randomUUID()]);
    expect(nb.code).toBe("F-1"); expect(await blockers()).toEqual([]);
    const b = await rpc("raise_finding", [sub.submission_id, sub.content_sha256, "blocking", "AC-16", "assessment rationale missing for the race case", U.demo, randomUUID()]);
    expect(b.code).toBe("F-2");
    expect(await blockers()).toEqual(["blocking finding F-2 open: assessment rationale missing for the race case"]);
    await rpc("resolve_finding", [b.finding_id, "resolved", "race case added to the evidence", U.stephen, randomUUID()]);
    expect(await blockers()).toEqual([]);
    await rpc("resolve_finding", [b.finding_id, "reopened", "the added case does not cover retries", U.demo, randomUUID()]);
    expect(await blockers()).toHaveLength(1);
    await expect(rpc("resolve_finding", [b.finding_id, "reopened", "again", U.demo, randomUUID()])).rejects.toThrow(/already open/);
    await rpc("resolve_finding", [b.finding_id, "resolved", "retries now covered", U.stephen, randomUUID()]);
    await expect(rpc("resolve_finding", [b.finding_id, "resolved", "again", U.stephen, randomUUID()])).rejects.toThrow(/already resolved/);
    const f = (await view()).findings.find((x: any) => x.code === "F-2");
    expect(f.status).toBe("resolved"); expect(f.history.map((h: any) => h.status)).toEqual(["resolved", "reopened", "resolved"]);
  });

  it("exact subject and valid input are enforced; non-members are refused", async () => {
    await expect(assess("AC-15", "satisfied", U.stephen, "f".repeat(64))).rejects.toThrow(/ERR_STALE/);
    await expect(assess("AC-99", "satisfied")).rejects.toThrow(/not in the revision/);
    await expect(assess("AC-15", "maybe")).rejects.toThrow(/verdict must be/);
    await expect(assess("AC-15", "satisfied", U.stephen, sub.content_sha256, "  ")).rejects.toThrow(/rationale/);
    await expect(assess("AC-15", "satisfied", U.outsider)).rejects.toThrow(/ERR_FORBIDDEN/);
    await expect(rpc("raise_finding", [sub.submission_id, sub.content_sha256, "urgent", null, "x", U.demo, randomUUID()])).rejects.toThrow(/severity/);
    await expect(rpc("raise_finding", [sub.submission_id, sub.content_sha256, "blocking", null, "x", U.outsider, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
  });

  it("records are immutable, retries return the same answer, and nothing here accepts or changes the submission", async () => {
    const before = (await db.query<{ n: number }>(`select count(*)::int n from decisions`)).rows[0].n;
    const req = randomUUID();
    const x = await rpc("record_assessment", [sub.submission_id, sub.content_sha256, "AC-16", "satisfied", "retry check", U.stephen, req]);
    const y = await rpc("record_assessment", [sub.submission_id, sub.content_sha256, "AC-16", "satisfied", "retry check", U.stephen, req]);
    expect(y).toEqual(x);
    for (const sql of [`update assessments set verdict = 'satisfied'`, `delete from findings`, `update finding_resolutions set status = 'resolved'`]) {
      await expect(db.exec(sql)).rejects.toThrow(/immutable/);
    }
    expect((await db.query<{ n: number }>(`select count(*)::int n from decisions`)).rows[0].n).toBe(before);
    expect((await view()).content_sha256).toBe(sub.content_sha256);
  });

  it("anon and authenticated cannot execute the transitions", async () => {
    const pin = (db as any).pin as undefined | ((f: () => Promise<void>) => Promise<void>);
    const pinned = (f: () => Promise<void>) => (pin ? pin(f) : f());
    for (const role of ["anon", "authenticated"]) {
      await pinned(async () => {
        await db.exec(`set role ${role}`);
        try {
          await expect(db.query(`select record_assessment($1,$2,'AC-15','satisfied','x',$3,$4)`, [sub.submission_id, sub.content_sha256, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
          await expect(db.query(`select acceptance_blockers($1)`, [sub.submission_id])).rejects.toThrow(/permission denied/);
        } finally { await db.exec(`reset role`); }
      });
    }
  });
});
