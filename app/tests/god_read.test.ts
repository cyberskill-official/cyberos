// T-GOD02-05 deciding evidence (spec section 26 REQ-GOD-05, AC-GOD-02 read, change and delete part; ADR-016 point 4; plan section
// 24 row GOD-02; migration god_change_delete; revision v0.26.3, DEC-370; DEC-402). god_change, god_delete and god_read run only
// inside the act that names their subject. A change and a delete call maintenance_guard first. The rows of who is S are refused
// god:not_owner at proposal, and a subject that comes under that rule before approval makes the act stale. A read's result goes only
// into the answer to the approver; nothing is kept.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { AUTH_STAND_IN, open, seed, U, withRollback, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";
import { GOD_NOT_OWNER_CAUSES, GOD_STATEMENT_TEXT } from "@/domain/god";

let db: Db;
let f: ReturnType<typeof teamFixtures>;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of an act function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const digest = async (kind: string, id: string) => (await q<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, id]))[0].s;
const propose = async (op: string, codes: string[], kind: string, id: string, args: Record<string, unknown> = {}, actor = holder) =>
  rpc("propose_god_act", [op, JSON.stringify(codes), kind, id, await digest(kind, id), JSON.stringify(args), null, null, actor, rid()]);
const approve = (act: { act_id: string; statement_sha256: string }, actor = holder) => rpc("approve_god_act", [act.act_id, act.statement_sha256, actor, rid()]);
const notOwner = (c: keyof typeof GOD_NOT_OWNER_CAUSES) => `ERR_FORBIDDEN: [god:not_owner] ${GOD_NOT_OWNER_CAUSES[c].sentence}`;
const invariant = /^ERR_FORBIDDEN: \[core:invariant\] This would break an internal invariant of the records, which no act changes: god_(change|delete) runs only inside the GOD act that names its subject/;
/** A refusal inside a rolled-back transaction: a savepoint keeps the transaction usable for the next statement. */
const refused = async (call: () => Promise<unknown>, answer: string | RegExp) => {
  await db.exec("savepoint r"); await expect(call()).rejects.toThrow(answer); await db.exec("rollback to savepoint r");
};
const signIn = (user: string, email: string) => q(`insert into auth.users (id, email) values ($1, $2) on conflict (id) do update set email = excluded.email`, [user, email]);

let holder: string;
let member: string;
let project: string;
beforeAll(async () => {
  db = await open(); await seed(db); if (!process.env.STAGING_DATABASE_URL) await db.exec(AUTH_STAND_IN);   // hosted Supabase has the real tables and grants no CREATE in auth
  f = teamFixtures(() => db);
  holder = await f.person("Holder Person"); member = await f.person("Member Person");
  await rpc("grant_god", [holder, U.stephen, rid()]);
  ({ project } = await f.project(holder, [member]));
});
afterAll(async () => { await db.close?.(); });

