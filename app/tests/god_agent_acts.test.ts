// T-GOD02-03 deciding evidence, AC-GOD-04 (plan §6 row GOD-04; spec SPEC v0.18 §26 REQ-GOD-03, REQ-GOD-04, REQ-GOD-09; migration
// 0148). Two identities hold GOD, each granted by S with a standing statement: one directed by a person, one marked unattended. The
// directed one's act carries a direction token a signed-in person created for its session, and waits for that person's approval in
// their own session: the entry names that person as approver, the identity as holder and S as granter. The unattended one's act
// applies at proposal under the standing statement: the entry names S as approver of record and cites the grant's entry, which
// carries the standing statement and its digest. A directed act with no token, an expired token, another identity's token or
// another session's is refused `direction_missing`, nothing stored.
//
// The operation the identities' acts run here is a probe declared only inside each test's transaction (rolled back): an operation
// that succeeds for an identity needs the rules set aside (T-GOD02-04a to -04c) or the delete's runner (T-GOD02-05), neither built yet. The
// probe is the act's dispatcher's own path (declared in god_operations(), run by name), as the `probe` stream reader of
// tests/module_events.test.ts is the reader's.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { authStandIn, open, openLocalAt, seed, U, withRollback, type Db } from "./db";
import { rid } from "./team-fixtures";
import { GOD_CODES, GOD_STANDING_RISKS, GOD_STATEMENT_TEXT } from "@/domain/god";
import { DomainError, fromPostgres } from "@/domain/errors";

let db: Db;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const head = async () => Number((await q<{ s: string }>(`select coalesce(max(seq), 0) as s from god_record`))[0].s);
const acts = async () => Number((await q<{ n: number }>(`select count(*)::int as n from god_acts`))[0].n);
const later = (ms: number) => new Date(Date.now() + ms).toISOString();

/** Inside the test's transaction: an expected refusal, the transaction kept usable. */
async function refused(fn: () => Promise<unknown>): Promise<string> {
  await db.exec("savepoint r");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint r"); return (e as Error).message; }
  await db.exec("release savepoint r");
  throw new Error("expected a refusal");
}

/** Declares the probe operation in this transaction only: god_operations() answers the declared ones and `probe`. */
async function declareProbe() {
  await db.exec(`
    alter function god_operations() rename to god_operations_declared;
    create function god_operations() returns table (name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
    language sql stable set search_path = public as $f$
      select * from god_operations_declared()
      union all values ('probe', 'god_probe', 'users', 'p_user', null::text, 'none', 'Probes the dispatcher.', 'Nothing to undo.')
    $f$;
    create function god_probe(p_user uuid, p_note text, p_actor uuid, p_request_id uuid) returns jsonb
    language sql as $f$ select jsonb_build_object('status', 'probed', 'user_id', p_user, 'note', p_note, 'actor', p_actor) $f$;`);
}

let person: string;       // the person directing the directed identity's session (also the one it answers to)
let directed: string;     // an identity not marked unattended
let unattended: string;   // an identity marked unattended
let other: string;        // another directed identity
let subject: string;      // whom the probe names
const standing = { directed: "Standing statement: the directed agent may set rules aside only as its session's person approves.",
  unattended: "Standing statement: the nightly job may run the probe; the organization owner approves it here, once." };
/** The statement that the grant of the nightly job keeps, with the two risks that the application adds (T-GOD03-06). */
const fullStanding = `${standing.unattended}\n\n- ${GOD_STANDING_RISKS.lockOut}\n- ${GOD_STANDING_RISKS.auditLoss}`;
let grantSeq: number;
let stephenName: string;    // the owner, as the statement names them

const register = async (name: string, unattendedFlag: boolean) =>
  (await rpc("register_service_identity", [name, person, unattendedFlag, later(86_400_000), sha(randomUUID()), U.stephen, rid()])).identity_id as string;
const token = async (identity: string, session: string, by = person, expires = later(3_600_000)) => {
  const t = `cyos_dir_${randomUUID()}`;
  await rpc("create_direction_token", [identity, session, expires, sha(t), by, rid()]);
  return t;
};
const propose = (actor: string, o: { token?: string | null; session?: string | null; note?: string } = {}) => q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [subject])
  .then(([{ s }]) => rpc("propose_god_act", ["probe", JSON.stringify(["C-26"]), "users", subject, s, JSON.stringify({ p_note: o.note ?? "n" }),
    o.token ? sha(o.token) : null, o.session ?? null, actor, rid()]));

beforeAll(async () => {
  db = await open(); await seed(db);
  person = randomUUID(); subject = randomUUID();
  await q(`insert into users (id, email, display_name, admitted_at) values ($1, 'director.synthetic@example.test', 'Director Person', now()), ($2, 'subject.synthetic@example.test', 'Subject Person', now())`, [person, subject]);
  directed = await register("Directed Agent", false);
  unattended = await register("Nightly Job", true);
  other = await register("Other Agent", false);
  await rpc("grant_god", [directed, standing.directed, U.stephen, rid(), "session"]);
  await rpc("grant_god", [other, standing.directed, U.stephen, rid(), "session"]);
  await rpc("grant_god", [unattended, standing.unattended, U.stephen, rid(), "session"]);
  stephenName = await rpc("god_actor_name", [U.stephen]);
  grantSeq = await head();   // the unattended identity's grant entry is the last one
}, 120_000);

