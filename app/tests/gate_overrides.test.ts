// T-GOD-02 deciding evidence (Gate 1 a04a9795, DEC-051): AC-10 (a recorded GOD override of C-11 on the exact subject stands in
// for the own-contribution review), AC-09 (an override of C-10 stands in for the readiness condition; nothing else does),
// AC-18 (an override never substitutes for actor identity, subject digest, ordering or an already-decided revision; races and
// retries manufacture nothing — override + supersession ordering), AC-34 (the verdict names the override; badge data on the
// revision, package and project views). Gate 2 (SDD-GUI-04) is outside the first wave; decisions.override_id is its hook.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";
import { overrideByAct } from "./god-override-step";

let db: Db; let project: string; let pkg: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = (over: Record<string, unknown> = {}) => JSON.stringify({
  spec_set: { title: "GOD gate", text: "..." }, policy_version: "CONST-SDD-001 v0.2",
  criteria: [{ id: "AC-10", text: "override", check: "gate_overrides.test" }], plan: { text: "plan" }, tasks: [{ id: "T-GOD-02" }], adr_refs: [], ...over });
const newRev = (pred: string | null, over: Record<string, unknown> = {}, actor = U.stephen) => rpc("create_revision", [pkg, pred, content(over), actor, randomUUID()]);
const declare = (rev: string, human: string, actor = U.stephen) => rpc("declare_contribution", [rev, human, "authored", "Claude", actor, randomUUID()]);
const ready = (rev: string, sha: string, actor = U.stephen) => rpc("mark_ready", [rev, sha, actor, randomUUID()]);
const approve = (rev: string, sha: string, override: string | null = null, actor = U.stephen, req = randomUUID()) => rpc("gate1_approve", [rev, sha, actor, req, override]);
const override = (rev: string, sha: string, rule = "C-11", actor = U.stephen) => overrideByAct(rpc, [project, rule, "revision", rev, sha, `test: ${rule} on ${sha.slice(0, 8)}`, actor, randomUUID()]);
const current = async () => (await db.query<{ c: string }>(`select current_approved_revision as c from packages where id = $1`, [pkg])).rows[0].c;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "GOD gate package", U.stephen, randomUUID()])).package_id;
  await rpc("grant_god", [U.stephen, U.stephen, randomUUID()]);
});

describe("AC-10: a C-11 override on the exact subject stands in for the own-contribution review", () => {
  it("without review or override: refused; with an override of C-11 on this digest: approved, and the verdict names it", async () => {
    const r = await newRev(null); await declare(r.revision_id, U.stephen); await ready(r.revision_id, r.content_sha256);
    await expect(approve(r.revision_id, r.content_sha256)).rejects.toThrow(/review required/);
    const o = await override(r.revision_id, r.content_sha256, "C-11");
    await expect(approve(r.revision_id, r.content_sha256)).rejects.toThrow(/review required/);          // the override must be cited, never assumed
    const a = await approve(r.revision_id, r.content_sha256, o.override_id);
    expect(a).toMatchObject({ status: "approved", override_id: o.override_id, override_rule: "C-11" });
    const d = (await db.query<any>(`select override_id, verdict from decisions where id = $1`, [a.decision_id])).rows[0];
    expect(d).toEqual({ override_id: o.override_id, verdict: "approve" });
  });
  it("AC-34: the named override is badge data on the revision, package and project views", async () => {
    const cur = await current();
    const rv = await rpc("revision_view", [cur, U.demo]);
    expect(rv.decisions[0].override).toMatchObject({ rule_id: "C-11", actor_email: "approver.synthetic@example.test" });
    expect(rv.decisions[0].override.rationale).toMatch(/^test: C-11/);
    const pv = await rpc("package_view", [pkg, U.demo]);
    expect(pv.revisions.find((x: any) => x.id === cur).decision_override.rule_id).toBe("C-11");
    expect(pv.override_count).toBe(1);
    const prj = await rpc("project_view", [project, U.demo]);
    expect(prj.packages.find((p: any) => p.id === pkg).decision_override.rule_id).toBe("C-11");
    expect(prj.override_count).toBe(1);
  });
});

