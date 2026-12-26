// T-GOD03-02 (revision v0.30, R23 and R24, Q23 A and Q24 A; DEC-512, DEC-517; spec REQ-GOD-01, REQ-GOD-05, REQ-GOD-06; ADR-016
// points 2 and 5; migrations 0204 and 0205). R24: a grant, revocation, credential or correction entry that a GOD act makes names
// the act's approver (god_acts.approved_by) as approver; the same function outside an act names its actor. For a person's act
// the approver is the holder, so only the acts of a directed agent (its person) and of an unattended agent (the person who
// granted it) show the rule. R23: a handover by a GOD act makes the outgoing owner's holding with the outgoing owner as granter,
// and the new S's entry names the same approver; only the act that runs hand_over_org_admin adds a handover decision.
// Each case has an installation of its own on PGlite (its first owner by the first-owner step), as the lock-out drill of
// tests/first_owner.test.ts has. Security-sensitive (who is S, the GOD record): reviewed at high effort.
import { describe, it, expect, afterEach } from "vitest";
import { withSessionCode } from "./_session_code";
import { createHash, randomUUID } from "node:crypto";
import { AUTH_STAND_IN, openLocal } from "./db";

type Json = Record<string, unknown>;
const REMOTE = !!process.env.STAGING_DATABASE_URL;
const call = (fn: string, args: unknown[]) => `select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`;
const rid = () => randomUUID();
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const DOMAIN = "act-entries.example.test";
const CANCEL = /^ERR_FORBIDDEN: \[god:recovery_cancel_not_owner\] /;

