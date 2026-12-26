// The GOD holding ends in each way in which its holder ends (the audit of SDD-GOD-02, findings GO-1, GO-2, GO-5 and GO-6;
// REQ-GOD-01, REQ-GOD-06, REQ-GOD-08, REQ-GOD-09; migrations 0240 and 0245). A GOD act that ends an admission or an agent account, by a change
// or a delete of the row, ends the holding with one revocation entry, so a new admission gives no GOD back. Security-sensitive.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { withSessionCode } from "./_session_code";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { authStandIn, open, seed, U, withRollback, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";
import { GOD_CODES } from "@/domain/god";

let db: Db; let f: ReturnType<typeof teamFixtures>;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const register = async (name: string, unattended = true) =>
  (await rpc("register_service_identity", [name, U.stephen, unattended, later(86_400_000), sha(randomUUID()), U.stephen, rid()])).identity_id as string;
const propose = async (op: string, codes: string[], kind: string, id: string, actor: string, args: object = {}, request = rid()) => {
  const [{ s }] = await q<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, kind, id, JSON.stringify(args)]);
  return rpc("propose_god_act", [op, JSON.stringify(await withSessionCode(q, op, codes, kind, id, args, actor)), kind, id, s, JSON.stringify(args), null, null, actor, request]);
};
/** An act of a person who holds GOD, proposed and approved by that person. */
const act = async (op: string, codes: string[], kind: string, id: string, args: object = {}, who = holder) => {
  const p = await propose(op, codes, kind, id, who, args);
  return rpc("approve_god_act", [p.act_id, p.statement_sha256, who, rid()]);
};
const head = async () => Number((await q<{ s: string }>(`select coalesce(max(seq), 0) as s from god_record`))[0].s);
const entries = async (since: number, kind: string) =>
  q<{ operation: string; holder_id: string; granter_id: string | null; approver_id: string | null; subject_kind: string; subject_id: string }>(
    `select operation, holder_id, granter_id, approver_id, subject_kind, subject_id from god_record where seq > $1 and entry_kind = $2 order by seq`, [since, kind]);
const holdings = (user: string) => q<{ id: string; live: boolean; revoked_by: string | null }>(`select id, effective_to is null as live, revoked_by from god_holders where user_id = $1 order by effective_from`, [user]);
const isGod = async (user: string) => (await rpc("is_current_god", [user])) as boolean;
async function refused(fn: () => Promise<unknown>): Promise<string> {
  await db.exec("savepoint r");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint r"); return (e as Error).message; }
  await db.exec("release savepoint r");
  throw new Error("expected a refusal");
}

let holder: string;
beforeAll(async () => {
  db = await open(); await seed(db); await authStandIn(db); f = teamFixtures(() => db);
  holder = await f.person("Holder Person"); await rpc("grant_god", [holder, U.stephen, rid()]);
}, 120_000);
afterAll(async () => { await db.close?.(); });