describe("AC-09: only an override of C-10 stands in for the readiness condition", () => {
  it("a draft with blockers is approved only with a C-10 override; a C-11 override does not unlock readiness", async () => {
    const cur = await current();
    const r = await newRev(cur, { criteria: [{ id: "AC-09", text: "no check" }] }, U.demo);   // blocker: criterion without a deciding check; Demo authored (no C-11 need)
    await declare(r.revision_id, U.demo, U.demo);
    expect((await ready(r.revision_id, r.content_sha256)).status).toBe("blocked");
    await expect(approve(r.revision_id, r.content_sha256)).rejects.toThrow(/not ready \(status draft\)/);
    const wrong = await override(r.revision_id, r.content_sha256, "C-11");
    await expect(approve(r.revision_id, r.content_sha256, wrong.override_id)).rejects.toThrow(/not ready \(status draft\)/);
    const o = await override(r.revision_id, r.content_sha256, "C-10");
    const a = await approve(r.revision_id, r.content_sha256, o.override_id);
    expect(a).toMatchObject({ status: "approved", override_rule: "C-10", superseded_revision_id: cur });
    expect((await db.query<{ s: string }>(`select status as s from package_revisions where id = $1`, [r.revision_id])).rows[0].s).toBe("approved");
  });
  it("an override of a rule this gate does not check (C-12, C-26, C-06-membership) is refused when cited", async () => {
    const cur = await current();
    const r = await newRev(cur, { plan: { text: "c12" } }, U.demo); await declare(r.revision_id, U.demo, U.demo); await ready(r.revision_id, r.content_sha256);
    for (const rule of ["C-12", "C-26", "C-06-membership"]) {
      const o = await override(r.revision_id, r.content_sha256, rule);
      await expect(approve(r.revision_id, r.content_sha256, o.override_id)).rejects.toThrow(/does not apply to this gate/);
    }
    expect((await approve(r.revision_id, r.content_sha256)).status).toBe("approved");      // plain approval still works
  });

  // REQ-J05-09 (AC-62, T-STATE01-06): the two rules no gate honours may still be recorded by direct request; neither changes Gate 1
  it("C-26 and C-06-membership recorded by direct request change no Gate 1 outcome, cited or not", async () => {
    const cur = await current();
    const r = await newRev(cur, { plan: { text: "unhonoured" } }); await declare(r.revision_id, U.stephen); await ready(r.revision_id, r.content_sha256);
    for (const rule of ["C-26", "C-06-membership"]) {
      const o = await override(r.revision_id, r.content_sha256, rule);
      expect(o.status).toBe("recorded");
      await expect(approve(r.revision_id, r.content_sha256)).rejects.toThrow(/review required/);
      await expect(approve(r.revision_id, r.content_sha256, o.override_id)).rejects.toThrow(/does not apply to this gate/);
    }
    expect(await current()).toBe(cur);
    expect((await db.query<{ n: number }>(`select count(*)::int n from decisions where revision_id = $1`, [r.revision_id])).rows[0].n).toBe(0);
  });
});

