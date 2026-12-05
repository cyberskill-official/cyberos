// T-GOD-01 deciding evidence (Gate 1 a04a9795, DEC-051): AC-34 (every override is recorded with actor, time, rule, subject
// digest and rationale, and is visible on revision, package and project views; none is silent) and AC-35 (no override by a
// non-holder, by the service/anon role, against a mismatched digest, or for an integrity rule; revocation never rewrites
// recorded overrides). Also: grants/revocations by S only (REQ-ACC-05, DEC-045), immutability (C-32), idempotent replay (C-14).
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asUser, asRole, open, seed, U, type Db } from "./db";
import { overrideByAct } from "./god-override-step";

let db: Db; let project: string; let pkg: string; let rev: { revision_id: string; content_sha256: string };
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const content = JSON.stringify({ spec_set: { title: "GOD pkg", text: "..." }, policy_version: "CONST-SDD-001 v0.2",
  criteria: [{ id: "AC-34", text: "visible", check: "god.test" }], plan: { text: "plan" }, tasks: [{ id: "T-GOD-01" }], adr_refs: [] });
const grant = (user: string, actor = U.stephen, req = randomUUID()) => rpc("grant_god", [user, actor, req]);
const revoke = (user: string, actor = U.stephen, req = randomUUID()) => rpc("revoke_god", [user, actor, req]);
const override = (rule: string, sha: string, actor = U.stephen, req = randomUUID(), rationale = "UI-pass: exercising the override path", subject = rev.revision_id) =>
  overrideByAct(rpc, [project, rule, "revision", subject, sha, rationale, actor, req]);

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  pkg = (await rpc("create_package", [project, "GOD package", U.stephen, randomUUID()])).package_id;
  rev = await rpc("create_revision", [pkg, null, content, U.stephen, randomUUID()]);
});

describe("REQ-ACC-05 grant and revoke by S only", () => {
  it("only S grants; a non-admitted user cannot hold; grant is idempotent", async () => {
    await expect(grant(U.demo, U.demo)).rejects.toThrow(/\[god:not_owner\]/);
    await expect(grant(U.pending)).rejects.toThrow(/admitted human/);
    expect((await grant(U.stephen)).status).toBe("granted");
    expect((await grant(U.stephen)).status).toBe("unchanged");
    expect((await rpc("is_current_god", [U.stephen]))).toBe(true);
    expect((await rpc("is_current_god", [U.demo]))).toBe(false);
  });
  it("a holder cannot grant GOD to others (DEC-045)", async () => {
    // Stephen is S *and* GOD; Demo gets GOD from S, then tries to pass it on
    expect((await grant(U.demo)).status).toBe("granted");
    await expect(grant(U.outsider, U.demo)).rejects.toThrow(/\[god:not_owner\]/);
    expect((await revoke(U.demo)).status).toBe("revoked");
    expect((await rpc("is_current_god", [U.demo]))).toBe(false);
  });
});