describe("AC-GOD-04: a directed agent's act waits for its person; an unattended one's applies under the standing statement", () => {
  it("directed: the act carries the person's token, waits, and is approved by that person in their own session", async () => {
    const t = await token(directed, "session-1");
    await withRollback(db, async () => {
      await declareProbe();
      const before = await head();
      const r = await propose(directed, { token: t, session: "session-1" });
      expect(r).toMatchObject({ status: "proposed", state: "proposed", approver_id: person });
      expect(r.statement).toContain(`proposed by "Directed Agent" (an agent).`);
      expect(r.statement).toContain(`Approver: ${GOD_STATEMENT_TEXT.approverDirected} That person: "Director Person".`);
      // the act's view: the names alone, the screen marking the agent by holder_kind, so it is never marked twice (review round 9, A-L7)
      expect(await rpc("god_act_view", [r.act_id, person])).toMatchObject({ holder: "Directed Agent", holder_kind: "service", approver: "Director Person" });
      expect(await head()).toBe(before);   // it waits: nothing ran, no entry
      // the agent does not approve its own act, and S is not its approver
      expect(await refused(() => rpc("approve_god_act", [r.act_id, r.statement_sha256, directed, rid()]))).toMatch(/ERR_FORBIDDEN: \[god:statement_not_approved\]/);
      expect(await refused(() => rpc("approve_god_act", [r.act_id, r.statement_sha256, U.stephen, rid()]))).toMatch(/ERR_FORBIDDEN: \[god:statement_not_approved\]/);
      const a = await rpc("approve_god_act", [r.act_id, r.statement_sha256, person, rid()]);
      expect(a).toMatchObject({ status: "applied", state: "applied", approved_by: person, result: { status: "probed", user_id: subject, note: "n", actor: directed } });
      const [e] = await q<Record<string, unknown>>(`select * from god_record where seq > $1`, [before]);
      expect(e).toMatchObject({ entry_kind: "act", operation: "probe", act_id: r.act_id, approver_id: person, holder_id: directed, holder_kind: "service",
        granter_id: U.stephen, statement: r.statement, statement_sha256: r.statement_sha256, cites_seq: null });
      expect(Number(e.seq)).toBe(a.entry_seq);
      const [row] = await q<{ direction_token: string; session_id: string; directing_user_id: string; unattended: boolean }>(
        `select direction_token, session_id, directing_user_id, unattended from god_acts where id = $1`, [r.act_id]);
      expect(row).toMatchObject({ session_id: "session-1", directing_user_id: person, unattended: false });
      expect(row.direction_token).toMatch(/^[0-9a-f-]{36}$/);
    });
  });

  it("unattended: the act applies at proposal, S approver of record, citing the grant's entry with the standing statement's digest", async () => {
    await withRollback(db, async () => {
      await declareProbe();
      const before = await head();
      const r = await propose(unattended);
      expect(r).toMatchObject({ status: "applied", state: "applied", approved_by: U.stephen, approver_id: null, result: { status: "probed", actor: unattended } });
      expect(r.statement).toContain(`Approver: ${GOD_STATEMENT_TEXT.approverUnattended} That person: "${stephenName}".\nStanding statement fingerprint: ${sha(fullStanding)}.\n`);
      // the subject's row is locked by the proposal that applied the act, after the GOD record's lock (M1; the probe touches no row)
      expect((await q<{ mine: boolean }>(`select xmax::text = (txid_current() % 4294967296)::text as mine from users where id = $1`, [subject]))[0].mine).toBe(true);
      const entries = await q<Record<string, unknown>>(`select * from god_record where seq > $1 order by seq`, [before]);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ entry_kind: "act", act_id: r.act_id, approver_id: U.stephen, holder_id: unattended, holder_kind: "service",
        granter_id: U.stephen, statement_sha256: r.statement_sha256 });
      expect(Number(entries[0].cites_seq)).toBe(grantSeq);
      const [cited] = await q<Record<string, unknown>>(`select * from god_record where seq = $1`, [grantSeq]);
      expect(cited).toMatchObject({ entry_kind: "grant", holder_id: unattended, statement: fullStanding, statement_sha256: sha(fullStanding) });
      // the subject read again under the lock: a digest the record no longer has is refused, nothing stored (M1)
      const n = await acts();
      expect(await refused(() => rpc("propose_god_act", ["probe", JSON.stringify(["C-26"]), "users", subject, "0".repeat(64), JSON.stringify({ p_note: "n" }),
        null, null, unattended, rid()]))).toMatch(/ERR_STALE/);
      expect(await acts()).toBe(n);
      // an unattended identity carries no token
      expect(await refused(() => propose(unattended, { token: "cyos_dir_x", session: "s" }))).toMatch(/runs unattended, where no person directs the session/);
    });
  });

  it("direction_missing, nothing stored: no token, an expired token, another identity's token, another session's", async () => {
    const expiring = await token(directed, "session-2", person, later(300));
    const mine = await token(directed, "session-3");
    const others = await token(other, "session-3");
    await new Promise((r) => setTimeout(r, 400));
    await withRollback(db, async () => {
      await declareProbe();
      const before = await head(), n = await acts();
      const missing = /ERR_FORBIDDEN: \[god:direction_missing\] An act of an agent that does not run unattended needs a valid direction token/;
      expect(await refused(() => propose(directed))).toMatch(missing);
      expect(await refused(() => propose(directed, { token: expiring, session: "session-2" }))).toMatch(missing);
      expect(await refused(() => propose(directed, { token: others, session: "session-3" }))).toMatch(missing);
      expect(await refused(() => propose(directed, { token: mine, session: "session-4" }))).toMatch(missing);
      expect(await refused(() => propose(directed, { token: "cyos_dir_not-made-by-anyone", session: "session-3" }))).toMatch(missing);
      expect(await head()).toBe(before); expect(await acts()).toBe(n);
      // the token of a person no longer admitted directs nothing
      await q(`update users set admitted_at = null where id = $1`, [person]);
      expect(await refused(() => propose(directed, { token: mine, session: "session-3" }))).toMatch(missing);
    });
  });
});

