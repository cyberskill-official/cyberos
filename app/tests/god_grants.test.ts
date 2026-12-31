// T-GOD02-02 deciding evidence, the database part (plan §6 row GOD-01; spec SPEC v0.18 REQ-GOD-01 to REQ-GOD-03, AC-GOD-01; ADR-016
// points 1 and 2; migration 0147): S grants GOD to a person and to a service identity, the identity's grant refused without the
// standing statement and recorded with its digest, each grant and revocation one entry of the GOD record; a holder who is not S
// grants and revokes nothing, `[god:not_owner]`; ending a holder's admission and retiring a holding identity each add a revocation
// entry; rotating a holder's credential adds a `credential` entry, the holding unchanged; S holds GOD while S, and after a handover
// the new S holds it with no grant and the outgoing owner keeps it until revoked, each an entry; an owner recovery ends every other
// holding, each a revocation entry (REQ-DIST-15, AC-65; revision v0.29, T-GOD03-02). The identity is a users row of kind `service` that is never admitted, never in the
// waiting list or the people lists, never S and in no membership or role, whoever writes the row (L8); the service role writes no
// holding row (L7); the refusals an identity meets for being neither S nor admitted carry declared codes, raised or answered as a
// status's reason (M3). The GOD act's refusals (AC-GOD-01's act part) come with T-GOD02-03.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { asRole, open, seed, U, type Db } from "./db";
import { credentialDigest, newCredential } from "@/domain/identities";
import { GOD_CODES, GOD_CORE_CODES, GOD_HOLDING_STATES, GOD_STANDING_RISKS, isGodCoreCode, SERVICE_CREDENTIAL_STATES } from "@/domain/god";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
let db: Db;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
const rpc = async (fn: string, args: unknown[]) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: any }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;   // eslint-disable-line @typescript-eslint/no-explicit-any
};
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const STATEMENT = "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54).";
/** The statement that the grant keeps: the words, then the two risks that the application adds (T-GOD03-06). */
const FULL = `${STATEMENT}\n\n- ${GOD_STANDING_RISKS.lockOut}\n- ${GOD_STANDING_RISKS.auditLoss}`;
const NOT_OWNER = /\[god:not_owner\] Only the organization owner grants or revokes GOD/;
let head = 0;
/** The entries appended since the last call, oldest first. */
async function entries() {
  const rows = await q<{ seq: string; entry_kind: string; operation: string; holder_id: string; holder_kind: string; granter_id: string | null;
    approver_id: string; subject_kind: string; subject_id: string; statement: string | null; statement_sha256: string | null }>(
    `select seq, entry_kind, operation, holder_id, holder_kind, granter_id, approver_id, subject_kind, subject_id, statement, statement_sha256
       from god_record where seq > $1 order by seq`, [head]);
  if (rows.length) head = Number(rows[rows.length - 1].seq);
  return rows;
}
async function register(o: { name?: string; unattended?: boolean; expires?: string; actor?: string } = {}) {
  const credential = newCredential();
  const r = await rpc("register_service_identity", [o.name ?? `agent ${randomUUID().slice(0, 8)}`, U.stephen, o.unattended ?? false,
    o.expires ?? later(), credentialDigest(credential), o.actor ?? U.stephen, randomUUID()]);
  return { id: r.identity_id as string, credential, r };
}
const resolve = async (credential: string) => (await q<{ identity: string; usable: boolean }>(
  `select identity, usable from resolve_service_credential($1)`, [credentialDigest(credential)]))[0];

