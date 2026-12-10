// T-AGT01-01 deciding evidence, the database part (plan §6 rows AGT-01 and 91, the account's part; spec SPEC v0.23 §31 REQ-AGT-01,
// REQ-AGT-02, AC-AGT-01; ADR-019 point 1; migration agent_accounts). An agent account is a service identity of purpose `agent`. S or the
// project's approver adds it to a project. It is a current member there while it is not retired and has a current credential, and
// only there. Retiring it ends its memberships. It is never an approver or an evidence reviewer, never among a project's people for
// §23, and its review never counts. It gives no gate verdict, no acceptance and no GOD act's approval. ADR-016 point 1a reads
// "a current member, or holds GOD" for it. A `job` identity is as before. Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { authStandIn, asRole, open, seed, withRollback, U, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AGENT_CODES, IDENTITY_PURPOSES } from "@/domain/agents";
import { GOD_ROUTE_CODES } from "@/domain/god";
import { DomainError, fromPostgres } from "@/domain/errors";

let db: Db;
let f: ReturnType<typeof teamFixtures>;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const bool = async (sql: string, p: unknown[]) => (await q<{ b: boolean }>(`select ${sql} as b`, p))[0].b;
const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const STATEMENT = "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54).";

/** S registers an identity; `agent` by the overload, `job` by the form without the purpose (the form every caller had before).
 *  A call of the overload by position gives all nine arguments, the channel last: with eight, the form without the purpose also
 *  fits, and Postgres refuses the call as not unique. The application calls it by name. */
async function register(purpose: "agent" | "job" | null = "agent") {
  const credential = newCredential(); const name = `agent ${randomUUID().slice(0, 8)}`;
  const r = purpose === null
    ? await rpc("register_service_identity", [name, U.stephen, false, later(), credentialDigest(credential), U.stephen, rid()])
    : await rpc("register_service_identity", [name, U.stephen, false, purpose, later(), credentialDigest(credential), U.stephen, rid(), "session"]);
  return { id: r.identity_id as string, credential, r };
}
const add = (project: string, user: string, actor: string) => rpc("add_member", [project, user, actor, rid()]);
const member = (project: string, user: string) => bool(`is_current_member($1, $2)`, [project, user]);
/** The credential of `a` expired a day ago: the account has no current credential. */
const expire = async <T extends { id: string }>(a: T) => {
  await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 day' where identity = $1`, [a.id]);
  return a;
};
/** A fixture act applying in this transaction, naming `codes` and the subject, as tests/god_set_aside_sdd.test.ts writes one. */
async function applyingAct(codes: string[], kind: string, id: string) {
  const act = randomUUID();
  await q(`select set_config('cyberos.core_write', 'restore', true)`);
  await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
             state, applying_txid, approved_by, request_id)
           values ($1, $2, 'owner:fixture', 'gate2_accept', $3, $4, $5, $6, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $7)`,
    [act, U.stephen, codes, kind, id, "0".repeat(64), rid()]);
  await q(`select set_config('cyberos.core_write', '', true)`);
  await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
}
const snapshot = readFileSync(join(__dirname, "..", "supabase/schema.snapshot.sql"), "utf8");
/** The body of the one form of `fn` in the schema snapshot. */
const functionBody = (fn: string) => {
  const forms = [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?^AS \\$function\\$([\\s\\S]*?)\\$function\\$`, "gm"))];
  expect(forms.length, fn).toBe(1);
  return forms[0][1];
};
const newProject = async () => (await q<{ id: string }>(`insert into projects (name, created_by) values ('Agent', $1) returning id`, [U.stephen]))[0].id;

beforeAll(async () => {
  db = await open(); await seed(db); await authStandIn(db);
  f = teamFixtures(() => db);
}, 120_000);