describe("a GOD act that ends a holder ends the holding, with its entry (REQ-GOD-01; GO-1)", () => {
  it("a change that ends the admission: one revocation entry, and a new admission gives no GOD back", () => withRollback(db, async () => {
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]);
    const [h] = await holdings(x); const before = await head();
    expect(await act("god_change", ["god:not_owner"], "users", x, { p_fields: { admitted_at: null } })).toMatchObject({ status: "applied" });
    expect(await holdings(x)).toEqual([{ id: h.id, live: false, revoked_by: holder }]);
    expect(await entries(before, "revocation")).toEqual([{ operation: "god_change", holder_id: x, granter_id: U.stephen, approver_id: holder, subject_kind: "god_holders", subject_id: h.id }]);
    const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [x]);
    expect(await rpc("admit_user", [x, email, U.stephen, rid()])).toMatchObject({ status: "admitted" });
    expect(await isGod(x)).toBe(false);
    // a new grant is possible, as after each revocation
    await rpc("grant_god", [x, U.stephen, rid()]); expect(await isGod(x)).toBe(true);
  }));
  it("a change that retires an agent account: one revocation entry, and the account put back holds no GOD", () => withRollback(db, async () => {
    const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]);
    const [h] = await holdings(a); const before = await head();
    await act("god_change", ["god:not_owner"], "service_identities", a, { p_fields: { retired_at: new Date().toISOString(), retired_by: holder } });
    expect(await holdings(a)).toEqual([{ id: h.id, live: false, revoked_by: holder }]);
    expect(await entries(before, "revocation")).toEqual([{ operation: "god_change", holder_id: a, granter_id: U.stephen, approver_id: holder, subject_kind: "god_holders", subject_id: h.id }]);
    await act("god_change", ["god:not_owner"], "service_identities", a, { p_fields: { retired_at: null, retired_by: null } });
    expect(await isGod(a)).toBe(false);
  }));
  it("a delete of the agent account's row: one revocation entry", () => withRollback(db, async () => {
    const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]);
    const [h] = await holdings(a); const before = await head();
    await act("god_delete", ["god:not_owner"], "service_identities", a);
    expect(await holdings(a)).toEqual([{ id: h.id, live: false, revoked_by: holder }]);
    expect((await entries(before, "revocation")).map((e) => [e.operation, e.holder_id, e.subject_id])).toEqual([["god_delete", a, h.id]]);
  }));
  it("a delete of the user's row, which also deletes the holding and the agent account: one revocation entry, not two", () => withRollback(db, async () => {
    const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]);
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]);
    for (const who of [a, x]) {
      const [h] = await holdings(who); const before = await head();
      await act("god_delete", ["god:not_owner", "core:record_immutable"], "users", who);
      expect(await holdings(who)).toEqual([]);
      expect((await entries(before, "revocation")).map((e) => [e.operation, e.holder_id, e.subject_id])).toEqual([["god_delete", who, h.id]]);
    }
  }));
  it("the acts that end a holder with their own function write one entry each, as before", () => withRollback(db, async () => {
    const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]);
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]);
    let before = await head();
    await rpc("retire_service_identity", [a, U.stephen, rid()]); await rpc("end_admission", [x, "why", U.stephen, rid()]);
    expect((await entries(before, "revocation")).map((e) => [e.operation, e.holder_id])).toEqual([["retire_service_identity", a], ["end_admission", x]]);
    // the same function run by a GOD act
    const y = await f.person("Person Y"); await rpc("grant_god", [y, U.stephen, rid()]); before = await head();
    // `god_revoked` says that the function itself ended the holding: the triggers leave it to the function, which also ends the requests
    expect(await act("end_admission", ["god:not_owner", "core:not_owner", "channel:approval_needs_session"], "users", y, { p_reason: "why" })).toMatchObject({ result: { god_revoked: true } });
    const b = await register("Agent B"); await rpc("grant_god", [b, "Standing B", U.stephen, rid(), "session"]);
    expect(await act("retire_service_identity", ["god:not_owner", "core:not_owner", "channel:approval_needs_session"], "service_identities", b)).toMatchObject({ result: { god_revoked: true } });
    expect((await entries(before, "revocation")).map((e) => [e.operation, e.holder_id])).toEqual([["end_admission", y], ["retire_service_identity", b]]);
  }));
  it("a change that ends nobody writes no revocation: another field, or the holding of the owner as owner", () => withRollback(db, async () => {
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]); const before = await head();
    await act("god_change", ["god:not_owner"], "users", x, { p_fields: { display_name: "New Name" } });
    await act("god_change", ["god:not_owner", "core:person_is_approver"], "users", U.stephen, { p_fields: { admitted_at: null } });   // S holds as S (REQ-GOD-01)
    expect(await entries(before, "revocation")).toEqual([]); expect(await isGod(x)).toBe(true); expect(await isGod(U.stephen)).toBe(true);
  }));
  it("a change of the admission time that keeps the person admitted ends nothing", () => withRollback(db, async () => {
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]); const before = await head();
    await act("god_change", ["god:not_owner"], "users", x, { p_fields: { admitted_at: later(-3_600_000) } });
    expect(await entries(before, "revocation")).toEqual([]); expect(await isGod(x)).toBe(true);
  }));
  it("a change that gives an agent account to another user ends the holding of the first one", () => withRollback(db, async () => {
    const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]);
    const [h] = await holdings(a); const before = await head();
    const other = (await q<{ id: string }>(`insert into users (id, email, display_name, kind) values ($1, $2, 'Other Agent', 'service') returning id`, [randomUUID(), `other.${randomUUID()}@example.test`]))[0].id;
    // the credentials name the account, so they go first
    for (const { id } of await q<{ id: string }>(`select id from service_credentials where identity = $1`, [a])) await act("god_delete", ["god:not_owner", "core:record_immutable"], "service_credentials", id);
    await act("god_change", ["god:not_owner"], "service_identities", a, { p_fields: { user_id: other } });
    expect(await holdings(a)).toEqual([{ id: h.id, live: false, revoked_by: holder }]);
    expect((await entries(before, "revocation")).map((e) => [e.operation, e.holder_id, e.subject_id])).toEqual([["god_change", a, h.id]]);
  }));
  it("the act of an agent: the revocation names the agent as the one who revoked, and the approver of the act as approver", () => withRollback(db, async () => {
    const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]);
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]); const before = await head();
    expect(await propose("god_change", ["god:not_owner"], "users", x, a, { p_fields: { admitted_at: null } })).toMatchObject({ status: "applied" });
    expect((await holdings(x)).map((h) => h.revoked_by)).toEqual([a]);
    expect((await entries(before, "revocation")).map((e) => [e.holder_id, e.approver_id])).toEqual([[x, U.stephen]]);
  }));
  it("each function that writes the end of an admission or of an agent account is known here", () => {
    // a new writer must end the holding too: with its own entry, or inside a GOD act by the triggers of 0245
    const text = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8"); const names = new Set<string>();
    for (const m of text.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\([\s\S]*?\n(?:AS )?\$function\$([\s\S]*?)\$function\$/g))
      if (/admitted_at\s*=\s*null/i.test(m[2].replace(/--.*$/gm, "")) || /update\s+(?:public\.)?service_identities\s+set[^;]*retired_at/i.test(m[2])) names.add(m[1]);
    expect([...names].sort()).toEqual(["end_admission", "retire_service_identity"]);
  });
});

