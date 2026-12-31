// The records that say who signs in, whom a guard covers and what a licence covers (REQ-GOD-05, REQ-ENT-04, D-083; migration god_kind_guards).
// Every table has a GOD change and a GOD delete. A change that passes a rule which no act sets aside is refused, and one that passes a rule which an act can
// set aside names its code. For a person, a directed AI and an unattended AI. Security-sensitive: access rules. Synthetic data only.
import { beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pairDevice } from "../src/domain/connector";
import { asRole, AUTH_STAND_IN, openLocalAt, seed, withRollback, type Db } from "./db";
import { rid } from "./team-fixtures";
import { act, agent, change, db, f, id, KEPT, later, missing, mustName, one, openGuard, propose, q, refusal, rpc, SESSION, sha, WHO } from "./god-verdict-fixtures";
import { raw, row, S, type Obj } from "./god-delivery-fixtures";

beforeAll(async () => { await openGuard(); }, 120_000);
const NOT_OWNER = "god:not_owner"; const CH = "c".repeat(43); const HASH = "a".repeat(64);
const handover = async (user: string) => { await rpc("shell_handover_issue", [user, CH, HASH]); return row(`select id from shell_handovers where code_hash = $1`, [HASH]); };
const take = () => rpc("shell_handover_take", [HASH, CH]) as Promise<Obj>;

const HOLDERS = ["owner", ...WHO] as const; const holder = (h: (typeof HOLDERS)[number]) => (h === "owner" ? S : id[h]);
/** each code that an act on a sign-in handover may name */
const EACH = ["C-26", NOT_OWNER, SESSION];
describe.each(HOLDERS)("%s: a sign-in handover keeps its person, its verifier and its time, and a used one stays as it is", (w) => {
  it("no act gives the open row another id, verifier, code or later end, and no act changes a used row; a delete stays", () => withRollback(db, async () => {
    const who = holder(w); const key = await handover(who); const later = new Date(Date.now() + 3_600_000).toISOString();
    for (const fields of [{ id: rid() }, { challenge: "d".repeat(43) }, { code_hash: "b".repeat(64) }, { expires_at: later }]) expect(await refusal(() => change(who, EACH, "shell_handovers", key, fields)), JSON.stringify(fields)).toContain("[core:invariant]");
    expect(await change(who, ["C-26", NOT_OWNER], "shell_handovers", key, { created_at: "2001-01-01T00:00:00Z" })).toMatchObject({ state: "applied" });   // no sign-in reads it
    expect(await take()).toEqual({ status: "taken", user_id: who });   // the person who signed in
    expect(await take()).toMatchObject({ status: "refused", reason: "core:handover_used" });
    const { t: end } = (await q(`select expires_at - interval '1 second' as t from shell_handovers where id = $1`, [key]))[0] as Obj;
    for (const fields of [{ created_at: "2002-01-01T00:00:00Z" }, { used_at: null }, { used_at: later }, { expires_at: end }, { user_id: await f.person() }]) expect(await refusal(() => change(who, EACH, "shell_handovers", key, fields)), `used: ${JSON.stringify(fields)}`).toContain("[core:invariant]");
    expect(await refusal(() => act(who, "god_delete", ["C-26", NOT_OWNER], "shell_handovers", key, {}))).toBeNull();
  }));
  const SOON = () => new Date(Date.now() + 5_000).toISOString();
  it.each([["marks it used", () => ({ used_at: new Date().toISOString() }), "core:handover_used"], ["makes its end earlier", () => ({ expires_at: SOON() }), null], ["deletes it", () => null, "core:handover_unknown"]] as [string, () => Obj | null, string | null][])(
    "an act that names the code of the owner %s, and the row keeps its person", (_n, make, reason) => withRollback(db, async () => {
      const who = holder(w); const key = await handover(who); const fields = make(); const run = (codes: string[]) => act(who, fields ? "god_change" : "god_delete", codes, "shell_handovers", key, fields ? { p_fields: fields } : {});
      expect(await refusal(() => run(["C-26"]))).toContain(`[${NOT_OWNER}]`); expect(await run(["C-26", NOT_OWNER])).toMatchObject({ state: "applied" });
      const after = (await q(`select user_id, used_at is not null as used, expires_at from shell_handovers where id = $1`, [key]))[0] as Obj | undefined;
      if (!fields) expect(after).toBeUndefined(); else expect(after).toMatchObject({ user_id: who, used: "used_at" in fields, ...("expires_at" in fields ? { expires_at: new Date(fields.expires_at as string) } : {}) });
      expect(await take()).toEqual(reason ? { status: "refused", reason } : { status: "taken", user_id: who });
    }));
});

describe("no act changes whom a sign-in handover names", () => {
  /** each kind of account that a change can name */
  const TARGETS: Record<string, (who: string) => Promise<string>> = {
    "an ordinary person": () => f.person("Ordinary"), "the owner": async () => S, "the holder of the act": async (who) => who, "an agent that holds GOD": async () => id["unattended AI"], "an agent with no GOD": () => agent(),
    "a person who holds GOD": async () => { const p = await f.person("Second holder"); await rpc("grant_god", [p, S, rid()]); return p; },
    "a person who is not admitted": async () => { const p = await f.person("Not admitted"); await raw(`update users set admitted_at = null, admitted_by = null where id = $1`, [p]); return p; },
  };
  for (const h of HOLDERS) it.each(Object.keys(TARGETS))(`${h}: to %s`, (t) => withRollback(db, async () => {
    const who = holder(h); const from = await f.person("From"); const to = await TARGETS[t](who); const key = await handover(from);
    for (const fields of [{ user_id: to }, { user_id: to, used_at: new Date().toISOString() }]) expect(await refusal(() => change(who, EACH, "shell_handovers", key, fields)), JSON.stringify(Object.keys(fields))).toContain("[core:invariant]");
    expect(await refusal(() => change(who, ["C-26", NOT_OWNER, "core:invariant"], "shell_handovers", key, { user_id: to }))).not.toBeNull();   // an act does not set the refusal aside by its code
    expect(await take()).toEqual({ status: "taken", user_id: from });
  }));
  it.each(HOLDERS)("%s: not from themself to an ordinary person", (h) => withRollback(db, async () => {
    const who = holder(h); const to = await f.person("Ordinary"); const key = await handover(who); expect(await refusal(() => change(who, ["C-26", NOT_OWNER], "shell_handovers", key, { user_id: to }))).toContain("[core:invariant]"); expect(await take()).toEqual({ status: "taken", user_id: who });
  }));
  it("a change that names the person whom the row already names stays", () => withRollback(db, async () => {
    const who = id["person holder"]; const key = await handover(who); expect(await change(who, ["C-26", NOT_OWNER], "shell_handovers", key, { user_id: who })).toMatchObject({ state: "applied" }); expect(await take()).toEqual({ status: "taken", user_id: who });
  }));
});
it("a service account with no row in service_identities is an identity too, and a person is none (is_identity)", () => withRollback(db, async () => {
  const a = await agent(); const isIdentity = async (u: string) => (await one<{ x: boolean }>(`select is_identity($1) as x`, [u])).x;
  await raw(`delete from service_identities where user_id = $1`, [a]); expect(await isIdentity(a)).toBe(true); expect(await isIdentity(await f.person("Ordinary"))).toBe(false);
}));