describe("god_change: the named fields of the subject, inside the act that names it (ADR-016 point 4)", () => {
  it("applied, the field changes and the entry keeps the fingerprint of what was there before", async () => {
    await withRollback(db, async () => {
      const before = await digest("projects", project);
      const a = await propose("god_change", ["C-26"], "projects", project, { p_fields: { name: "Renamed by act" } });
      expect(a.statement).toContain('With: {"p_fields":{"name":"Renamed by act"}}');
      const r = await approve(a);
      expect(r).toMatchObject({ status: "applied", result: { status: "changed", kind: "projects", id: project } });
      expect((await q<{ name: string }>(`select name from projects where id = $1`, [project]))[0].name).toBe("Renamed by act");
      expect((await q<{ b: string; g: boolean }>(`select before_sha256 as b, content_gone as g from god_record where act_id = $1`, [a.act_id]))[0]).toEqual({ b: before, g: false });
    });
  });
  it("outside an applying act it is refused, whatever the caller; with no fields or an unknown field the act is refused at approval", async () => {
    await withRollback(db, async () => {
      await expect(rpc("god_change", ["projects", project, JSON.stringify({ name: "x" }), U.stephen, rid()])).rejects.toThrow(invariant);
    });
    await withRollback(db, async () => {
      const a = await propose("god_change", ["C-26"], "projects", project, { p_fields: {} });
      await expect(approve(a)).rejects.toThrow(/\[core:input_shape\] An input is not of the shape the operation takes: name the fields to change/);
    });
    await withRollback(db, async () => {
      const a = await propose("god_change", ["C-26"], "projects", project, { p_fields: { no_such_field: 1 } });
      await refused(() => approve(a), /a field named is not one of the record/);
      expect((await q<{ state: string }>(`select state from god_acts where id = $1`, [a.act_id]))[0].state).toBe("proposed");
    });
  });
  it("during a maintenance window it is refused without core:maintenance and applied with it (DEC-386)", async () => {
    await withRollback(db, async () => {
      const without = await propose("god_change", ["C-26"], "projects", project, { p_fields: { name: "In a window" } });
      const withIt = await propose("god_change", ["C-26", "core:maintenance"], "projects", project, { p_fields: { name: "In a window" } });
      await rpc("set_maintenance", [true, "restore drill", U.stephen, rid()]);
      await db.exec("savepoint w");
      await expect(approve(without)).rejects.toThrow(/^ERR_MAINTENANCE: \[core:maintenance\]/);
      await db.exec("rollback to savepoint w");
      expect(await approve(withIt)).toMatchObject({ status: "applied", result: { status: "changed" } });
    });
  });
  it("a person's address changes only to the account's own sign-in address, lowered and trimmed; on S's row too; a changed address makes the act stale", async () => {
    await withRollback(db, async () => {
      await signIn(member, "  Member.SignIn@Example.test ");
      await refused(() => propose("god_change", ["C-26"], "users", member, { p_fields: { email: "other@example.test" } }), notOwner("user-email"));
      const a = await propose("god_change", ["C-26"], "users", member, { p_fields: { email: "member.signin@example.test" } });
      expect(await approve(a)).toMatchObject({ status: "applied" });
      expect((await q<{ email: string }>(`select email from users where id = $1`, [member]))[0].email).toBe("member.signin@example.test");
    });
    await withRollback(db, async () => {
      // S's own row: the address alone, to S's sign-in address
      await signIn(U.stephen, "s.owner@example.test");
      // with another field it is no longer the address alone: S's row is refused
      await refused(() => propose("god_change", ["C-26"], "users", U.stephen, { p_fields: { email: "s.owner@example.test", display_name: "x" } }), notOwner("owner-row"));
      const a = await propose("god_change", ["C-26"], "users", U.stephen, { p_fields: { email: "s.owner@example.test" } });
      // the sign-in address changed since the proposal: no longer the account's own, so the act is stale
      await signIn(U.stephen, "s.moved@example.test");
      expect(await approve(a)).toMatchObject({ status: "stale", state: "stale" });
    });
    await withRollback(db, async () => {
      // no sign-in account: no address is the account's own
      await refused(() => propose("god_change", ["C-26"], "users", member, { p_fields: { email: "member@example.test" } }), notOwner("user-email"));
    });
  });
  it("a change of a person's admitted_at or admitted_by is refused user-admission at proposal, and nothing is written (revision v0.27.3, DEC-457)", async () => {
    await withRollback(db, async () => {
      const acts = async () => Number((await q<{ n: string }>(`select count(*) as n from god_acts`))[0].n);
      const admission = async (id: string) => (await q<{ at: string | null; by: string | null }>(`select admitted_at::text as at, admitted_by::text as by from users where id = $1`, [id]))[0];
      const waiting = randomUUID();
      await q(`insert into users (id, email) values ($1, $2)`, [waiting, `waiting-${waiting.slice(0, 8)}@example.test`]);
      await signIn(member, "member.admission@example.test");
      const before = { acts: await acts(), member: await admission(member), waiting: await admission(waiting) };
      // an end of the admission, a change of who admitted, and both, alone or with other fields, the own address included
      for (const fields of [{ admitted_at: null }, { admitted_by: null }, { admitted_by: U.stephen }, { admitted_at: null, admitted_by: null },
        { display_name: "Renamed", admitted_at: null }, { email: "member.admission@example.test", admitted_at: null }])
        await refused(() => propose("god_change", ["C-26"], "users", member, { p_fields: fields }), notOwner("user-admission"));
      // a start of an admission for a person who waits
      await refused(() => propose("god_change", ["C-26"], "users", waiting, { p_fields: { admitted_at: new Date().toISOString(), admitted_by: U.stephen } }),
        notOwner("user-admission"));
      expect({ acts: await acts(), member: await admission(member), waiting: await admission(waiting) }).toEqual(before);
      // another field of the same row is still proposed
      expect(await propose("god_change", ["C-26"], "users", member, { p_fields: { display_name: "Renamed" } })).toMatchObject({ status: "proposed" });
    });
  });
  it("a person who becomes a GOD holder after the proposal makes the act stale (DEC-370)", async () => {
    await withRollback(db, async () => {
      const a = await propose("god_change", ["C-26"], "users", member, { p_fields: { display_name: "Renamed" } });
      await rpc("grant_god", [member, U.stephen, rid()]);
      expect(await approve(a)).toMatchObject({ status: "stale" });
      expect((await q<{ d: string }>(`select display_name as d from users where id = $1`, [member]))[0].d).toBe("Member Person");
    });
  });
  it("the installation settings, a sign-in handover and an agent are refused at proposal", async () => {
    await withRollback(db, async () => {
      const [{ id: h }] = await q<{ id: string }>(`insert into shell_handovers (code_hash, challenge, user_id, expires_at) values ($1, $2, $3, now() + interval '1 minute') returning id`,
        ["a".repeat(64), "b".repeat(43), member]);
      await db.exec("savepoint s");
      await refused(() => propose("god_change", ["C-26"], "shell_handovers", h, { p_fields: { used_at: new Date().toISOString() } }), notOwner("sign-in-handover"));
      await db.exec("rollback to savepoint s");
      // a person whose rows include a sign-in handover: their delete is refused, the dependent named
      await refused(() => propose("god_delete", ["C-26"], "users", member), notOwner("dependent"));
    });
  });
});