describe("an ended holding becomes live again only for a holder who can hold GOD (REQ-GOD-01; the review of cf44f4e39, RG-4)", () => {
  const CODES = ["god:not_owner", "core:range_ended_once"];   // the two codes that the change needs
  const live = { p_fields: { effective_to: null, revoked_by: null } };
  const NOT_ADMITTED = /^ERR_UNPROCESSABLE: \[god:holder_not_admitted\] Only an admitted person is granted GOD\./; const RETIRED = /^ERR_UNPROCESSABLE: \[god:identity_retired\] /;
  it("a person who is not admitted: refused, and a new admission gives no GOD back; for an admitted person it is one grant", () => withRollback(db, async () => {
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]); const [h] = await holdings(x);
    await rpc("end_admission", [x, "why", U.stephen, rid()]); const before = await head();
    expect(await refused(() => act("god_change", CODES, "god_holders", h.id, live))).toMatch(NOT_ADMITTED);
    for (const never of ["god:holder_not_admitted", "god:identity_retired"])
      expect(await refused(() => act("god_change", [...CODES, never], "god_holders", h.id, live)), never).toContain(`the rule code ${never} is never set aside by a GOD act`);
    const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [x]); await rpc("admit_user", [x, email, U.stephen, rid()]);
    expect(await isGod(x)).toBe(false); expect(await entries(before, "grant")).toEqual([]);
    expect(await act("god_change", CODES, "god_holders", h.id, live)).toMatchObject({ status: "applied" });
    expect(await isGod(x)).toBe(true); expect((await entries(before, "grant")).map((e) => [e.holder_id, e.subject_id])).toEqual([[x, h.id]]);
  }));
  it("a retired identity, and an identity whose account is deleted: refused; for a current identity it is one grant", () => withRollback(db, async () => {
    const make = async () => { const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]); return { a, h: (await holdings(a))[0] }; };
    const one = await make(); await rpc("retire_service_identity", [one.a, U.stephen, rid()]);
    expect(await refused(() => act("god_change", CODES, "god_holders", one.h.id, live))).toMatch(RETIRED);
    const two = await make(); await act("god_delete", ["god:not_owner"], "service_identities", two.a);
    expect(await refused(() => act("god_change", CODES, "god_holders", two.h.id, live))).toMatch(RETIRED);
    const three = await make(); await rpc("revoke_god", [three.a, U.stephen, rid()]); const before = await head();
    await act("god_change", CODES, "god_holders", three.h.id, live);
    expect(await isGod(three.a)).toBe(true); expect((await entries(before, "grant")).map((e) => e.holder_id)).toEqual([three.a]);
  }));
  it("a move of a holding, live or ended, to a person who is not admitted or to an identity: refused", () => withRollback(db, async () => {
    const x = await f.person("Person X"); await rpc("grant_god", [x, U.stephen, rid()]); const [h] = await holdings(x);
    const out = await f.person("Person Out"); await rpc("end_admission", [out, "why", U.stephen, rid()]);
    const a = await register("Agent A"); await rpc("retire_service_identity", [a, U.stephen, rid()]);
    const move = (to: string, fields: object = {}) => refused(() => act("god_change", CODES, "god_holders", h.id, { p_fields: { user_id: to, ...fields } }));
    expect(await move(out)).toMatch(NOT_ADMITTED); expect(await move(a)).toMatch(/\[god:standing_statement_missing\]/);
    await rpc("revoke_god", [x, U.stephen, rid()]);
    expect(await move(out, live.p_fields)).toMatch(NOT_ADMITTED); expect(await move(a, live.p_fields)).toMatch(RETIRED);
  }));
  it("a move of an ended holding from a person who is not admitted to an admitted person, made live: applied, one grant", () => withRollback(db, async () => {
    const out = await f.person("Person Out"); await rpc("grant_god", [out, U.stephen, rid()]); const [h] = await holdings(out);
    await rpc("end_admission", [out, "why", U.stephen, rid()]); const x = await f.person("Person X"); const before = await head();
    expect(await act("god_change", CODES, "god_holders", h.id, { p_fields: { user_id: x, ...live.p_fields } })).toMatchObject({ status: "applied" });   // the check reads the new holder
    expect([await isGod(x), await isGod(out)]).toEqual([true, false]);
    expect((await entries(before, "grant")).map((e) => [e.holder_id, e.subject_id])).toEqual([[x, h.id]]); expect(await entries(before, "revocation")).toEqual([]);
  }));
  it("a grant by an act: refused for each of them (a handover also adds a holding, for the outgoing owner: god02-outgoing-owner)", () => withRollback(db, async () => {
    const out = await f.person("Person Out"); await rpc("end_admission", [out, "why", U.stephen, rid()]);
    const a = await register("Agent A"); await rpc("retire_service_identity", [a, U.stephen, rid()]);
    expect(await refused(() => act("grant_god", ["god:not_owner", "god:session_only"], "users", out))).toMatch(NOT_ADMITTED);
    expect(await refused(() => act("grant_god", ["god:not_owner", "god:session_only"], "users", a, { p_standing_statement: "Standing A" }))).toMatch(RETIRED);
  }));
});

