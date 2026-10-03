// T-GUI04-03 deciding evidence: AC-16 (each blocker prevents acceptance), AC-17 (only an explicit approver decision accepts; a
// changed version inherits nothing), AC-10 Gate 2 part (own-contribution review), AC-14 (old-only acceptance after supersession
// fails) and AC-18 (races and retries manufacture nothing). Spec v0.3 §6 "Gate 2 accept"; Gate 1 DEC-061.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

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
const assessAll = async (s: { submission_id: string; content_sha256: string }, actor = U.stephen) => {
  for (const c of ["AC-16", "AC-17"]) await rpc("record_assessment", [s.submission_id, s.content_sha256, c, "satisfied", `${c} checked`, actor, randomUUID()]);
};
const accept = (s: { submission_id: string; content_sha256: string }, actor = U.stephen, req = randomUUID(), sha = s.content_sha256) =>
  rpc("gate2_accept", [s.submission_id, sha, actor, req]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "Gate 2", U.stephen, randomUUID()])).package_id;
  rev = await approve(null, "v1");
});

describe("Gate 2 — accept one exact delivery", () => {
  it("AC-16: each blocker prevents acceptance — unassessed criterion, not-satisfied criterion, open blocking finding, missing attribution", async () => {
    const s = await submit();
    await expect(accept(s)).rejects.toThrow(/criterion AC-16 not yet assessed/);
    await assessAll(s);
    await rpc("record_assessment", [s.submission_id, s.content_sha256, "AC-17", "not_satisfied", "fails on retry", U.demo, randomUUID()]);
    await expect(accept(s)).rejects.toThrow(/AC-17 assessed as not satisfied/);
    await rpc("record_assessment", [s.submission_id, s.content_sha256, "AC-17", "satisfied", "fixed evidence", U.stephen, randomUUID()]);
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
    const s = await submit({ contributor: U.stephen }); await assessAll(s, U.demo);
    await expect(accept(s)).rejects.toThrow(/review required/);
    await expect(rpc("record_submission_review", [s.submission_id, s.content_sha256, "read diff", U.stephen, randomUUID()])).rejects.toThrow(/approver cannot review/);
    await expect(rpc("record_submission_review", [s.submission_id, s.content_sha256, " ", U.demo, randomUUID()])).rejects.toThrow(/what was examined/);
    const r = await rpc("resume_view", [U.demo]);
    expect(r.projects[0].waiting.map((w: any) => w.kind)).toContain("delivery_review_needed");
    await rpc("record_submission_review", [s.submission_id, s.content_sha256, "read the diff and the evidence for AC-16/17", U.demo, randomUUID()]);
    expect((await rpc("resume_view", [U.stephen])).projects[0].waiting.map((w: any) => w.kind)).toContain("accept");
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
    const pin = (db as any).pin as undefined | ((f: () => Promise<void>) => Promise<void>);
    const pinned = (f: () => Promise<void>) => (pin ? pin(f) : f());
    for (const role of ["anon", "authenticated"]) {
      await pinned(async () => {
        await db.exec(`set role ${role}`);
        try {
          await expect(db.query(`select gate2_accept($1,$2,$3,$4)`, [randomUUID(), "a".repeat(64), U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
          await expect(db.query(`select record_submission_review($1,$2,'x',$3,$4)`, [randomUUID(), "a".repeat(64), U.demo, randomUUID()])).rejects.toThrow(/permission denied/);
        } finally { await db.exec(`reset role`); }
      });
    }
  });
});
