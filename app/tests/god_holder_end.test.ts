// The GOD holding ends in each way in which its holder ends (the audit of SDD-GOD-02, findings GO-1, GO-2, GO-5 and GO-6;
// REQ-GOD-01, REQ-GOD-06, REQ-GOD-08, REQ-GOD-09; migration 0242). A GOD act that ends an admission or an agent account, by a change
// or a delete of the row, ends the holding with one revocation entry, so a new admission gives no GOD back. Security-sensitive.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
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
  const [{ s }] = await q<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, id]);
  return rpc("propose_god_act", [op, JSON.stringify(codes), kind, id, s, JSON.stringify(args), null, null, actor, request]);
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
    await act("god_change", ["god:not_owner"], "users", U.stephen, { p_fields: { admitted_at: null } });   // S holds as S (REQ-GOD-01)
    expect(await entries(before, "revocation")).toEqual([]); expect(await isGod(x)).toBe(true); expect(await isGod(U.stephen)).toBe(true);
  }));
  it("each function that writes the end of an admission or of an agent account is known here", () => {
    // a new writer must end the holding too: with its own entry, or inside a GOD act by the triggers of 0242
    const text = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8"); const names = new Set<string>();
    for (const m of text.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\([\s\S]*?\n(?:AS )?\$function\$([\s\S]*?)\$function\$/g))
      if (/admitted_at\s*=\s*null/i.test(m[2].replace(/--.*$/gm, "")) || /update\s+(?:public\.)?service_identities\s+set[^;]*retired_at/i.test(m[2])) names.add(m[1]);
    expect([...names].sort()).toEqual(["end_admission", "retire_service_identity"]);
  });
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
  const makeOwnerPerson = async (person: string) => {
    const [o] = await q<{ id: string }>(`select id from org_admins where effective_to is null`);
    await act("god_change", ["god:not_owner", "core:range_ended_once"], "org_admins", o.id, { p_fields: { user_id: person } });
  };
});