describe("the codes that the owner's guide names for a holder's act are the codes that the act needs (docs/guide/org-admin.md; RG-3)", () => {
  const guide = readFileSync(join(__dirname, "../../docs/guide/org-admin.md"), "utf8");
  /** The act fails without each code, and it is applied with all of them. */
  const needs = async (codes: string[], run: (codes: string[]) => Promise<unknown>) => {
    for (const c of codes) expect(await refused(() => run(codes.filter((x) => x !== c))), c).toContain(c);
    expect(await run(codes)).toMatchObject({ status: "applied" });
  };
  it.each([
    ["registers an identity or rotates a credential names `god:not_owner` and `channel:approval_needs_session`", "register", ["god:not_owner", "channel:approval_needs_session"]],
    ["registers an identity or rotates a credential names `god:not_owner` and `channel:approval_needs_session`", "rotate", ["god:not_owner", "channel:approval_needs_session"]],
    ["retires an identity that holds the override right names these two and `core:not_owner`", "retire", ["god:not_owner", "channel:approval_needs_session", "core:not_owner"]],
    ["by an override act that names `god:not_answerable_changer` and `god:session_only`", "answerable", ["god:not_answerable_changer", "god:session_only"]],
    ["by an override act that names `god:not_corrector` and `god:session_only`", "correct", ["god:not_corrector", "god:session_only"]],
  ])("%s: %s", (words, what, codes) => withRollback(db, async () => {
    expect(guide).toContain(words);
    const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]); const heir = await f.person("Heir Person");
    const inst = (await q<{ id: string }>(`select god_installation_id()::text as id`))[0].id;
    const runs: Record<string, (c: string[]) => Promise<unknown>> = {
      register: (c) => act("register_service_identity", c, "installation", inst, { p_name: "New Agent", p_answerable: heir, p_unattended: false, p_expires_at: later(86_400_000), p_credential_sha256: sha(randomUUID()) }),
      rotate: (c) => act("rotate_service_credential", c, "service_identities", a, { p_expires_at: later(86_400_000), p_credential_sha256: sha(randomUUID()) }),
      retire: (c) => act("retire_service_identity", c, "service_identities", a),
      answerable: (c) => act("set_answerable_person", c, "service_identities", a, { p_person: heir }),
      correct: async (c) => act("correct_god_entry", c, "installation", inst, { p_seq: await head(), p_reason: "why", p_fields: { operation: "grant_god" } }),
    };
    await needs(codes, runs[what]);
  }));
});

