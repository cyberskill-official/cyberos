// T-AGT01-01 deciding evidence, the database part (plan §6 rows AGT-01 and 91, the account's part; spec SPEC v0.23 §31 REQ-AGT-01,
// REQ-AGT-02, AC-AGT-01; ADR-019 point 1; migration agent_accounts). An agent account is a service identity of purpose `agent`. S or the
// project's approver adds it to a project. It is a current member there while it is not retired and has a current credential, and
// only there. Retiring it ends its memberships. It is never an approver or an evidence reviewer, never among a project's people for
// §23, and its review never counts. It gives no gate verdict, no acceptance and no GOD act's approval. ADR-016 point 1a reads
// "a current member, or holds GOD" for it. A `job` identity is as before. Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { AUTH_STAND_IN, asRole, open, seed, U, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { IDENTITY_PURPOSES } from "@/domain/agents";

let db: Db;
let f: ReturnType<typeof teamFixtures>;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const bool = async (sql: string, p: unknown[]) => (await q<{ b: boolean }>(`select ${sql} as b`, p))[0].b;
const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const STATEMENT = "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54).";

/** S registers an identity; `agent` by the overload, `job` by the form without the purpose (the form every caller had before). */
async function register(purpose: "agent" | "job" | null = "agent") {
  const credential = newCredential(); const name = `agent ${randomUUID().slice(0, 8)}`;
  const r = purpose === null
    ? await rpc("register_service_identity", [name, U.stephen, false, later(), credentialDigest(credential), U.stephen, rid()])
    : await rpc("register_service_identity", [name, U.stephen, false, purpose, later(), credentialDigest(credential), U.stephen, rid()]);
  return { id: r.identity_id as string, credential, r };
}
const add = (project: string, user: string, actor: string) => rpc("add_member", [project, user, actor, rid()]);
const member = (project: string, user: string) => bool(`is_current_member($1, $2)`, [project, user]);
const newProject = async () => (await q<{ id: string }>(`insert into projects (name, created_by) values ('Agent', $1) returning id`, [U.stephen]))[0].id;

beforeAll(async () => {
  db = await open(); await seed(db); await db.exec(AUTH_STAND_IN);
  f = teamFixtures(() => db);
}, 120_000);

describe("the purpose (ADR-019 point 1; plan §6 row 91, the account's part)", () => {
  it("the database's purposes are agents.ts's IDENTITY_PURPOSES", async () => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(c.oid) as d from pg_constraint c join pg_class t on t.oid = c.conrelid
      where t.relname = 'service_identities' and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%purpose%'`))[0].d;
    expect([...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort()).toEqual([...IDENTITY_PURPOSES].sort());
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
    const args = ["replayed agent", U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, requestId];
    const first = await rpc("register_service_identity", args); const again = await rpc("register_service_identity", args);
    expect(again).toMatchObject({ identity_id: first.identity_id, purpose: "agent" });
    expect((await q(`select 1 from service_identities where name = 'replayed agent'`)).length).toBe(1);
  });
  it("a purpose that is neither agent nor job is refused; the service role cannot change one; the setting does not reach a later registration", async () => {
    await expect(rpc("register_service_identity", ["x", U.stephen, false, "robot", later(), credentialDigest(newCredential()), U.stephen, rid()]))
      .rejects.toThrow(/\[core:input_shape\].*purpose is agent or job/);
    const a = await register("agent");
    await expect(asRole(db, "service_role", () => q(`update service_identities set purpose = 'job' where user_id = $1`, [a.id]))).rejects.toThrow(/permission denied/);
    expect((await register(null)).r.identity_id).toBeTruthy();
    expect((await q<{ purpose: string }>(`select purpose from service_identities order by created_at desc limit 1`))[0].purpose).toBe("job");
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
  it("a job identity, a retired agent account and one with no current credential are refused [sdd:person_not_admitted]", async () => {
    const approver = await f.person(); const { project } = await f.project(approver);
    const j = await register("job");
    await expect(add(project, j.id, approver)).rejects.toThrow(/\[sdd:person_not_admitted\]/);
    const retired = await register(); await rpc("retire_service_identity", [retired.id, U.stephen, rid()]);
    await expect(add(project, retired.id, approver)).rejects.toThrow(/\[sdd:person_not_admitted\].*retired or has no current credential/);
    const expired = await register();
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 day' where identity = $1`, [expired.id]);
    await expect(add(project, expired.id, approver)).rejects.toThrow(/\[sdd:person_not_admitted\].*retired or has no current credential/);
    expect(await q(`select 1 from memberships where user_id = any($1)`, [[j.id, retired.id, expired.id]])).toHaveLength(0);
  });
  it("a direct insert of a job identity's membership is still refused, whoever writes it", async () => {
    const project = await newProject(); const j = await register("job");
    await expect(q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, j.id, U.stephen]))
      .rejects.toThrow(/\[core:not_admitted\]/);
  });
});

describe("in the place of admission: unretired with a current credential (ADR-019 point 1)", () => {
  it("an expired credential ends its membership's effect; a new credential restores it", async () => {
    const project = await newProject(); const a = await register(); await add(project, a.id, U.stephen);
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 day' where identity = $1`, [a.id]);
    expect(await member(project, a.id)).toBe(false);
    expect(await bool(`inference_member($1, $2)`, [project, a.id])).toBe(false);
    await rpc("rotate_service_credential", [a.id, later(), credentialDigest(newCredential()), U.stephen, rid()]);
    expect(await member(project, a.id)).toBe(true);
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
    await f.review(rev, other);
    expect(await bool(`review_condition_met('revision', $1, $2, 'two')`, [rev.id, approver])).toBe(true);
  });
});

describe("its acts are recorded under it; it approves nothing a person must approve (AC-AGT-01)", () => {
  let approver: string; let project: string; let pkg: string; let a: { id: string };
  beforeAll(async () => {
    approver = await f.person(); ({ project, pkg } = await f.project(approver)); a = await register(); await add(project, a.id, approver);
  });
  it("it creates a package revision on its project, recorded under it, and is refused on another project", async () => {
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
    await rpc("grant_god", [j.id, STATEMENT, U.stephen, rid()]);
    expect(await bool(`inference_member($1, $2)`, [project, j.id])).toBe(true);
    expect(await bool(`inference_admitted($1)`, [j.id])).toBe(true);
  });
});