describe("direction tokens (REQ-GOD-09): made by a signed-in person for one session, stored as a digest only", () => {
  it("stored as its digest, bound to the person, the identity, the session and an expiry; the digest is not in the request log", async () => {
    const t = `cyos_dir_${randomUUID()}`, request = rid();
    const r = await rpc("create_direction_token", [directed, "session-9", later(60_000), sha(t), person, request]);
    expect(r).toMatchObject({ status: "created", identity_id: directed, session_id: "session-9", token_sha256: sha(t) });
    const [row] = await q<Record<string, unknown>>(`select * from god_direction_tokens where id = $1`, [r.token_id]);
    expect(row).toMatchObject({ token_sha256: sha(t), identity: directed, person, session_id: "session-9" });
    expect(JSON.stringify(row)).not.toContain(t);
    const [log] = await q<{ response: unknown }>(`select response from request_log where request_id = $1`, [request]);
    expect(JSON.stringify(log.response)).not.toContain(sha(t));
  });
  it("made by the person who answers for the identity or by S (DEC-370 B5); another admitted person is answered not found, as for an unknown or retired identity (v0.26.3; v0.26.7)", async () => {
    const n = Number((await q<{ n: number }>(`select count(*)::int as n from god_direction_tokens`))[0].n);
    const answer = (e: Error) => { const d = fromPostgres(e) as DomainError; return { code: d.code, reason: d.reason, message: d.message, status: d.status }; };
    const other = await rpc("create_direction_token", [directed, "s-m4", later(60_000), sha("m4-a"), U.demo, rid()]).catch((e: Error) => e);
    const unknown = await rpc("create_direction_token", [randomUUID(), "s-m4", later(60_000), sha("m4-u"), U.demo, rid()]).catch((e: Error) => e);
    // the code is named in the raise's message only (revision v0.26.7, reading 6): god:not_direction_maker, never core:not_owner
    expect(other.message).toMatch(/^ERR_NOT_FOUND: \[god:not_direction_maker\] Only the organization owner, or the person who answers for the identity, makes its direction tokens\.$/);
    expect(unknown.message).toMatch(/^ERR_NOT_FOUND: \[core:record_missing\]/);
    // the same answer: errors.ts drops a not-found message, so it does not disclose that the identity exists
    expect(answer(other)).toEqual(answer(unknown));
    expect(answer(other)).toMatchObject({ code: "NOT_FOUND", reason: undefined, status: 404 });
    expect(Number((await q<{ n: number }>(`select count(*)::int as n from god_direction_tokens`))[0].n)).toBe(n);
    expect(await rpc("create_direction_token", [directed, "s-m4", later(60_000), sha("m4-b"), U.stephen, rid()])).toMatchObject({ status: "created" });
    expect(await rpc("create_direction_token", [directed, "s-m4", later(60_000), sha("m4-c"), person, rid()])).toMatchObject({ status: "created" });
  });
  it("a retired identity is answered not found as an unknown one is, to the person who answers for it too; its code god:identity_retired in the message only (v0.26.7)", async () => {
    await withRollback(db, async () => {
      expect(await rpc("retire_service_identity", [other, U.stephen, rid()])).toMatchObject({ status: "retired" });
      const retired = await refused(() => rpc("create_direction_token", [other, "s-r", later(60_000), sha("r-a"), person, rid()]));
      const unknown = await refused(() => rpc("create_direction_token", [randomUUID(), "s-r", later(60_000), sha("r-u"), person, rid()]));
      expect(retired).toMatch(/^ERR_NOT_FOUND: \[god:identity_retired\] This agent or service identity is retired/);
      const answer = (m: string) => { const d = fromPostgres({ message: m }) as DomainError; return [d.code, d.reason, d.message]; };
      expect(answer(retired)).toEqual(answer(unknown));
      expect(answer(retired)[0]).toBe("NOT_FOUND");
    });
  });
  it("refused: someone not admitted, an unknown or unattended identity, a bad session name, a past expiry, a malformed digest", async () => {
    const n = Number((await q<{ n: number }>(`select count(*)::int as n from god_direction_tokens`))[0].n);
    const make = (identity: string, session: string, expires: string, digest: string, by: string) => rpc("create_direction_token", [identity, session, expires, digest, by, rid()]);
    // god: codes never set aside (revision v0.26.7, DEC-399), in place of core:not_admitted
    await expect(make(directed, "s", later(60_000), sha("a"), U.pending)).rejects.toThrow(/^ERR_FORBIDDEN: \[god:direction_not_admitted\] Only an admitted person makes a direction token\.$/);
    await expect(make(directed, "s", later(60_000), sha("a"), directed)).rejects.toThrow(/\[god:direction_not_admitted\]/);   // an identity is no person
    await expect(make(randomUUID(), "s", later(60_000), sha("a"), person)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(make(unattended, "s", later(60_000), sha("a"), person)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[god:identity_unattended\] An agent or service identity that runs unattended takes no direction token: no person directs its sessions\.$/);
    await expect(make(directed, "a session", later(60_000), sha("a"), person)).rejects.toThrow(/name the session/);
    await expect(make(directed, "s", new Date(Date.now() - 1000).toISOString(), sha("a"), person)).rejects.toThrow(/expiry in the future/);
    await expect(make(directed, "s", later(60_000), "ABC", person)).rejects.toThrow(/64 lowercase hexadecimal/);
    expect(Number((await q<{ n: number }>(`select count(*)::int as n from god_direction_tokens`))[0].n)).toBe(n);
  });
});

// T-GOD02-09 (revision v0.26.8, DEC-414; AC-98, AC-99; migration god_state_gaps). The approver of record of an unattended act is the
// granter in the grant's entry, also after S changed. A direction token has one state of four, from direction_token_state: revoked,
// expired (at most 90 days after its creation, also for a token made before the change), not_directable (its person no longer
// admitted or no longer answerable, and not S) or valid. The proposal and the approval refuse a token that is not valid, the detail
// naming its state. The token's person or S revokes it; anyone else is answered as for a token that does not exist. S cancels a
// directed act whose token is not valid, and no other act it does not hold or direct.
describe("AC-98: the approver of record of an unattended act is the granter in the grant's entry", () => {
  it("after a handover of the organization owner role, the former S who granted the holding is the approver of record", async () => {
    const heir = randomUUID();
    await withRollback(db, async () => {
      await declareProbe();
      // the heir passes the first owner's checks: a verified Google sign-in for that address (the stand-in of tests/god_grants.test.ts)
      await authStandIn(db);
      const email = "heir.synthetic@example.test";
      await q(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [heir, email]);
      await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${heir}`, heir, JSON.stringify({ email, email_verified: true })]);
      await q(`insert into users (id, email, display_name, admitted_at) values ($1, $2, 'Heir Person', now())`, [heir, email]);
      expect(await rpc("hand_over_org_admin", [heir, U.stephen, rid()])).toMatchObject({ status: "moved", from_user_id: U.stephen, to_user_id: heir });
      const before = await head();
      const r = await propose(unattended);
      expect(r).toMatchObject({ status: "applied", approved_by: U.stephen });
      expect(r.statement).toContain(`Approver: ${GOD_STATEMENT_TEXT.approverUnattended} That person: "${stephenName}".\n`);
      const [e] = await q<Record<string, unknown>>(`select * from god_record where seq > $1`, [before]);
      expect(e).toMatchObject({ entry_kind: "act", approver_id: U.stephen, granter_id: U.stephen, holder_id: unattended });
      expect(e.approver_id).not.toBe(heir);
      expect(Number(e.cites_seq)).toBe(grantSeq);
    });
  });
});

describe("AC-99: a direction token's state, its revocation, and the acts that carry it", () => {
  const state = async (t: string) => (await q<{ s: string }>(`select direction_token_state(id) as s from god_direction_tokens where token_sha256 = $1`, [sha(t)]))[0].s;
  const tokenId = async (t: string) => (await q<{ id: string }>(`select id from god_direction_tokens where token_sha256 = $1`, [sha(t)]))[0].id;
  const missing = (s: string) => new RegExp(`^ERR_FORBIDDEN: \\[god:direction_missing\\] .*Detail: the direction token is ${s}`);
  const answer = (m: string) => { const d = fromPostgres({ message: m }) as DomainError; return [d.code, d.reason, d.message, d.status]; };

  it("revoked: the token's person revokes it; the proposal is refused naming the state; a second revocation changes nothing", async () => {
    const t = await token(directed, "rev-1");
    await withRollback(db, async () => {
      await declareProbe();
      expect(await state(t)).toBe("valid");
      const r = await rpc("revoke_direction_token", [await tokenId(t), person, rid()]);
      expect(r).toMatchObject({ status: "revoked", state: "revoked" });
      expect(await state(t)).toBe("revoked");
      expect(await rpc("revoke_direction_token", [await tokenId(t), person, rid()])).toMatchObject({ status: "unchanged", state: "revoked" });
      const n = await acts();
      expect(await refused(() => propose(directed, { token: t, session: "rev-1" }))).toMatch(missing("revoked"));
      expect(await acts()).toBe(n);
      // a token is revoked once and nothing else of it changes; it is never deleted
      expect(await refused(() => q(`update god_direction_tokens set revoked_at = null, revoked_by = null where token_sha256 = $1`, [sha(t)]))).toMatch(/./);
      expect(await refused(() => q(`delete from god_direction_tokens where token_sha256 = $1`, [sha(t)]))).toMatch(/./);
    });
  });

  it("revoked between the proposal and the approval: the approval is refused; S then cancels the act, whose token is not valid", async () => {
    const t = await token(directed, "rev-2");
    await withRollback(db, async () => {
      await declareProbe();
      const p = await propose(directed, { token: t, session: "rev-2" });
      expect(p).toMatchObject({ state: "proposed" });
      // while the token is valid, S neither approves nor cancels an act it does not hold or direct
      expect(await refused(() => rpc("cancel_god_act", [p.act_id, U.stephen, rid()]))).toMatch(/^ERR_FORBIDDEN: \[god:not_act_party\]/);
      expect(await rpc("god_act_view", [p.act_id, person])).toMatchObject({ direction_token_state: "valid", can_approve: true, approval_state: "waits" });
      expect(await rpc("revoke_direction_token", [await tokenId(t), U.stephen, rid()])).toMatchObject({ status: "revoked" });   // S revokes it
      const before = await head();
      expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, person, rid()]))).toMatch(missing("revoked"));
      expect(await head()).toBe(before);
      expect(await rpc("god_act_view", [p.act_id, person])).toMatchObject({ direction_token_state: "revoked", can_approve: false, approval_state: "token_not_valid" });
      expect(await rpc("god_act_view", [p.act_id, U.stephen])).toMatchObject({ can_cancel: true });
      expect(await rpc("cancel_god_act", [p.act_id, U.stephen, rid()])).toMatchObject({ status: "cancelled" });
      expect(await head()).toBe(before);
    });
  });

  it("anyone but the token's person and S is answered as for a token that does not exist; nothing changes", async () => {
    const t = await token(directed, "rev-3");
    await withRollback(db, async () => {
      const stranger = await refused(async () => rpc("revoke_direction_token", [await tokenId(t), U.demo, rid()]));
      const unknown = await refused(() => rpc("revoke_direction_token", [randomUUID(), U.demo, rid()]));
      expect(stranger).toMatch(/^ERR_NOT_FOUND: \[god:not_token_revoker\] Only the direction token's person and the organization owner revoke the token\.$/);
      expect(answer(stranger)).toEqual(answer(unknown));
      expect(answer(stranger)).toEqual(["NOT_FOUND", undefined, answer(unknown)[2], 404]);
      expect(await refused(async () => rpc("revoke_direction_token", [await tokenId(t), directed, rid()]))).toMatch(/\[god:not_token_revoker\]/);   // nor the agent
      expect(await state(t)).toBe("valid");
    });
  });

  it("expired: an expiry more than 90 days ahead is refused; a token made before the change counts at most 90 days from its creation", async () => {
    const n = Number((await q<{ n: number }>(`select count(*)::int as n from god_direction_tokens`))[0].n);
    await expect(rpc("create_direction_token", [directed, "far", later(91 * 86_400_000), sha("far"), person, rid()]))
      .rejects.toThrow(/^ERR_UNPROCESSABLE: \[god:direction_expiry_too_far\] A direction token lasts at most 90 days from when it is made\./);
    expect(Number((await q<{ n: number }>(`select count(*)::int as n from god_direction_tokens`))[0].n)).toBe(n);
    expect(await rpc("create_direction_token", [directed, "near", later(89 * 86_400_000), sha("near"), person, rid()])).toMatchObject({ status: "created" });
    await withRollback(db, async () => {
      await declareProbe();
      // made 100 days ago with an expiry 10 days ahead, as a token made before the change could be
      await q(`insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id, created_at)
               values ($1, $2, $3, 'old-1', now() + interval '10 days', $4, now() - interval '100 days')`, [sha("old"), directed, person, rid()]);
      expect(await state("old")).toBe("expired");
      expect(await refused(() => propose(directed, { token: "old", session: "old-1" }))).toMatch(missing("expired"));
    });
  });

  it("not directable: a person no longer answerable is refused at the approval; the new answerable person and S direct it", async () => {
    const t = await token(directed, "ans-1");
    const heir = randomUUID();
    await withRollback(db, async () => {
      await declareProbe();
      await q(`insert into users (id, email, display_name, admitted_at) values ($1, 'answerable.synthetic@example.test', 'Answerable Person', now())`, [heir]);
      const p = await propose(directed, { token: t, session: "ans-1" });
      expect(await rpc("set_answerable_person", [directed, heir, U.stephen, rid()])).toMatchObject({ status: "changed", from_user_id: person, to_user_id: heir });
      expect(await state(t)).toBe("not_directable");
      expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, person, rid()]))).toMatch(missing("not_directable"));
      expect(await rpc("cancel_god_act", [p.act_id, U.stephen, rid()])).toMatchObject({ status: "cancelled" });
      // the old person makes no new token; the new one and S do
      expect(await refused(() => rpc("create_direction_token", [directed, "ans-2", later(60_000), sha("ans-old"), person, rid()]))).toMatch(/\[god:not_direction_maker\]/);
      const mine = await token(directed, "ans-3", heir);
      expect(await state(mine)).toBe("valid");
      const s = await token(directed, "ans-4", U.stephen);
      expect(await state(s)).toBe("valid");
    });
  });

  it("not directable: the token of a retired identity, its person and S alike; a revoked token stays revoked (T-GOD02-08, audit L-5)", async () => {
    const t = await token(directed, "ret-1");
    const s = await token(directed, "ret-2", U.stephen);
    const r = await token(directed, "ret-3");
    await withRollback(db, async () => {
      await declareProbe();
      const p = await propose(directed, { token: t, session: "ret-1" });
      await rpc("revoke_direction_token", [await tokenId(r), person, rid()]);
      expect(await rpc("retire_service_identity", [directed, U.stephen, rid()])).toMatchObject({ status: "retired" });
      // no person directs a retired identity: the existing state, in the approved order revoked, expired, not_directable, valid
      expect([await state(t), await state(s), await state(r)]).toEqual(["not_directable", "not_directable", "revoked"]);
      expect(await rpc("god_act_view", [p.act_id, U.stephen])).toMatchObject({ direction_token_state: "not_directable", can_cancel: true });
      expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, person, rid()]))).toMatch(missing("not_directable"));
    });
  });

  it("not directable: a token whose person is no longer admitted is refused, the detail naming the state; S may cancel the act", async () => {
    const t = await token(directed, "adm-1");
    await withRollback(db, async () => {
      await declareProbe();
      const p = await propose(directed, { token: t, session: "adm-1" });
      await q(`update users set admitted_at = null where id = $1`, [person]);
      expect(await state(t)).toBe("not_directable");
      expect(await rpc("god_act_view", [p.act_id, U.stephen])).toMatchObject({ direction_token_state: "not_directable", can_cancel: true });
      expect(await refused(() => propose(directed, { token: t, session: "adm-1" }))).toMatch(missing("not_directable"));
    });
  });
});

// AC-105 (revision v0.44 items A and B, DEC-581; T-GOD02-10): the approver of record is always a person, and the organization owner
// cancels an act whose holding changed.
describe("AC-105: the approver of record of a chain of grants is a person", () => {
  const GRANT = ["god:not_owner", "god:session_only"];
  const digest = async (op: string, kind: string, id: string, args: object) =>
    (await q<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, kind, id, JSON.stringify(args)]))[0].s;
  const grantBy = async (holder: string, agent: string) => { const args = { p_standing_statement: "The words of the grant." };
    return rpc("propose_god_act", ["grant_god", JSON.stringify(GRANT), "users", agent, await digest("grant_god", "users", agent, args), JSON.stringify(args), null, null, holder, rid()]); };
  const last = async () => (await q<Record<string, unknown>>(`select * from god_record order by seq desc limit 1`))[0];
  const lastGrant = async (agent: string) => (await q<{ seq: string; approver_id: string; granter_id: string }>(
    `select seq, approver_id, granter_id from god_record where entry_kind = 'grant' and holder_id = $1 order by seq desc limit 1`, [agent]))[0];
  /** A grant as the build before revision v0.44 made it: the entry names an agent as approver. */
  const oldGrant = async (agent: string, granter: string, approver: string) => {
    const words = await rpc("god_standing_statement", ["Old words."]);
    const [{ id }] = await q<{ id: string }>(`insert into god_holders (user_id, granted_by, standing_statement, standing_statement_sha256) values ($1, $2, $3, $4) returning id`, [agent, granter, words, sha(words)]);
    await rpc("god_holding_entry", ["grant", "grant_god", agent, granter, approver, "god_holders", id, words]);
    return lastGrant(agent);
  };
  const ownerEntry = (kind: string, user: string, approver: string) => rpc("god_holding_entry", [kind, "handover", user, null, approver, "installation_decisions", randomUUID()]);

  it("S grants A, A grants B by an act, B grants C by an act: each grant and C's act name S, and the entry keeps the granter", () => withRollback(db, async () => {
    const [b, c] = [await register("Agent B", true), await register("Agent C", true)];
    expect(await grantBy(unattended, b)).toMatchObject({ status: "applied", approved_by: U.stephen });
    expect(await lastGrant(b)).toMatchObject({ approver_id: U.stephen, granter_id: unattended });
    expect(await grantBy(b, c)).toMatchObject({ status: "applied", approved_by: U.stephen });
    expect(await lastGrant(c)).toMatchObject({ approver_id: U.stephen, granter_id: b });
    await declareProbe();
    const r = await propose(c);
    expect(r).toMatchObject({ status: "applied", approved_by: U.stephen });
    expect(r.statement).toContain(` That person: "${stephenName}".\n`);
    expect(await last()).toMatchObject({ entry_kind: "act", approver_id: U.stephen, granter_id: b, cites_seq: (await lastGrant(c)).seq });
  }));
  it("a chain made before the build, whose entries name agents: the same person, also after the revocation of A, a new grant of A, and the end of the person's admission", () => withRollback(db, async () => {
    const [a, b, c] = [await register("Agent A", true), await register("Agent B", true), await register("Agent C", true)];
    await rpc("grant_god", [a, "Words.", U.stephen, rid(), "session"]);
    await oldGrant(b, a, U.stephen);
    const old = await oldGrant(c, b, a);
    expect(old).toMatchObject({ approver_id: a, granter_id: b });
    await declareProbe();
    expect(await propose(c)).toMatchObject({ approved_by: U.stephen });
    // A gets a new grant from another person: the grant under which A made the grant of B still decides
    await rpc("revoke_god", [a, U.stephen, rid()]);
    const heir = randomUUID(); await q(`insert into users (id, email, display_name, admitted_at) values ($1, 'granter.synthetic@example.test', 'Another Granter', now())`, [heir]);
    const again = await oldGrant(a, heir, heir);
    const later = await oldGrant(await register("Agent D", true), b, a);
    expect(await rpc("god_approver_of_record", [again.seq])).toBe(heir);
    for (const g of [old, later]) expect(await rpc("god_approver_of_record", [g.seq])).toBe(U.stephen);
    // the person's admission ended: still the approver of record
    await q(`update users set admitted_at = null where id = $1`, [U.stephen]);
    expect(await rpc("god_approver_of_record", [old.seq])).toBe(U.stephen);
    expect(await lastGrant(c)).toEqual(old);   // no entry changed
  }));
  it("an agent that held GOD as the organization owner: the approver of the entry that made it the owner, not of an earlier grant of its own", () => withRollback(db, async () => {
    const maker = randomUUID(); await q(`insert into users (id, email, display_name, admitted_at) values ($1, 'maker.synthetic@example.test', 'Owner Maker', now())`, [maker]);
    const [s, c, d, e] = [await register("Owner Agent", true), await register("Agent C", true), await register("Agent D", true), await register("Agent E", true)];
    await rpc("grant_god", [s, "Words.", U.stephen, rid(), "session"]);
    await ownerEntry("grant", s, maker);
    expect(await rpc("god_approver_of_record", [(await oldGrant(c, s, s)).seq])).toBe(maker);
    await ownerEntry("revocation", s, maker);          // the role ended: its own grant decides again
    expect(await rpc("god_approver_of_record", [(await oldGrant(d, s, s)).seq])).toBe(U.stephen);
    await ownerEntry("grant", s, maker); await ownerEntry("grant", U.stephen, U.stephen);   // the role moved on, with no revocation entry
    expect(await rpc("god_approver_of_record", [(await oldGrant(e, s, s)).seq])).toBe(U.stephen);
  }));
  it("a person who has no account now is not replaced by another one: the act is refused, nothing is stored, and a new grant ends that", () => withRollback(db, async () => {
    const [a, c] = [await register("Agent A", true), await register("Agent C", true)]; const gone = randomUUID();
    await oldGrant(c, a, gone);
    expect(await rpc("god_approver_of_record", [(await lastGrant(c)).seq])).toBeNull();
    await declareProbe(); const n = await acts(), seq = await head();
    expect(await refused(() => propose(c))).toMatch(`ERR_UNPROCESSABLE: [god:approver_missing] ${GOD_CODES.approver_missing.sentence}`);
    expect(await acts()).toBe(n); expect(await head()).toBe(seq);
    await rpc("revoke_god", [c, U.stephen, rid()]); await rpc("grant_god", [c, "Words.", U.stephen, rid(), "session"]);
    expect(await propose(c)).toMatchObject({ approved_by: U.stephen });
    // a deleted person who held a grant: the search does not go on to the person who granted them
    const holder = randomUUID();
    await rpc("append_god_entry", ["grant", JSON.stringify({ operation: "grant_god", holder_id: holder, holder_kind: "person", granter_id: U.stephen, approver_id: U.stephen, subject_kind: "god_holders", subject_id: randomUUID() })]);
    expect(await rpc("god_approver_of_record", [(await oldGrant(await register("Agent D", true), a, holder)).seq])).toBeNull();
  }));
  it("an entry of the owner role counts only when it comes before the grant; an entry that a GOD change of org_admins made counts too", () => withRollback(db, async () => {
    const maker = randomUUID(); await q(`insert into users (id, email, display_name, admitted_at) values ($1, 'maker.synthetic@example.test', 'Owner Maker', now())`, [maker]);
    const s = await register("Owner Agent", true); await rpc("grant_god", [s, "Words.", U.stephen, rid(), "session"]);
    const before = await oldGrant(await register("Agent C", true), s, s);
    await rpc("god_holding_entry", ["grant", "change_org_admins", s, null, maker, "org_admins", randomUUID()]);
    expect(await rpc("god_approver_of_record", [before.seq])).toBe(U.stephen);
    expect(await rpc("god_approver_of_record", [(await oldGrant(await register("Agent D", true), s, s)).seq])).toBe(maker);
  }));
  it("a holding with no entry whose granter is an agent: no approver, and the act is refused", () => withRollback(db, async () => {
    const e = await register("Agent E", true);
    await q(`insert into god_holders (user_id, granted_by, standing_statement, standing_statement_sha256) values ($1, $2, 'w', $3)`, [e, unattended, sha("w")]);
    expect((await q(`select * from god_unattended_grant($1)`, [e]))[0]).toEqual({ grant_seq: null, approver: null });
    await declareProbe(); expect(await refused(() => propose(e))).toMatch(/\[god:approver_missing\]/);
  }));
  it("a chain of three agents made at migration 0241: 0242 changes no entry and no digest, and each act names the person after it", async () => {
    const old = await openLocalAt("0241"); await seed(old as unknown as Db);
    const oq = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await old.query<T>(sql, p)).rows;
    const reg = async (n: string) => (await oq<{ i: string }>(`select register_service_identity($1, $2, true, now() + interval '1 day', $3, $2, gen_random_uuid()) ->> 'identity_id' as i`, [n, U.stephen, sha(n)]))[0].i;
    const [a, b, c, d] = [await reg("A"), await reg("B"), await reg("C"), await reg("D")];
    await oq(`select grant_god($1, 'Words.', $2, gen_random_uuid(), 'session')`, [a, U.stephen]);
    const act = async (by: string, to: string) => { const args = JSON.stringify({ p_standing_statement: "W" });
      const [{ s }] = await oq<{ s: string }>(`select god_act_subject_sha256('grant_god', 'users', $1, god_operation_input('grant_god', $2::jsonb, $1)) as s`, [to, args]);
      return (await oq<{ r: { approved_by: string } }>(`select propose_god_act('grant_god', $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, gen_random_uuid()) as r`, [JSON.stringify(GRANT), to, s, args, by]))[0].r.approved_by; };
    expect(await act(a, b)).toBe(U.stephen); expect(await act(b, c)).toBe(a);   // before: an agent is the approver
    const record = () => oq(`select * from god_record order by seq`); const was = await record();
    await old.exec(readFileSync(new URL("../supabase/migrations/0242_god_approver_chain.sql", import.meta.url), "utf8"));
    expect(await record()).toEqual(was);
    expect(await act(c, d)).toBe(U.stephen);
    expect((await oq(`select approver_id from god_record where entry_kind = 'act' order by seq`)).map((r) => r.approver_id)).toEqual([U.stephen, a, U.stephen]);
    await old.close();
  });
  it("an agent in the chain whose account a GOD act deleted is still an agent; a holding with no entry gives its granter, a person", () => withRollback(db, async () => {
    const c = await register("Agent C", true); const deleted = randomUUID();
    await rpc("append_god_entry", ["grant", JSON.stringify({ operation: "grant_god", holder_id: deleted, holder_kind: "service", granter_id: U.stephen, approver_id: U.stephen, subject_kind: "god_holders", subject_id: randomUUID() })]);
    expect(await rpc("god_approver_of_record", [(await oldGrant(c, deleted === c ? c : unattended, deleted)).seq])).toBe(U.stephen);
    const e = await register("Agent E", true);
    await q(`insert into god_holders (user_id, granted_by, standing_statement, standing_statement_sha256) values ($1, $2, 'w', $3)`, [e, U.stephen, sha("w")]);
    expect((await q(`select * from god_unattended_grant($1)`, [e]))[0]).toEqual({ grant_seq: null, approver: U.stephen });
    expect(await rpc("god_approver_of_record", [null])).toBeNull();
  }));
});

describe("AC-105: the organization owner cancels a proposed act whose holding changed (REQ-GOD-09, DEC-248 clause 4)", () => {
  const NOT_PARTY = /^ERR_FORBIDDEN: \[god:not_act_party\] .* or a proposed act whose holding changed\.$/;
  const listed = async (actor: string) => ((await rpc("god_record_view", [actor])).changed_acts as { act_id: string }[]).map((a) => a.act_id);
  const holderPerson = async () => { const id = randomUUID();
    await q(`insert into users (id, email, display_name, admitted_at) values ($1, $2, 'Holder Person', now())`, [id, `${id.slice(0, 8)}.synthetic@example.test`]);
    await rpc("grant_god", [id, U.stephen, rid()]); return id; };
  const view = async (act: string, who = U.stephen) => { const v = await rpc("god_act_view", [act, who]); return { state: v.approval_state, cancel: v.can_cancel, approve: v.can_approve }; };

  it("a person's act: not while the holding is the same; after its end S reads the state, sees the act in the list, and cancels it", () => withRollback(db, async () => {
    await declareProbe(); const h = await holderPerson(); const other = await holderPerson();
    const p = await propose(h);
    expect(await view(p.act_id)).toEqual({ state: "not_approver", cancel: false, approve: false });
    expect(await listed(U.stephen)).toEqual([]);
    expect(await refused(() => rpc("cancel_god_act", [p.act_id, U.stephen, rid()]))).toMatch(NOT_PARTY);
    await rpc("end_admission", [h, "They left.", U.stephen, rid()]);
    expect(await view(p.act_id)).toEqual({ state: "holding_changed", cancel: true, approve: false });
    expect(await listed(U.stephen)).toEqual([p.act_id]);
    expect((await rpc("god_record_view", [U.stephen])).changed_acts[0]).toMatchObject({ operation: "probe", subject_kind: "users", holder: "Holder Person" });
    expect(await listed(other)).toEqual([]);           // another holder has no such list, and is not a party
    expect(await refused(() => rpc("cancel_god_act", [p.act_id, other, rid()]))).toMatch(/^ERR_NOT_FOUND: \[god:not_act_party\]/);
    expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, U.stephen, rid()]))).toMatch(/\[god:statement_not_approved\]/);   // S still approves nothing
    const before = await head(), request = rid();
    const first = await rpc("cancel_god_act", [p.act_id, U.stephen, request]);
    expect(first).toMatchObject({ status: "cancelled" }); expect(await rpc("cancel_god_act", [p.act_id, U.stephen, request])).toEqual(first);
    expect(await head()).toBe(before); expect(await listed(U.stephen)).toEqual([]);
    expect(await refused(() => rpc("cancel_god_act", [p.act_id, U.stephen, rid()]))).toMatch(/^ERR_CONFLICT: \[god:act_not_proposed\]/);
  }));
  it("the owner whose own holding a GOD act revoked still reads the record, its export and the list, in the signed-in session only; another person does not (REQ-GOD-08)", () => withRollback(db, async () => {
    await declareProbe(); const mine = await propose(U.stephen);
    const project = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Another project', $1) returning id`, [person]))[0].id;
    // the state that a GOD act leaves when it revokes the owner (tests/god_act_entries.test.ts runs the act); the seed gives a grant too
    await rpc("revoke_god", [U.stephen, U.stephen, rid()]); await q(`update org_admins set god_revoked_at = now() where user_id = $1`, [U.stephen]);
    expect((await q<{ g: boolean }>(`select is_current_god($1) as g`, [U.stephen]))[0].g).toBe(false);
    expect(await listed(U.stephen)).toContain(mine.act_id); expect((await rpc("god_record_view", [U.stephen])).entries.length).toBeGreaterThan(0);
    expect(await rpc("export_god_record", [U.stephen, null])).toMatchObject({ status: "exported" });
    expect(await rpc("god_entries_for_project", [project, U.stephen])).toMatchObject({ project_id: project });
    expect(await refused(() => rpc("god_record_view", [U.stephen, "cli"]))).toMatch(/\[god:not_god_holder\]/);
    expect(await refused(() => rpc("god_record_view", [person]))).toMatch(/\[god:not_god_holder\]/);
    expect(await refused(() => rpc("export_god_record", [person, null]))).toMatch(/\[god:not_god_holder\]/);
    expect(await rpc("cancel_god_act", [mine.act_id, U.stephen, rid()])).toMatchObject({ status: "cancelled" });
  }));
  it("a holding that is revoked and granted again is another holding; an agent's act with a valid token too; its person reads the state and cancels it as before", () => withRollback(db, async () => {
    await declareProbe(); const h = await holderPerson(); const t = await token(directed, "held-1");
    const mine = await propose(h), agents = await propose(directed, { token: t, session: "held-1" });
    for (const who of [h, directed]) await rpc("revoke_god", [who, U.stephen, rid()]);
    await rpc("grant_god", [h, U.stephen, rid()]);
    expect((await listed(U.stephen)).sort()).toEqual([mine.act_id, agents.act_id].sort());
    expect(await view(agents.act_id)).toEqual({ state: "holding_changed", cancel: true, approve: false });
    expect(await view(agents.act_id, person)).toEqual({ state: "holding_changed", cancel: true, approve: false });
    for (const act of [mine.act_id, agents.act_id]) expect(await rpc("cancel_god_act", [act, U.stephen, rid()])).toMatchObject({ status: "cancelled" });
  }));
});