describe("the entry of an agent's act names its granter (REQ-GOD-06; GO-5)", () => {
  it("also when the act deletes the agent's own holding", () => withRollback(db, async () => {
    const a = await register("Agent A"); await rpc("grant_god", [a, "Standing A", U.stephen, rid(), "session"]);
    const [h] = await holdings(a); const before = await head();
    expect(await propose("god_delete", ["god:not_owner", "core:record_immutable"], "god_holders", h.id, a)).toMatchObject({ status: "applied" });
    expect((await entries(before, "act")).map((e) => [e.holder_id, e.granter_id])).toEqual([[a, U.stephen]]);
  }));
});

describe("a member reads the entry of an act whose own row is deleted (REQ-GOD-08; GO-2)", () => {
  it("the project comes from the entry's subject, for a project and for a record of a project", () => withRollback(db, async () => {
    const approver = await f.person("Approver Person"); const member = await f.person("Member Person");
    const { project, pkg } = await f.project(approver, [member]); const other = await f.project(approver);
    const read = async (p: string, who: string) => ((await rpc("god_entries_for_project", [p, who])).entries as { seq: number; project_id: string }[]).map((e) => [Number(e.seq), e.project_id]);
    for (const [kind, id, fields] of [["projects", project, { name: "Named by an act" }], ["packages", pkg, { title: "Titled by an act" }]] as const) {
      const a = await act("god_change", ["C-26"], kind, id, { p_fields: fields });
      expect(await read(project, member)).toContainEqual([a.entry_seq, project]);
      await act("god_delete", ["core:record_immutable"], "god_acts", a.act_id);
      expect(await read(project, member), kind).toContainEqual([a.entry_seq, project]);
      expect((await read(other.project, approver)).map((x) => x[0])).not.toContain(a.entry_seq);
    }
  }));
  // AC-107 (T-GOD02-13, migration 0246): the entry keeps the project, so the entry stays when the subject and the act's row are both gone
  it("a member reads the entry after an act deleted its subject and another act deleted the row of the act", () => withRollback(db, async () => {
    const approver = await f.person("Approver Person"); const member = await f.person("Member Person");
    const { project } = await f.project(approver, [member]); const other = await f.project(approver);
    const d = (await q<{ id: string }>(`insert into drafts (project_id, title, created_by) values ($1, 'Draft', $2) returning id`, [project, approver]))[0].id;
    const changed = await act("god_change", ["C-26"], "drafts", d, { p_fields: { title: "Titled by an act" } });
    const gone = await act("god_delete", ["C-26"], "drafts", d);
    const read = async (p: string, who: string) => ((await rpc("god_entries_for_project", [p, who])).entries as { seq: number; project_id: string }[]).map((e) => [Number(e.seq), e.project_id]);
    for (const a of [changed, gone]) await act("god_delete", ["core:record_immutable"], "god_acts", a.act_id);
    expect(await read(project, member)).toEqual(expect.arrayContaining([[changed.entry_seq, project], [gone.entry_seq, project]]));
    const seqs = (await read(other.project, approver)).map((x) => x[0]);
    expect(seqs).not.toContain(changed.entry_seq); expect(seqs).not.toContain(gone.entry_seq);
    expect(await rpc("verify_god_chain", [null, null])).toBeNull();
  }));
  it("a correction keeps the project of the subject that it names, also when it names only the id and the subject is deleted later", () => withRollback(db, async () => {
    const approver = await f.person("Approver Person"); const one = (await f.project(approver)).project; const two = (await f.project(approver)).project;
    const draft = async (p: string) => (await q<{ id: string }>(`insert into drafts (project_id, title, created_by) values ($1, 'Draft', $2) returning id`, [p, approver]))[0].id;
    const a = await act("god_change", ["C-26"], "drafts", await draft(one), { p_fields: { title: "T" } });
    const right = await draft(two);
    const c = await rpc("correct_god_entry", [a.entry_seq, "The act names the wrong draft.", JSON.stringify({ subject_id: right }), U.stephen, rid()]);
    const plain = await rpc("correct_god_entry", [a.entry_seq, "A note only.", "{}", U.stephen, rid()]);
    expect(await q(`select subject_project as p from god_record where seq = any($1) order by seq`, [[a.entry_seq, c.entry_seq, plain.entry_seq]])).toEqual([{ p: one }, { p: two }, { p: null }]);
    await act("god_delete", ["C-26"], "drafts", right);
    const seqs = async (p: string) => ((await rpc("god_entries_for_project", [p, approver])).entries as { seq: number }[]).map((e) => Number(e.seq));
    for (const p of [one, two]) expect(await seqs(p)).toEqual(expect.arrayContaining([a.entry_seq, c.entry_seq, plain.entry_seq]));
  }));
  it("while the act's row is there, the project is the project at the proposal, also when the act moved the record to another project", () => withRollback(db, async () => {
    const approver = await f.person("Approver Person"); const one = (await f.project(approver)).project; const two = (await f.project(approver)).project;
    const d = (await q<{ id: string }>(`insert into drafts (project_id, title, created_by) values ($1, 'Draft', $2) returning id`, [one, approver]))[0].id;
    const a = await act("god_change", ["C-26"], "drafts", d, { p_fields: { project_id: two } });
    const seqs = async (p: string) => ((await rpc("god_entries_for_project", [p, approver])).entries as { seq: number }[]).map((e) => Number(e.seq));
    expect(await seqs(one)).toContain(a.entry_seq); expect(await seqs(two)).not.toContain(a.entry_seq);
  }));
});