describe("god_delete: the subject, its dependents of declared kinds and the files no other row names", () => {
  const file = async (sha: string, path: string) => {
    await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 3, 'text/plain', $2, $3)`, [sha, path, member]);
    return (await q<{ id: string }>(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3) returning id`, [sha, project, member]))[0].id;
  };
  it("applied, the attachment and its file go, and the answer names the file for the store", async () => {
    await withRollback(db, async () => {
      const b = await file("1".repeat(64), "attachments/one");
      const a = await propose("god_delete", ["C-26", "core:record_immutable"], "object_bindings", b);
      const r = await approve(a);
      expect(r).toMatchObject({ status: "applied", result: { status: "deleted", kind: "object_bindings", id: b, files: ["attachments/one"] } });
      expect(await q(`select 1 from object_bindings where id = $1`, [b])).toEqual([]);
      expect(await q(`select 1 from objects where storage_path = 'attachments/one'`)).toEqual([]);
      expect((await q<{ g: boolean }>(`select content_gone as g from god_record where act_id = $1`, [a.act_id]))[0].g).toBe(true);
    });
  });
  it("a file another row still names stays", async () => {
    await withRollback(db, async () => {
      const b = await file("2".repeat(64), "attachments/two");
      const other = (await f.project(holder, [member])).project;   // one attachment per file and project
      await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, ["2".repeat(64), other, member]);
      const r = await approve(await propose("god_delete", ["C-26", "core:record_immutable"], "object_bindings", b));
      expect(r.result).toMatchObject({ status: "deleted", files: [] });
      expect(await q(`select 1 from objects where storage_path = 'attachments/two'`)).toHaveLength(1);
    });
  });
  it("the statement names a kept file and the row that keeps it; with no such row the file is listed as deleted and nothing as kept (control)", async () => {
    await withRollback(db, async () => {
      const b = await file("3".repeat(64), "attachments/three");
      const other = (await f.project(holder, [member])).project;
      const [{ id: keeper }] = await q<{ id: string }>(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3) returning id`, ["3".repeat(64), other, member]);
      const plan = (await q<{ p: { removed: Array<{ kind: string; key: string }>; kept: unknown[] } }>(`select god_delete_files('object_bindings', $1) as p`, [b]))[0].p;
      expect(plan.kept).toEqual([{ kind: "objects", key: "attachments/three", sha256: "3".repeat(64), kept_by: [{ kind: "object_bindings", key: keeper }] }]);
      expect(plan.removed.filter((x) => x.kind === "objects")).toEqual([]);
      const a = await propose("god_delete", ["C-26", "core:record_immutable"], "object_bindings", b);
      const lines = (a.statement as string).split("\n");
      const at = lines.indexOf(GOD_STATEMENT_TEXT.keptFiles);
      expect(at).toBeGreaterThan(lines.indexOf("2. What will change"));
      expect(lines[at + 1]).toBe(`- objects attachments/three: ${"3".repeat(64)}, kept by object_bindings ${keeper}`);
      // god_dependents is the plan's removed list: one definition for the statement and god_delete
      expect((await q<{ d: unknown }>(`select god_dependents('object_bindings', $1) as d`, [b]))[0].d).toEqual(plan.removed);
      // a second keeper before the approval: the statement built again names it too, so the act is stale and the file stays
      const third = (await f.project(holder, [member])).project;
      await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, ["3".repeat(64), third, member]);
      expect(await approve(a)).toMatchObject({ status: "stale" });
      expect(await q(`select 1 from objects where storage_path = 'attachments/three'`)).toHaveLength(1);
    });
    await withRollback(db, async () => {
      const b = await file("4".repeat(64), "attachments/four");
      const a = await propose("god_delete", ["C-26", "core:record_immutable"], "object_bindings", b);
      expect(a.statement).not.toContain(GOD_STATEMENT_TEXT.keptFiles);
      expect(a.statement).toContain(`- objects attachments/four: ${"4".repeat(64)}`);
      expect((await q<{ p: { kept: unknown[] } }>(`select god_delete_files('object_bindings', $1) as p`, [b]))[0].p.kept).toEqual([]);
    });
  });
  it("god_set_aside counts a listed row as the subject only for an applying delete, and only the rows the delete lists", async () => {
    const act = async (operation: string, kind: string, id: string) => {
      const a = randomUUID();
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                 state, applying_txid, approved_by, request_id)
               values ($1, $2, 'owner:fixture', $3, '{core:record_immutable}', $4, $5, $6, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $7)`,
        [a, holder, operation, kind, id, "0".repeat(64), rid()]);
      await q(`select set_config('cyberos.core_write', '', true)`);
      await q(`select set_config('cyberos.god_act', $1, true)`, [a]);
    };
    const listed = JSON.stringify([{ kind: "objects", key: "attachments/x", sha256: "9".repeat(64) }, { kind: "object_mirror_log", key: "m1", sha256: "0".repeat(64) }]);
    const ask = async (kind: string, id: string) => (await q<{ r: boolean }>(`select god_set_aside('core:record_immutable', $1, $2) as r`, [kind, id]))[0].r;
    await withRollback(db, async () => {
      await act("god_delete", "object_bindings", randomUUID());
      await q(`select set_config('cyberos.god_delete_rows', $1, true)`, [listed]);
      expect([await ask("objects", "9".repeat(64)), await ask("object_mirror_log", "m1"), await ask("object_mirror_log", "m2"), await ask("objects", "8".repeat(64))]).toEqual([true, true, false, false]);
      await q(`select set_config('cyberos.god_delete_rows', 'not json', true)`);
      expect(await ask("objects", "9".repeat(64))).toBe(false);
    });
    await withRollback(db, async () => {
      await act("god_change", "projects", project);
      await q(`select set_config('cyberos.god_delete_rows', $1, true)`, [listed]);
      expect(await ask("objects", "9".repeat(64))).toBe(false);
    });
  });
  it("outside an applying act it is refused", async () => {
    await withRollback(db, async () => {
      await expect(rpc("god_delete", ["projects", project, U.stephen, rid()])).rejects.toThrow(invariant);
    });
  });
  it("no act names the decision journal today, so the statement keeps its chained copy (ADR-016 point 4)", async () => {
    // the journal has no uuid id column, so it is no kind an act names as its subject
    expect((await q<{ n: boolean }>(`select god_kind_named('journal') as n`))[0].n).toBe(false);
    await withRollback(db, async () => {
      await refused(() => rpc("god_subject_digest", ["journal", randomUUID(), holder]), /a GOD act does not name a record of kind journal/);
    });
    // no foreign key leads from the journal to a decision, so no delete lists it among the dependents; and it has no plain name
    expect(await q(`select conname from pg_constraint where conrelid = 'public.journal'::regclass and contype = 'f'`)).toEqual([]);
    expect((await q<{ k: boolean }>(`select god_kind_names() ? 'journal' as k`))[0].k).toBe(false);
  });
});