/** A new installation: the first owner S, and the people and agents the cases need, each GOD holding granted by S. */
async function installation() {
  const x = await openLocal();
  await x.exec(AUTH_STAND_IN);
  const xq = async <T = Json>(sql: string, p: unknown[] = []) => (await x.query<T>(sql, p)).rows;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
  const xr = async (fn: string, args: unknown[]): Promise<any> => (await xq<{ r: unknown }>(call(fn, args), args))[0].r;
  const refusal = async (fn: () => Promise<unknown>) => { try { await fn(); return "ok"; } catch (e) { return (e as Error).message; } };
  /** A person who signed in with a verified Google identity, admitted. */
  const signedIn = async (name: string) => {
    const id = randomUUID(); const email = `${name}.${id.slice(0, 8)}@${DOMAIN}`;
    await xq(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [id, email]);
    await xq(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
      [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
    await xq(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, now(), $1)`, [id, email]);
    return { id, email };
  };
  const first = await signedIn("first.owner");
  await xq(`update users set admitted_at = null, admitted_by = null where id = $1`, [first.id]);
  await xr("set_first_owner_email", [first.email]);
  expect(await xr("first_owner", [first.id, rid()])).toMatchObject({ status: "admitted" });
  const person = await signedIn("holder");   // a person who holds GOD
  expect(await xr("grant_god", [person.id, first.id, rid()])).toMatchObject({ status: "granted" });
  const register = async (name: string, unattended: boolean) =>
    (await xr("register_service_identity", [name, person.id, unattended, later(30 * 86_400_000), sha(randomUUID()), first.id, rid()])).identity_id as string;
  const directed = await register("Directed Agent", false);
  const unattended = await register("Nightly Job", true);
  for (const a of [directed, unattended])
    expect(await xr("grant_god", [a, "Standing statement: this agent may act for the owner (R-54).", first.id, rid(), "session"])).toMatchObject({ status: "granted" });
  /** A real GOD act. A person's act and a directed agent's act are approved by their approver; an unattended act applies at once. */
  const act = async (holder: string, op: string, codes: string[], kind: string, id: string, args: Json = {}) => {
    const a = JSON.stringify(args);
    const [{ d }] = await xq<{ d: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as d`, [op, kind, id, a]);
    let token: string | null = null, session: string | null = null;
    if (holder === directed) {
      token = `cyos_dir_${randomUUID()}`; session = `s-${randomUUID().slice(0, 8)}`;
      await xr("create_direction_token", [directed, session, later(3_600_000), sha(token), person.id, rid()]);
    }
    const p = await xr("propose_god_act", [op, JSON.stringify(await withSessionCode(xq, op, codes, kind, id, args, holder)), kind, id, d, a, token ? sha(token) : null, session, holder, rid()]);
    if (p.state === "applied") return p;
    return xr("approve_god_act", [p.act_id, p.statement_sha256, holder === directed ? person.id : holder, rid()]);
  };
  /** The entries after `seq`, as the record names them. */
  const entries = (seq: number) => xq<{ entry_kind: string; operation: string; holder_id: string; granter_id: string | null; approver_id: string | null; subject_kind: string }>(
    `select entry_kind, operation, holder_id, granter_id, approver_id, subject_kind from god_record where seq > $1 and entry_kind <> 'act' order by seq`, [seq]);
  const head = async () => Number((await xq<{ s: string }>(`select coalesce(max(seq), 0) as s from god_record`))[0].s);
  return { x, xq, xr, refusal, signedIn, first, person, directed, unattended, act, entries, head, close: () => x.close() };
}

describe.skipIf(REMOTE)("an entry that a GOD act makes names the act's approver (revision v0.30, R24; REQ-GOD-06)", () => {
  let i: Awaited<ReturnType<typeof installation>> | undefined;
  afterEach(async () => { await i?.close(); i = undefined; });

  it("grant_god, revoke_god, rotate_service_credential and retire_service_identity: an unattended agent's act names its approver of record", async () => {
    i = await installation();
    const { first, unattended } = i;
    const other = await i.signedIn("other");
    const spare = (await i.xr("register_service_identity", ["Spare", i.person.id, true, later(86_400_000), sha(randomUUID()), first.id, rid()])).identity_id as string;
    await i.xr("grant_god", [spare, "Standing statement: spare (R-54).", first.id, rid(), "session"]);
    let seq = await i.head();
    expect(await i.act(unattended, "grant_god", ["god:not_owner", "god:session_only"], "users", other.id)).toMatchObject({ status: "applied", approved_by: first.id });
    expect(await i.entries(seq)).toEqual([{ entry_kind: "grant", operation: "grant_god", holder_id: other.id, granter_id: unattended, approver_id: first.id, subject_kind: "god_holders" }]);
    seq = await i.head();
    expect(await i.act(unattended, "revoke_god", ["god:not_owner", "god:session_only"], "users", other.id)).toMatchObject({ status: "applied" });
    expect(await i.entries(seq)).toEqual([{ entry_kind: "revocation", operation: "revoke_god", holder_id: other.id, granter_id: unattended, approver_id: first.id, subject_kind: "god_holders" }]);
    seq = await i.head();
    expect(await i.act(unattended, "rotate_service_credential", ["god:not_owner", "core:not_owner", "god:session_only", "channel:approval_needs_session"], "service_identities", spare,
      { p_expires_at: later(86_400_000), p_credential_sha256: sha(randomUUID()) })).toMatchObject({ status: "applied" });
    expect(await i.entries(seq)).toEqual([{ entry_kind: "credential", operation: "rotate_service_credential", holder_id: spare, granter_id: first.id, approver_id: first.id, subject_kind: "service_credentials" }]);
    seq = await i.head();
    expect(await i.act(unattended, "retire_service_identity", ["god:not_owner", "core:not_owner", "god:session_only", "channel:approval_needs_session"], "service_identities", spare)).toMatchObject({ status: "applied" });
    expect(await i.entries(seq)).toEqual([{ entry_kind: "revocation", operation: "retire_service_identity", holder_id: spare, granter_id: first.id, approver_id: first.id, subject_kind: "god_holders" }]);
  });
  it("end_admission and revoke_god: a directed agent's act names its person, who approved it", async () => {
    i = await installation();
    const { person, directed } = i;
    const other = await i.signedIn("other");
    await i.xr("grant_god", [other.id, i.first.id, rid()]);
    let seq = await i.head();
    expect(await i.act(directed, "revoke_god", ["god:not_owner", "god:session_only"], "users", other.id)).toMatchObject({ status: "applied", approved_by: person.id });
    expect(await i.entries(seq)).toEqual([{ entry_kind: "revocation", operation: "revoke_god", holder_id: other.id, granter_id: i.first.id, approver_id: person.id, subject_kind: "god_holders" }]);
    await i.xr("grant_god", [other.id, i.first.id, rid()]);
    seq = await i.head();
    expect(await i.act(directed, "end_admission", ["god:not_owner", "core:not_owner", "channel:approval_needs_session"], "users", other.id, { p_reason: "Left" }))
      .toMatchObject({ status: "applied", approved_by: person.id });
    expect(await i.entries(seq)).toEqual([{ entry_kind: "revocation", operation: "end_admission", holder_id: other.id, granter_id: i.first.id, approver_id: person.id, subject_kind: "god_holders" }]);
  });
  it("correct_god_entry: the correction entry of an unattended agent's act names the person who granted it", async () => {
    i = await installation();
    const { first, unattended } = i;
    const [{ seq: cited }] = await i.xq<{ seq: string }>(`select max(seq) as seq from god_record`);
    const seq = await i.head();
    expect(await i.act(unattended, "correct_god_entry", ["god:not_corrector", "god:session_only"], "installation", (await i.xq<{ id: string }>(`select god_installation_id()::text as id`))[0].id,
      { p_seq: Number(cited), p_reason: "The drill corrects an entry.", p_fields: { operation: "grant_god" } })).toMatchObject({ status: "applied" });
    expect((await i.xq<{ entry_kind: string; approver_id: string }>(`select entry_kind, approver_id from god_record where seq > $1 and entry_kind = 'correction'`, [seq])))
      .toEqual([{ entry_kind: "correction", approver_id: first.id }]);
  });
  // tasks v0.44 names both kinds of agent for each function: these are the pairs that the cases above leave out
  it("a directed agent's act of grant_god, rotate_service_credential, retire_service_identity and correct_god_entry names its person; an unattended agent's end_admission names the person who granted it", async () => {
    i = await installation();
    const { first, person, directed, unattended } = i;
    const other = await i.signedIn("other");
    const spare = (await i.xr("register_service_identity", ["Spare", person.id, true, later(86_400_000), sha(randomUUID()), first.id, rid()])).identity_id as string;
    await i.xr("grant_god", [spare, "Standing statement: spare (R-54).", first.id, rid(), "session"]);
    const IDENTITY = ["god:not_owner", "core:not_owner", "god:session_only", "channel:approval_needs_session"];
    const here = (await i.xq<{ id: string }>(`select god_installation_id()::text as id`))[0].id;
    const cases: Array<[string, string, string[], string, string, Json, string, string]> = [
      [directed, "grant_god", ["god:not_owner", "god:session_only"], "users", other.id, {}, "grant", person.id],
      [directed, "rotate_service_credential", IDENTITY, "service_identities", spare, { p_expires_at: later(86_400_000), p_credential_sha256: sha(randomUUID()) }, "credential", person.id],
      [directed, "retire_service_identity", IDENTITY, "service_identities", spare, {}, "revocation", person.id],
      [directed, "correct_god_entry", ["god:not_corrector", "god:session_only"], "installation", here, { p_seq: await i.head(), p_reason: "The drill corrects an entry.", p_fields: { operation: "grant_god" } }, "correction", person.id],
      [unattended, "end_admission", ["god:not_owner", "core:not_owner", "channel:approval_needs_session"], "users", other.id, { p_reason: "Left" }, "revocation", first.id],
    ];
    for (const [agent, op, codes, kind, id, args, entry, approver] of cases) {
      const seq = await i.head();
      expect(await i.act(agent, op, codes, kind, id, args), op).toMatchObject({ status: "applied", approved_by: approver });
      expect((await i.entries(seq)).map((e) => [e.entry_kind, e.approver_id]), op).toEqual([[entry, approver]]);
    }
  });
  // the review of 50bfeead3, L-6: the holding triggers read the approver by the same helper, and keep no copy of the rule
  it("the holding triggers read the approver by god_entry_approver", async () => {
    i = await installation();
    for (const fn of ["org_admins_god_entries()", "god_holders_service_statement()"]) {
      const [{ d }] = await i.xq<{ d: string }>(`select pg_get_functiondef($1::regprocedure) as d`, [fn]);
      expect([fn, d.includes("god_entry_approver(null)"), /\ba\.approved_by\b/.test(d)]).toEqual([fn, true, false]);
    }
  });
  it("outside an act each entry names its actor", async () => {
    i = await installation();
    const { first } = i;
    const other = await i.signedIn("other");
    const seq = await i.head();
    await i.xr("grant_god", [other.id, first.id, rid()]);
    await i.xr("revoke_god", [other.id, first.id, rid()]);
    expect((await i.entries(seq)).map((e) => [e.entry_kind, e.approver_id])).toEqual([["grant", first.id], ["revocation", first.id]]);
  });
});

describe.skipIf(REMOTE)("a handover by a GOD act (revision v0.30, R23; REQ-GOD-01, REQ-GOD-05)", () => {
  let i: Awaited<ReturnType<typeof installation>> | undefined;
  afterEach(async () => { await i?.close(); i = undefined; });
  const HANDOVER = ["god:not_owner", "channel:approval_needs_session"];
  /** The two entries of the handover after `seq`: the outgoing owner's new holding and the new S's holding as S. */
  const handoverEntries = (seq: number) => i!.xq<{ holder_id: string; granter_id: string | null; approver_id: string; subject_kind: string }>(
    `select holder_id, granter_id, approver_id, subject_kind from god_record where seq > $1 and entry_kind = 'grant' and operation = 'handover' order by seq`, [seq]);

  for (const who of ["person", "directed", "unattended"] as const)
    it(`by the act of ${who === "person" ? "a person" : who === "directed" ? "a directed agent" : "an unattended agent"}: the outgoing owner is the granter, and both entries name the act's approver`, async () => {
      i = await installation();
      const holder = who === "person" ? i.person.id : who === "directed" ? i.directed : i.unattended;
      const approver = who === "unattended" ? i.first.id : i.person.id;
      const next = await i.signedIn("next");
      const seq = await i.head();
      const r = await i.act(holder, "hand_over_org_admin", HANDOVER, "users", next.id);
      expect(r).toMatchObject({ status: "applied", approved_by: approver, result: { status: "moved", from_user_id: i.first.id, to_user_id: next.id } });
      expect(await handoverEntries(seq)).toEqual([
        { holder_id: i.first.id, granter_id: i.first.id, approver_id: approver, subject_kind: "god_holders" },
        { holder_id: next.id, granter_id: null, approver_id: approver, subject_kind: "installation_decisions" }]);
      expect(await i.xq(`select god_act_id from installation_decisions where method = 'handover'`)).toEqual([{ god_act_id: r.act_id }]);
    });
  it("an outgoing owner who already holds a god_holders row keeps it, and no grant entry is made for them", async () => {
    i = await installation();
    const { first, person } = i;
    await i.xr("grant_god", [first.id, first.id, rid()]);
    const [{ id: row }] = await i.xq<{ id: string }>(`select id from god_holders where user_id = $1 and effective_to is null`, [first.id]);
    const next = await i.signedIn("next");
    const seq = await i.head();
    await i.act(person.id, "hand_over_org_admin", HANDOVER, "users", next.id);
    expect(await i.xq(`select id from god_holders where user_id = $1 and effective_to is null`, [first.id])).toEqual([{ id: row }]);
    expect(await handoverEntries(seq)).toEqual([{ holder_id: next.id, granter_id: null, approver_id: person.id, subject_kind: "installation_decisions" }]);
  });
  it("an outgoing S whose holding as S a GOD act revoked gets no holding", async () => {
    i = await installation();
    const { first, person } = i;
    expect(await i.act(person.id, "revoke_god", ["god:not_owner", "god:session_only"], "users", first.id)).toMatchObject({ status: "applied", result: { status: "revoked" } });
    expect(await i.xr("god_record_view", [first.id])).toMatchObject({ can_correct: true });   // the owner still reads the record (REQ-GOD-08, T-GOD02-10)
    const next = await i.signedIn("next");
    const seq = await i.head();
    await i.act(person.id, "hand_over_org_admin", HANDOVER, "users", next.id);
    expect(await i.xq(`select count(*)::int as n from god_holders where user_id = $1 and effective_to is null`, [first.id])).toEqual([{ n: 0 }]);
    expect(await handoverEntries(seq)).toEqual([{ holder_id: next.id, granter_id: null, approver_id: person.id, subject_kind: "installation_decisions" }]);
  });
  it("another applying act that adds a handover row is refused; the act of the handover that names another act is refused too", async () => {
    i = await installation();
    const { person, first } = i;
    for (const [operation, ownAct] of [["god_change", true], ["hand_over_org_admin", false]] as const) {
      await i.x.exec("begin");
      try {
        const act = randomUUID();
        await i.xq(`select set_config('cyberos.core_write', 'restore', true)`);
        await i.xq(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                      state, applying_txid, approved_by, request_id)
                    values ($1, $2, 'holder:fixture', $3, '{god:not_owner}', 'users', $4, $5, 's', encode(sha256('s'::bytea), 'hex'),
                      'applying', txid_current(), $2, $6)`, [act, person.id, operation, first.id, "0".repeat(64), rid()]);
        await i.xq(`select set_config('cyberos.core_write', '', true)`);
        await i.xq(`select set_config('cyberos.god_act', $1, true)`, [act]);
        expect(await i.refusal(() => i!.xq(`insert into installation_decisions (method, actor_id, email, request_id, god_act_id) values ('handover', $1, $2, $3, $4)`,
          [person.id, person.email, rid(), ownAct ? act : null])), operation).toMatch(CANCEL);
      } finally { await i.x.exec("rollback"); }
    }
    expect(await i.xq(`select count(*)::int as n from installation_decisions where method = 'handover'`)).toEqual([{ n: 0 }]);
  });
});