describe("the purpose (ADR-019 point 1; plan §6 row 91, the account's part)", () => {
  it("the database's purposes are agents.ts's IDENTITY_PURPOSES", async () => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(c.oid) as d from pg_constraint c join pg_class t on t.oid = c.conrelid
      where t.relname = 'service_identities' and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%purpose%'`))[0].d;
    expect([...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort()).toEqual([...IDENTITY_PURPOSES].sort());
    const overload = (await q<{ d: string }>(`select pg_get_functiondef('register_service_identity(text, uuid, boolean, text, timestamptz, text, uuid, uuid, text)'::regprocedure) as d`))[0].d;
    const list = /p_purpose not in \(([^)]*)\)/.exec(overload)![1];
    expect([...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual([...IDENTITY_PURPOSES].sort());
  });
  it("the overload stores the purpose it names and answers it; the form without it registers a job identity, as before", async () => {
    const a = await register("agent"); const j = await register("job"); const old = await register(null);
    expect(a.r).toMatchObject({ status: "registered", purpose: "agent" });
    expect(j.r).toMatchObject({ status: "registered", purpose: "job" });
    expect(old.r.purpose).toBeUndefined();
    const rows = await q<{ user_id: string; purpose: string }>(`select user_id, purpose from service_identities where user_id = any($1)`, [[a.id, j.id, old.id]]);
    expect(Object.fromEntries(rows.map((r) => [r.user_id, r.purpose]))).toEqual({ [a.id]: "agent", [j.id]: "job", [old.id]: "job" });
  });
  it("a replay of the overload answers the same identity and its purpose", async () => {
    const credential = newCredential(); const requestId = rid();
    const args = ["replayed agent", U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, requestId, "session"];
    const first = await rpc("register_service_identity", args); const again = await rpc("register_service_identity", args);
    expect(again).toMatchObject({ identity_id: first.identity_id, purpose: "agent" });
    expect((await q(`select 1 from service_identities where name = 'replayed agent'`)).length).toBe(1);
  });
  it("a purpose that is neither agent nor job is refused, after the check of who is S", async () => {
    await expect(rpc("register_service_identity", ["x", U.stephen, false, "robot", later(), credentialDigest(newCredential()), U.stephen, rid(), "session"]))
      .rejects.toThrow(/\[core:input_shape\].*purpose is agent or job/);
    await expect(rpc("register_service_identity", ["x", U.stephen, false, "robot", later(), credentialDigest(newCredential()), U.demo, rid(), "session"]))
      .rejects.toThrow(/\[god:not_owner\]/);
  });
  it("the service role cannot change a purpose", async () => {
    const a = await register("agent");
    await expect(asRole(db, "service_role", () => q(`update service_identities set purpose = 'job' where user_id = $1`, [a.id]))).rejects.toThrow(/permission denied/);
  });
  it("in one transaction, the purpose of an agent registration does not reach a later registration by the form without the purpose", async () => {
    const rows = await q<{ a: { identity_id: string }; j: { identity_id: string } }>(`select
      register_service_identity('one tx agent', $1, false, 'agent', now() + interval '1 day', $2, $1, $3, 'session') as a,
      register_service_identity('one tx job', $1, false, now() + interval '1 day', $4, $1, $5) as j`,
      [U.stephen, credentialDigest(newCredential()), rid(), credentialDigest(newCredential()), rid()]);
    const purposes = await q<{ user_id: string; purpose: string }>(`select user_id, purpose from service_identities where user_id = any($1)`,
      [[rows[0].a.identity_id, rows[0].j.identity_id]]);
    expect(Object.fromEntries(purposes.map((r) => [r.user_id, r.purpose]))).toEqual({ [rows[0].a.identity_id]: "agent", [rows[0].j.identity_id]: "job" });
  });
});

describe("add_member: S or the approver adds an agent account (REQ-AGT-02)", () => {
  it("S adds an agent account to a project S is not a member of; it is then a current member, and only there", async () => {
    const project = await newProject(); const other = await newProject(); const a = await register();
    expect(await add(project, a.id, U.stephen)).toMatchObject({ status: "added", project_id: project, user_id: a.id });
    expect(await add(project, a.id, U.stephen)).toMatchObject({ status: "unchanged" });
    expect(await member(project, a.id)).toBe(true);
    expect(await member(other, a.id)).toBe(false);
    expect((await q<{ created_by: string }>(`select created_by from memberships where project_id = $1 and user_id = $2`, [project, a.id]))[0].created_by).toBe(U.stephen);
  });
  it("the project's approver adds it; a member who is not the approver and a non-member are refused as for a person", async () => {
    const approver = await f.person(); const plain = await f.person(); const outsider = await f.person();
    const { project } = await f.project(approver, [plain]);
    const a = await register(); const b = await register();
    expect(await add(project, a.id, approver)).toMatchObject({ status: "added" });
    await expect(add(project, b.id, plain)).rejects.toThrow(/\[sdd:not_approver\]/);
    await expect(add(project, b.id, outsider)).rejects.toThrow(/\[C-06-membership\]/);
  });
  it("S still adds no person to a project S is not a member of", async () => {
    const project = await newProject(); const p = await f.person();
    await expect(add(project, p, U.stephen)).rejects.toThrow(/\[C-06-membership\]/);
  });
  it("a job identity is refused [sdd:person_not_admitted]; a retired agent account and one with no current credential [agent:account_not_current], 403, with the cause (revision v0.27.6, DEC-468 A1)", async () => {
    const approver = await f.person(); const { project } = await f.project(approver);
    const j = await register("job");
    await expect(add(project, j.id, approver)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[sdd:person_not_admitted\]/);
    const retired = await register(); await rpc("retire_service_identity", [retired.id, U.stephen, rid()]);
    await expect(add(project, retired.id, approver)).rejects.toThrow(
      /^ERR_FORBIDDEN: \[agent:account_not_current\] This is refused because the agent account is retired or has no current credential\. Detail: the agent account is retired$/);
    const expired = await expire(await register());
    await expect(add(project, expired.id, approver)).rejects.toThrow(/^ERR_FORBIDDEN: \[agent:account_not_current\] .* Detail: the agent account has no current credential$/);
    // S's path for an agent account asks the same guard
    await expect(add(project, retired.id, U.stephen)).rejects.toThrow(/\[agent:account_not_current\].*Detail: the agent account is retired$/);
    expect(await q(`select 1 from memberships where user_id = any($1)`, [[j.id, retired.id, expired.id]])).toHaveLength(0);
    // the sentence is agents.ts's, and the answer is 403 with the qualified reason
    expect(AGENT_CODES.account_not_current).toBe("This is refused because the agent account is retired or has no current credential.");
    const e = await add(project, retired.id, approver).catch((x: Error) => fromPostgres(x) as DomainError);
    expect([e.status, e.reason]).toEqual([403, "agent:account_not_current"]);
  });
  it("a direct insert of a job identity's membership is still refused, by the owner and by the service role", async () => {
    const project = await newProject(); const j = await register("job");
    const insert = () => q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, j.id, U.stephen]);
    await expect(insert()).rejects.toThrow(/\[core:not_admitted\]/);
    await expect(asRole(db, "service_role", insert)).rejects.toThrow(/\[core:not_admitted\]/);
  });
  it("a direct insert of a membership of an agent account that is not current is refused [agent:account_not_current] with the cause, by the owner and by the service role", async () => {
    const project = await newProject();
    const retired = await register(); await rpc("retire_service_identity", [retired.id, U.stephen, rid()]);
    const expired = await expire(await register());
    const insert = (u: string) => () => q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, u, U.stephen]);
    for (const run of [(fn: () => Promise<unknown>) => fn(), (fn: () => Promise<unknown>) => asRole(db, "service_role", fn)]) {
      await expect(run(insert(retired.id))).rejects.toThrow(/^ERR_FORBIDDEN: \[agent:account_not_current\] .* Detail: the agent account is retired$/);
      await expect(run(insert(expired.id))).rejects.toThrow(/^ERR_FORBIDDEN: \[agent:account_not_current\] .* Detail: the agent account has no current credential$/);
    }
  });
  it("the trigger's agent:account_not_current is set aside only by an act on the membership row or on its project; an agent account is never an approver, as before", async () => {
    const project = await newProject(); const retired = await register(); await rpc("retire_service_identity", [retired.id, U.stephen, rid()]);
    await withRollback(db, async () => {
      const id = randomUUID();
      const insert = () => q(`insert into memberships (id, project_id, user_id, created_by) values ($1, $2, $3, $4)`, [id, project, retired.id, U.stephen]);
      await db.exec("savepoint a");
      await applyingAct(["agent:account_not_current"], "memberships", randomUUID());   // another row
      await expect(insert()).rejects.toThrow(/\[agent:account_not_current\]/);
      await db.exec("rollback to savepoint a");
      await db.exec("savepoint b");
      await applyingAct(["core:not_admitted"], "memberships", id);   // another code
      await expect(insert()).rejects.toThrow(/\[agent:account_not_current\]/);
      await db.exec("rollback to savepoint b");
      await db.exec("savepoint c");
      await applyingAct(["agent:account_not_current"], "projects", await newProject());   // another project (review round 2, L1)
      await expect(insert()).rejects.toThrow(/\[agent:account_not_current\]/);
      await db.exec("rollback to savepoint c");
      await db.exec("savepoint d");
      await applyingAct(["agent:account_not_current"], "projects", project);   // the row's project: a direct insert passes
      await insert();
      expect(await q(`select 1 from memberships where id = $1`, [id])).toHaveLength(1);
      await db.exec("rollback to savepoint d");
      await applyingAct(["agent:account_not_current"], "memberships", id);
      await insert();
      expect(await q(`select 1 from memberships where id = $1`, [id])).toHaveLength(1);
    });
    // the role tables keep core:not_admitted for every service identity, an agent account that is not current included
    await expect(q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $3)`, [project, retired.id, U.stephen]))
      .rejects.toThrow(/\[core:not_admitted\]/);
    await expect(q(`insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values ($1, $2, $3, $4)`, [project, retired.id, U.stephen, rid()]))
      .rejects.toThrow(/\[core:not_admitted\]/);
  });
  it("an act on the project that names agent:account_not_current lets add_member add a retired agent account; an act on another project or with another code does not (review round 1, M1)", async () => {
    const approver = await f.person(); const { project } = await f.project(approver); const other = await newProject();
    const retired = await register(); await rpc("retire_service_identity", [retired.id, U.stephen, rid()]);
    await withRollback(db, async () => {
      for (const [codes, subject] of [[["agent:account_not_current"], other], [["sdd:person_not_admitted", "core:not_admitted"], project]] as const) {
        await db.exec("savepoint s");
        await applyingAct([...codes], "projects", subject);
        await expect(add(project, retired.id, approver)).rejects.toThrow(/\[agent:account_not_current\]/);
        await db.exec("rollback to savepoint s");
      }
      await applyingAct(["agent:account_not_current"], "projects", project);
      expect(await add(project, retired.id, approver)).toMatchObject({ status: "added" });
      expect(await q(`select 1 from memberships where project_id = $1 and user_id = $2`, [project, retired.id])).toHaveLength(1);
    });
    expect(functionBody("add_member")).not.toMatch(/person_not_admitted[^\n]*retired or has no current credential/);
  });
});

describe("in the place of admission: unretired with a current credential (ADR-019 point 1)", () => {
  it("an expired credential ends its membership's effect; a new credential restores it", async () => {
    const project = await newProject(); const a = await register(); await add(project, a.id, U.stephen);
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 day' where identity = $1`, [a.id]);
    expect(await member(project, a.id)).toBe(false);
    expect(await bool(`inference_member($1, $2)`, [project, a.id])).toBe(false);
    expect(await bool(`inference_admitted($1)`, [a.id])).toBe(false);
    await rpc("rotate_service_credential", [a.id, later(), credentialDigest(newCredential()), U.stephen, rid()]);
    expect(await member(project, a.id)).toBe(true);
    expect(await bool(`inference_admitted($1)`, [a.id])).toBe(true);
  });
  it("retiring it ends its memberships in the same transaction, ended by S; it is then a member nowhere", async () => {
    const p1 = await newProject(); const p2 = await newProject(); const a = await register();
    await add(p1, a.id, U.stephen); await add(p2, a.id, U.stephen);
    await rpc("retire_service_identity", [a.id, U.stephen, rid()]);
    const rows = await q<{ effective_to: string | null; ended_by: string | null }>(`select effective_to, ended_by from memberships where user_id = $1`, [a.id]);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.effective_to !== null && r.ended_by === U.stephen)).toBe(true);
    expect(await member(p1, a.id)).toBe(false);
    expect(await member(p2, a.id)).toBe(false);
    expect(await bool(`inference_admitted($1)`, [a.id])).toBe(false);
  });
  it("while the SDD module is off, S still retires an agent account with memberships and a job identity", async () => {
    const project = await newProject(); const a = await register(); const j = await register("job"); await add(project, a.id, U.stephen);
    await q(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, rid()]);
    try {
      expect(await rpc("retire_service_identity", [a.id, U.stephen, rid()])).toMatchObject({ status: "retired" });
      expect(await rpc("retire_service_identity", [j.id, U.stephen, rid()])).toMatchObject({ status: "retired" });
      expect(await q(`select 1 from memberships where user_id = $1 and effective_to is null`, [a.id])).toHaveLength(0);
    } finally { await q(`select set_module_state('sdd', 'on', $1, $2)`, [U.stephen, rid()]); }
  });
  it("a person still needs admission", async () => {
    expect(await member((await q<{ id: string }>(`select id from projects where name = 'First project'`))[0].id, U.pending)).toBe(false);
  });
});

