// T-GOD02-05 deciding evidence (spec section 26 REQ-GOD-05, AC-GOD-02 read, change and delete part; ADR-016 point 4; plan section
// 24 row GOD-02; migration god_change_delete; revision v0.26.3, DEC-370; DEC-402). god_change, god_delete and god_read run only
// inside the act that names their subject. A change and a delete call maintenance_guard first. The rows of who is S are refused
// god:not_owner at proposal, and a subject that comes under that rule before approval makes the act stale. A read's result goes only
// into the answer to the approver; nothing is kept.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { withSessionCode } from "./_session_code";
import { randomUUID } from "node:crypto";
import { authStandIn, open, seed, U, withRollback, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";
import { GOD_NOT_OWNER_CAUSES, GOD_STATEMENT_TEXT } from "@/domain/god";

let db: Db;
let f: ReturnType<typeof teamFixtures>;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of an act function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const digest = async (kind: string, id: string) => (await q<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, id]))[0].s;
const propose = async (op: string, codes: string[], kind: string, id: string, args: Record<string, unknown> = {}, actor = holder) =>
  rpc("propose_god_act", [op, JSON.stringify(await withSessionCode(q, op, codes, kind, id, args, actor)), kind, id, await digest(kind, id), JSON.stringify(args), null, null, actor, rid()]);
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
  db = await open(); await seed(db); await authStandIn(db);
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
  it("outside an applying act it is refused, whatever the caller; with no fields the act is refused at approval, with an unknown field at the proposal", async () => {
    await withRollback(db, async () => {
      await expect(rpc("god_change", ["projects", project, JSON.stringify({ name: "x" }), U.stephen, rid()])).rejects.toThrow(invariant);
    });
    await withRollback(db, async () => {
      const a = await propose("god_change", ["C-26"], "projects", project, { p_fields: {} });
      await expect(approve(a)).rejects.toThrow(/\[core:input_shape\] An input is not of the shape the operation takes: name the fields to change/);
    });
    await withRollback(db, async () => {
      await refused(() => propose("god_change", ["C-26"], "projects", project, { p_fields: { no_such_field: 1 } }), /\[core:input_shape\] .*each name is a field of the record/);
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
  // revision v0.29 (DEC-427, DEC-430, DEC-507; T-GOD03-03): the users row of S, of a holder and of an identity, its address and its
  // admission included (L7), the sign-in handovers and the installation settings are subjects of a GOD change. Migration 0187 (the
  // review of fc59262e5, H-2) puts back their causes of god:not_owner: an act that changes them names god:not_owner, which sets the
  // cause aside (REQ-GOD-04, REQ-GOD-11). No cause refuses a change of another person's id or address (REQ-GOD-05).
  it("a person's address changes by an act to any address; S's row, with other fields too, by an act that names god:not_owner (T-GOD03-03; 0187, H-2)", async () => {
    await withRollback(db, async () => {
      await signIn(member, "member.signin@example.test");
      const a = await propose("god_change", ["C-26"], "users", member, { p_fields: { email: "other@example.test" } });
      expect(await approve(a)).toMatchObject({ status: "applied" });
      expect((await q<{ email: string }>(`select email from users where id = $1`, [member]))[0].email).toBe("other@example.test");
    });
    await withRollback(db, async () => {
      // S's own row, with an address that is not S's sign-in address and another field: a lock-out act (R-78), which only the
      // statement warns of
      await signIn(U.stephen, "s.owner@example.test");
      const fields = { p_fields: { email: "s.elsewhere@example.test", display_name: "Renamed S" } };
      await refused(() => propose("god_change", ["C-26"], "users", U.stephen, fields), notOwner("owner-row"));
      const a = await propose("god_change", ["C-26", "god:not_owner"], "users", U.stephen, fields);
      expect(await approve(a)).toMatchObject({ status: "applied" });
      expect((await q<{ email: string; display_name: string }>(`select email, display_name from users where id = $1`, [U.stephen]))[0])
        .toEqual({ email: "s.elsewhere@example.test", display_name: "Renamed S" });
    });
  });
  it("a change of a person's admitted_at or admitted_by is applied by an act that names god:not_owner, which sets user-admission aside (L7; 0187, H-2)", async () => {
    await withRollback(db, async () => {
      const admission = async (id: string) => (await q<{ at: string | null; by: string | null }>(`select admitted_at::text as at, admitted_by::text as by from users where id = $1`, [id]))[0];
      const waiting = randomUUID();
      await q(`insert into users (id, email) values ($1, $2)`, [waiting, `waiting-${waiting.slice(0, 8)}@example.test`]);
      // the end of a member's admission, and the start of one for a person who waits
      await refused(() => propose("god_change", ["C-26"], "users", member, { p_fields: { admitted_at: null, admitted_by: null } }), notOwner("user-admission"));
      const end = await propose("god_change", ["C-26", "god:not_owner"], "users", member, { p_fields: { admitted_at: null, admitted_by: null } });
      expect(await approve(end)).toMatchObject({ status: "applied" });
      expect(await admission(member)).toEqual({ at: null, by: null });
      const start = await propose("god_change", ["C-26", "god:not_owner"], "users", waiting, { p_fields: { admitted_at: new Date().toISOString(), admitted_by: U.stephen } });
      expect(await approve(start)).toMatchObject({ status: "applied" });
      expect((await admission(waiting)).by).toBe(U.stephen);
    });
  });
  it("a person who becomes a GOD holder after the proposal: the act is stale, unless it names god:not_owner (T-GOD03-03; 0187, H-2)", async () => {
    await withRollback(db, async () => {
      const a = await propose("god_change", ["C-26"], "users", member, { p_fields: { display_name: "Renamed" } });
      const named = await propose("god_change", ["C-26", "god:not_owner"], "users", member, { p_fields: { display_name: "Renamed" } });
      await rpc("grant_god", [member, U.stephen, rid()]);
      expect(await approve(a)).toMatchObject({ status: "stale" });
      expect((await q<{ d: string | null }>(`select display_name as d from users where id = $1`, [member]))[0].d).not.toBe("Renamed");
      expect(await approve(named)).toMatchObject({ status: "applied" });
      expect((await q<{ d: string }>(`select display_name as d from users where id = $1`, [member]))[0].d).toBe("Renamed");
    });
  });
  it("a sign-in handover is changed by an act, and a person whose rows include one is proposed for a delete, each by an act that names god:not_owner (T-GOD03-03; 0187, H-2)", async () => {
    await withRollback(db, async () => {
      const [{ id: h }] = await q<{ id: string }>(`insert into shell_handovers (code_hash, challenge, user_id, expires_at) values ($1, $2, $3, now() + interval '1 minute') returning id`,
        ["a".repeat(64), "b".repeat(43), member]);
      const used = new Date().toISOString();
      await refused(() => propose("god_change", ["C-26"], "shell_handovers", h, { p_fields: { used_at: used } }), notOwner("sign-in-handover"));
      const a = await propose("god_change", ["C-26", "god:not_owner"], "shell_handovers", h, { p_fields: { used_at: used } });
      expect(await approve(a)).toMatchObject({ status: "applied" });
      expect((await q<{ u: boolean }>(`select used_at is not null as u from shell_handovers where id = $1`, [h]))[0].u).toBe(true);
      await refused(() => propose("god_delete", ["C-26"], "users", member), notOwner("dependent"));
      const d = await propose("god_delete", ["C-26", "god:not_owner", "team:not_owner", "team:removal_lowers_case"], "users", member);
      expect(d).toMatchObject({ status: "proposed" });
      expect(d.statement).toContain(h);   // the handover is listed among the dependents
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
  it("the journal is a subject, named by its entry number; no foreign key leads from it to a decision, so a decision's delete keeps it (T-GOD03-04)", async () => {
    expect((await q<{ n: boolean }>(`select god_kind_named('journal') as n`))[0].n).toBe(true);
    expect((await q<{ k: boolean }>(`select god_kind_names() ? 'journal' as k`))[0].k).toBe(true);
    // no foreign key leads from the journal to a decision, so no delete of a decision lists it among the dependents
    expect(await q(`select conname from pg_constraint where conrelid = 'public.journal'::regclass and contype = 'f'`)).toEqual([]);
  });
});

// T-GOD03-04 (spec REQ-GOD-05, AC-GOD-02 read, change and delete part; ADR-016 point 4; plan §24a): an act names a row by its table
// and its primary key, of any type. A key of one column is its value; a key of more columns is one JSON object of those columns, kept
// in its canonical form, which god_set_aside compares. A table outside schema public is no kind.
describe("the subject model: a row by its table and its primary key of any type (T-GOD03-04)", () => {
  const journalRow = async () => {
    const [{ seq }] = await q<{ seq: string }>(`insert into journal (seq, decision_id, format, row_sha256, prev_sha256, chain_sha256)
      values ((select coalesce(max(seq), 0) + 1 from journal), $1, 'cyberos/decision/v1', $2, $2, $2) returning seq::text`, [randomUUID(), "a".repeat(64)]);
    return seq;
  };
  it("the journal (journal_immutable): a change is refused core:record_immutable without the code and applied with it; a delete too", async () => {
    await withRollback(db, async () => {
      const seq = await journalRow();
      expect((await q<{ d: { subject_id: string } }>(`select god_subject_digest('journal', $1, $2) as d`, [seq, holder]))[0].d.subject_id).toBe(seq);
      const without = await propose("god_change", ["C-26"], "journal", seq, { p_fields: { format: "cyberos/decision/v2" } });
      await refused(() => approve(without), /^ERR_UNPROCESSABLE: \[core:record_immutable\]/);
      const withIt = await propose("god_change", ["core:record_immutable"], "journal", seq, { p_fields: { format: "cyberos/decision/v2" } });
      expect(withIt).toMatchObject({ subject_kind: "journal", subject_id: seq });
      expect(withIt.statement).toContain(`journal ${seq}`);
      expect(await approve(withIt)).toMatchObject({ status: "applied", result: { status: "changed", kind: "journal", id: seq } });
      expect((await q<{ f: string }>(`select format as f from journal where seq = $1`, [seq]))[0].f).toBe("cyberos/decision/v2");
      expect((await q<{ k: string; i: string }>(`select subject_kind as k, subject_id as i from god_record where act_id = $1`, [withIt.act_id]))[0]).toEqual({ k: "journal", i: seq });
      const del = await propose("god_delete", ["core:record_immutable"], "journal", seq);
      expect(await approve(del)).toMatchObject({ status: "applied", result: { status: "deleted", kind: "journal", id: seq } });
      expect(await q(`select 1 from journal where seq = $1`, [seq])).toEqual([]);
    });
  });
  it("a kind keyed by user_id: an identity's row is read, changed and deleted by its user_id; a delete lists its credential", async () => {
    await withRollback(db, async () => {
      const agent = (await q<{ r: { identity_id: string } }>(`select register_service_identity($1, $2, false, now() + interval '30 days', $3, $2, $4) as r`,
        [`agent-${randomUUID().slice(0, 8)}`, U.stephen, (randomUUID() + randomUUID()).replace(/-/g, ""), rid()]))[0].r.identity_id;
      const read = await propose("god_read", ["C-26"], "service_identities", agent);
      const r = await approve(read);
      expect(r).toMatchObject({ status: "applied", result: { kind: "service_identities", id: agent, record: { user_id: agent }, sha256: await digest("service_identities", agent) } });
      await refused(() => propose("god_change", ["C-26"], "service_identities", agent, { p_fields: { name: "Renamed agent" } }), notOwner("holding-record"));
      const ch = await propose("god_change", ["C-26", "god:not_owner"], "service_identities", agent, { p_fields: { name: "Renamed agent" } });
      expect(await approve(ch)).toMatchObject({ status: "applied", result: { status: "changed", id: agent } });
      expect((await q<{ n: string }>(`select name as n from service_identities where user_id = $1`, [agent]))[0].n).toBe("Renamed agent");
      // the delete lists the rows whose foreign key names the identity's user_id (its credential), so the statement names them
      const cred = (await q<{ id: string }>(`select id from service_credentials where identity = $1`, [agent]))[0].id;
      const del = await propose("god_delete", ["C-26", "god:not_owner"], "service_identities", agent);
      expect(del.statement).toContain(`service_credentials ${cred}`);
    });
  });
  it("a composite key: one JSON object of its columns, in any order or case, kept in its canonical form; another shape is refused core:input_shape", async () => {
    await withRollback(db, async () => {
      const profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm', 'lmstudio', 'local', 'm', true, 'T1') returning id`))[0].id;
      await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, profile, holder]);
      const canonical = JSON.stringify({ profile_id: profile, project_id: project });
      const named = JSON.stringify({ project_id: project.toUpperCase(), profile_id: profile });
      expect((await q<{ d: { subject_id: string } }>(`select god_subject_digest('project_profiles', $1, $2) as d`, [named, holder]))[0].d.subject_id).toBe(canonical);
      const a = await propose("god_change", ["C-26"], "project_profiles", named, { p_fields: { is_default: true } });
      expect(a).toMatchObject({ subject_kind: "project_profiles", subject_id: canonical });
      expect(await approve(a)).toMatchObject({ status: "applied", result: { status: "changed", kind: "project_profiles", id: canonical } });
      expect((await q<{ d: boolean }>(`select is_default as d from project_profiles where project_id = $1 and profile_id = $2`, [project, profile]))[0].d).toBe(true);
      const shape = /^ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a GOD act names a record of a declared kind by its id/;
      for (const id of [project, JSON.stringify({ project_id: project }), JSON.stringify({ project_id: project, profile_id: profile, x: 1 }),
        JSON.stringify({ project_id: "not-a-uuid", profile_id: profile }), "[1, 2]"]) {
        await refused(() => q(`select god_subject_digest('project_profiles', $1, $2)`, [id, holder]), shape);
      }
    });
  });
  it("a table outside schema public is refused core:input_shape at the digest and at the proposal (ADR-016 point 4)", async () => {
    await withRollback(db, async () => {
      for (const kind of ["auth.users", "public.users", "storage.objects"]) {
        await refused(() => q(`select god_subject_digest($1, $2, $3)`, [kind, U.stephen, holder]),
          `ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act does not name a record of kind ${kind}`);
        await refused(() => rpc("propose_god_act", ["god_read", JSON.stringify(["C-26"]), kind, U.stephen, "0".repeat(64), "{}", null, null, holder, rid()]),
          /^ERR_UNPROCESSABLE: \[core:input_shape\]/);
      }
    });
  });
  it("a timestamp key has one canonical text whatever the session's time zone (pairing_failures; review of T-GOD03-04)", async () => {
    await withRollback(db, async () => {
      await q(`insert into pairing_failures (at, n) values ('2026-10-22 00:00:00+00', 1)`);
      const forms: string[] = [];
      for (const tz of ["UTC", "Asia/Ho_Chi_Minh", "America/New_York"]) {
        await q(`set local timezone = '${tz}'`);
        const [r] = await q<{ row: string; given: string; digest: string }>(`select god_row_id('pairing_failures', (select to_jsonb(p) from pairing_failures p where p.at = '2026-10-22 00:00:00+00')) as row,
          god_key_canonical('pairing_failures', '2026-10-22 07:00:00+07') as given,
          god_subject_digest('pairing_failures', '2026-10-21 20:00:00-04', $1)->>'subject_id' as digest`, [holder]);
        forms.push(r.row, r.given, r.digest);
      }
      expect(new Set(forms)).toEqual(new Set(["2026-10-22T00:00:00+00:00"]));
    });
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