const PERSON_ONLY = "[god:identity_change_person_only]"; const CREDENTIAL_ONLY = "[god:credential_change_person_only]"; const OWN_ACCOUNT = "[god:pairing_own_account_only]"; const INVARIANT = "[core:invariant] This would break an internal invariant of the records, which no act changes: ";
/** The act names each code that a refusal gives. Then an act of a person applies, and one of an identity is refused with `code` and changes nothing. With no `code` it applies for each holder. `applies` names another expectation. */
const onlyPerson = async (who: string, code: string | null, facts: () => Promise<unknown>, op: string, kind: string, key: string, args: Obj, applies = code === null || who === id["person holder"]) => {
  const before = await facts(); const codes = ["C-26"];
  for (let i = 0; i < 14; i++) {
    const m = await refusal(() => act(who, op, codes, kind, key, args));
    if (m === null || (code && m.includes(code))) {
      expect(m === null).toBe(applies); expect(await facts()).toEqual(before);
      if (applies) { expect(await act(who, op, codes, kind, key, args)).toMatchObject({ state: "applied" }); expect(await facts()).not.toEqual(before); }
      return;
    }
    const more = [...m.matchAll(/\b(?:god|core|channel|team|agent|sdd|module):[a-z_]+/g)].map((x) => x[0]).filter((c) => !codes.includes(c) && !c.startsWith("core:in")); if (!more.length) throw new Error(m); codes.push(...new Set(more));
  }
  throw new Error("the act did not end");
};
describe.each(WHO)("%s: only an act of a person changes who is an identity (is_identity)", (w) => {
  const byPerson = w === "person holder"; const persons = () => ({ kind: "person", admitted_at: new Date().toISOString(), admitted_by: S });
  const facts = (user: string) => q(`select (select kind from users where id = $1) as kind, (select jsonb_agg(to_jsonb(i) order by i.user_id) from service_identities i) as rows`, [user]);
  const expected = (op: string, kind: string, key: string, args: Obj, user: string) => onlyPerson(id[w], PERSON_ONLY, () => facts(user), op, kind, key, args);
  it("the kind of an account: from an identity to a person, from a person to an identity, and its own", () => withRollback(db, async () => {
    const other = await agent(); await db.exec("savepoint s"); await expected("god_change", "users", other, { p_fields: persons() }, other); await db.exec("rollback to savepoint s");
    const p = await f.person("Ordinary"); await expected("god_change", "users", p, { p_fields: { kind: "service", admitted_at: null, admitted_by: null } }, p);
    if (!byPerson) await expected("god_change", "users", id[w], { p_fields: { kind: "person" } }, id[w]);
  }));
  it.each(["name", "unattended", "answerable_user_id", "purpose", "retired_at"])("a change of %s of an identity", (column) => withRollback(db, async () => {
    const other = await agent(); const spare = await f.person("Spare");
    const fields: Record<string, Obj> = { name: { name: "Other" }, unattended: { unattended: true }, answerable_user_id: { answerable_user_id: spare }, purpose: { purpose: "job" }, retired_at: { retired_at: new Date().toISOString(), retired_by: S } };
    await expected("god_change", "service_identities", other, { p_fields: fields[column] }, other);
  }));
  it("a delete of an identity, also with its account or with the person who answers for it", () => withRollback(db, async () => {
    for (const kind of ["service_identities", "users", "the person who answers"]) {
      await db.exec("savepoint s"); const other = await agent(); let key = other;
      if (kind === "the person who answers") { key = await f.person("Answers"); await raw(`update service_identities set answerable_user_id = $2 where user_id = $1`, [other, key]); }
      await expected("god_delete", kind === "service_identities" ? kind : "users", key, {}, other); await db.exec("rollback to savepoint s");
    }
  }));
  it("the operations that register an identity, retire it, or name who answers for it", () => withRollback(db, async () => {
    const other = await agent(); const installation = (await one<{ id: string }>(`select god_installation_id()::text as id`)).id; const next = await f.person("Answers");
    const register = { p_name: "New", p_answerable: S, p_unattended: false, p_expires_at: later(), p_credential_sha256: sha(rid()) };
    for (const [op, kind, key, args] of [["register_service_identity", "installation", installation, register], ["retire_service_identity", "service_identities", other, {}], ["set_answerable_person", "service_identities", other, { p_person: next }]] as [string, string, string, Obj][]) {
      await db.exec("savepoint s"); await expected(op, kind, key, args, other); await db.exec("rollback to savepoint s");
    }
  }));
  it("a change that keeps the kind and the values of the identity stays", () => withRollback(db, async () => {
    const other = await agent(); const codes = ["C-26", NOT_OWNER, SESSION]; expect(await refusal(() => change(id[w], codes, "users", other, { display_name: "Other", kind: "service" }))).toBeNull();
    const { name } = await one<{ name: string }>(`select name from service_identities where user_id = $1`, [other]); expect(await refusal(() => change(id[w], codes, "service_identities", other, { name }))).toBeNull();
  }));
});
/** A credential of an identity, with the columns that say whose it is, its fingerprint and when it ended. */
const CREDENTIALS = {
  service_credentials: { who: "identity", digest: "credential_sha256", end: { ended_at: "now" }, make: async () => { const a = await agent(); return { user: a, key: (await one<{ i: string }>(`select id::text as i from service_credentials where identity = $1`, [a])).i, other: async () => { const b = await agent(); await raw(`delete from service_credentials where identity = $1`, [b]); return b; } }; } },
} as const;
describe.each(WHO)("%s: only an act of a person issues a credential or gives it to another account (god_act_by_identity)", (w) => {
  const usable = async (digest: string) => (await q<{ identity: string; usable: boolean }>(`select identity, usable from resolve_service_credential($1)`, [digest]))[0];
  describe.each(Object.keys(CREDENTIALS) as (keyof typeof CREDENTIALS)[])("%s", (table) => {
    const c = CREDENTIALS[table]; const now = () => new Date().toISOString(); const end = () => Object.fromEntries(Object.entries(c.end).map(([k, v]) => [k, v === "now" ? now() : v]));
    const facts = () => q(`select to_jsonb(c) - 'last_used_at' as c from ${table} c order by id`);
    it.each(["the account", "the fingerprint", "a later end", "valid again"])("a change of %s", (what) => withRollback(db, async () => {
      const x = await c.make(); if (what === "valid again") await raw(`update ${table} set ${Object.keys(c.end).map((k, i) => `${k} = $${i + 2}`).join(", ")} where id = $1`, [x.key, ...Object.values(end())]);
      const fields: Record<string, () => Promise<Obj>> = { "the account": async () => ({ [c.who]: await x.other() }), "the fingerprint": async () => ({ [c.digest]: sha(rid()) }), "a later end": async () => ({ expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString() }), "valid again": async () => Object.fromEntries(Object.keys(c.end).map((k) => [k, null])) };
      await onlyPerson(id[w], CREDENTIAL_ONLY, facts, "god_change", table, x.key, { p_fields: await fields[what]() });
    }));
    it("each holder ends one: an earlier end, the time when it ended, and a delete", () => withRollback(db, async () => {
      for (const fields of [{ expires_at: new Date(Date.now() + 60_000).toISOString() }, end(), null]) { await db.exec("savepoint s"); const x = await c.make(); await onlyPerson(id[w], null, facts, fields ? "god_change" : "god_delete", table, x.key, fields ? { p_fields: fields } : {}); await db.exec("rollback to savepoint s"); }
    }));
  });
  it("rotate_service_credential for another identity and for its own", () => withRollback(db, async () => {
    for (const target of [await agent(), id["directed AI"], id["unattended AI"]]) {
      await db.exec("savepoint s"); const digest = sha(rid()); await onlyPerson(id[w], CREDENTIAL_ONLY, () => q(`select id, identity, ended_at from service_credentials order by id`), "rotate_service_credential", "service_identities", target, { p_expires_at: later(), p_credential_sha256: digest });
      expect(await usable(digest)).toEqual(w === "person holder" ? { identity: target, usable: true } : undefined); await db.exec("rollback to savepoint s");
    }
  }));
  it("an agent account that has a runner gets no second account to give its verdict", () => withRollback(db, async () => {
    if (w === "person holder") return; const m = await f.person(); const { pkg } = await f.project(S, [m, await f.person()]); const rev = await f.revision(pkg, m); const verdict = () => refusal(() => act(id[w], "gate1_approve", [SESSION], "package_revisions", rev.id, { p_subject_sha256: rev.sha }));
    const runner = await row(`insert into runners (agent_account, name, created_by) values ($1, 'Runner', $2) returning id`, [id[w], S]); expect(await verdict()).toContain("[agent:runner_owner_act]");
    const second = await agent(); await raw(`update service_identities set unattended = true where user_id = $1`, [second]); expect(await act(id[w], "grant_god", [NOT_OWNER, "god:session_only"], "users", second, { p_standing_statement: "The agent may act." })).toMatchObject({ state: "applied" });
    const digest = sha(rid()); await onlyPerson(id[w], CREDENTIAL_ONLY, () => usable(digest), "rotate_service_credential", "service_identities", second, { p_expires_at: later(), p_credential_sha256: digest });
    expect(await usable(digest)).toBeUndefined(); expect(await refusal(() => act(id[w], "god_delete", ["C-26"], "runners", runner, {}))).toContain("agent:runner_owner_act"); expect(await verdict()).toContain("[agent:runner_owner_act]");
  }));
});
const CHALLENGE = "c".repeat(43); const URI = "http://127.0.0.1:9/cb"; const inMinutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
/** The records that sign an account in after a pairing: how to make one, the values that a change can name (first the columns that decide who can use it), its end, and the changes of an ended one. */
type Pairing = { key: string; make: (user: string, run?: (sql: string, v: unknown[]) => Promise<unknown>) => Promise<string>; decides: () => Promise<Obj>; free: () => Obj; end: () => Obj; back: Obj; ended: () => Obj[] };
const OLD = "2001-01-01T00:00:00Z";
const PAIRINGS: Record<string, Pairing> = {
  pairing_codes: { key: "code_sha256", make: (u, run = row) => run(`insert into pairing_codes (code_sha256, user_id, expires_at) values ($1, $2, now() + interval '10 minutes') returning code_sha256 as id`, [sha(rid()), u]) as Promise<string>,
    decides: async () => ({ code_sha256: sha(rid()), god_act_id: rid(), expires_at: later() }), free: () => ({ created_at: OLD }), end: () => ({ used_at: inMinutes(0) }), back: { used_at: null }, ended: () => [{ used_at: OLD }, { end_cause: "admission_ended" }, { expires_at: inMinutes(1) }] },
  pairing_authorizations: { key: "id", make: (u, run = row) => run(`insert into pairing_authorizations (code_sha256, user_id, client, device_label, source, code_challenge, redirect_uri, expires_at) values ($1, $2, 'cli', 'Laptop', 'cli', $3, $4, now() + interval '5 minutes') returning id`, [sha(rid()), u, CHALLENGE, URI]) as Promise<string>,
    decides: async () => ({ code_sha256: sha(rid()), client: "other", source: "remote_mcp", code_challenge: "d".repeat(43), redirect_uri: "http://127.0.0.1:10/cb", expires_at: inMinutes(6) }), free: () => ({ id: rid(), device_label: "Other" }), end: () => ({ used_at: inMinutes(0) }), back: { used_at: null },
    ended: () => [{ used_at: OLD }, { end_cause: "admission_ended" }, { expires_at: inMinutes(1) }] },
  devices: { key: "id", make: (u, run = row) => run(`insert into devices (user_id, name, token_hash) values ($1, 'Computer', $2) returning id`, [u, sha(rid())]) as Promise<string>,
    decides: async () => ({ token_hash: sha(rid()) }), free: () => ({ id: rid(), name: "Other", paired_at: OLD, last_seen_at: inMinutes(0) }), end: () => ({ revoked_at: inMinutes(0), revoked_by: S }), back: { revoked_at: null, revoked_by: null }, ended: () => [{ revoked_at: OLD }, { revoked_by: null }] },
  paired_credentials: { key: "id", make: (u, run = row) => run(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, $2, 'remote_mcp', $3, now() + interval '1 day') returning id`, [u, `Client ${rid()}`, sha(rid())]) as Promise<string>,
    decides: async () => ({ hash: sha(rid()), source: "cli", expires_at: inMinutes(9000) }), free: () => ({ device_label: "Other", last_used_at: inMinutes(0) }), end: () => ({ revoked_at: inMinutes(0), revoked_by: S }), back: { revoked_at: null, revoked_by: null }, ended: () => [{ revoked_at: OLD }] },
};
describe.each(HOLDERS)("%s: an act issues a pairing only for the account of its holder, and keeps the ones of the other accounts", (w) => {
  const me = () => holder(w); const byPerson = w === "owner" || w === "person holder"; const at = async (fn: () => Promise<unknown>) => { await db.exec("savepoint s"); await fn(); await db.exec("rollback to savepoint s"); };
  describe.each(Object.keys(PAIRINGS))("%s", (table) => {
    const c = PAIRINGS[table]; const facts = () => q(`select to_jsonb(c) as c from ${table} c order by ${c.key}`); const keepsOwn = table !== "paired_credentials";   // an identity keeps its own pairing as it is
    const expected = (key: string, fields: Obj | null, applies: boolean) => at(() => onlyPerson(me(), applies ? null : OWN_ACCOUNT, facts, fields ? "god_change" : "god_delete", table, key, fields ? { p_fields: fields } : {}, applies));
    const each = (o: Obj) => Object.entries(o).map(([k, v]) => ({ [k]: v }));
    it("no act gives one to another account, or takes one from it", () => withRollback(db, async () => {
      const other = await f.person("Other"); const service = await agent();
      for (const [from, to] of [[me(), other], [me(), service], [other, me()], [other, await f.person("Third")], [service, other]]) await at(async () => expected(await c.make(from), { user_id: to }, false));
    }));
    it("a change of one of another account keeps each value that decides who can use it, and of the own account only a person changes one", () => withRollback(db, async () => {
      for (const account of [await f.person("Other"), await agent(), w === "owner" ? id["person holder"] : S, me()]) {
        const own = account === me(); const run = async (fields: Obj, applies: boolean) => at(async () => expected(await c.make(account), fields, applies));
        for (const fields of each(await c.decides())) await run(fields, byPerson && own); for (const fields of each(c.free())) await run(fields, byPerson || !keepsOwn);
        await at(async () => { const key = await c.make(account); const end = c.end(); await raw(`update ${table} set ${Object.keys(end).map((k, i) => `${k} = $${i + 2}`).join(", ")} where ${c.key} = $1`, [key, ...Object.values(end)]);
          await expected(key, c.back, byPerson && own); for (const fields of c.ended()) await expected(key, fields, byPerson || !keepsOwn); });
      }
    }));
    it("each holder ends one of each account: the end, an earlier end and a delete", () => withRollback(db, async () => {
      for (const account of [await f.person("Other"), me()]) for (const fields of [c.end(), ...(table === "devices" ? [] : [{ expires_at: inMinutes(1) }]), null]) await at(async () => expected(await c.make(account), fields, true));
    }));
  });
  /** a pairing code of the holder's own act */
  const ownCode = async () => { const r = await act(me(), "create_pairing_code", byPerson ? ["C-26", SESSION] : ["C-26", "connector:pair_person_only", "core:not_admitted", SESSION], "users", me(), {}) as Obj; expect(r.state).toBe("applied"); return { act: r.act_id as string, ...(await one<{ k: string }>(`select code_sha256 as k from pairing_codes where god_act_id = $1`, [r.act_id])) }; };
  /** the plain code is only in the answer of the act, so the test gives the row the digest of a code that it knows */
  const known = async (k: string) => { const plain = rid().replace(/-/g, "").slice(0, 20).toUpperCase(); await raw(`update pairing_codes set code_sha256 = $2 where code_sha256 = $1`, [k, sha(plain)]); return plain; };
  const pair = (plain: string, token = sha(rid())) => rpc("pair_device", [plain, "Computer", token]); const devices = async () => (await one<{ n: number }>(`select count(*)::int as n from devices`)).n;
  it("its own act pairs its own account as before, and the token gives no right to an identity", () => withRollback(db, async () => {
    const { k } = await ownCode(); const token = sha(rid()); expect(await pair(await known(k), token)).toMatchObject({ status: "paired", user_id: me() });
    if (byPerson) return;
    expect(await q(`select 1 from resolve_service_credential($1) union all select 1 from resolve_paired_credential($1)`, [token])).toEqual([]);
    expect(await one(`select connector_claim($1::text) as r`, [token])).toEqual({ r: { status: "none" } });   // the claim leaves out each job of an identity
  }));
  it("a code of its own act that names another account pairs nothing", () => withRollback(db, async () => {
    for (const other of [w === "owner" ? id["person holder"] : S, await f.person("Other"), await agent()]) await at(async () => {
      const { k } = await ownCode(); await raw(`update pairing_codes set user_id = $2 where code_sha256 = $1`, [k, other]); const plain = await known(k); const n = await devices(); expect(await refusal(() => pair(plain))).toContain(OWN_ACCOUNT); expect(await devices()).toBe(n);
    });
  }));
  it("an approval of a pairing: for its own account as before, and an identity redeems none", () => withRollback(db, async () => {
    const V = "v".repeat(43); const code = sha(rid()); const token = sha(rid());
    expect(await act(me(), "approve_pairing", byPerson ? ["C-26", SESSION] : ["C-26", SESSION, "core:not_admitted"], "users", me(), { p_code_sha256: code, p_client: "cli", p_device_label: "Laptop", p_source: "cli", p_code_challenge: createHash("sha256").update(V).digest("base64url"), p_redirect_uri: URI })).toMatchObject({ state: "applied" });
    expect(await rpc("redeem_pairing_code", [code, V, "cli", URI, token])).toMatchObject({ status: byPerson ? "paired" : "refused" }); expect(await q(`select user_id from paired_credentials where hash = $1`, [token])).toEqual(byPerson ? [{ user_id: me() }] : []);
  }));
  it("no act changes the id or an address of a registered client; its name and a delete stay", () => withRollback(db, async () => {
    for (const [fields, applies] of [[{ redirect_uris: ["https://b.example/cb"] }, false], [{ redirect_uris: ["https://a.example/cb", "https://b.example/cb"] }, false], [{ id: rid() }, false], [{ client_name: "Other" }, true], [null, true]] as [Obj | null, boolean][]) await at(async () => {
      const client = await row(`insert into mcp_clients (id, client_name, redirect_uris, created_at) values ($1, 'Known client', array['https://a.example/cb'], now()) returning id`, [rid()]); await onlyPerson(me(), applies ? null : OWN_ACCOUNT, () => q(`select * from mcp_clients order by client_name`), fields ? "god_change" : "god_delete", "mcp_clients", client, fields ? { p_fields: fields } : {}, applies);
    });
  }));
  it("an insert inside an act: only for the own account, and a paired credential only by a person", () => withRollback(db, async () => {
    const { act: running } = await ownCode(); const inAct = (fn: () => Promise<unknown>) => refusal(async () => { await db.query(`select set_config('cyberos.god_act', $1, true)`, [running]); await fn(); });
    for (const [table, c] of Object.entries(PAIRINGS)) {
      for (const other of [await f.person("Other"), await agent()]) expect(await inAct(() => c.make(other, q)), table).toContain(OWN_ACCOUNT);
      const m = await inAct(() => c.make(me(), q)); if (byPerson || table !== "paired_credentials") expect(m, table).toBeNull(); else expect(m).toContain(`${OWN_ACCOUNT} A GOD act issues`); if (m) expect(m).toContain("Detail: an act of an agent or service identity issues no paired credential");
    }
  }));
  const ALL = ["C-26", NOT_OWNER, SESSION, "core:not_owner", "god:session_only"]; const resolved = async (digest: string) => (await q<Obj>(`select identity, usable from resolve_service_credential($1)`, [digest]))[0];
  it("no act gives an identity the account of a person, so no service credential signs a person in", () => withRollback(db, async () => {
    const { act: running } = await ownCode();
    for (const victim of [await f.person("Other"), w === "owner" ? id["person holder"] : S]) await at(async () => {
      const digest = sha(rid()); const rotate = () => refusal(() => act(me(), "rotate_service_credential", ALL, "service_identities", victim, { p_expires_at: later(), p_credential_sha256: digest }));
      const a = await agent(); await raw(`delete from service_credentials where identity = $1`, [a]); expect(await refusal(() => change(me(), ALL, "service_identities", a, { user_id: victim }))).toContain(byPerson ? `${INVARIANT}an agent or service identity keeps its account` : PERSON_ONLY); expect(await rotate()).not.toBeNull();
      // a new row for a person, also after a delete of the one of an identity
      await refusal(() => act(me(), "god_delete", ALL, "service_identities", a, {}));
      const m = await refusal(async () => { await db.query(`select set_config('cyberos.god_act', $1, true)`, [running]); await db.query(`insert into service_identities (user_id, name, answerable_user_id, unattended, created_by) values ($1, 'X', $2, false, $2)`, [victim, S]); }); expect(m).toContain(byPerson ? "it never gets the account of a person" : "[god:");
      // a credential that goes to the person has no identity to name
      const b = await agent(); const { i } = await one<{ i: string }>(`select id::text as i from service_credentials where identity = $1`, [b]); expect(await refusal(() => change(me(), ALL, "service_credentials", i, { identity: victim }))).not.toBeNull();
      expect(await resolved(digest)).toBeUndefined();
    });
  }));
  it("a person whom an act makes a service account and a person again gets no service credential between the two", () => withRollback(db, async () => {
    const other = await f.person("Other"); const digest = sha(rid()); const kind = (fields: Obj) => refusal(() => change(me(), ALL, "users", other, fields)); const toService = { kind: "service", admitted_at: null, admitted_by: null };
    expect((await kind(toService)) === null).toBe(byPerson); if (byPerson) await change(me(), ALL, "users", other, toService);
    expect(await refusal(() => act(me(), "rotate_service_credential", ALL, "service_identities", other, { p_expires_at: later(), p_credential_sha256: digest }))).not.toBeNull();
    const before = await q(`select user_id from service_identities`); const made = { p_name: "New", p_answerable: S, p_unattended: false, p_expires_at: later(), p_credential_sha256: digest }; const installation = (await one<{ i: string }>(`select god_installation_id()::text as i`)).i;
    if (byPerson) { await act(me(), "register_service_identity", ALL, "installation", installation, made); expect(await resolved(digest)).toMatchObject({ usable: true }); expect((await resolved(digest)).identity).not.toBe(other); expect(before.map((x) => (x as Obj).user_id)).not.toContain((await resolved(digest)).identity); await change(me(), ALL, "users", other, { kind: "person", admitted_at: inMinutes(0), admitted_by: S }); }
    expect(await q(`select 1 from service_credentials where identity = $1`, [other])).toEqual([]);
  }));
  it("the service credential of an identity whose account is a person now signs nobody in", () => withRollback(db, async () => {
    const a = await agent(); const digest = sha(rid()); await raw(`update service_credentials set credential_sha256 = $2 where identity = $1`, [a, digest]); expect(await resolved(digest)).toEqual({ identity: a, usable: true });
    await raw(`update users set kind = 'person', admitted_at = now(), admitted_by = $2 where id = $1`, [a, S]); expect(await resolved(digest)).toEqual({ identity: a, usable: false });
    const next = sha(rid()); expect(await refusal(() => act(me(), "rotate_service_credential", ALL, "service_identities", a, { p_expires_at: later(), p_credential_sha256: next }))).toContain("[core:input_shape] An input is not of the shape the operation takes: the account of this identity is a person now"); expect(await resolved(next)).toBeUndefined();
    if (w === "owner") expect(await refusal(() => rpc("rotate_service_credential", [a, later(), next, S, rid(), "session"]))).toContain("Register a new identity");
    // an act of a person makes the account a service account again, and then the rotation works
    if (byPerson) { await change(me(), ALL, "users", a, { kind: "service", admitted_at: null, admitted_by: null }); await act(me(), "rotate_service_credential", ALL, "service_identities", a, { p_expires_at: later(), p_credential_sha256: next }); expect(await resolved(next)).toEqual({ identity: a, usable: true }); }
  }));
  it("a person whose kind an act changed gets no pairing of another holder", () => withRollback(db, async () => {
    const other = await f.person("Other"); await raw(`update users set kind = 'service', admitted_at = null, admitted_by = null where id = $1`, [other]); const { act: running } = await ownCode();
    for (const [table, c] of Object.entries(PAIRINGS)) { await at(async () => onlyPerson(me(), OWN_ACCOUNT, () => q(`select 1 from ${table}`), "god_change", table, await c.make(me()), { p_fields: { user_id: other } }, false)); expect(await refusal(async () => { await db.query(`select set_config('cyberos.god_act', $1, true)`, [running]); await c.make(other, q); }), table).toContain(OWN_ACCOUNT); }
  }));
  it("a direction token: no act changes whom it names, its session or its digest, makes its end later, or opens it again", () => withRollback(db, async () => {
    const token = await row(`insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id) values ($1, $2, $3, 's', $4, $5) returning id`, [sha(rid()), await agent(), S, later(), rid()]);
    const refused = async (fields: Obj) => expect(await refusal(() => change(me(), ["C-26", SESSION, NOT_OWNER, "core:range_ended_once", "core:record_immutable"], "god_direction_tokens", token, fields)), JSON.stringify(Object.keys(fields))).toContain("[god:direction_missing]");
    for (const fields of [{ token_sha256: sha(rid()) }, { person: id["person holder"] }, { identity: id["unattended AI"] }, { session_id: "t" }, { expires_at: inMinutes(600) }]) await refused(fields);
    await raw(`update god_direction_tokens set revoked_at = now(), revoked_by = $2 where id = $1`, [token, S]); await refused({ revoked_at: null, revoked_by: null });
  }));
  it("the address of an account and the address of the first owner start no sign-in and give no role while an owner exists", () => withRollback(db, async () => {
    const other = await f.person("Other"); const signs = () => q(`select (select count(*) from shell_handovers) as h, (select count(*) from devices) as d, (select count(*) from paired_credentials) as p, (select count(*) from service_credentials) as s, (select array_agg(user_id) from org_admins where effective_to is null) as o`); const before = await signs();
    await onlyPerson(me(), null, () => q(`select email from users where id = $1`, [other]), "god_change", "users", other, { p_fields: { email: "new@example.test" } }, true);
    await raw(`insert into installation_settings (id) values (1) on conflict do nothing`, []); await onlyPerson(me(), null, () => q(`select first_owner_email from installation_settings`), "god_change", "installation_settings", "1", { p_fields: { first_owner_email: "new@example.test" } }, true);
    expect(await rpc("first_owner", [other, rid()])).toMatchObject({ status: "refused", cause: "closed" }); expect(await signs()).toEqual(before);
    for (const fields of [{ owner_recovery_email: "new@example.test" }, { owner_recovery_email: "new@example.test", owner_recovery_started_at: inMinutes(0) }]) expect(await refusal(() => change(me(), ["C-26", NOT_OWNER, SESSION], "installation_settings", "1", fields))).toContain("[god:recovery_cancel_not_owner]");
  }));
});
it("an identity whose kind is person is still an identity: it keeps its own pairing as it is", () => withRollback(db, async () => {
  const A = id["unattended AI"]; await raw(`update users set kind = 'person', admitted_at = now(), admitted_by = $2 where id = $1`, [A, S]);
  for (const [table, c] of Object.entries(PAIRINGS)) { await db.exec("savepoint s"); const [column, value] = Object.entries(await c.decides())[0]; await onlyPerson(A, OWN_ACCOUNT, () => q(`select to_jsonb(c) as c from ${table} c order by ${c.key}`), "god_change", table, await c.make(A), { p_fields: { [column]: value } }); await db.exec("rollback to savepoint s"); }
}));
it("a pairing act that waits is decided when it applies, and a code whose act has no row pairs nothing", () => withRollback(db, async () => {
  for (const [who, account] of [[id["directed AI"], await f.person("Paired")], [id["person holder"], S]]) {
    const key = await PAIRINGS.devices.make(account); const p = await propose(who, "god_change", ["C-26", SESSION], "devices", key, { p_fields: { token_hash: sha(rid()) } }); expect(p).toMatchObject({ state: "proposed" });
    expect(await refusal(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()]))).toContain(OWN_ACCOUNT);
  }
  const plain = "0123456789ABCDEF0123"; await raw(`insert into pairing_codes (code_sha256, user_id, expires_at, god_act_id) values ($1, $2, now() + interval '10 minutes', $3)`, [sha(plain), await f.person("Paired"), rid()]);
  expect(await refusal(() => rpc("pair_device", [plain, "Computer", sha(rid())]))).toContain(OWN_ACCOUNT);
}));
it.each([false, true])("at the upgrade each open handover, pairing code and pairing authorization ends with no use, and a used or ended one stays the same (a start later than now and no declaration of the module: %s)", async (changed) => {
  const old = await openLocalAt("0277");
  try {
    await seed(old as unknown as Db); const run = <R = Obj>(sql: string, v: unknown[] = []) => old.query<R>(sql, v).then((x) => x.rows); const plain = "0123456789ABCDEF0123"; const V = "v".repeat(43);
    const digest = createHash("sha256").update(V).digest("base64url"); const open = { shell_handovers: HASH, pairing_codes: sha(plain), pairing_authorizations: sha("approval") }; const TABLES = Object.keys(open) as (keyof typeof open)[]; const code = { shell_handovers: "code_hash", pairing_codes: "code_sha256", pairing_authorizations: "code_sha256" };
    for (const [state, used, minutes] of [["open", false, 9], ["used", true, 9], ["ended", false, -1]] as const) {
      const at = `now() - interval '2 minutes'`; const rest = `${at}, now() + interval '${minutes} minutes', ${used ? "now() - interval '1 minute'" : "null"}`; const key = (t: keyof typeof open) => (state === "open" ? open[t] : sha(rid()));
      await run(`insert into shell_handovers (code_hash, challenge, user_id, created_at, expires_at, used_at) values ($1, $2, $3, ${rest})`, [key("shell_handovers"), CH, S]);
      await run(`insert into pairing_codes (code_sha256, user_id, created_at, expires_at, used_at) values ($1, $2, ${rest})`, [key("pairing_codes"), S]);
      await run(`insert into pairing_authorizations (code_sha256, user_id, client, device_label, source, code_challenge, redirect_uri, created_at, expires_at, used_at) values ($1, $2, 'cli', 'L', 'cli', $3, $4, ${rest.replace("9 minutes", "7 minutes")})`, [key("pairing_authorizations"), S, digest, URI]);
    }
    const rows = async (t: keyof typeof open, isOpen: boolean) => run(`select to_jsonb(c)::text as c from ${t} c where (${code[t]} = $1) = $2 order by 1`, [open[t], isOpen]); const before = Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await rows(t, false)])));
    const folder = join(__dirname, "..", "supabase", "migrations"); const sql = readFileSync(join(folder, readdirSync(folder).find((n) => n.endsWith("_god_kind_guards.sql"))!), "utf8");
    if (changed) await startsLater(run);
    await run(`select set_module_state('sdd', 'off', $1, $2)`, [S, rid()]); if (changed) await undeclared(old); await old.transaction(async (tx) => { await tx.exec(sql); });   // the upgrade also goes on while the module is off
    if (!changed) await run(`select set_module_state('sdd', 'on', $1, $2)`, [S, rid()]);
    for (const t of TABLES) { expect(await rows(t, false), t).toEqual(before[t]); expect(before[t], t).toHaveLength(2); expect(await run(`select used_at, expires_at <= now() as ended from ${t} where ${code[t]} = $1`, [open[t]]), t).toEqual([{ used_at: null, ended: true }]); }
    expect(await run(`select tgname from pg_trigger where tgenabled = 'D' and not tgisinternal`)).toEqual([]); if (changed) return;
    // the answer says that it is no longer valid, and the person starts again
    const answer = async (call: string, v: unknown[]) => (await run<{ r: Obj }>(`select ${call} as r`, v))[0].r;
    expect(await answer(`shell_handover_take($1, $2)`, [HASH, CH])).toEqual({ status: "refused", reason: "core:handover_expired" }); expect(await answer(`pair_device($1, 'Computer', $2)`, [plain, sha(rid())])).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
    await expect(pairDevice({ rpc: async () => ({ data: { status: "refused", reason: "sdd:pairing_invalid" }, error: null }) } as never, plain, "Computer", sha(rid()))).rejects.toThrow('it is unknown, used or expired. Detail: get a new pairing code on the page "My workstation", then pair again');
    expect(await answer(`redeem_pairing_code($1, $2, 'cli', $3, $4)`, [open.pairing_authorizations, V, URI, sha(rid())])).toEqual({ status: "refused", reason: "channel:credential_invalid" });
    expect(await answer(`create_pairing_code($1, $2)`, [S, rid()])).toMatchObject({ status: "issued" });
  } finally { await old.close(); }
}, 120_000);
/** The SQL of the runbook's check, in its order: the question, the action, the counts, the accounts and the identities. */
const CHECK = () => [...readFileSync(join(__dirname, "..", "..", "sdd", "plan", "ops", "runbook.md"), "utf8").split("## 10.")[1].matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
/** Each open code of the three tables starts later than now, with its end after that. */
const startsLater = async (run: (sql: string) => Promise<unknown>) => { for (const t of ["shell_handovers", "pairing_codes", "pairing_authorizations"]) await run(`update ${t} set created_at = now() + interval '4 minutes', expires_at = now() + interval '8 minutes' where used_at is null and expires_at > now()`); };
/** The declarations that the guard of the modules reads are gone. */
const undeclared = (own: { exec: (sql: string) => Promise<unknown> }) => own.exec(`set session_replication_role = replica; delete from module_record_kinds where record_kind in ('pairing_codes', 'devices'); delete from module_core_writers where kind = 'owner session'; set session_replication_role = origin`);
/** A database of its own for the check: a person P, and how to make each record that signs somebody in. */
const checked = async (version: string) => {
  const own = await openLocalAt(version); await seed(own as unknown as Db); const run = <R = Obj>(sql: string, v: unknown[] = []) => own.query<R>(sql, v).then((x) => x.rows); const add = async (sql: string, v: unknown[]) => (await run<{ i: string }>(sql, v))[0].i;
  const P = await add(`insert into users (id, email, admitted_at, admitted_by) values (gen_random_uuid(), 'person@example.test', now(), $1) returning id as i`, [S]);
  return { own, run, add, P, device: (u: string) => add(`insert into devices (user_id, name, token_hash) values ($1, 'Computer', $2) returning id::text as i`, [u, sha(rid())]),
    credential: (u: string) => add(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, $2, 'cli', $3, now() + interval '1 day') returning id::text as i`, [u, `Client ${rid()}`, sha(rid())]),
    code: async (u: string) => { const plain = rid().replaceAll("-", "").slice(0, 20).toUpperCase(); await run(`insert into pairing_codes (code_sha256, user_id, expires_at) values ($1, $2, now() + interval '10 minutes')`, [sha(plain), u]); return plain; },
    authorization: (u: string) => add(`insert into pairing_authorizations (code_sha256, user_id, client, device_label, source, code_challenge, redirect_uri, expires_at) values ($1, $2, 'cli', 'L', 'cli', $3, $4, now() + interval '10 minutes') returning id::text as i`, [sha(rid()), u, CHALLENGE, URI]),
    handed: (u: string, hash = sha(rid())) => add(`insert into shell_handovers (code_hash, challenge, user_id, expires_at) values ($1, $2, $3, now() + interval '1 minute') returning id::text as i`, [hash, CH, u]),
    identity: async (hash = sha(rid())) => (await run<{ r: Obj }>(`select register_service_identity('Agent', $1, false, now() + interval '1 day', $2, $1, $3, 'session') as r`, [S, hash, rid()]))[0].r.identity_id as string,
    token: async (identity: string) => (await run<{ r: Obj }>(`select create_direction_token($1, $2, now() + interval '1 hour', $3, $4, $5) as r`, [identity, rid(), sha(rid()), S, rid()]))[0].r.token_id as string };
};
it("the question of the runbook counts each act on a record that signs somebody in, also when a later act hides it, and no other act", async () => {
  const { own, run, add, P, device, credential, code, authorization, handed, identity, token } = await checked("0277");
  try {
    const [question] = CHECK(); let made = 0; const total = async () => (await run<{ acts: number }>(question)).reduce((n, x) => n + x.acts, 0);
    const acted = async (op: string, kind: string, key: string, args: Obj, codes = ["C-26", NOT_OWNER, SESSION, "core:range_ended_once", "core:record_immutable", "sdd:not_device_owner"], subject?: string) => {
      const s = subject ?? (await run<{ s: string }>(`select god_act_subject_sha256($4, $1, $2, god_operation_input($4, $3::jsonb, $2)) as s`, [kind, key, JSON.stringify(args), op]))[0].s;
      const p = (await run<{ r: Obj }>(`select propose_god_act($8, $1::jsonb, $2, $3, $4, $5::jsonb, null, null, $6, $7, 'session') as r`, [JSON.stringify(codes), kind, key, s, JSON.stringify(args), S, rid(), op]))[0].r;
      await run(`select approve_god_act($1, $2, $3, $4)`, [p.act_id, p.statement_sha256, S, rid()]); made++;
    };
    const changed = (kind: string, key: string, fields: Obj) => acted("god_change", kind, key, { p_fields: fields }); const deleted = (kind: string, key: string) => acted("god_delete", kind, key, {});
    const actOn = async (key: string) => (await run<{ i: string }>(`select id::text as i from god_acts where subject_id = $1`, [key]))[0].i; const found = async () => expect(await total()).toBe(made); const pair = async (plain: string) => (await run<{ r: Obj }>(`select pair_device($1, 'Computer', $2) as r`, [plain, sha(rid())]))[0].r.device_id as string;
    // nothing to do: records that no act changed, and an act on something else
    await pair(await code(P)); await device(P); await credential(P); await authorization(P); await handed(P); const agentId = await identity(); const direction = await token(agentId); expect(await run(question)).toEqual([]);
    await changed("users", P, { display_name: "Person" }); expect(await run(question)).toEqual([]); made = 0;
    // a code moved to a person, used, and deleted; the time of a pairing changed
    const c1 = await code(S); await changed("pairing_codes", sha(c1), { user_id: P }); await pair(c1); await deleted("pairing_codes", sha(c1)); await found(); const c2 = await code(S); await changed("pairing_codes", sha(c2), { user_id: P }); await changed("devices", await pair(c2), { paired_at: OLD }); await found();
    // a used code and a used handover that a second act moves to the holder
    const c3 = await code(S); await changed("pairing_codes", sha(c3), { user_id: P }); await pair(c3); await changed("pairing_codes", sha(c3), { user_id: S }); await found();
    const hash = sha(rid()); const h = await handed(S, hash); await changed("shell_handovers", h, { user_id: P }); expect((await run<{ r: Obj }>(`select shell_handover_take($1, $2) as r`, [hash, CH]))[0].r).toMatchObject({ status: "taken", user_id: P }); await changed("shell_handovers", h, { user_id: S }); await run(`delete from shell_handovers where id = $1`, [h]); await found();
    // the id of a device changed, and the entry of the act deleted; the same for an act on something else
    const d = await device(P); await changed("devices", d, { id: rid() }); await deleted("god_acts", await actOn(d)); await found(); await deleted("god_acts", await actOn(P)); made++; await found();
    // each of the other records, a move to the holder's own account and the holder's own pairing
    for (const [kind, key, fields] of [["devices", await device(P), { user_id: S }], ["devices", await device(P), { token_hash: sha(rid()) }], ["paired_credentials", await credential(P), { user_id: S }], ["paired_credentials", await credential(P), { hash: sha(rid()) }], ["pairing_authorizations", await authorization(P), { redirect_uri: "http://127.0.0.1:10/cb" }], ["shell_handovers", await handed(P), { challenge: "d".repeat(43) }], ["god_direction_tokens", direction, { expires_at: inMinutes(1) }]] as const) { await changed(kind, key, fields); await found(); }
    await changed("mcp_clients", await add(`insert into mcp_clients (id, client_name, redirect_uris, created_at) values ($1, 'Known client', array['https://a.example/cb'], now()) returning id::text as i`, [rid()]), { redirect_uris: ["https://b.example/cb"] }); await acted("create_pairing_code", "users", S, {}); await found();
    await acted("approve_pairing", "users", S, { p_code_sha256: sha(rid()), p_client: "cli", p_device_label: "L", p_source: "cli", p_code_challenge: CHALLENGE, p_redirect_uri: URI }); await found();
    const end = later(); await acted("create_direction_token", "users", S, { p_expires_at: end }, [SESSION], (await run<{ s: string }>(`select god_direction_token_subject_sha256($1, $2) as s`, [S, end]))[0].s); await found();
    // the credential of an identity: rotated, changed, and a new identity; the id and the kind of an account
    await acted("rotate_service_credential", "service_identities", agentId, { p_expires_at: later(), p_credential_sha256: sha(rid()) }); await found(); await changed("service_credentials", await add(`select id::text as i from service_credentials where identity = $1 and ended_at is null`, [agentId]), { credential_sha256: sha(rid()) }); await found();
    await acted("register_service_identity", "installation", (await run<{ i: string }>(`select god_installation_id()::text as i`))[0].i, { p_name: "New", p_answerable: S, p_unattended: false, p_expires_at: later(), p_credential_sha256: sha(rid()) }); await found();
    const X = await add(`insert into users (id, email) values (gen_random_uuid(), 'old@example.test') returning id as i`, []); await changed("users", X, { id: rid() }); await found(); await changed("users", agentId, { kind: "person" }); await found(); expect(made).toBeGreaterThan(20);
  } finally { await own.close(); }
}, 180_000);
it("the action of the runbook also ends each row when there is no current owner, and the row names its own person", async () => {
  const { own, run, P, device, credential, identity, token } = await checked("0278");
  try {
    const [, action, counts] = CHECK(); await own.exec(AUTH_STAND_IN); await own.exec(`create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null)`); const d = await device(P); const c = await credential(P); const t = await token(await identity());
    await own.exec(`set session_replication_role = replica; update org_admins set effective_to = now() where effective_to is null; set session_replication_role = origin`); expect(await run(`select id from users where is_org_admin(id)`)).toEqual([]);
    await own.exec(action); expect(new Set(Object.values((await run(counts))[0]))).toEqual(new Set([0])); const by = async (table: string, i: string) => (await run(`select revoked_by as b from ${table} where id = $1`, [i]))[0].b; expect([await by("devices", d), await by("paired_credentials", c), await by("god_direction_tokens", t)]).toEqual([null, P, S]);
  } finally { await own.close(); }
}, 120_000);
it.each(["on", "off"])("the action of the runbook ends each session, pairing and credential with the module %s, keeps each earlier end, and writes nothing when the role does not reach each session", async (module) => {
  const { own, run, P, device, credential, code, authorization, handed, identity, token } = await checked("0278");
  try {
    const [, action, counts, persons, accounts] = CHECK(); await own.exec(AUTH_STAND_IN); await own.exec(`alter table auth.users add column if not exists last_sign_in_at timestamptz; create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null)`); const act = action;
    const digest = sha(rid()); const agentId = await identity(digest); const plain = await code(P); await token(agentId); for (const u of [S, P]) { await device(u); await credential(u); await authorization(u); await handed(u); await run(`insert into auth.sessions (user_id) values ($1)`, [u]); }
    // rows that ended before keep their end
    const past = "2026-01-02T00:00:00Z"; const ended = { devices: await device(P), paired_credentials: await credential(P), god_direction_tokens: await token(agentId) }; for (const [table, i] of Object.entries(ended)) await run(`update ${table} set revoked_at = $2, revoked_by = $3 where id = $1`, [i, past, P]);
    const codes = { pairing_authorizations: await authorization(P), shell_handovers: await handed(P) }; for (const [table, i] of Object.entries(codes)) await run(`update ${table} set created_at = $2::timestamptz - interval '1 minute', expires_at = $2 where id = $1`, [i, past]); const retired = await identity(); await run(`update service_credentials set ended_at = $2 where identity = $1`, [retired, past]);
    const earlier = async () => { const at: unknown[] = []; for (const [table, i] of Object.entries(ended)) at.push(...await run(`select revoked_at as t, revoked_by as b from ${table} where id = $1`, [i])); for (const [table, i] of Object.entries(codes)) at.push(...await run(`select expires_at as t from ${table} where id = $1`, [i])); at.push(...await run(`select ended_at as t from service_credentials where identity = $1`, [retired])); return at; }; const kept = await earlier(); expect(kept).toHaveLength(6);
    // so do rows that are past their time, with no end; an open code whose start is later than now does not stop the action
    const late = { paired_credentials: await credential(P), god_direction_tokens: await token(agentId) }; await own.exec(`set session_replication_role = replica`); for (const [table, i] of Object.entries(late)) await run(`update ${table} set created_at = $2::timestamptz - interval '1 minute', expires_at = $2 where id = $1`, [i, past]); await own.exec(`set session_replication_role = origin`);
    const lateRows = async () => { const out: unknown[] = []; for (const [table, i] of Object.entries(late)) out.push(...await run(`select to_jsonb(x)::text as x from ${table} x where id = $1`, [i])); return out; }; const lateBefore = await lateRows(); await startsLater(run); await run(`insert into mcp_clients (id, client_name, redirect_uris, created_at) values ($1, 'Known client', array['https://a.example/cb'], now())`, [rid()]);
    if (module === "off") { await run(`select set_module_state('sdd', 'off', $1, $2)`, [S, rid()]); await undeclared(own); }
    const before = (await run(counts))[0]; for (const n of Object.values(before)) expect(n).toBeGreaterThan(0);
    // a role with no right to delete, and one that row security limits: nothing changes
    await own.exec(`grant usage on schema auth to authenticated; grant select on auth.sessions to authenticated`); const asLimited = () => asRole(own as unknown as Db, "authenticated", async () => { const m = await own.exec(act).then(() => null, (e: Error) => e.message); await own.exec(`rollback`); return m; });
    expect(await asLimited()).toContain("Stop: this role cannot delete each row"); await own.exec(`grant delete on auth.sessions to authenticated; alter table auth.sessions enable row level security`); expect(await asLimited()).toContain("Stop: this role cannot delete each row"); expect((await run(counts))[0]).toEqual(before);
    await own.exec(act); expect((await run(counts))[0]).toEqual({ sessions: 0, mcp_clients: 0, devices: 0, paired_credentials: 0, direction_tokens: 0, service_credentials: 0, open_codes: 0 }); expect(await earlier()).toEqual(kept); expect(await lateRows()).toEqual(lateBefore); expect(await run(`select distinct revoked_by as b from devices where id <> $1`, [ended.devices])).toEqual([{ b: S }]);
    expect(await run(`select tgname from pg_trigger where tgenabled = 'D' and not tgisinternal`)).toEqual([]);
    if (module === "off") return;
    expect((await run<{ r: Obj }>(`select pair_device($1, 'Computer', $2) as r`, [plain, sha(rid())]))[0].r).toEqual({ status: "refused", reason: "sdd:pairing_invalid" }); const usable = async (h: string) => (await run<{ r: Obj }>(`select to_jsonb(resolve_service_credential($1)) as r`, [h]))[0]?.r?.usable ?? false; expect(await usable(digest)).toBe(false);
    // a new pairing and a rotation work again
    await run(`select pair_device($1, 'Computer', $2)`, [await code(P), sha(rid())]); const next = sha(rid()); await run(`select rotate_service_credential($1, $2, $3, $4, $5, 'session')`, [agentId, later(), next, S, rid()]); expect(await usable(next)).toBe(true);
    // the accounts: the same address, no sign-in yet, another address, no sign-in, and one that waits for its admission
    const person = async (email: string, signIn: string | null, at: string | null = past, admitted = true) => { const u = rid(); await run(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, case when $3 then now() end, case when $3 then $4::uuid end)`, [u, email, admitted, S]); if (signIn) await run(`insert into auth.users (id, email, last_sign_in_at) values ($1, $2, $3)`, [u, signIn, at]); return u; };
    const people = [await person("same@example.test", "Same@example.test"), await person("new@example.test", "new@example.test", null), await person("row@example.test", "other@example.test"), await person("none@example.test", null), await person("waits@example.test", "waits@example.test", past, false)]; const state = new Map((await run(accounts)).map((x) => [x.account, x.state]));
    expect(people.map((x) => state.get(x))).toEqual(["same", "not signed in yet", "different", "no sign-in", undefined]); expect(state.has(agentId)).toBe(false); expect((await run(accounts)).every((x) => x.sees_all_rows)).toBe(true);
    expect(await run(persons)).toEqual([]); await own.exec(`set session_replication_role = replica`); await run(`update users set kind = 'person' where id = $1`, [agentId]); await own.exec(`set session_replication_role = origin`); expect(await run(persons)).toMatchObject([{ account: agentId, name: "Agent" }]);
  } finally { await own.close(); }
}, 180_000);
it.each(HOLDERS)("%s: no act changes the id of an account", (h) => withRollback(db, async () => {
  for (const account of [await f.person("Ordinary"), S, id["person holder"], id["unattended AI"], await agent()]) expect(await refusal(() => change(holder(h), ["C-26", NOT_OWNER, SESSION], "users", account, { id: rid() }))).toContain("[core:invariant] This would break an internal invariant of the records, which no act changes: an account keeps its id");
}));
it("an act that has no row counts as an act of an identity, and with no act each row changes as before", () => withRollback(db, async () => {
  const a = await agent(); const p = await PAIRINGS.paired_credentials.make(await f.person("Paired")); const digest = sha(rid());
  const changes: [string, unknown[], string][] = [[`update service_identities set name = 'New' where user_id = $1`, [a], PERSON_ONLY], [`update users set kind = 'person' where id = $1`, [a], PERSON_ONLY], [`update service_credentials set credential_sha256 = $2 where identity = $1`, [a, digest], CREDENTIAL_ONLY], [`update paired_credentials set hash = $2 where id = $1`, [p, digest], OWN_ACCOUNT]];
  for (const running of [rid(), "no uuid"]) for (const [sql, values, code] of changes) expect(await refusal(async () => { await db.query(`select set_config('cyberos.god_act', $1, true)`, [running]); await db.query(sql, values); }), `${running} ${sql}`).toContain(code);
  for (const [sql, values] of changes.filter(([x]) => !x.includes("users"))) expect(await refusal(() => db.query(sql, values)), sql).toBeNull();
}));
describe("an identity never approves its own act", () => {
  const codes = ["C-26", NOT_OWNER, SESSION]; const kind = (to: string) => ({ p_fields: { kind: to } });
  const proposed = async (who: string, op: string, names: string[], k: string, key: string, args: Obj) => {
    const s = (await one<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, k, key, JSON.stringify(args)])).s;
    return rpc("propose_god_act", [op, JSON.stringify(names), k, key, s, JSON.stringify(args), null, null, who, rid(), "agent"]) as Promise<Obj>; };
  it("a waiting act of an identity is refused when it applies, and so is one of a person who became an identity", () => withRollback(db, async () => {
    const other = await agent(); const p = await propose(id["directed AI"], "god_change", codes, "users", other, kind("person")); expect(p).toMatchObject({ state: "proposed", approver_id: S });
    const approve = (x: Obj) => rpc("approve_god_act", [x.act_id, x.statement_sha256, x.approver_id, rid()]); expect(await refusal(() => approve(p))).toContain(PERSON_ONLY);
    const own = await propose(id["person holder"], "god_change", codes, "users", other, kind("person")); expect(own.state).toBe("proposed");
    await raw(`insert into service_identities (user_id, name, answerable_user_id, unattended, created_by) values ($1, 'Identity', $2, false, $2)`, [id["person holder"], S]);
    expect(await refusal(() => approve(own))).toContain(PERSON_ONLY); expect(await one(`select kind from users where id = $1`, [other])).toEqual({ kind: "service" });
  }));
  it("no act of an identity makes an identity its own approver, and one that a person gave the kind of a person approves nothing", () => withRollback(db, async () => {
    const A = await agent(); await raw(`update service_identities set unattended = true where user_id = $1`, [A]); await rpc("grant_god", [A, "The agent may act.", S, rid(), "session"]); const record = await f.person("Ordinary"); const name = { p_fields: { display_name: "Other" } }; const names = ["C-26", "team:independent_review_names_actor"];
    for (const who of [A, id["unattended AI"]]) expect(await refusal(() => proposed(who, "god_change", codes, "users", A, kind("person")))).toContain(PERSON_ONLY);
    expect(await change(id["person holder"], codes, "users", A, { kind: "person" })).toMatchObject({ state: "applied" });
    const waits = await proposed(A, "god_change", names, "users", record, name); expect(waits).toMatchObject({ state: "proposed", approver_id: A });
    const approve = (used: unknown) => rpc("approve_god_act", [waits.act_id, waits.statement_sha256, A, rid(), used, "agent"]); expect(await refusal(() => approve(null))).toContain(`[${SESSION}]`);
    expect(await refusal(() => proposed(id["unattended AI"], "god_change", codes, "users", A, kind("service")))).toContain(PERSON_ONLY);
    const used = await proposed(A, "approve_god_act", [SESSION], "god_acts", waits.act_id as string, {}); expect(used).toMatchObject({ state: "proposed", approver_id: A }); expect(await refusal(() => approve(used.act_id))).toContain("[god:act_not_usable]");
    expect(await one(`select display_name from users where id = $1`, [record])).toEqual({ display_name: "Ordinary" });
  }));
});

describe.each(WHO)("%s: the declarations of the modules decide what a licence covers", (w) => {
  it("no act opens a module that the entitlement does not name", () => withRollback(db, async () => {
    const who = id[w]; const { project } = await f.project(S); await raw(`update entitlement_files set body = jsonb_set(body, '{modules}', '["evolve"]')`, []);
    const create = () => refusal(() => asRole(db, "service_role", () => rpc("create_package", [project, "P", S, rid()]))); expect(await create()).toContain("[entitlement:entitlement_missing]");
    for (const [kind, key, fields] of [["module_core_writers", "exports_entitled_export", { name: "module_record_guard" }], ["module_core_writers", "revoke_god", { kind: "row trigger" }], ["module_record_kinds", "packages", { module: "evolve" }], ["module_record_kinds", "packages", { record_kind: "other" }]] as [string, string, Obj][])
      expect(await refusal(() => change(who, [KEPT], kind, key, fields)), `${kind} ${JSON.stringify(fields)}`).toContain("[core:invariant]");
    expect(await refusal(() => change(who, [KEPT], "module_core_writers", "exports_entitled_export", { does: "Other words" }))).toBeNull(); expect(await create()).toContain("[entitlement:entitlement_missing]");
  }));
  it("an act that changes which switch of a module is the newest one, or what it says, names that only the owner switches a module", () => withRollback(db, async () => {
    const who = id[w]; const past = "2001-01-01T00:00:00Z"; const old = await row(`insert into module_switches (module, state, set_by, request_id, set_at) values ('evolve', 'on', $1, $2, $3) returning id`, [S, rid(), past]);
    const now = await row(`insert into module_switches (module, state, set_by, request_id) values ('evolve', 'off', $1, $2) returning id`, [S, rid()]); const later = new Date(Date.now() + 3_600_000).toISOString(); const OWNER_ONLY = ["module:not_owner"];
    const acts: [string, string, Obj | null][] = [["state", now, { state: "on" }], ["the time of the old switch", old, { set_at: later }], ["the time of the new switch", now, { set_at: past }], ["the module", now, { module: "sdd" }], ["the delete", now, null]];
    for (const [name, key, fields] of acts) {
      await db.exec("savepoint a"); const run = (codes: string[]) => act(who, fields ? "god_change" : "god_delete", [KEPT, SESSION, ...codes], "module_switches", key, fields ? { p_fields: fields } : {});
      expect(await missing(() => run([])), name).toEqual(OWNER_ONLY); expect(await refusal(() => run(OWNER_ONLY)), name).toBeNull(); await db.exec("rollback to savepoint a");
    }
    for (const fields of [{ mail_verified: true }, { set_by: who }, { request_id: rid() }]) expect(await refusal(() => change(who, [KEPT, SESSION], "module_switches", now, fields)), JSON.stringify(fields)).toBeNull();
    expect(await missing(() => change(who, [KEPT, SESSION], "module_switches", old, { state: "off" }))).toEqual([]);   // an older switch decides nothing
    // the module that loses its newest switch counts too, also when the other module has a newer one
    await row(`insert into module_switches (module, state, set_by, request_id, set_at) values ('sdd', 'on', $1, $2, $3) returning id`, [S, rid(), later]); expect(await missing(() => change(who, [KEPT, SESSION], "module_switches", now, { module: "sdd" }))).toEqual(OWNER_ONLY);
  }));
  it("a delete of a person that takes the setting of full separation along names that only the owner sets it", () => withRollback(db, async () => {
    const who = id[w]; const p = await f.person(); const key = await row(`insert into separation_settings (required, set_by, request_id) values (true, $1, $2) returning id`, [p, rid()]);
    expect(await mustName(who, "god_delete", "separation_settings", key, {})).toContain("team:not_owner"); expect(await mustName(who, "god_delete", "users", p, {})).toContain("team:not_owner");
    const first = await f.person(); await raw(`update users set admitted_by = $2 where id = $1`, [p, first]); expect(await mustName(who, "god_delete", "users", first, {})).toContain("team:not_owner");   // the person who goes along with another one
  }));
  it("a delete of a person that takes the newest switch along names the same", () => withRollback(db, async () => {
    const who = id[w]; const p = await f.person(); await row(`insert into module_switches (module, state, set_by, request_id) values ('evolve', 'off', $1, $2) returning id`, [p, rid()]);
    expect(await mustName(who, "god_delete", "users", p, {})).toContain("module:not_owner");
    const first = await f.person(); await raw(`update users set admitted_by = $2 where id = $1`, [p, first]); expect(await mustName(who, "god_delete", "users", first, {})).toContain("module:not_owner");   // the person who goes along with another one
    await row(`insert into module_switches (module, state, set_by, request_id) values ('evolve', 'off', $1, $2) returning id`, [S, rid()]); expect(await mustName(who, "god_delete", "users", first, {})).toContain("module:not_owner");   // each switch, not only the newest one
  }));
  it("a delete of a switch names it always, so two switches that say the same do not go together without it", () => withRollback(db, async () => {
    const who = id[w]; const p = await f.person(); const at = new Date().toISOString(); const two: string[] = [];
    for (let i = 0; i < 2; i++) two.push(await row(`insert into module_switches (module, state, set_by, request_id, set_at) values ('evolve', 'off', $1, $2, $3) returning id`, [p, rid(), at]));
    for (const key of two) expect(await missing(() => act(who, "god_delete", [KEPT, SESSION], "module_switches", key, {}))).toEqual(["module:not_owner"]);
    expect(await mustName(who, "god_delete", "users", p, {})).toContain("module:not_owner");
  }));
});

describe("an act of an agent account does not take its own runner off it (D-083)", () => {
  const RUNNER = /\[agent:runner_owner_act\]/;
  const withRunner = async (account: string) => { const m = await f.person(); const { pkg } = await f.project(S, [m, await f.person()]); const rev = await f.revision(pkg, m); return { rev, runner: await row(`insert into runners (agent_account, name, created_by) values ($1, 'Runner', $2) returning id`, [account, S]) }; };
  const other = (w: string) => id[w === "directed AI" ? "unattended AI" : "directed AI"];
  it.each(["directed AI", "unattended AI"] as const)("%s: it does not delete or move its own runner; it changes another value of it", (w) => withRollback(db, async () => {
    const who = id[w]; const { rev, runner } = await withRunner(who);
    expect(await refusal(() => act(who, "god_delete", ["C-26", SESSION], "runners", runner, {}))).toMatch(RUNNER); expect(await refusal(() => change(who, ["C-26", SESSION], "runners", runner, { agent_account: other(w) }))).toMatch(RUNNER);
    expect(await refusal(() => change(who, ["C-26", SESSION], "runners", runner, { name: "Other" }))).toBeNull(); expect(await refusal(() => act(who, "gate1_approve", [SESSION], "package_revisions", rev.id, { p_subject_sha256: rev.sha }))).toMatch(RUNNER);
  }));
  it.each(["directed AI", "unattended AI"] as const)("%s: a runner of another account keeps its GOD change and its GOD delete, also when the holder has a runner", (w) => withRollback(db, async () => {
    const who = id[w]; const { runner } = await withRunner(other(w)); const third = await agent();
    for (const own of [false, true]) { await db.exec("savepoint s"); if (own) await withRunner(who);
      expect(await refusal(() => act(who, "god_delete", ["C-26", SESSION], "runners", runner, {}))).toBeNull(); expect(await refusal(() => change(who, ["C-26", SESSION], "runners", runner, { agent_account: third }))).toBeNull(); await db.exec("rollback to savepoint s"); }
  }));
  it.each(["directed AI", "unattended AI"] as const)("%s: it does not delete its own identity row, which takes the runner along; that of another account is not this rule", (w) => withRollback(db, async () => {
    const who = id[w]; await withRunner(who); await withRunner(other(w)); const codes = ["C-26", SESSION, NOT_OWNER, "core:record_immutable"];
    expect(await refusal(() => act(who, "god_delete", codes, "service_identities", who, {}))).toMatch(RUNNER); expect(await refusal(() => act(who, "god_delete", codes, "service_identities", other(w), {})) ?? "").not.toMatch(RUNNER);
  }));
  it("a delete that takes the runner along is the same", () => withRollback(db, async () => {
    const who = id["unattended AI"]; const { runner } = await withRunner(who); const profile = await row(`insert into profiles (name, runtime, route_class, model_id, created_by) values ($1, 'ollama', 'local', 'm', $2) returning id`, [`p-${rid()}`, S]); await raw(`update runners set profile_id = $2, profile_limit_confirmed_at = now(), profile_limit_confirmed_by = $3 where id = $1`, [runner, profile, S]);
    expect(await refusal(() => act(who, "god_delete", ["C-26", SESSION], "profiles", profile, {}))).toMatch(RUNNER);
  }));
  it("a person takes a runner away: it is a setting of the account, and the person is no AI", () => withRollback(db, async () => {
    const { runner } = await withRunner(id["unattended AI"]); const codes = await mustName(id["person holder"], "god_delete", "runners", runner, {}); await act(id["person holder"], "god_delete", ["C-26", ...codes], "runners", runner, {}); expect(await q(`select 1 from runners where id = $1`, [runner])).toEqual([]);
  }));
});

describe("a later table is seen", () => {
  it("each table that a sign-in secret or a pairing rests on has the rule, and each column of it is named by its trigger or is free", async () => {
    // free: what no act of a person needs to keep. The end and expires_at have their own part of the rule
    const FREE: Record<string, string[]> = { paired_credentials: ["id", "device_label", "created_at", "expires_at", "revoked_at", "revoked_by", "last_used_at"], pairing_codes: ["expires_at", "used_at", "end_cause"], pairing_authorizations: ["expires_at", "used_at", "end_cause"],
      devices: ["revoked_at", "revoked_by"], mcp_clients: ["client_name", "created_at"] };
    const rows = await q<{ t: string; args: string; cols: string[] }>(`select g.tgrelid::regclass::text as t, encode(g.tgargs, 'hex') as args, (select array_agg(attname::text) from pg_attribute where attrelid = g.tgrelid and attnum > 0 and not attisdropped) as cols
      from pg_trigger g join pg_proc p on p.oid = g.tgfoid where p.proname = 'pairing_own_account_only'`);
    expect(rows.map((x) => x.t).sort()).toEqual(Object.keys(FREE).sort());
    for (const { t, args, cols } of rows) expect([...Buffer.from(args, "hex").toString("utf8").split("\0").slice(2, -1).filter((x) => x && x !== "-"), ...FREE[t]].sort(), t).toEqual([...cols].sort());
    // the other tables with a digest: a handover and a direction token have a guard for every act, a service credential names an identity (credential_change_person_only), and the mail digest signs nobody in
    const digests = (await q<{ t: string }>(`select distinct s.tbl as t from (select * from god_secret_fields()) s(what, tbl, col, form) where s.what = 'column' and s.form = 'digest' order by 1`)).map((x) => x.t);
    expect(digests.filter((t) => !(t in FREE))).toEqual(["god_direction_tokens", "installation_settings", "service_credentials", "shell_handovers"]);
  });
  it("each table that holds the digest of a sign-in secret is a record of the browser-only rule, or has a guard on its values in an act", async () => {
    const open = await q<{ t: string }>(`select distinct s.tbl as t from (select * from god_secret_fields()) s(what, tbl, col, form) where s.what = 'column' and s.form = 'digest' and s.tbl not in (select kind from god_rule_records())
      and not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid where g.tgrelid = ('public.' || s.tbl)::regclass and not g.tgisinternal and p.proname = s.tbl || '_fixed')`);
    expect(open).toEqual([]);
  });
  it("each table that decides if a module may write is never named by an act, is guarded, or is a record of the browser-only rule", async () => {
    const seen = new Set<string>(); const todo = ["module_write_allowed", "module_record_guard", "module_status", "entitlement_refuse"]; const tables = new Set<string>(); const all = (await q<{ t: string }>(`select relname::text as t from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace`)).map((x) => x.t);
    for (let n = todo.pop(); n; n = todo.pop()) {
      if (seen.has(n)) continue;
      seen.add(n); const [b] = await q<{ s: string | null }>(`select string_agg(prosrc, ' ') as s from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [n]); const text = (b?.s ?? "").replace(/--[^\n]*/g, "");
      for (const t of all) if (new RegExp(`(from|join)\\s+(public\\.)?${t}\\b`).test(text)) tables.add(t);
      for (const [, next] of text.matchAll(/\b([a-z_]+)\(/g)) if (/^(module|entitlement|is_entitled|current_entitlement)/.test(next)) todo.push(next);
    }
    expect([...tables]).toEqual(expect.arrayContaining(["module_core_writers", "module_record_kinds", "module_switches", "entitlement_files", "entitlement_signers"]));
    const open = await q<{ t: string }>(`select t from unnest($1::text[]) t where god_kind_named(t) and t not in (select kind from god_rule_records()) and t <> 'god_acts'
      and not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid where g.tgrelid = ('public.' || t)::regclass and p.proname = 'module_declaration_fixed')`, [[...tables]]); expect(open).toEqual([]);
  });
  it("the newest switch of a module has one definition, and a runner goes only with the kinds that the guard walks", async () => {
    const direct = (await q<{ n: string }>(`select proname::text as n from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ '(from|join)\\s+(public\\.)?module_switches\\M' order by 1`)).map((x) => x.n); expect(direct).toEqual(["god_act_moves_switch", "module_newest_switch"]);
    const [loop] = await q<{ s: string }>(`select prosrc as s from pg_proc where proname = 'god_act_unnamed_codes'`); expect(loop.s).toContain("array['memberships', 'approver_assignments', 'approval_requests', 'separation_settings', 'module_switches']) loop");   // each record that goes with a person, also by way of another person
    const [status] = await q<{ s: string }>(`select prosrc as s from pg_proc where proname = 'module_status'`); expect(status.s).toMatch(/from module_newest_switch\(p_module\)/);
    // the records whose delete takes a runner or a switch along, from the foreign keys
    const above = async (t: string) => (await q<{ t: string }>(`with recursive up(t) as (select $1::regclass union select c.confrelid::regclass from pg_constraint c join up on c.conrelid = up.t where c.contype = 'f') select t::text as t from up order by 1`, [t])).map((x) => x.t);
    expect(await above("runners")).toEqual(["profiles", "runners", "service_identities", "users"]); expect(await above("module_switches")).toEqual(["module_switches", "users"]);
    const [walk] = await q<{ s: string }>(`select prosrc as s from pg_proc where proname = 'god_act_frees_runner'`); expect(walk.s).toContain("array['runners', 'service_identities', 'profiles', 'users']");
  });
});