describe("AC-35 refusals", () => {
  it("non-holder, non-member, mismatched digest, integrity rule, empty rationale, delivery subject", async () => {
    await expect(override("C-11", rev.content_sha256, U.demo)).rejects.toThrow(/\[god:not_god_holder\]/);   // refused at the proposal (T-GOD02-04a, H1)
    await grant(U.outsider);                                  // GOD but not a member of this project
    await expect(override("C-11", rev.content_sha256, U.outsider)).rejects.toThrow(/ERR_NOT_FOUND/);
    await revoke(U.outsider);
    await expect(override("C-11", "0".repeat(64))).rejects.toThrow(/ERR_STALE/);
    for (const integrity of ["C-07", "C-08", "C-14", "C-17", "C-30"])
      await expect(override(integrity, rev.content_sha256)).rejects.toThrow(/the rule code [A-Z0-9-]* is not declared/);   // no rule code of a GOD act (H1)
    await expect(override("C-11", rev.content_sha256, U.stephen, randomUUID(), "   ")).rejects.toThrow(/rationale is required/);
    await expect(overrideByAct(rpc, [project, "C-12", "delivery", randomUUID(), rev.content_sha256, "x", U.stephen, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);   // delivery subjects are submissions (0019)
    await expect(override("C-11", rev.content_sha256, U.stephen, randomUUID(), "x", randomUUID())).rejects.toThrow(/ERR_NOT_FOUND/);
  });
  it("the anon and authenticated roles cannot execute the transition functions or read holders of others", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(db, role, async () => {
        await expect(db.query(`select record_override($1,$2,$3,$4,$5,$6,$7,$8)`, [project, "C-11", "revision", rev.revision_id, rev.content_sha256, "x", U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select grant_god($1,$2,$3)`, [U.demo, U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(`select is_current_god($1)`, [U.stephen])).rejects.toThrow(/permission denied/);
      });
    }
    // authenticated reads under RLS: self-read only for holders; an outsider (not a member) sees no overrides
    await asUser(db, U.outsider, async () => {
      const seen = (await db.query<{ user_id: string }>(`select distinct user_id from god_holders`)).rows.map((r) => r.user_id);
      expect(seen).toEqual([U.outsider]);
      expect((await db.query(`select count(*)::int as n from overrides`)).rows[0]).toEqual({ n: 0 });
    });
  });
});

describe("AC-34 recorded and visible, never silent", () => {
  let id: string;
  it("records actor, time, rule, subject digest and rationale; replay returns the same record", async () => {
    const req = randomUUID();
    const o = await override("C-11", rev.content_sha256, U.stephen, req);
    expect(o.status).toBe("recorded"); id = o.override_id;
    const again = await override("C-11", rev.content_sha256, U.stephen, req);
    // C-14: retries manufacture nothing. The retried approval replays its logged answer, which carries no operation result, so the
    // override is looked up by its subject: still the one, the same id
    expect(again).toMatchObject({ status: "applied" });
    expect((await db.query<{ id: string }>(`select id from overrides where subject_id = $1`, [rev.revision_id])).rows.map((r) => r.id)).toEqual([id]);
    const row = (await db.query<any>(`select rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, created_at from overrides where id = $1`, [id])).rows[0];
    expect(row).toMatchObject({ rule_id: "C-11", subject_kind: "revision", subject_id: rev.revision_id, subject_sha256: rev.content_sha256, actor_id: U.stephen, rationale: "UI-pass: exercising the override path" });
    expect(row.created_at).toBeTruthy();
  });
  it("is visible on the revision, package and project views with counts; the closed rule list is exposed", async () => {
    const rv = await rpc("revision_view", [rev.revision_id, U.demo]);
    expect(rv.overrides).toHaveLength(1);
    expect(rv.overrides[0]).toMatchObject({ id, rule_id: "C-11", actor_email: "approver.synthetic@example.test" });
    expect(rv.override_rules).toEqual(["C-10", "C-11", "C-12", "C-26", "C-06-membership"]);
    expect(rv.is_god).toBe(false);
    const pv = await rpc("package_view", [pkg, U.demo]);
    expect(pv.overrides.map((o: any) => o.id)).toEqual([id]);
    expect(pv.revisions[0].override_count).toBe(1);
    const prj = await rpc("project_view", [project, U.stephen]);
    expect(prj.override_count).toBe(1);
    expect(prj.overrides[0].id).toBe(id);
    expect(prj.packages.find((p: any) => p.id === pkg).override_count).toBe(1);
    expect(prj.is_god).toBe(true);
  });
  it("is immutable: no update or delete even with full table privileges (C-32)", async () => {
    await expect(db.query(`update overrides set rationale = 'edited' where id = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(db.query(`delete from overrides where id = $1`, [id])).rejects.toThrow(/append-only/);
  });
  it("revoking the holder leaves recorded overrides intact and blocks new ones (REQ-ACC-05)", async () => {
    expect((await revoke(U.stephen)).status).toBe("revoked");
    expect((await db.query<{ n: number }>(`select count(*)::int as n from overrides where id = $1`, [id])).rows[0].n).toBe(1);
    // S holds GOD while S (SPEC v0.18 REQ-GOD-01, migration 0147): revoking S's own row leaves the holding as S; a revoked holder
    // who is not S is blocked (the test above and tests/god_grants.test.ts)
    expect(await rpc("is_current_god", [U.stephen])).toBe(true);
    expect((await rpc("revision_view", [rev.revision_id, U.stephen])).overrides).toHaveLength(1);
    expect((await grant(U.stephen)).status).toBe("granted");  // re-grant works; history keeps both rows
    expect((await db.query<{ n: number }>(`select count(*)::int as n from god_holders where user_id = $1`, [U.stephen])).rows[0].n).toBe(2);
  });
});