describe("never an approver or an evidence reviewer; never counted for §23 (REQ-AGT-01, REQ-AGT-02)", () => {
  it("appoint_approver and designate_evidence_reviewer refuse it [sdd:person_not_admitted]", async () => {
    const project = await newProject(); const a = await register(); await add(project, a.id, U.stephen);
    await expect(rpc("appoint_approver", [project, a.id, U.stephen, rid()])).rejects.toThrow(/\[sdd:person_not_admitted\]/);
    await expect(rpc("designate_evidence_reviewer", [project, a.id, U.stephen, rid()])).rejects.toThrow(/\[sdd:person_not_admitted\]/);
  });
  it("the team case counts persons only: one person and an agent account is the one-person case", async () => {
    const approver = await f.person(); const { project, pkg } = await f.project(approver);
    const a = await register(); await add(project, a.id, approver);
    const c = await rpc("project_team_case", [project]);
    expect(c).toMatchObject({ case: "one", counted: [approver] });
    expect((await rpc("team_case", [pkg])).counted).toEqual([approver]);
  });
  it("its review does not count as the other member's review (C-11 in the two-person case)", async () => {
    const approver = await f.person(); const other = await f.person(); const { project, pkg } = await f.project(approver, [other]);
    const a = await register(); await add(project, a.id, approver);
    const rev = await f.revision(pkg, approver);
    await f.review(rev, a.id);
    expect(await bool(`review_condition_met('revision', $1, $2, 'two')`, [rev.id, approver])).toBe(false);
    await expect(f.approve(rev, approver)).rejects.toThrow(/\[C-11\]/);
    // My work keeps "Review needed" for the other person until a person reviews (review M1)
    const waiting = async () => ((await rpc("resume_view", [other])).projects.find((p: { project_id: string }) => p.project_id === project)?.waiting ?? [])
      .filter((w: { kind: string }) => w.kind === "review_needed");
    expect(await waiting()).toHaveLength(1);
    await f.review(rev, other);
    expect(await waiting()).toHaveLength(0);
    expect(await bool(`review_condition_met('revision', $1, $2, 'two')`, [rev.id, approver])).toBe(true);
    // the gate's label names the person, never the agent account (review H2)
    const d = await f.approve(rev, approver);
    expect((await f.label(d.decision_id))?.reviewed_by).toEqual([other]);
  });
  it("its delivery review does not count at Gate 2 in the two-person case, and the label names persons only (review M6, H2)", async () => {
    const approver = await f.person(); const other = await f.person(); const { project, pkg } = await f.project(approver, [other]);
    await f.designate(project, other);
    const a = await register(); await add(project, a.id, approver);
    const rev = await f.revision(pkg, approver); await f.review(rev, other); await f.approve(rev, approver);
    const sub = await f.submit(pkg, rev, approver, { declared: [approver] });
    await f.assess(sub, other);
    await f.deliveryReview(sub, a.id);
    expect(await bool(`own_review_present($1)`, [sub.id])).toBe(false);
    await expect(f.accept(sub, approver)).rejects.toThrow(/\[C-11\]/);
    await f.deliveryReview(sub, other);
    const d = await f.accept(sub, approver);
    expect((await f.label(d.decision_id))?.reviewed_by).toEqual([other]);
  });
});

