// The migrations of the lows-fix batch D2 (sdd/plan/ops/lows-triage-2026-12-17.md, D1 migrations): one describe for each item.
// Each test states the rule that the migration adds, against the throwaway local database.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, withRollback, type Db } from "./db";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb results of the functions under test; the tests read their documented fields
type Json = Record<string, any>;
let db: Db; let project: string; let other: string; let pkg: string; let rev: Json; let otherPkg: string;
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const rid = () => randomUUID();

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  other = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('Other project', $1) returning id`, [U.stephen])).rows[0].id;
  await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2), ($1, $3, $2)`, [other, U.stephen, U.demo]);
  await db.query(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $2)`, [other, U.stephen]);
  pkg = (await rpc("create_package", [project, "P", U.stephen, rid()])).package_id;
  otherPkg = (await rpc("create_package", [other, "Q", U.stephen, rid()])).package_id;
  rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.1", criteria: [], plan: {}, tasks: [] }), U.demo, rid()]);
});

describe("sm-audit-lows class 4 (migration 0211)", () => {
  it("one current GOD holding for each user: a second current row is refused by the unique index", async () => {
    await withRollback(db, async () => {
      await db.query(`insert into god_holders (user_id, granted_by) values ($1, $1)`, [U.stephen]);
      await expect(db.query(`insert into god_holders (user_id, granted_by) values ($1, $1)`, [U.stephen])).rejects.toThrow(/god_holders_one_current/);
    });
    const ix = await db.query(`select indexname from pg_indexes where tablename = 'god_holders' and indexname like 'god_holders_%current%'`);
    expect(ix.rows.map((r) => (r as { indexname: string }).indexname)).toEqual(["god_holders_one_current"]);
  });
  it("a Gate 1 decision is never an acceptance: a Gate 1 accept is refused", async () => {
    await expect(db.query(`insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id)
      values ($1, $2, $3, 1, 'accept', $4, $5, $6)`, [project, pkg, rev.revision_id, rev.content_sha256, U.stephen, rid()])).rejects.toThrow(/decisions_gate1_not_acceptance/);
  });
  it("record_lesson refuses a package of another project and a revision of another package; a lesson of the project is recorded", async () => {
    await expect(rpc("record_lesson", [project, otherPkg, null, "x", U.demo, rid()])).rejects.toThrow(/ERR_NOT_FOUND: \[sdd:record_missing\].*package is not in this project/);
    await expect(rpc("record_lesson", [other, null, rev.revision_id, "x", U.demo, rid()])).rejects.toThrow(/ERR_NOT_FOUND: \[sdd:record_missing\].*revision is not in this project/);
    await expect(rpc("record_lesson", [other, otherPkg, rev.revision_id, "x", U.demo, rid()])).rejects.toThrow(/sdd:record_missing/);
    // the membership check stays first: an outsider learns nothing about the package
    await expect(rpc("record_lesson", [project, otherPkg, null, "x", U.outsider, rid()])).rejects.toThrow(/C-06-membership/);
    const l = await rpc("record_lesson", [project, pkg, rev.revision_id, "Reviews state what was examined", U.demo, rid()]);
    expect(l.status).toBe("proposed");
  });
});

describe("keys01-review-lows L4: ending an admission rewrites no attribution (migration 0213)", () => {
  it("end_admission keeps admitted_by; a new admission records its own admitter", async () => {
    const p = randomUUID();
    await rpc("admit_user", [p, `l4.${p.slice(0, 8)}@example.test`, U.stephen, rid()]);
    const by = async () => (await db.query<{ a: string | null; t: string | null }>(`select admitted_by a, admitted_at t from users where id = $1`, [p])).rows[0];
    expect((await by()).a).toBe(U.stephen);
    expect((await rpc("end_admission", [p, "left the team", U.stephen, rid()])).status).toBe("ended");
    expect(await by()).toEqual({ a: U.stephen, t: null });
    await rpc("admit_user", [p, `l4.${p.slice(0, 8)}@example.test`, U.stephen, rid()]);
    const again = await by(); expect(again.a).toBe(U.stephen); expect(again.t).not.toBeNull();
  });
});

describe("sm2-god-batch DB2-12: the core-write mark covers the writes only (migration 0215)", () => {
  const mark = async () => (await db.query<{ w: string }>(`select coalesce(current_setting('cyberos.core_write', true), '') as w`)).rows[0].w;
  it("after end_admission and after a refused hand_over_org_admin, the transaction carries no mark", async () => {
    const p = randomUUID();
    await rpc("admit_user", [p, `db212.${p.slice(0, 8)}@example.test`, U.stephen, rid()]);
    await withRollback(db, async () => {
      expect((await rpc("end_admission", [p, "left the team", U.stephen, rid()])).status).toBe("ended");
      expect(await mark()).toBe("");
      expect((await rpc("hand_over_org_admin", [U.stephen, U.stephen, rid()])).cause).toBe("self");
      expect(await mark()).toBe("");
    });
  });
});

describe("team01-audit2-lows: the home item reads the review condition from its one function (migration 0216)", () => {
  it("resume_view's Gate 2 item calls review_condition_met and keeps no copy of the condition", async () => {
    const src = (await db.query<{ d: string }>(`select pg_get_functiondef('resume_view(uuid)'::regprocedure) d`)).rows[0].d;
    expect(src).toContain("review_condition_met('delivery', s.id, p_actor, tc.c)");
    expect(src).not.toContain("independent_review_ok('delivery', s.id, s.content_sha256)");
    expect(src).not.toMatch(/not approver_contributed_to\(s\.id\) or own_review_present\(s\.id\)/);
  });
});

describe("db-gates-2 #2: the revision page names past reviewers and deciders by address (migration 0218)", () => {
  it("revision_view's decisions carry actor_email and its reviews reviewer_email, read from users and not from the current members", async () => {
    const r = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { t: "g2" }, policy_version: "CONST-SDD-001 v0.1", criteria: [{ id: "AC-1", text: "t", check: "c" }], plan: { t: "p" }, tasks: [{ id: "T-1", criteria: ["AC-1"] }] }), U.demo, rid()]);
    await rpc("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
    await rpc("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
    await rpc("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, rid()]);
    const v = await rpc("revision_view", [r.revision_id, U.stephen]);
    expect(v.decisions).toEqual([expect.objectContaining({ actor_id: U.stephen, actor_email: "approver.synthetic@example.test" })]);
    const src = (await db.query<{ d: string }>(`select pg_get_functiondef('revision_view(uuid, uuid, text)'::regprocedure) d`)).rows[0].d;
    expect(src).toContain("'reviewer_email', (select email from users where id = rv.reviewer_id)");
  });
});