describe("AC-18: an override never substitutes for actor, digest, ordering or an existing decision", () => {
  it("wrong actor, wrong digest, override recorded on another revision, unknown override", async () => {
    const cur = await current();
    const r = await newRev(cur, { plan: { text: "ac18" } }); await declare(r.revision_id, U.stephen); await ready(r.revision_id, r.content_sha256);
    const o = await override(r.revision_id, r.content_sha256, "C-11");
    await expect(approve(r.revision_id, r.content_sha256, o.override_id, U.demo)).rejects.toThrow(/not the current designated approver/);
    await expect(approve(r.revision_id, "0".repeat(64), o.override_id)).rejects.toThrow(/ERR_STALE: subject digest/);
    const other = await newRev(cur, { plan: { text: "other" } }); await declare(other.revision_id, U.stephen); await ready(other.revision_id, other.content_sha256);
    await expect(approve(other.revision_id, other.content_sha256, o.override_id)).rejects.toThrow(/recorded on a different subject/);
    await expect(approve(other.revision_id, other.content_sha256, randomUUID())).rejects.toThrow(/override not found/);
    // revoking the holder afterwards does not invalidate the recorded override for the verdict (REQ-ACC-05)
    await rpc("revoke_god", [U.stephen, U.stephen, randomUUID()]);
    expect((await approve(r.revision_id, r.content_sha256, o.override_id)).status).toBe("approved");
    await rpc("grant_god", [U.stephen, U.stephen, randomUUID()]);
    // 'other' built on the same base and is now stale: an override does not rescue ordering
    const o2 = await override(other.revision_id, other.content_sha256, "C-11");
    await expect(approve(other.revision_id, other.content_sha256, o2.override_id)).rejects.toThrow(/newer approved revision exists/);
  });
  it("race: approve-with-override vs plain approve on sibling revisions → exactly one supersedes; the loser is stale; retries return the one decision", async () => {
    const cur = await current();
    const a = await newRev(cur, { plan: { text: "sibling A (Stephen, overridden review)" } }); await declare(a.revision_id, U.stephen); await ready(a.revision_id, a.content_sha256);
    const b = await newRev(cur, { plan: { text: "sibling B (Demo)" } }, U.demo); await declare(b.revision_id, U.demo, U.demo); await ready(b.revision_id, b.content_sha256);
    const o = await override(a.revision_id, a.content_sha256, "C-11");
    const reqA = randomUUID(), reqB = randomUUID();
    const results = await Promise.allSettled([approve(a.revision_id, a.content_sha256, o.override_id, U.stephen, reqA), approve(b.revision_id, b.content_sha256, null, U.stephen, reqB)]);
    const ok = results.filter((x) => x.status === "fulfilled") as PromiseFulfilledResult<any>[];
    const ko = results.filter((x) => x.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1); expect(ko).toHaveLength(1);
    expect(String(ko[0].reason)).toMatch(/newer approved revision exists/);
    const winner = ok[0].value; expect(winner.status).toBe("approved"); expect(winner.superseded_revision_id).toBe(cur);
    expect(await current()).toBe(winner.revision_id);
    // the same override cited again on the same revision: idempotent replay of the one decision, nothing manufactured
    const again = await approve(winner.revision_id, winner.subject_sha256, winner.revision_id === a.revision_id ? o.override_id : null, U.stephen, winner.revision_id === a.revision_id ? reqA : reqB);
    expect(again.decision_id).toBe(winner.decision_id);
    const fresh = await approve(winner.revision_id, winner.subject_sha256, null);
    expect(fresh).toMatchObject({ status: "already_decided", decision_id: winner.decision_id });
    expect((await db.query<{ n: number }>(`select count(*)::int as n from decisions where revision_id in ($1, $2)`, [a.revision_id, b.revision_id])).rows[0].n).toBe(1);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from package_revisions where id = $1 and status = 'superseded'`, [cur])).rows[0].n).toBe(1);
  });
  it("the 4-argument call shape (no override) still works and records no override", async () => {
    const cur = await current();
    const r = await newRev(cur, { plan: { text: "plain" } }, U.demo); await declare(r.revision_id, U.demo, U.demo); await ready(r.revision_id, r.content_sha256);
    const a = (await db.query<{ r: any }>(`select gate1_approve($1,$2,$3,$4) as r`, [r.revision_id, r.content_sha256, U.stephen, randomUUID()])).rows[0].r;
    expect(a).toMatchObject({ status: "approved", override_id: null, override_rule: null });
  });
});

describe("an override is a GOD act with the statement (REQ-J05-04; revision v0.26.5; T-GOD02-04a review round 1, H1)", () => {
  it("record_override called outside an applying act on its project is refused and records nothing", async () => {
    const cur = await current();
    const r = await newRev(cur, { plan: { text: "direct" } }); await declare(r.revision_id, U.stephen); await ready(r.revision_id, r.content_sha256);
    const before = (await db.query<{ n: number }>(`select count(*)::int as n from overrides`)).rows[0].n;
    await expect(rpc("record_override", [project, "C-11", "revision", r.revision_id, r.content_sha256, "direct", U.stephen, randomUUID()]))
      .rejects.toThrow(/\[god:statement_not_approved\].*An override is recorded only by a GOD act on its project\./);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from overrides`)).rows[0].n).toBe(before);
    // the act proposed but not approved: still no override, and the act stays proposed
    const digest = await rpc("god_subject_sha256", ["projects", project]);
    const p = await rpc("propose_god_act", ["record_override", JSON.stringify(["C-11"]), "projects", project, digest, JSON.stringify({ p_rule: "C-11",
      p_subject_kind: "revision", p_subject_id: r.revision_id, p_subject_sha256: r.content_sha256, p_rationale: "by act" }), null, null, U.stephen, randomUUID()]);
    expect(p.statement).toEqual(expect.any(String));
    expect((await db.query<{ n: number }>(`select count(*)::int as n from overrides`)).rows[0].n).toBe(before);
    const a = await rpc("approve_god_act", [p.act_id, p.statement_sha256, U.stephen, randomUUID()]);
    expect(a).toMatchObject({ status: "applied", result: { status: "recorded", rule_id: "C-11", subject_id: r.revision_id } });
    expect((await db.query<{ e: string }>(`select operation as e from god_record where seq = $1`, [a.entry_seq])).rows[0].e).toBe("record_override");
  });
});