describe("an agent that runs unattended and is the organization owner (REQ-GOD-09, DEC-248 clause 4; GO-6)", () => {
  const code = "god:owner_identity_unattended"; const c = (GOD_CODES as Record<string, { sentence: string }>).owner_identity_unattended;
  const makeOwner = async (identity: string) => {
    const [o] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
    await act("god_change", ["god:not_owner", "core:range_ended_once"], "org_admins", o.id, { p_fields: { user_id: identity } });
    expect(await isGod(identity)).toBe(true);
  };
  it("its act is refused with a declared code, and nothing is stored, with or without a grant of its own", () => withRollback(db, async () => {
    const plain = await register("Nightly Job"); const x = await f.person("Person X");
    await makeOwner(plain);
    const count = async () => (await q<{ n: number }>(`select count(*)::int as n from god_acts`))[0].n;
    const before = await count(); const seq = await head();
    expect(await refused(() => propose("god_change", ["C-26"], "users", x, plain, { p_fields: { display_name: "N" } }))).toBe(`ERR_FORBIDDEN: [${code}] ${c?.sentence}`);
    expect(await count()).toBe(before); expect(await head()).toBe(seq);
    // the way out: a holder makes a person the owner again. An agent with a grant of its own then acts under its standing statement
    await makeOwnerPerson(U.stephen);
    const granted = await register("Granted Job"); await rpc("grant_god", [granted, "Standing B", U.stephen, rid(), "session"]);
    await makeOwner(granted);
    expect(await refused(() => propose("god_change", ["C-26"], "users", x, granted, { p_fields: { display_name: "N" } }))).toMatch(`[${code}]`);
    await makeOwnerPerson(U.stephen);
    expect(await propose("god_change", ["C-26"], "users", x, granted, { p_fields: { display_name: "N" } })).toMatchObject({ status: "applied", approved_by: U.stephen });
  }));
  it("the declared next step works with hand_over_org_admin: first a grant with a standing statement, then the handover (RG-1)", () => withRollback(db, async () => {
    expect(GOD_CODES.owner_identity_unattended.clears).toMatch(/^The installation's operator starts the owner recovery\. .* first grants GOD to this identity with a standing statement, by a GOD act, and then hands the owner's role over/);
    const plain = await register("Nightly Job"); await makeOwner(plain); const x = await f.person("Person X");
    const [{ email }] = await q<{ email: string }>(`select email from users where id = $1`, [x]);
    await q(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')
      on conflict (id) do update set email = excluded.email, email_confirmed_at = now(), is_anonymous = false, role = 'authenticated'`, [x, email]);
    await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${x}`, x, JSON.stringify({ email, email_verified: true })]);
    const handOver = () => act("hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", x);
    expect(await refused(handOver)).toMatch(/\[god:standing_statement_missing\]/);   // the handover alone does not work
    expect(await act("grant_god", ["god:not_owner", "god:session_only"], "users", plain, { p_standing_statement: "Standing N" })).toMatchObject({ status: "applied" });
    expect(await handOver()).toMatchObject({ status: "applied", result: { status: "moved", from_user_id: plain, to_user_id: x } });
    expect(await rpc("is_org_admin", [x])).toBe(true); expect(await isGod(plain)).toBe(true);
    // the identity acts again, under its standing statement
    const y = await f.person("Person Y");
    expect(await propose("god_change", ["C-26"], "users", y, plain, { p_fields: { display_name: "N" } })).toMatchObject({ status: "applied", approved_by: holder });
  }));
  it("an agent that a person directs and that is the owner is not refused: its act waits for that person", () => withRollback(db, async () => {
    const a = await register("Directed Agent", false); await makeOwner(a); const x = await f.person("Person X"); const t = `cyos_dir_${randomUUID()}`;
    await rpc("create_direction_token", [a, "session-1", later(3_600_000), sha(t), U.stephen, rid()]);
    const [{ s }] = await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [x]);
    const p = await rpc("propose_god_act", ["god_change", JSON.stringify(["C-26"]), "users", x, s, JSON.stringify({ p_fields: { display_name: "N" } }), sha(t), "session-1", a, rid()]);
    expect(p).toMatchObject({ status: "proposed" });
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, U.stephen, rid()])).toMatchObject({ status: "applied" });
  }));
  const makeOwnerPerson = async (person: string) => {
    const [o] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
    await act("god_change", ["god:not_owner", "core:range_ended_once"], "org_admins", o.id, { p_fields: { user_id: person } });
  };
});
