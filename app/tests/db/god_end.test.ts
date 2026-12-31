// T-GOD02-12 (revision v0.44 item G; REQ-KEY-09, REQ-GOD-04, REQ-GOD-05; ADR-016 point 4; AC-106): a GOD change or a GOD delete that ends an
// admission or an identity ends all that end_admission and retire_service_identity end, also while SDD is off. The statement of the act
// names what ends and says that nothing comes back. Security-sensitive: access rights.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { withSessionCode } from "../_session_code";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { asRole, open, openLocalAt, seed, U, withRollback, type Db } from "../db";
import { rid, teamFixtures } from "../team-fixtures";
import { GOD_END_TEXT, GOD_OPERATIONS } from "@/domain/god";
import { termUses } from "@/ui/terms";

let db: Db; let f: ReturnType<typeof teamFixtures>; let holder: string;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const register = async (name: string, answerable = U.stephen) =>
  (await rpc("register_service_identity", [name, answerable, false, "agent", later(86_400_000), sha(randomUUID()), U.stephen, rid(), "session"])).identity_id as string;
const propose = async (op: string, codes: string[], kind: string, id: string, args: object = {}, who = holder) => {
  const [{ s }] = await q<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, kind, id, JSON.stringify(args)]);
  return rpc("propose_god_act", [op, JSON.stringify(await withSessionCode(q, op, codes, kind, id, args, who)), kind, id, s, JSON.stringify(args), null, null, who, rid()]);
};
/** A call as the application makes it. The guard of a switched-off module lets the owner of the tables write, so the test's own role proves nothing. */
const call = (fn: string, args: unknown[]) => asRole(db, "service_role", () => rpc(fn, args));
const act = async (op: string, codes: string[], kind: string, id: string, args: object = {}, who = holder) => {
  const p = await propose(op, codes, kind, id, args, who);
  return { statement: p.statement as string, ...await call("approve_god_act", [p.act_id, p.statement_sha256, who, rid()]) };
};
async function refused(fn: () => Promise<unknown>): Promise<string> {
  await db.exec("savepoint r");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint r"); return (e as Error).message; }
  await db.exec("release savepoint r");
  throw new Error("expected a refusal");
}
const APPROVER = "core:person_is_approver", REVIEWER = "core:person_is_evidence_reviewer", ANSWERABLE = "core:person_is_answerable";
const GONE = { p_fields: { admitted_at: null } };
/** The same end by three operations: a change, and the operation itself run by an act. */
const ENDS = [["god_change", ["god:not_owner"], GONE], ["end_admission", ["god:not_owner", "core:not_owner", "channel:approval_needs_session"], { p_reason: "left" }]] as const;

/** Each live right of a person or an identity, by kind. A key that is removed has no row. */
const live = async (u: string) => (await q<{ r: Record<string, number> }>(`select jsonb_build_object(
    'approver', (select count(*) from approver_assignments where user_id = $1 and effective_to is null),
    'reviewer', (select count(*) from evidence_reviewer_designations where user_id = $1 and effective_to is null),
    'memberships', (select count(*) from memberships where user_id = $1 and effective_to is null),
    'god', (select count(*) from god_holders where user_id = $1 and effective_to is null),
    'devices', (select count(*) from devices where user_id = $1 and revoked_at is null),
    'paired', (select count(*) from paired_credentials where user_id = $1 and revoked_at is null),
    'pairings', (select count(*) from pairing_authorizations where user_id = $1 and used_at is null),
    'codes', (select count(*) from pairing_codes where user_id = $1 and used_at is null),
    'tokens', (select count(*) from god_direction_tokens where (person = $1 or identity = $1) and revoked_at is null),
    'requests', (select count(*) from inference_jobs where created_by = $1 and status in ('queued', 'claimed')),
    'keys', (select count(*) from provider_keys where owner_user = $1),
    'credentials', (select count(*) from service_credentials where identity = $1 and ended_at is null)) as r`, [u]))[0].r;