// Supabase provides auth.users and auth.identities; PGlite gets the stand-in tests/api/owner_handover.test.ts uses
const ids: string[] = [];
async function person(admitted = true) {
  const id = randomUUID(); const email = `p.${id.slice(0, 8)}@god-grants.example.test`; ids.push(id);
  await q(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [id, email]);
  await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
    [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
  await q(`insert into users (id, email, admitted_at) values ($1, $2, ${admitted ? "now()" : "null"})`, [id, email]);
  return id;
}

beforeAll(async () => {
  db = await open(); await seed(db);
  if (!REMOTE) await db.exec(`
    create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
      is_anonymous boolean not null default false, role text default 'authenticated', encrypted_password text);
    create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
      user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null)`);
  await entries();
});
afterAll(async () => { if (REMOTE && ids.length) await q(`delete from auth.users where id = any($1::uuid[])`, [ids]); });

describe("AC-GOD-01: S grants GOD to a person and to a service identity, each one entry", () => {
  it("the person's grant, then the identity's: refused without the standing statement, recorded with it and its digest", async () => {
    const p = await person(); const { id } = await register({ name: "nightly agent" });
    await entries();
    expect((await rpc("grant_god", [p, U.stephen, randomUUID()])).status).toBe("granted");
    // without the statement, by either form, the grant to the identity is refused naming the rule, and nothing is written
    await expect(rpc("grant_god", [id, U.stephen, randomUUID()])).rejects.toThrow(/\[god:standing_statement_missing\]/);
    await expect(rpc("grant_god", [id, "   ", U.stephen, randomUUID(), "session"])).rejects.toThrow(/\[god:standing_statement_missing\]/);
    expect(GOD_CODES.standing_statement_missing.sentence).toMatch(/^A grant of GOD to an agent or service identity needs the standing statement/);
    const g = await rpc("grant_god", [id, STATEMENT, U.stephen, randomUUID(), "session"]);
    expect(g).toMatchObject({ status: "granted", standing_statement_sha256: sha(FULL) });
    const e = await entries();
    expect(e.map((x) => [x.entry_kind, x.operation, x.holder_id, x.holder_kind, x.granter_id, x.approver_id])).toEqual([
      ["grant", "grant_god", p, "person", U.stephen, U.stephen],
      ["grant", "grant_god", id, "service", U.stephen, U.stephen],
    ]);
    expect([e[0].statement, e[0].statement_sha256]).toEqual([null, null]);
    expect([e[1].statement, e[1].statement_sha256]).toEqual([FULL, sha(FULL)]);
    expect((await q(`select standing_statement, standing_statement_sha256 from god_holders where user_id = $1 and effective_to is null`, [id]))[0])
      .toEqual({ standing_statement: FULL, standing_statement_sha256: sha(FULL) });
    // the statement is for an identity: a person's grant with one is refused
    await expect(rpc("grant_god", [await person(), STATEMENT, U.stephen, randomUUID(), "session"])).rejects.toThrow(/goes with a grant to an agent or service identity/);
    // the role list names both and marks the identity as an agent
    const v = await rpc("org_admin_view", [U.stephen]);
    expect(v.users.find((u: { user_id: string }) => u.user_id === p)).toMatchObject({ is_god: true });
    expect(v.identities.find((i: { user_id: string }) => i.user_id === id)).toMatchObject({ name: "nightly agent", kind: "agent", is_god: true,
      standing_statement_sha256: sha(FULL) });
    // S revokes the identity: at its next request it holds nothing, and the revocation is one more entry
    expect((await rpc("revoke_god", [id, U.stephen, randomUUID()])).status).toBe("revoked");
    expect(await rpc("is_current_god", [id])).toBe(false);
    expect((await entries()).map((x) => [x.entry_kind, x.operation, x.holder_id, x.granter_id, x.approver_id]))
      .toEqual([["revocation", "revoke_god", id, U.stephen, U.stephen]]);
  });
  it("a holder who is not S grants nothing and revokes nobody's holding, S's included: [god:not_owner], nothing written", async () => {
    const holder = await person(); const other = await person();
    await rpc("grant_god", [holder, U.stephen, randomUUID()]); await rpc("grant_god", [other, U.stephen, randomUUID()]);
    await entries();
    await expect(rpc("grant_god", [await person(), holder, randomUUID()])).rejects.toThrow(NOT_OWNER);
    const { id } = await register();
    await expect(rpc("grant_god", [id, STATEMENT, holder, randomUUID(), "session"])).rejects.toThrow(NOT_OWNER);
    await expect(rpc("revoke_god", [other, holder, randomUUID()])).rejects.toThrow(NOT_OWNER);
    await expect(rpc("revoke_god", [U.stephen, holder, randomUUID()])).rejects.toThrow(NOT_OWNER);
    expect(await entries()).toEqual([]);
    expect(await rpc("is_current_god", [other])).toBe(true);
    expect(await rpc("is_current_god", [U.stephen])).toBe(true);
    expect(GOD_CODES.not_owner.sentence).toBe("Only the organization owner grants or revokes GOD.");
  });
  it("S holds GOD while S, with no row; revoking S ends only a row of S's own", async () => {
    expect(await rpc("is_current_god", [U.stephen])).toBe(true);
    expect((await rpc("revoke_god", [U.stephen, U.stephen, randomUUID()])).status).toMatch(/^(revoked|unchanged)$/);
    expect(await rpc("is_current_god", [U.stephen])).toBe(true);
    await entries();
  });
});

describe("the identity's credential and retirement (REQ-GOD-01, REQ-GOD-02)", () => {
  it("rotation ends the old credential at once; for a holder it is a `credential` entry and the holding stays", async () => {
    const { id, credential } = await register({ name: "rotating agent" });
    await rpc("grant_god", [id, STATEMENT, U.stephen, randomUUID(), "session"]); await entries();
    expect(await resolve(credential)).toEqual({ identity: id, usable: true });
    const next = newCredential();
    const r = await rpc("rotate_service_credential", [id, later(60), credentialDigest(next), U.stephen, randomUUID()]);
    expect(r).toMatchObject({ status: "rotated", identity_id: id });
    expect(await resolve(credential)).toEqual({ identity: id, usable: false });   // ended at once
    expect(await resolve(next)).toEqual({ identity: id, usable: true });
    const e = await entries();
    expect(e.map((x) => [x.entry_kind, x.operation, x.holder_id, x.holder_kind, x.granter_id, x.approver_id, x.subject_kind, x.subject_id]))
      .toEqual([["credential", "rotate_service_credential", id, "service", U.stephen, U.stephen, "service_credentials", r.credential_id]]);
    expect(await rpc("is_current_god", [id])).toBe(true);
    expect((await q(`select count(*)::int as n from god_holders where user_id = $1`, [id]))[0]).toEqual({ n: 1 });
    // a rotation of an identity that holds nothing adds no entry
    const plain = await register(); await entries();
    await rpc("rotate_service_credential", [plain.id, later(), credentialDigest(newCredential()), U.stephen, randomUUID()]);
    expect(await entries()).toEqual([]);
  });
  it("an expired credential and a retired identity's are refused; retiring a holder ends the holding, a revocation entry", async () => {
    const short = await register();
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 second' where identity = $1`, [short.id]);
    expect(await resolve(short.credential)).toEqual({ identity: short.id, usable: false });
    const { id, credential } = await register({ name: "retiring agent" });
    await rpc("grant_god", [id, STATEMENT, U.stephen, randomUUID(), "session"]); await entries();
    expect(await rpc("retire_service_identity", [id, U.stephen, randomUUID()])).toEqual({ status: "retired", identity_id: id, god_revoked: true });
    expect(await resolve(credential)).toEqual({ identity: id, usable: false });
    expect(await rpc("is_current_god", [id])).toBe(false);
    expect((await entries()).map((x) => [x.entry_kind, x.operation, x.holder_id, x.granter_id, x.approver_id]))
      .toEqual([["revocation", "retire_service_identity", id, U.stephen, U.stephen]]);
    await expect(rpc("rotate_service_credential", [id, later(), credentialDigest(newCredential()), U.stephen, randomUUID()])).rejects.toThrow(/retired/);
    await expect(rpc("grant_god", [id, STATEMENT, U.stephen, randomUUID(), "session"])).rejects.toThrow(/retired/);
    expect((await rpc("retire_service_identity", [id, U.stephen, randomUUID()])).status).toBe("unchanged");
    // an unknown digest answers nothing
    expect(await resolve(newCredential())).toBeUndefined();
  });
  it("the credential's state is one function's, read by the sign-in and by the Organization screen, with the answerable person's admission (T-GOD02-08, audit L-6)", async () => {
    const agentAccount = (await rpc("register_service_identity", ["agent state", U.stephen, false, later(), credentialDigest(newCredential()), U.stephen, randomUUID()])).identity_id as string;
    const st = async (ended: string | null, expires: string | null, retired: string | null, account: string = agentAccount) =>
      (await q<{ s: string }>(`select service_credential_state($1::timestamptz, $2::timestamptz, $3::timestamptz, $4) as s`, [ended, expires, retired, account]))[0].s;
    const past = new Date(Date.now() - 1000).toISOString();
    // the states in god.ts's order: retired, then ended, then expired, else usable (retired first: retirement ends the credential)
    expect([await st(past, later(), past), await st(past, later(), null), await st(null, past, null), await st(null, later(), null)])
      .toEqual(Object.keys(SERVICE_CREDENTIAL_STATES));
    expect(await st(null, later(), null, U.stephen)).toBe("ended");   // the account is a person
    const answerer = await person();
    const credential = newCredential();
    const id = (await rpc("register_service_identity", [`agent ${randomUUID().slice(0, 8)}`, answerer, false, later(), credentialDigest(credential), U.stephen, randomUUID()])).identity_id as string;
    const row = async () => ((await rpc("org_admin_view", [U.stephen])).identities as Array<Record<string, unknown>>).find((i) => i.user_id === id)!;
    expect(await row()).toMatchObject({ credential_state: "usable", answerable_admitted: true });
    expect(await resolve(credential)).toEqual({ identity: id, usable: true });
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 second' where identity = $1`, [id]);
    expect(await row()).toMatchObject({ credential_state: "expired" });
    expect(await resolve(credential)).toEqual({ identity: id, usable: false });
    // the answerable person no longer admitted, as after an act that set aside core:person_is_answerable
    await q(`update users set admitted_at = null where id = $1`, [answerer]);
    expect(await row()).toMatchObject({ answerable_admitted: false });
    // a retired identity's newest credential reads retired, on the screen as at the sign-in (review of 7977ca3a9, database L-2)
    await rpc("retire_service_identity", [id, U.stephen, randomUUID()]);
    expect(await row()).toMatchObject({ credential_state: "retired" });
    expect(await resolve(credential)).toEqual({ identity: id, usable: false });
  });
  it("org_admin_view gives the purpose of each identity, an agent account and a job identity, also when it is retired (T-AGT01-04, AGT-2)", async () => {
    for (const purpose of ["agent", "job"]) {
      const id = (await rpc("register_service_identity", [`purpose ${purpose}`, U.stephen, false, purpose, later(), credentialDigest(newCredential()), U.stephen, randomUUID(), "session"])).identity_id as string;
      const read = async () => ((await rpc("org_admin_view", [U.stephen])).identities as Array<{ user_id: string; purpose: string }>).find((i) => i.user_id === id)?.purpose;
      expect(await read()).toBe(purpose);
      await rpc("retire_service_identity", [id, U.stephen, randomUUID()]);
      expect(await read()).toBe(purpose);
    }
  });
  it("the holding's states are god_holders' current row: granted while effective_to is null, revoked once it is set (T-GOD02-08, audit L-3)", async () => {
    const holder = await person();
    const holding = async () => (await q<{ s: string }>(`select case when exists (select 1 from god_holders where user_id = $1 and effective_to is null)
      then 'granted' when exists (select 1 from god_holders where user_id = $1) then 'revoked' end as s`, [holder]))[0].s;
    await rpc("grant_god", [holder, U.stephen, randomUUID()]);
    expect([await holding(), await rpc("is_current_god", [holder])]).toEqual([GOD_HOLDING_STATES[0], true]);
    await rpc("revoke_god", [holder, U.stephen, randomUUID()]);
    expect([await holding(), await rpc("is_current_god", [holder])]).toEqual([GOD_HOLDING_STATES[1], false]);
    await entries();
  });
  it("the expiry is required and in the future, at registration and at rotation; S alone registers, rotates and retires", async () => {
    const digest = credentialDigest(newCredential());
    for (const bad of [null, new Date(Date.now() - 1000).toISOString()])
      await expect(rpc("register_service_identity", ["x", U.stephen, false, bad, digest, U.stephen, randomUUID()])).rejects.toThrow(/expiry in the future/);
    const { id } = await register();
    await expect(rpc("rotate_service_credential", [id, new Date(Date.now() - 1000).toISOString(), digest, U.stephen, randomUUID()])).rejects.toThrow(/expiry in the future/);
    // no upper bound: the text sets none
    expect((await register({ expires: new Date(Date.now() + 50 * 365 * 864e5).toISOString() })).r.status).toBe("registered");
    // who is S is never set aside (DEC-370 B1, B3; T-GOD02-04a review round 1, H3): god:not_owner with the row's "also" sentence
    await expect(rpc("register_service_identity", ["x", U.stephen, false, later(), digest, U.demo, randomUUID()]))
      .rejects.toThrow(/\[god:not_owner\] Only the organization owner registers an agent or service identity\./);
    await expect(rpc("rotate_service_credential", [id, later(), digest, U.demo, randomUUID()]))
      .rejects.toThrow(/\[god:not_owner\] Only the organization owner rotates the credential of an agent or service identity\./);
    // retiring an identity that holds no GOD stays a rule refusal
    await expect(rpc("retire_service_identity", [id, U.demo, randomUUID()])).rejects.toThrow(new RegExp(`\\[core:not_owner\\] ${GOD_CORE_CODES.not_owner.replace(".", "\\.")}`));
    // retiring one that holds GOD changes a holding: god:not_owner, and the identity stays registered and holding
    const holding = (await register({ name: "holding agent" })).id;
    await rpc("grant_god", [holding, STATEMENT, U.stephen, randomUUID(), "session"]);
    await expect(rpc("retire_service_identity", [holding, U.demo, randomUUID()]))
      .rejects.toThrow(/\[god:not_owner\] Only the organization owner retires an agent or service identity that holds GOD\./);
    expect(await rpc("is_current_god", [holding])).toBe(true);
    // the answerable person is a person, never an identity: a fact of the data, never set aside (T-GOD02-08, audit M-4)
    await expect(rpc("register_service_identity", ["x", id, false, later(), digest, U.stephen, randomUUID()])).rejects.toThrow(/\[core:answerable_not_person\]/);
    // only the digest is stored: the credential appears in no table
    const { credential } = await register();
    const dump = JSON.stringify(await q(`select (select jsonb_agg(c) from service_credentials c) as c, (select jsonb_agg(r) from request_log r) as r`));
    expect(dump.includes(credential)).toBe(false);
  });
});

describe("the identity is an actor, never a person (ADR-016 point 1)", () => {
  it("never admitted, never in the waiting list or the people lists; its kind never changes; it has the synthetic address", async () => {
    const { id } = await register({ name: "listed agent" });
    expect(await q(`select email, kind, admitted_at from users where id = $1`, [id])).toEqual([{ email: `${id}@service.invalid`, kind: "service", admitted_at: null }]);
    await expect(rpc("admit_user", [id, `${id}@service.invalid`, U.stephen, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(q(`update users set admitted_at = now(), admitted_by = $2 where id = $1`, [id, U.stephen])).rejects.toThrow(/users_service_never_admitted/);
    await expect(q(`update users set kind = 'person' where id = $1`, [id])).rejects.toThrow(/never becomes/);
    const v = await rpc("org_admin_view", [U.stephen]);
    for (const list of [v.pending, v.users]) expect(list.some((u: { user_id: string }) => u.user_id === id)).toBe(false);
    expect(v.identities.some((i: { user_id: string }) => i.user_id === id)).toBe(true);
    const waiting = (await rpc("resume_view", [U.stephen])).admission as Array<{ subject: string }>;
    expect(waiting.some((w) => w.subject === `${id}@service.invalid`)).toBe(false);
    expect(waiting.length).toBe((await q<{ n: number }>(`select count(*)::int as n from users where kind = 'person' and admitted_at is null`))[0].n);
  });
  it("the refusals it meets for being neither S nor admitted carry declared codes, in every function that raises them", async () => {
    const { id } = await register();
    await expect(rpc("org_admin_view", [id])).rejects.toThrow(/\[core:not_owner\]/);
    const snapshot = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8");
    const uncoded = snapshot.match(/not is_(org_admin|admitted)\(p_actor\) then\s+raise exception 'ERR_FORBIDDEN(?!: \[(core|team|module|god):)[^']*'/g) ?? [];
    expect(uncoded).toEqual([]);
    expect(snapshot.match(/\[core:not_owner\]/g)?.length).toBeGreaterThan(15);
    expect(snapshot.match(/\[core:not_admitted\]/g)?.length).toBeGreaterThanOrEqual(4);
    // the status form (review round 1, M3): a refusal answered `{status: 'refused', reason}` right after the same checks names the code
    const statusForm = [...snapshot.matchAll(/not is_(?:org_admin|admitted)\(p_actor\)[^;]*? then\s+return jsonb_build_object\('status', 'refused', 'reason',\s+(?:--[^\n]*\n\s*)?([\s\S]*?)\);/g)]
      .map((m) => m[1]);
    expect(statusForm.length).toBeGreaterThanOrEqual(2);   // three moved to the god:not_owner raise (T-GOD02-04a review round 1, H3)
    for (const reason of statusForm) expect(reason, reason).toMatch(/^(?:'core:(?:not_owner|not_admitted)'|case when .* then 'core:not_admitted' else 'core:not_owner' end)$/);
  });
  it("the status-form refusals answer the declared code as their reason, for an identity as for any actor (review round 1, M3)", async () => {
    const { id } = await register();
    const NOT_OWNER_STATUS = { status: "refused", reason: "core:not_owner" }, NOT_ADMITTED_STATUS = { status: "refused", reason: "core:not_admitted" };
    expect(await rpc("end_admission", [U.demo, "Left the organization", id, randomUUID()])).toEqual(NOT_OWNER_STATUS);
    // handing over the owner's role and cancelling an owner recovery change who is S: god:not_owner, raised (review round 1, H3)
    await expect(rpc("hand_over_org_admin", [U.demo, id, randomUUID()])).rejects.toThrow(/\[god:not_owner\] Only the organization owner hands over the organization owner's role\./);
    await expect(rpc("cancel_owner_recovery", [id, randomUUID(), randomUUID()])).rejects.toThrow(/\[god:recovery_cancel_not_owner\] Only the organization owner who did not get the role by a GOD act cancels a pending owner recovery, also not by a GOD act\./);
    expect(await rpc("set_member_keys", [randomUUID(), true, null, id, randomUUID()])).toEqual(NOT_OWNER_STATUS);
    for (const kind of ["member", "organization"])
      expect(await rpc("save_provider_key", [randomUUID(), randomUUID(), kind, "A".repeat(40), "B".repeat(16), 1, id, randomUUID()]), kind).toEqual(NOT_ADMITTED_STATUS);
    // removing a key: an identity is not admitted; an admitted person not the key's owner keeps the uncoded not_owner (T-GOD02-04b or -04c)
    expect(await rpc("remove_provider_key", [randomUUID(), "organization", null, "removed_by_owner", id, randomUUID()])).toEqual(NOT_ADMITTED_STATUS);
    expect(await rpc("remove_provider_key", [randomUUID(), "member", U.stephen, "removed_by_owner", U.demo, randomUUID()])).toEqual({ status: "refused", reason: "core:not_key_owner" });
    // an admitted person not S saving the organization's key is not the owner
    expect(await rpc("save_provider_key", [randomUUID(), randomUUID(), "organization", "A".repeat(40), "B".repeat(16), 1, U.demo, randomUUID()])).toEqual(NOT_OWNER_STATUS);
    for (const c of ["not_owner", "not_admitted"]) expect(isGodCoreCode(c)).toBe(true);
  });
  it("an identity is never S and holds no role, and a job identity holds no membership, whoever writes the row, the service role's direct write included (L8)", async () => {
    const { id } = await register();
    const project = (await q<{ id: string }>(`select id from projects order by created_at limit 1`))[0].id;
    const writes: Array<[string, unknown[]]> = [
      [`insert into org_admins (user_id, created_by) values ($1, $2)`, [id, U.stephen]],
      [`insert into memberships (project_id, user_id, created_by) values ($3, $1, $2)`, [id, U.stephen, project]],
      [`insert into approver_assignments (project_id, user_id, created_by) values ($3, $1, $2)`, [id, U.stephen, project]],
      [`insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values ($3, $1, $2, gen_random_uuid())`, [id, U.stephen, project]],
    ];
    // never S (org_admins) and no membership or project role (the other three), each its own message (review round 4, L-d)
    const REFUSED = [/ERR_FORBIDDEN: \[god:not_owner\] An agent or service identity is never the organization owner\./,
      ...[1, 2, 3].map(() => /ERR_FORBIDDEN: \[core:not_admitted\] Only an admitted person does this: an agent or service identity holds no project role, and only a current agent account holds a membership\./)];
    for (const [i, [sql, params]] of writes.entries()) await expect(q(sql, params), sql).rejects.toThrow(REFUSED[i]);
    await asRole(db, "service_role", async () => {
      for (const [i, [sql, params]] of writes.entries()) await expect(db.query(sql, params), sql).rejects.toThrow(REFUSED[i]);
    });
    for (const t of ["org_admins", "memberships", "approver_assignments", "evidence_reviewer_designations"])
      expect((await q(`select count(*)::int as n from ${t} where user_id = $1`, [id]))[0], t).toEqual({ n: 0 });
  });
  it("only a GOD act that names god:not_owner makes an identity S: owner_never_service asks god_set_aside for it; the four triggers stand, in origin mode, as defined (REQ-GOD-02, REQ-DIST-07; revision v0.29)", async () => {
    // an identity is not S (REQ-GOD-02; DEC-370 B1), so the org_admins trigger raises god:not_owner (T-GOD02-04a). Under revision
    // v0.29 (DEC-427, DEC-507; T-GOD03-02) a GOD act that names the code on the row or on the person sets it aside. The other three
    // (no membership or project role) are a rule a GOD act may set aside (spec section 2 matrix, revision v0.26).
    const [{ src }] = await q<{ src: string }>(`select prosrc as src from pg_proc where proname = 'owner_never_service'`);
    expect(src).toMatch(/\[god:not_owner\]/);
    // only inside a GOD act's work, each call its own statement: a trigger runs as the writer, who may not execute god_set_aside
    // (the service role's write above)
    expect(src).toMatch(/<<god_aside>> begin if coalesce\(current_setting\('cyberos\.god_act', true\), ''\) <> '' then if god_set_aside\('god:not_owner', 'org_admins', new\.id\) then exit god_aside; end if; end if;\s+<<god_aside>> begin if coalesce\(current_setting\('cyberos\.god_act', true\), ''\) <> '' then if god_set_aside\('god:not_owner', 'users', new\.user_id\) then exit god_aside; end if; end if; raise exception 'ERR_FORBIDDEN: \[god:not_owner\]/);
    expect(src).not.toMatch(/is_current_god/);
    const triggers = await q<{ tbl: string; fn: string; enabled: string; def: string }>(`select t.tgrelid::regclass::text as tbl, p.proname as fn,
      t.tgenabled::text as enabled, pg_get_triggerdef(t.oid) as def from pg_trigger t join pg_proc p on p.oid = t.tgfoid
      where p.proname in ('owner_never_service', 'role_holder_person_only') and not t.tgisinternal order by 1`);
    expect(triggers.map((t) => [t.tbl, t.fn])).toEqual([["approver_assignments", "role_holder_person_only"],
      ["evidence_reviewer_designations", "role_holder_person_only"], ["memberships", "role_holder_person_only"], ["org_admins", "owner_never_service"]]);
    for (const t of triggers) {
      expect(t.enabled, t.tbl).toBe("O");   // enabled in the default (origin) mode, as the other triggers on these tables
      expect(t.def, t.tbl).toBe(`CREATE TRIGGER ${t.tbl}_person_only BEFORE INSERT OR UPDATE OF user_id ON public.${t.tbl} FOR EACH ROW EXECUTE FUNCTION ${t.fn}()`);
    }
  });
  it("the service role writes no holding row (T-GOD02-01 review round 1, L7); only the functions do, and they always record", async () => {
    await asRole(db, "service_role", async () => {
      await expect(db.query(`insert into god_holders (user_id, granted_by) values ($1, $1)`, [U.demo])).rejects.toThrow(/permission denied/);
      await expect(db.query(`update god_holders set revoked_by = $1`, [U.demo])).rejects.toThrow(/permission denied/);
      await expect(db.query(`delete from god_holders`)).rejects.toThrow(/permission denied/);
      for (const t of ["service_identities", "service_credentials"])
        await expect(db.query(`select 1 from ${t} limit 1`)).rejects.toThrow(/permission denied/);
    });
    // a service holder's row without the statement is refused even by a direct write
    const { id } = await register();
    await expect(q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [id, U.stephen])).rejects.toThrow(/\[god:standing_statement_missing\]/);
  });
  it("each holding writer takes the GOD record's lock before its first write (ADR-016 point 2; revision v0.26.1)", () => {
    const snapshot = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8");
    const body = (fn: string) => { const m = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\(([^)]*)\\)[\\s\\S]*?\\$function\\$;`, "g");
      return [...snapshot.matchAll(m)].map((x) => x[0]); };
    for (const fn of ["grant_god", "revoke_god", "rotate_service_credential", "retire_service_identity", "end_admission", "move_org_admin", "hand_over_org_admin"]) {
      const bodies = body(fn); expect(bodies.length, fn).toBeGreaterThan(0);
      for (const b of bodies) {
        const lock = b.indexOf("hashtextextended('god:record', 0)");
        const write = b.search(/\n\s*(insert into|update [a-z_]+ set|for \w+ in update)|for update;/);
        expect(lock, fn).toBeGreaterThan(0);
        expect(lock < write, `${fn}: the lock before the first write or row lock`).toBe(true);
      }
    }
  });
});

describe("ending a holder's admission and an owner change (REQ-GOD-01, REQ-DIST-14, REQ-DIST-15)", () => {
  it("ending a holder's admission revokes the holding, a revocation entry; being the only other holder refuses nothing, as S holds GOD", async () => {
    const p = await person();
    await q(`update god_holders set effective_to = now(), revoked_by = $1 where effective_to is null and user_id <> $2`, [U.stephen, p]);   // fixture: the only row
    await rpc("grant_god", [p, U.stephen, randomUUID()]); await entries();
    const r = await rpc("end_admission", [p, "Left the organization", U.stephen, randomUUID()]);
    expect(r).toMatchObject({ status: "ended", god_revoked: true });
    expect((await entries()).map((x) => [x.entry_kind, x.operation, x.holder_id, x.granter_id, x.approver_id]))
      .toEqual([["revocation", "end_admission", p, U.stephen, U.stephen]]);
  });
  it("after a handover the new S holds GOD with no grant and the outgoing owner keeps it until revoked, each an entry", async () => {
    const heir = await person();
    const s0 = U.stephen;
    await q(`update god_holders set effective_to = now(), revoked_by = $1 where user_id = $1 and effective_to is null`, [s0]);   // S held it only as S
    await entries();
    const r = await rpc("hand_over_org_admin", [heir, s0, randomUUID()]);
    expect(r).toMatchObject({ status: "moved", from_user_id: s0, to_user_id: heir });
    const e = await entries();
    expect(e.map((x) => [x.entry_kind, x.operation, x.holder_id, x.granter_id, x.approver_id])).toEqual([
      ["grant", "handover", s0, s0, s0],      // the outgoing owner keeps it as a holder, a row of their own
      ["grant", "handover", heir, null, s0],  // the new S holds it as S, with no grant
    ]);
    expect(await q(`select user_id from god_holders where user_id = $1 and effective_to is null`, [heir])).toEqual([]);
    expect(await rpc("is_current_god", [heir])).toBe(true);
    expect(await rpc("is_current_god", [s0])).toBe(true);
    // the new S revokes the outgoing owner's holding: one revocation entry, and the outgoing owner holds nothing
    expect((await rpc("revoke_god", [s0, heir, randomUUID()])).status).toBe("revoked");
    expect(await rpc("is_current_god", [s0])).toBe(false);
    expect((await entries()).map((x) => [x.entry_kind, x.holder_id, x.approver_id])).toEqual([["revocation", s0, heir]]);
    // the outgoing owner, no longer S, grants nothing
    await expect(rpc("grant_god", [await person(), s0, randomUUID()])).rejects.toThrow(NOT_OWNER);
  });
  it("a handover by an owner who already holds a row of their own writes one grant entry, the new S's, and keeps that row (review round 4, L-c)", async () => {
    const [{ user_id: s1 }] = await q<{ user_id: string }>(`select user_id from org_admins where effective_to is null`);
    await rpc("grant_god", [s1, s1, randomUUID()]);   // the current S grants themselves a row of their own
    const [{ id: row }] = await q<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [s1]);
    const heir2 = await person(); await entries();
    expect(await rpc("hand_over_org_admin", [heir2, s1, randomUUID()])).toMatchObject({ status: "moved", from_user_id: s1, to_user_id: heir2 });
    expect((await entries()).map((x) => [x.entry_kind, x.operation, x.holder_id, x.granter_id, x.approver_id])).toEqual([
      ["grant", "handover", heir2, null, s1]]);
    expect(await q(`select id from god_holders where user_id = $1 and effective_to is null`, [s1])).toEqual([{ id: row }]);
    expect(await rpc("is_current_god", [s1])).toBe(true);
  });
  it("an owner recovery ends every GOD holding but the new S's, each a revocation entry naming the recovery; the outgoing S held GOD only as S and holds nothing (REQ-DIST-15, AC-65; revision v0.29)", async () => {
    // the outgoing S is the heir of the case before, who holds GOD only as S; the cases before left other holders with rows
    const [{ user_id: outgoing }] = await q<{ user_id: string }>(`select user_id from org_admins where effective_to is null`);
    expect(await q(`select id from god_holders where user_id = $1 and effective_to is null`, [outgoing])).toEqual([]);
    const holders = await q<{ id: string; user_id: string; granted_by: string }>(`select id, user_id, granted_by from god_holders where effective_to is null`);
    expect(holders.length).toBeGreaterThan(0);
    const named = await person();
    const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [named]);
    expect((await rpc("start_owner_recovery", [email, "Pat Operator", "The owner can no longer sign in", randomUUID()])).status).toBe("started");
    await entries();
    const r = await rpc("recover_owner", [named, randomUUID()]);
    expect(r).toMatchObject({ status: "moved", method: "owner-recovery-sign-in", from_user_id: outgoing, to_user_id: named });
    const e = await entries();
    const row = (x: { entry_kind: string; operation: string; holder_id: string; granter_id: string | null; approver_id: string; subject_kind: string; subject_id: string }) =>
      [x.entry_kind, x.operation, x.holder_id, x.granter_id, x.approver_id, x.subject_kind, x.subject_id].join(" ");
    expect(e.filter((x) => x.entry_kind === "revocation").map(row).sort())
      .toEqual([...holders.map((h) => ["revocation", "owner_recovery_sign_in", h.user_id, h.granted_by, named, "god_holders", h.id].join(" ")),
        // the outgoing S's holding as S ends with its own entry, which names the recovery (the review of fc59262e5, H-4; migration 0186)
        ["revocation", "owner_recovery_sign_in", outgoing, "", named, "installation_decisions", r.decision_id].join(" ")].sort());
    expect(e.filter((x) => x.entry_kind !== "revocation").map((x) => [x.entry_kind, x.operation, x.holder_id, x.granter_id, x.approver_id, x.subject_kind]))
      .toEqual([["grant", "owner_recovery_sign_in", named, null, named, "installation_decisions"]]);   // the new S holds it as S, with no grant
    expect(await q(`select user_id from god_holders where effective_to is null`)).toEqual([]);
    expect(await rpc("is_current_god", [outgoing])).toBe(false);
    for (const h of holders) expect(await rpc("is_current_god", [h.user_id]), h.user_id).toBe(false);
    expect(await rpc("is_current_god", [named])).toBe(true);
    // (the last case of this file: S stays the person the recovery named)
  });
});