describe("its acts are recorded under it; it approves nothing a person must approve (AC-AGT-01)", () => {
  let approver: string; let project: string; let pkg: string; let a: { id: string };
  beforeAll(async () => {
    approver = await f.person(); ({ project, pkg } = await f.project(approver)); a = await register(); await add(project, a.id, approver);
  });
  it("it creates a package on its project, recorded under it, and is refused on another project", async () => {
    const r = await rpc("create_package", [project, "Agent package", a.id, rid()]);
    expect((await q<{ created_by: string }>(`select created_by from packages where id = $1`, [r.package_id]))[0].created_by).toBe(a.id);
    await expect(rpc("create_package", [await newProject(), "Elsewhere", a.id, rid()])).rejects.toThrow(/ERR_NOT_FOUND/);
  });
  it("it gives no Gate 1 verdict and no acceptance", async () => {
    const rev = await f.revision(pkg, approver);
    await f.independentReview(project, rev, approver);
    await expect(f.approve(rev, a.id)).rejects.toThrow(/ERR_FORBIDDEN/);
    await f.approve(rev, approver);
    const sub = await f.submit(pkg, rev, approver);
    await expect(f.accept(sub, a.id)).rejects.toThrow(/ERR_FORBIDDEN/);
  });
  it("it does not approve a GOD act", async () => {
    const holder = await f.person("Holder Person");
    await rpc("grant_god", [holder, U.stephen, rid()]);
    const decision = (await q<{ id: string }>(`select id from decisions where project_id = $1 limit 1`, [project]))[0].id;
    const act = await rpc("propose_god_act", ["god_delete", JSON.stringify(["C-26"]), "decisions", decision,
      (await q<{ s: string }>(`select god_subject_sha256('decisions', $1) as s`, [decision]))[0].s, "{}", null, null, holder, rid()]);
    expect(act).toMatchObject({ status: "proposed" });
    await expect(rpc("approve_god_act", [act.act_id, sha(act.statement), a.id, rid()])).rejects.toThrow(/\[god:/);
    expect((await q<{ state: string }>(`select state from god_acts where id = $1`, [act.act_id]))[0].state).toBe("proposed");
  });
});

describe("ADR-016 point 1a: a current member, or holds GOD (ADR-019 point 1)", () => {
  it("an agent account without GOD passes inference_member on its project only, and inference_admitted while current", async () => {
    const project = await newProject(); const other = await newProject(); const a = await register(); await add(project, a.id, U.stephen);
    expect(await bool(`inference_member($1, $2)`, [project, a.id])).toBe(true);
    expect(await bool(`inference_member($1, $2)`, [other, a.id])).toBe(false);
    expect(await bool(`inference_admitted($1)`, [a.id])).toBe(true);
  });
  it("a job identity passes only while it holds GOD, as before", async () => {
    const project = await newProject(); const j = await register("job");
    expect(await bool(`inference_member($1, $2)`, [project, j.id])).toBe(false);
    expect(await bool(`inference_admitted($1)`, [j.id])).toBe(false);
    await rpc("grant_god", [j.id, STATEMENT, U.stephen, rid(), "session"]);
    expect(await bool(`inference_member($1, $2)`, [project, j.id])).toBe(true);
    expect(await bool(`inference_admitted($1)`, [j.id])).toBe(true);
  });
});

describe("revision v0.27.6 (DEC-468 A2, part 5): an agent account's AI jobs", () => {
  /** A project with a person who is its approver, an agent account that is a member, a draft, a conversation, and a local and a
   *  cloud profile, both selected for the project. */
  async function setup() {
    const approver = await f.person(); const { project } = await f.project(approver);
    const a = await register(); await add(project, a.id, approver);
    const draft = (await rpc("create_draft", [project, "D", approver, rid()])).draft_id as string;
    const conversation = async () => (await q<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`,
      [project, draft, approver]))[0].id;
    // the local profile's tier T1 needs no attestation, so inference:identity_unattested does not answer first
    const profile = async (route: "local" | "cloud", tier: string | null = route === "local" ? "T1" : null) => {
      const id = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, $2, $3, 'm-1', true, $4) returning id`,
        [`${route} ${randomUUID().slice(0, 8)}`, route === "cloud" ? "cloud:x" : "ollama", route, tier]))[0].id;
      await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, id, approver]);
      return id;
    };
    return { project, approver, a, conversation, local: await profile("local"), cloud: await profile("cloud"), untiered: await profile("local", null) };
  }
  const request = (conv: string, profile: string | null, actor: string) =>
    rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", actor, rid()]);
  const NEEDS_GOD = /^ERR_FORBIDDEN: \[inference:agent_needs_god\] A local AI job of an agent account runs only through a GOD act that the account holds\.$/;

  it("create_inference_request refuses a local job of an agent account without GOD [inference:agent_needs_god], 403, and queues nothing", async () => {
    const s = await setup(); const conv = await s.conversation();
    await expect(request(conv, s.local, s.a.id)).rejects.toThrow(NEEDS_GOD);
    expect(await q(`select 1 from inference_jobs where conversation_id = $1`, [conv])).toHaveLength(0);
    // it comes before inference:identity_unattested: a profile that needs an attestation is refused by it too. When an act on
    // the conversation sets it aside, the same request gets inference:identity_unattested (review round 2, L3)
    await expect(request(conv, s.untiered, s.a.id)).rejects.toThrow(NEEDS_GOD);
    await withRollback(db, async () => {
      await applyingAct(["inference:agent_needs_god"], "conversations", conv);
      await expect(request(conv, s.untiered, s.a.id)).rejects.toThrow(/\[inference:identity_unattested\]/);
    });
    expect(GOD_ROUTE_CODES["inference:agent_needs_god"].sentence).toBe("A local AI job of an agent account runs only through a GOD act that the account holds.");
    const e = await request(conv, s.local, s.a.id).catch((x: Error) => fromPostgres(x) as DomainError);
    expect([e.status, e.reason]).toEqual([403, "inference:agent_needs_god"]);
  });
  it("the default profile counts as the named one; with no profile the answer is profile_unavailable, as before", async () => {
    const s = await setup();
    await q(`update project_profiles set is_default = true where project_id = $1 and profile_id = $2`, [s.project, s.local]);
    await expect(request(await s.conversation(), null, s.a.id)).rejects.toThrow(NEEDS_GOD);
    const bare = await f.project(s.approver); await add(bare.project, s.a.id, s.approver);
    const draft = (await rpc("create_draft", [bare.project, "D", s.approver, rid()])).draft_id as string;
    const conv = (await q<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [bare.project, draft, s.approver]))[0].id;
    expect(await request(conv, null, s.a.id)).toMatchObject({ status: "refused", reason: "sdd:profile_unavailable" });
  });
  it("the guard comes after the membership check: a non-member agent account is told C-06-membership (control)", async () => {
    const s = await setup(); const other = await register();
    await expect(request(await s.conversation(), s.local, other.id)).rejects.toThrow(/\[C-06-membership\]/);
  });
  it("the cloud path, a person and an agent account that holds GOD are not refused by it (control)", async () => {
    const s = await setup();
    const cloud = await request(await s.conversation(), s.cloud, s.a.id);   // no key is saved: refused by the key, never by the guard
    expect(cloud).toMatchObject({ status: "refused", reason: "sdd:key_unavailable" });
    expect(await request(await s.conversation(), s.local, s.approver)).toMatchObject({ status: "queued" });
    await rpc("grant_god", [s.a.id, STATEMENT, U.stephen, rid(), "session"]);
    expect(await request(await s.conversation(), s.local, s.a.id)).toMatchObject({ status: "queued" });
  });
  it("an act on the conversation that names inference:agent_needs_god sets it aside; one on another conversation does not", async () => {
    const s = await setup(); const conv = await s.conversation();
    await withRollback(db, async () => {
      await db.exec("savepoint a");
      await applyingAct(["inference:agent_needs_god"], "conversations", randomUUID());
      await expect(request(conv, s.local, s.a.id)).rejects.toThrow(NEEDS_GOD);
      await db.exec("rollback to savepoint a");
      await applyingAct(["inference:agent_needs_god"], "conversations", conv);
      expect(await request(conv, s.local, s.a.id)).toMatchObject({ status: "queued" });
    });
  });
  it("job_held and job_renew: an agent account that is neither a member nor a GOD holder is told the cloud way; a job identity keeps 0147's message", async () => {
    const s = await setup(); const j = await register("job");
    // a job claimed by the identity as its own connector, on a conversation of its own (one job in flight per conversation)
    const claimed = async (identity: string) => {
      const claim = randomUUID();
      const job = (await q<{ id: string }>(`insert into inference_jobs (project_id, conversation_id, status, request, request_sha256, request_id, created_by,
          identity_id, claim_id, lease_until, expires_at) values ($1, $2, 'claimed', '{}'::jsonb, $3, $4, $5, $6, $7, now() + interval '5 minutes', now() + interval '10 minutes') returning id`,
        [s.project, await s.conversation(), "0".repeat(64), rid(), s.approver, identity, claim]))[0].id;
      return { job, claim };
    };
    await q(`update memberships set effective_to = now() where project_id = $1 and user_id = $2`, [s.project, s.a.id]);   // no longer a member
    const AGENT = /^ERR_FORBIDDEN: \[god:not_god_holder\] Only a current GOD holder proposes a GOD act\. An agent account runs a cloud AI job only while it is a current member of the project or holds GOD\.$/;
    const JOB = /^ERR_FORBIDDEN: \[god:not_god_holder\] Only a current GOD holder proposes a GOD act\. An agent or service identity runs AI jobs only while it holds GOD\.$/;
    for (const [who, answer] of [[s.a.id, AGENT], [j.id, JOB]] as const) {
      const c = await claimed(who);
      await expect(q(`select job_held($1, $2, null, $3, $3)`, [c.job, c.claim, who])).rejects.toThrow(answer);
      await expect(q(`select job_renew($1, $2, null, $3, $3, 60)`, [c.job, c.claim, who])).rejects.toThrow(answer);
    }
  });
});