const NONE = { approver: 0, reviewer: 0, memberships: 0, god: 0, devices: 0, paired: 0, pairings: 0, codes: 0, tokens: 0, requests: 0, keys: 0, credentials: 0 };
const request = async (project: string, user: string) => {
  const draft = (await q<{ id: string }>(`insert into drafts (project_id, title, created_by) values ($1, 'Draft', $2) returning id`, [project, user]))[0].id;
  const conversation = (await q<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [project, draft, user]))[0].id;
  await q(`insert into inference_jobs (project_id, conversation_id, status, request, request_sha256, request_id, created_by, expires_at)
    values ($1, $2, 'queued', '{}'::jsonb, $3, $4, $5, now() + interval '10 minutes')`, [project, conversation, "0".repeat(64), rid(), user]);
};
const token = async (identity: string, person: string) => (await rpc("create_direction_token", [identity, "session-1", later(3_600_000), sha(randomUUID()), person, rid()])).token_id as string;
/** A person who holds each right that an admission carries: approver of one project, evidence reviewer of another, and the rest. */
const everything = async (name: string) => {
  const x = await f.person(name); const other = await f.person(`Approver of the other project of ${name}`);
  const { project } = await f.project(x); const second = (await f.project(other, [x])).project; await f.designate(second, x);
  await q(`insert into devices (user_id, name, token_hash) values ($1, 'laptop', $2)`, [x, sha(randomUUID())]);
  await q(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, 'laptop', 'cli', $2, now() + interval '1 day')`, [x, sha(randomUUID())]);
  await q(`insert into pairing_authorizations (code_sha256, user_id, client, device_label, source, code_challenge, redirect_uri, expires_at)
    values ($1, $2, 'cyberos cli', 'laptop', 'cli', repeat('a', 43), 'http://127.0.0.1:5000/callback', now() + interval '5 minutes')`, [sha(randomUUID()), x]);
  await rpc("create_pairing_code", [x, rid()]);
  // a direction token for an agent that another person answers for now, so the person's admission can end
  const directed = await register(`Directed by ${name}`, x); await token(directed, x); await rpc("set_answerable_person", [directed, U.stephen, U.stephen, rid()]);
  const profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'cloud:anthropic', 'cloud', 'm-1', repeat('a', 64)) returning id`, [`c-${randomUUID()}`]))[0].id;
  await q(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by)
    values (gen_random_uuid(), $1, 'member', $2, 'anthropic', 'saved', repeat('Q', 40), repeat('R', 16), 1, $2)`, [profile, x]);
  await request(project, x); await rpc("grant_god", [x, U.stephen, rid()]);
  return { x, project, second, directed };
};
const setSdd = (s: "on" | "off") => q(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, rid()]);
const entries = async (user: string) => (await q<{ operation: string; approver_id: string }>(`select operation, approver_id from god_record where entry_kind = 'revocation' and holder_id = $1 order by seq`, [user]));

beforeAll(async () => {
  db = await open(); await seed(db); f = teamFixtures(() => db);
  holder = await f.person("Holder Person"); await rpc("grant_god", [holder, U.stephen, rid()]);
}, 120_000);
afterAll(async () => { await db.close?.(); });

describe("a GOD act that ends an admission ends all that the admission gave (REQ-KEY-09; AC-106)", () => {
  it.each(ENDS.flatMap(([op, codes, args]) => (["on", "off"] as const).map((sdd) => [op, sdd, codes, args] as const)))(
    "%s, SDD %s: every right ends, with one revocation entry", (op, sdd, codes, args) => withRollback(db, async () => {
      const { x } = await everything("Person X");
      expect(await live(x)).toEqual({ approver: 1, reviewer: 1, memberships: 2, god: 1, devices: 1, paired: 1, pairings: 1, codes: 1, tokens: 1, requests: 1, keys: 1, credentials: 0 });
      if (sdd === "off") await setSdd("off");
      expect(await act(op, [...codes, APPROVER, REVIEWER], "users", x, args)).toMatchObject({ status: "applied" });
      expect(await live(x)).toEqual(NONE);
      expect(await entries(x)).toEqual([{ operation: op, approver_id: holder }]);
      // the end names the holder of the act as the one who ended it
      expect(await q(`select distinct ended_by from memberships where user_id = $1`, [x])).toEqual([{ ended_by: holder }]);
      expect(await q(`select ended_by from evidence_reviewer_designations where user_id = $1`, [x])).toEqual([{ ended_by: holder }]);
      expect(await q(`select event, cause from provider_key_events where owner_user = $1`, [x])).toEqual([{ event: "removed", cause: "admission_ended" }]);
      expect(await q(`select status, refusal_reason from inference_jobs where created_by = $1`, [x])).toEqual([{ status: "refused", refusal_reason: "requester_not_member" }]);
    }));
  it.each(ENDS)("%s: after a new admission nothing is back, and the organization owner appoints the person again", (op, codes, args) => withRollback(db, async () => {
    const { x, project, second } = await everything("Person X");
    await act(op, [...codes, APPROVER, REVIEWER], "users", x, args);
    const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [x]);
    expect(await rpc("admit_user", [x, email, U.stephen, rid()])).toMatchObject({ status: "admitted" });
    expect(await live(x)).toEqual(NONE);
    expect((await rpc("appoint_approver", [project, x, U.stephen, rid()])).status).not.toBe("unchanged");
    expect(await live(x)).toEqual({ ...NONE, approver: 1, memberships: 1 });
    expect((await q<{ a: string }>(`select user_id as a from approver_assignments where project_id = $1 and effective_to is null`, [project])).map((r) => r.a)).toEqual([x]);
    await rpc("add_member", [second, x, (await q<{ a: string }>(`select user_id as a from approver_assignments where project_id = $1 and effective_to is null`, [second]))[0].a, rid()]);
    expect((await f.designate(second, x)).status).not.toBe("unchanged");
  }));
  it("the act names each core: code that applies: without it the act is refused with that code, and nothing ends", () => withRollback(db, async () => {
    const { x } = await everything("Person X"); await register("Agent of X", x);
    const all = ["god:not_owner", APPROVER, REVIEWER, ANSWERABLE]; const before = await live(x);
    for (const code of [APPROVER, REVIEWER, ANSWERABLE]) {
      expect(await refused(() => act("god_change", all.filter((c) => c !== code), "users", x, GONE)), code).toMatch(new RegExp(`^ERR_FORBIDDEN: \\[${code}\\] [A-Z]`));
      expect(await live(x)).toEqual(before);
    }
    expect(await act("god_change", all, "users", x, GONE)).toMatchObject({ status: "applied" });
    expect(await live(x)).toEqual(NONE);
  }));
  it.each(ENDS)("%s: an unused pairing code and a direction token of the person do not work again after a new admission", (op, codes, args) => withRollback(db, async () => {
    const { x, directed } = await everything("Person X"); const { code } = await rpc("create_pairing_code", [x, rid()]);
    const [{ t }] = await q<{ t: string }>(`select id as t from god_direction_tokens where person = $1`, [x]);
    await act(op, [...codes, APPROVER, REVIEWER], "users", x, args);
    expect(await q(`select revoked_by from god_direction_tokens where id = $1`, [t])).toEqual([{ revoked_by: holder }]);
    const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [x]);
    await rpc("admit_user", [x, email, U.stephen, rid()]); await rpc("set_answerable_person", [directed, x, U.stephen, rid()]);
    expect(await rpc("direction_token_state", [t])).toBe("revoked");
    expect(await rpc("pair_device", [code, "laptop", sha(randomUUID())])).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
  }));
  it("the ordinary ends by the organization owner end the tokens and the codes too, and name the owner", () => withRollback(db, async () => {
    const x = await f.person("Person X"); const a = await register("Agent A"); const other = await register("Agent B");
    await rpc("create_pairing_code", [x, rid()]);
    await rpc("set_answerable_person", [other, x, U.stephen, rid()]); const t1 = await token(other, x); await rpc("set_answerable_person", [other, U.stephen, U.stephen, rid()]);
    const t2 = await token(a, U.stephen); const t3 = await token(other, U.stephen);
    await call("end_admission", [x, "left", U.stephen, rid()]); await call("retire_service_identity", [a, U.stephen, rid()]);
    expect(await live(x)).toEqual(NONE); expect(await live(a)).toEqual(NONE);
    expect(await q(`select id, revoked_by from god_direction_tokens where id = any($1) and revoked_at is not null order by id`, [[t1, t2, t3]]))
      .toEqual([t1, t2].sort().map((id) => ({ id, revoked_by: U.stephen })));   // the token of the owner for the other agent stays
  }));
  it("the migration ends the tokens and the codes that are older than an end of their person or identity, and no other", async () => {
    const dir = join(process.cwd(), "supabase/migrations"); const files = readdirSync(dir).sort(); const at = files.findIndex((x) => x.endsWith("_god_end_all_tokens.sql"));
    const old = await openLocalAt(files[at - 1].slice(0, 4));
    try {
      await seed(old as unknown as Db);
      const o = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await old.query<T>(sql, p)).rows;
      const r = async (fn: string, args: unknown[]) => (await o<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
      const person = async () => { const id = randomUUID(); await o(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, `${id}@example.test`]); return id; };
      const agent = async (who: string) => (await r("register_service_identity", ["Agent", who, false, "agent", later(86_400_000), sha(rid()), U.stephen, rid(), "session"])).identity_id;
      const tok = async (a: string, who: string) => (await r("create_direction_token", [a, "s", later(3_600_000), sha(rid()), who, rid()])).token_id;
      const gone = await person(); const unknown = await person(); const stays = await person(); const kept = await agent(U.stephen); const retired = await agent(stays); const helper = await agent(U.stephen);
      const byWhom: Record<string, string | null> = {};
      for (const [who, by] of [[gone, U.stephen], [unknown, unknown], [stays, null]] as const) {
        await r("create_pairing_code", [who, rid()]); await r("set_answerable_person", [helper, who, U.stephen, rid()]); byWhom[await tok(helper, who)] = by;
      }
      await r("set_answerable_person", [helper, U.stephen, U.stephen, rid()]);
      byWhom[await tok(retired, stays)] = U.stephen;   // the one who retired it, not the person of the token
      byWhom[await tok(kept, U.stephen)] = null;
      await r("end_admission", [gone, "left", U.stephen, rid()]); await r("retire_service_identity", [retired, U.stephen, rid()]);
      await o(`update users set admitted_at = null where id = $1`, [unknown]);   // an end that no decision row names
      // an end, and then a new admission or a later change that clears `retired_at`: what is older than the end ends too, and what is newer stays
      const codes: string[] = [stays]; const holder2 = await person(); await r("grant_god", [holder2, U.stephen, rid()]);
      const apply = async (kind: string, id: string, fields: object) => {
        const args = JSON.stringify({ p_fields: fields }); const [{ s }] = await o<{ s: string }>(`select god_act_subject_sha256('god_change', $1, $2, god_operation_input('god_change', $3::jsonb, $2)) as s`, [kind, id, args]);
        const p = await r("propose_god_act", ["god_change", `["god:not_owner"]`, kind, id, s, args, null, null, holder2, rid()]); expect(await r("approve_god_act", [p.act_id, p.statement_sha256, holder2, rid()])).toMatchObject({ status: "applied" });
      };
      const forPerson = async (who: string, by: string | null) => {
        await r("set_answerable_person", [helper, who, U.stephen, rid()]); byWhom[await tok(helper, who)] = by; await r("set_answerable_person", [helper, U.stephen, U.stephen, rid()]);
      };
      const again = async (who: string) => { await o(`update users set admitted_at = now() where id = $1`, [who]); await r("create_pairing_code", [who, rid()]); codes.push(who); await forPerson(who, null); };
      const back = await person(); const twice = await person(); const byAct = await person();
      await r("create_pairing_code", [back, rid()]); await forPerson(back, U.stephen); await r("end_admission", [back, "left", U.stephen, rid()]); await again(back);
      await forPerson(twice, holder2); await r("end_admission", [twice, "left", U.stephen, rid()]); await o(`update users set admitted_at = now() where id = $1`, [twice]);
      await forPerson(twice, holder2); await apply("users", twice, { admitted_at: null }); await again(twice);   // the last end is the holder's, not the earlier one of S
      await r("create_pairing_code", [byAct, rid()]); await forPerson(byAct, holder2); await apply("users", byAct, { admitted_at: null }); await again(byAct);
      const lost = await person(); await r("end_admission", [lost, "left", U.stephen, rid()]); await o(`update users set admitted_at = now() where id = $1`, [lost]);
      await forPerson(lost, lost); await o(`update users set admitted_at = null where id = $1`, [lost]);   // the end that the records name is older than the token
      const guest = randomUUID(); await o(`insert into users (id, email) values ($1, $2)`, [guest, `${guest}@example.test`]); codes.push(guest);
      // a GOD act may give a person who is not admitted a code, so the migration leaves it
      await o(`insert into pairing_codes (code_sha256, user_id, expires_at, god_act_id) values ($1, $2, now() + interval '10 minutes', $3)`, [sha(rid()), guest, randomUUID()]);
      for (const byHolder of [false, true]) {
        const a = await agent(U.stephen); byWhom[await tok(a, U.stephen)] = byHolder ? holder2 : U.stephen;
        if (byHolder) await apply("service_identities", a, { retired_at: new Date().toISOString(), retired_by: U.stephen });
        await r("retire_service_identity", [a, U.stephen, rid()]);
        // after the holder's act this call answers "unchanged", so it is no end
        await apply("service_identities", a, { retired_at: null, retired_by: null }); byWhom[await tok(a, U.stephen)] = null;
      }
      await old.exec(readFileSync(join(dir, files[at]), "utf8"));
      expect(Object.fromEntries((await o<{ id: string; revoked_by: string | null }>(`select id, revoked_by from god_direction_tokens`)).map((x) => [x.id, x.revoked_by]))).toEqual(byWhom);
      expect((await o<{ user_id: string }>(`select user_id from pairing_codes where used_at is null`)).map((x) => x.user_id).sort()).toEqual(codes.sort());
      expect(await o(`select 1 from pg_proc where proname = 'migration_0250_patch'`)).toEqual([]);
    } finally { await old.close(); }
  });
  it("end_admission still answers with the same codes, and with SDD off as with SDD on", () => withRollback(db, async () => {
    const { x, project, second } = await everything("Person X"); const g = await register("Agent of X", x);
    const heir = await f.person("Heir Person"); const end = () => call("end_admission", [x, "left", U.stephen, rid()]);
    expect(await end()).toEqual({ status: "refused", reason: APPROVER }); await rpc("appoint_approver", [project, heir, U.stephen, rid()]);
    expect(await end()).toEqual({ status: "refused", reason: REVIEWER }); await rpc("add_member", [second, heir, (await q<{ a: string }>(`select user_id as a from approver_assignments where project_id = $1 and effective_to is null`, [second]))[0].a, rid()]); await f.designate(second, heir);
    expect(await end()).toEqual({ status: "refused", reason: ANSWERABLE }); await rpc("retire_service_identity", [g, U.stephen, rid()]);
    await setSdd("off");
    expect(await end()).toMatchObject({ status: "ended", god_revoked: true, devices_revoked: 1, credentials_revoked: 1, requests_ended: 1, keys_removed: 1 });
    expect(await live(x)).toEqual(NONE);
  }));
  it("a change of another field, a new admission time and a change outside an act end nothing", () => withRollback(db, async () => {
    const { x } = await everything("Person X"); const before = await live(x);
    await act("god_change", ["god:not_owner"], "users", x, { p_fields: { display_name: "New Name" } });
    await act("god_change", ["god:not_owner"], "users", x, { p_fields: { admitted_at: later(-3_600_000) } });
    expect(await live(x)).toEqual(before); expect(await entries(x)).toEqual([]);
  }));
  it("the organization owner keeps the override right as owner; the other rights end", () => withRollback(db, async () => {
    await q(`insert into devices (user_id, name, token_hash) values ($1, 'laptop', $2)`, [U.stephen, sha(randomUUID())]);
    const codes = ["god:not_owner", APPROVER, REVIEWER, ANSWERABLE];
    await act("god_change", codes, "users", U.stephen, GONE);
    expect(await live(U.stephen)).toEqual(NONE); expect(await rpc("is_current_god", [U.stephen])).toBe(true);
  }));
});

describe("a GOD act that ends an identity ends all that the identity had (REQ-GOD-02; AC-106)", () => {
  /** An agent with a credential, a membership, the override right, a waiting request and a direction token. */
  const agent = async (withToken = true) => {
    const a = await register("Agent A"); const approver = await f.person("Approver Person"); const { project } = await f.project(approver);
    await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]); await rpc("add_member", [project, a, U.stephen, rid()]); await request(project, a);
    if (withToken) await token(a, U.stephen);
    expect(await live(a)).toEqual({ ...NONE, memberships: 1, god: 1, tokens: withToken ? 1 : 0, requests: 1, credentials: 1 }); return a;
  };
  const RETIRE = { p_fields: { retired_at: new Date().toISOString(), retired_by: U.stephen } };
  it.each([["god_change", "on"], ["god_change", "off"], ["retire_service_identity", "on"], ["retire_service_identity", "off"]] as const)("%s, SDD %s", (op, sdd) => withRollback(db, async () => {
    const a = await agent(); if (sdd === "off") await setSdd("off");
    await act(op, op === "god_change" ? ["god:not_owner"] : ["god:not_owner", "core:not_owner", "channel:approval_needs_session"], "service_identities", a, op === "god_change" ? RETIRE : {});
    expect(await live(a)).toEqual(NONE); expect(await entries(a)).toEqual([{ operation: op, approver_id: holder }]);
    expect(await q(`select ended_by from memberships where user_id = $1`, [a])).toEqual([{ ended_by: holder }]);
    // the row brought back: nothing is back
    const [{ t }] = await q<{ t: string }>(`select id as t from god_direction_tokens where identity = $1`, [a]);
    await act("god_change", ["god:not_owner"], "service_identities", a, { p_fields: { retired_at: null, retired_by: null } });
    expect(await live(a)).toEqual(NONE); expect(await rpc("direction_token_state", [t])).toBe("revoked");
  }));
  it("a delete of the identity's row ends the rights of the account, and no act moves the row to another account", () => withRollback(db, async () => {
    const a = await agent(false);   // a row that names the identity must go before the identity's row
    for (const { id } of await q<{ id: string }>(`select id from service_credentials where identity = $1`, [a])) await act("god_delete", ["god:not_owner", "core:record_immutable"], "service_credentials", id);
    const other = (await q<{ id: string }>(`insert into users (id, email, display_name, kind) values ($1, $2, 'Other Agent', 'service') returning id`, [randomUUID(), `other.${randomUUID()}@example.test`]))[0].id;
    await db.exec("savepoint m"); await expect(act("god_change", ["god:not_owner"], "service_identities", a, { p_fields: { user_id: other } })).rejects.toThrow(/\[core:invariant\].*keeps its account/); await db.exec("rollback to savepoint m");   // 0278
    await act("god_delete", ["god:not_owner"], "service_identities", a);
    expect(await live(a)).toEqual(NONE);
  }));
});

describe("the statement of such an act (REQ-GOD-04)", () => {
  const { admission, identity } = GOD_END_TEXT;
  const parts = (s: string) => { const l = s.split("\n"); return { what: l.slice(l.indexOf("2. What will change"), l.indexOf("3. Can it be undone")), undo: l.slice(l.indexOf("3. Can it be undone")) }; };
  it("names what ends, and says that a later change gives none of it back, in the place of the note of god_change", () => withRollback(db, async () => {
    const { x } = await everything("Person X"); const a = await register("Agent A");
    const s = parts((await propose("god_change", ["god:not_owner"], "users", x, GONE)).statement);
    expect(s.what).toContain(admission.effect); expect(s.undo).toContain(admission.undo); expect(s.undo).not.toContain(GOD_OPERATIONS.god_change.undo);
    const r = parts((await propose("god_change", ["god:not_owner"], "service_identities", a, { p_fields: { retired_at: later(0), retired_by: holder } })).statement);
    expect(r.what).toContain(identity.effect); expect(r.undo).toContain(identity.undo); expect(r.undo).not.toContain(GOD_OPERATIONS.god_change.undo);
    const d = parts((await propose("god_delete", ["god:not_owner"], "service_identities", a)).statement);
    expect(d.what).toContain(identity.effect); expect(d.undo).toContain(identity.undo); expect(d.undo).toContain(GOD_OPERATIONS.god_delete.undo);
  }));
  it("says that the organization owner keeps the override right of that role, for each of the four acts, and the owner does keep it", () => withRollback(db, async () => {
    const line = GOD_END_TEXT.owner.effect; const x = await f.person("Person X"); const a = await register("Agent A"); const session = "channel:approval_needs_session";
    const statements = async (person: string, identity: string) => [await propose("god_change", ["god:not_owner"], "users", person, GONE), await propose("end_admission", ["god:not_owner", session], "users", person, { p_reason: "left" }),
      await propose("god_change", ["god:not_owner"], "service_identities", identity, { p_fields: { retired_at: later(0), retired_by: holder } }), await propose("retire_service_identity", ["god:not_owner", "core:not_owner", session], "service_identities", identity)]
      .map((p) => parts(p.statement).what.filter((l) => l === line).length);
    expect(await statements(U.stephen, a)).toEqual([1, 1, 0, 0]);
    const [o] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
    await act("god_change", ["god:not_owner", "core:range_ended_once"], "org_admins", o.id, { p_fields: { user_id: a } });
    expect(await statements(x, a)).toEqual([0, 0, 1, 1]);
    await act("retire_service_identity", ["god:not_owner", "core:not_owner", session], "service_identities", a); expect(await rpc("is_current_god", [a])).toBe(true);
  }));
  it("an act that ends nobody has none of these lines", () => withRollback(db, async () => {
    const x = await f.person("Person X"); const a = await register("Agent A"); const out = await f.person("Person Out"); await rpc("end_admission", [out, "left", U.stephen, rid()]);
    const texts = [admission.effect, admission.undo, identity.effect, identity.undo];
    for (const [kind, id, fields] of [["users", x, { display_name: "N" }], ["users", U.stephen, { display_name: "N" }], ["users", x, { admitted_at: later(-1000) }], ["users", out, { admitted_at: null }], ["service_identities", a, { name: "New Agent Name" }], ["service_identities", a, { user_id: a }]] as const) {
      const p = await propose("god_change", ["god:not_owner"], kind, id, { p_fields: fields });
      for (const t of [...texts, GOD_END_TEXT.owner.effect]) expect(p.statement.split("\n"), JSON.stringify(fields)).not.toContain(t);
      if (kind === "service_identities" || id === x) expect(p.statement).toContain(GOD_OPERATIONS.god_change.undo);
    }
  }));
  it("the lines in the database are the lines in god.ts, in plain words", async () => {
    expect(await q(`select ends, effect, undo from god_end_texts() order by ends`)).toEqual(Object.entries(GOD_END_TEXT).map(([ends, t]) => ({ ends, ...t })));
    for (const t of Object.values(GOD_END_TEXT).flatMap((x) => Object.values(x)).filter((x) => x !== null)) { expect(t).not.toMatch(/\n|GOD/); expect(termUses(t), t).toEqual([]); }
  });
  it("the text names each right that the function ends: a new write in the function needs a word in the text", () => {
    const body = (fn: string) => new RegExp(`FUNCTION public\\.${fn}\\([\\s\\S]*?AS \\$function\\$([\\s\\S]*?)\\$function\\$`).exec(readFileSync(join(__dirname, "../../supabase/schema.snapshot.sql"), "utf8"))![1].replace(/--.*$/gm, "");
    const words: Record<string, Record<string, string>> = {
      end_admission_rights: { approver_assignments: "approver and evidence reviewer roles", evidence_reviewer_designations: "evidence reviewer roles", memberships: "the memberships", god_holders: "the override right",
        devices: "paired workstations", paired_credentials: "paired CLI and MCP credentials", pairing_authorizations: "open pairing approvals", pairing_codes: "unused pairing codes", god_direction_tokens: "the direction tokens", inference_jobs: "waiting AI requests", allowance_reservations: "waiting AI requests" },
      end_identity_rights: { memberships: "its memberships", service_credentials: "its credentials", god_holders: "its override right", god_direction_tokens: "its direction tokens" } };
    for (const [fn, by] of Object.entries(words)) {
      expect([...new Set([...body(fn).matchAll(/\bupdate (\w+)\s+(?:[a-z]\s+)?set\b/g)].map((m) => m[1]))].sort(), fn).toEqual(Object.keys(by).sort());
      const text = fn === "end_admission_rights" ? admission.effect : identity.effect;
      for (const w of Object.values(by)) expect(text).toContain(w);
    }
    expect(body("end_admission_rights")).toContain("drop_provider_keys("); expect(admission.effect).toContain("own AI keys");
    expect(body("end_identity_rights")).toContain("end_revoked_requests("); expect(identity.effect).toContain("waiting AI requests");
  });
});