describe("god_read: the subject, only in the answer of the call that applies or uses the act; nothing kept (review round 2, N3)", () => {
  it("applied, the answer holds the record; the request log and the entry keep no content", async () => {
    await withRollback(db, async () => {
      const a = await propose("god_read", ["C-06-membership"], "projects", project);
      const r = await approve(a);
      expect(r.result).toMatchObject({ kind: "projects", id: project, record: { id: project }, sha256: await digest("projects", project) });
      const logged = await q<{ response: Record<string, unknown> }>(`select response from request_log where operation = 'approve_god_act' and response->>'act_id' = $1`, [a.act_id]);
      expect(logged).toHaveLength(1);
      expect(logged[0].response).not.toHaveProperty("result");
      const entry = (await q<{ e: Record<string, unknown> }>(`select to_jsonb(g) as e from god_record g where act_id = $1`, [a.act_id]))[0].e;
      expect(JSON.stringify(entry)).not.toContain('"record"');
      expect(entry).toMatchObject({ content_gone: false, before_sha256: null });
    });
  });
  it("outside an act, with an act on another subject, or with an act used in another transaction, it answers nothing", async () => {
    expect(await rpc("god_read", ["projects", project, holder])).toBeNull();
    await withRollback(db, async () => {
      const a = await propose("god_read", ["C-06-membership"], "projects", project);
      await approve(a);
      // the applied act named again in a later statement: no longer applying, never used here
      await q(`select set_config('cyberos.god_act', $1, true)`, [a.act_id]);
      expect(await rpc("god_read", ["projects", project, holder])).toBeNull();
      expect(await rpc("god_read", ["users", member, holder])).toBeNull();
      expect(await rpc("god_read", ["god_record", randomUUID(), holder])).toBeNull();
    });
  });
});

describe("admit_user as an act admits only a signed-in account, under its own address (revision v0.26.3)", () => {
  it("no sign-in account, or another address, is refused at proposal; the account's own address is admitted", async () => {
    await withRollback(db, async () => {
      const p = randomUUID();
      await q(`insert into users (id, email) values ($1, 'new.person@example.test')`, [p]);
      await refused(() => propose("admit_user", ["core:not_owner", "channel:approval_needs_session"], "users", p, { p_email: "new.person@example.test" }), notOwner("admission-account"));
      await signIn(p, "New.Person@Example.test");
      await refused(() => propose("admit_user", ["core:not_owner", "channel:approval_needs_session"], "users", p, { p_email: "else@example.test" }), notOwner("admission-account"));
      const a = await propose("admit_user", ["core:not_owner", "channel:approval_needs_session"], "users", p, { p_email: "new.person@example.test" });
      expect(await approve(a)).toMatchObject({ status: "applied", result: { status: "admitted", user_id: p } });
    });
  });
});
