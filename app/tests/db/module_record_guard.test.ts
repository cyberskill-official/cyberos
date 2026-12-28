// T-MOD01-03 deciding evidence, the database part (spec §24 REQ-MOD-04, REQ-MOD-05, REQ-MOD-09, AC-MOD-03, AC-MOD-04, AC-85;
// ADR-014 points 1, 4 and 6; DEC-248 clauses 1 to 3; migration 0144). The database's declared record kinds and core writers equal
// the declaration (app/src/domain/modules.ts), and every table is declared once (the record-kind half T-MOD01-01 left); every
// record kind of a switchable module, and only those, carries the statement trigger; while SDD is off an insert, an update and a
// delete of each of its record kinds is refused `[module:sdd:off]` (zero-row statements: the trigger is per statement, so the
// refusal does not depend on any row), a request that reached a transition function stores nothing, and the core's record kinds
// are untouched by the switch; the declared core writers still write: the functions (end_admission, the owner's handover) by
// their mark, the owner sessions (the restore, the upgrade) by the session's role being the tables' owner (revision v0.26.1);
// a transaction marked with an undeclared name, or an owner session's name without the owner's role, is refused; the mark lasts
// one transaction; only module_write_allowed reads it and only the declared function writers set it, each its own name, and
// nothing under src/ names it (no route sets it). The refusals run under service_role, as a route's request does (PostgREST sets
// that role); the login role here (a superuser on PGlite, the owner on staging) is the owner session the guard accepts.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AUTH_STAND_IN, open, openLocal, seed, U, asRole, withRollback, withSessions, type Db, openRestoreTarget, entitleModules } from "../db";
import { MODULES, switchableIds, type CoreWriter } from "@/domain/modules";
import { fromPostgres } from "@/domain/errors";
import { buildExport, type Snapshot } from "@/domain/export";
import { CORE_WRITER, MIGRATION_DECLARED, dirSource, restoreExport } from "../../installer/restore-export.mjs";
import { mkdtempSync as mkdtempPending } from "node:fs";
import { tmpdir as tmpdirPending } from "node:os";
import { join as joinPending } from "node:path";
/** The restore's target in the tests: an identity as one derived from a project reference, and a directory of its own for the
 *  pending receipt file (revision v0.26.4 reading 2). */
const RESTORE_TARGET = () => ({ identity: "0123456789abcdef", pendingDir: mkdtempPending(joinPending(tmpdirPending(), "god-pending-")) });

const APP = join(__dirname, "../..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
/** Each function of the snapshot with its final definition (the snapshot prints one per name). */
/** Every function of the snapshot, overloads included, as (name, header, body): the header runs from the arguments to the body
 *  (its clauses: SECURITY DEFINER, SET ...). The scans below read these, so an overload is never hidden behind its namesake
 *  (review round 9, L1). */
const functionDefs = [...snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\(([\s\S]*?)\$function\$([\s\S]*?)\$function\$;/gm)]
  .map((m) => ({ name: m[1], header: m[2], body: m[3] }));
const functionPairs = functionDefs.map((d) => [d.name, d.body] as [string, string]);
/** By name, for the functions that have one definition (the checks below that name a function read it here). */
const functionBodies = new Map(functionPairs);
const CORE = MODULES.find((m) => m.id === "core")!;
const declaredKinds = MODULES.flatMap((m) => m.recordKinds.map((k) => ({ record_kind: k, module: m.id }))).sort((a, b) => a.record_kind.localeCompare(b.record_kind));
const switchableKinds = MODULES.filter((m) => m.switchable).flatMap((m) => m.recordKinds).sort();
const OFF = /ERR_UNPROCESSABLE: \[module:sdd:off\] this module is off on this installation/;

let db: Db; let project: string;
const asService = <T>(fn: () => Promise<T>) => asRole(db, "service_role", fn);
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const setSdd = async (s: "on" | "off") => q(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);
/** For each table, one column a plain insert may name (not generated, not an always-identity). */
const insertable = new Map<string, string>();
/** Three statements that touch no row: the trigger is per statement, so each still meets it. */
const zeroRow = (t: string) => {
  const c = insertable.get(t)!;
  return [`insert into public."${t}" ("${c}") select "${c}" from public."${t}" where false`,
    `update public."${t}" set "${c}" = "${c}" where false`, `delete from public."${t}" where false`];
};
/** The privileges each zeroRow statement needs (it reads the column it writes): where service_role lacks one, PostgreSQL refuses
 *  the statement before any trigger runs. */
const NEEDS = [["insert", "select"], ["update", "select"], ["delete"]] as const;
const serviceHolds = async (t: string, privs: readonly string[]) => {
  for (const p of privs) if (!(await q<{ ok: boolean }>(`select has_table_privilege('service_role', $1, $2) as ok`, [`public."${t}"`, p]))[0].ok) return false;
  return true;
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  for (const r of await q<{ t: string; c: string }>(`select distinct on (c.relname) c.relname as t, a.attname as c from pg_class c
      join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public' join pg_attribute a on a.attrelid = c.oid
      where c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attidentity <> 'a' order by c.relname, a.attnum`))
    insertable.set(r.t, r.c);
});
afterAll(async () => { await db.close?.(); });

describe("the database's declaration equals the file (AC-85; DEC-248 clause 1)", () => {
  it("module_record_kinds holds each record kind of a switchable module once, with the module that declares it, and no core kind", async () => {
    expect(await q(`select record_kind, module from module_record_kinds order by record_kind`)).toEqual(declaredKinds.filter((k) => k.module !== "core"));
    expect(new Set(declaredKinds.map((k) => k.record_kind)).size).toBe(declaredKinds.length);   // no kind in two modules
  });
  it("every table of the schema is a declared record kind: the database's switchable kinds and the file's core kinds, each a table", async () => {
    const tables = (await q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations' order by tablename`)).map((r) => r.t);
    const inDb = (await q<{ k: string }>(`select record_kind as k from module_record_kinds`)).map((r) => r.k);
    expect(tables).toEqual([...inDb, ...CORE.recordKinds].sort((a, b) => a.localeCompare(b)));
    expect(tables).toEqual(declaredKinds.map((k) => k.record_kind));
  });
  it("module_core_writers holds exactly the core's declared writers, by name, what each does and its kind", async () => {
    expect(await q(`select name, does, kind from module_core_writers order by name`))
      .toEqual([...(CORE.coreWriters ?? [])].map((w: CoreWriter) => ({ name: w.name, does: w.does, kind: w.by })).sort((a, b) => a.name.localeCompare(b.name)));
    expect((CORE.coreWriters ?? []).filter((w) => w.by === "owner session").map((w) => w.name).sort()).toEqual(["restore", "upgrade"]);
  });
  it("the modules the table may name are the switchable ids of the declaration", async () => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'module_record_kinds_module_check'`))[0].d;
    expect([...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort()).toEqual([...switchableIds()].sort());
  });
});

describe("the trigger sits on every record kind of a switchable module and nowhere else (ADR-014 points 4 and 6)", () => {
  it("one BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE statement trigger per switchable record kind, calling module_record_guard", async () => {
    const rows = await q<{ t: string; name: string; type: number; fn: string }>(`select c.relname as t, g.tgname as name, g.tgtype::int as type, p.proname as fn
      from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_proc p on p.oid = g.tgfoid where p.proname = 'module_record_guard' order by c.relname`);
    expect(rows.map((r) => r.t)).toEqual(switchableKinds);
    for (const r of rows) {
      expect(r.name).toBe(`${r.t}_module_guard`);
      expect(r.type, r.t).toBe(2 | 4 | 8 | 16 | 32);   // BEFORE, INSERT, DELETE, UPDATE, TRUNCATE; bit 1 (FOR EACH ROW) clear: once per statement
    }
  });
  it("the trigger refuses a table that is not a declared record kind of a switchable module, rather than letting it through", async () => {
    await q(`create table guard_probe (id int)`);
    try {
      await q(`create trigger guard_probe_module_guard before insert on guard_probe for each statement execute function module_record_guard()`);
      await expect(q(`insert into guard_probe values (1)`)).rejects.toThrow(/guard_probe is not a declared record kind of a switchable module/);
    } finally { await q(`drop table guard_probe`); }
  });
});

describe("while SDD is off its record kinds refuse every write; the core's do not (REQ-MOD-04, REQ-MOD-05, AC-MOD-03, AC-85)", () => {
  it("SDD on: the zero-row insert, update and delete of every record kind pass", async () => {
    for (const t of declaredKinds.map((k) => k.record_kind)) for (const s of zeroRow(t)) await expect(q(s), s).resolves.toBeDefined();
  });
  it("SDD off, under service_role: each of SDD's record kinds refuses insert, update and delete [module:sdd:off]; each of the core's passes", async () => {
    const holds = new Map<string, boolean>();
    for (const { record_kind: t } of declaredKinds) for (const [i, need] of NEEDS.entries()) holds.set(`${t} ${i}`, await serviceHolds(t, need));
    await setSdd("off");
    let refusedOff = 0;
    try {
      await asService(async () => {
        for (const { record_kind: t, module } of declaredKinds)
          for (const [i, s] of zeroRow(t).entries()) {
            if (!holds.get(`${t} ${i}`)) await expect(q(s), s).rejects.toThrow(/permission denied/);   // refused before any trigger
            else if (module === "sdd") { await expect(q(s), s).rejects.toThrow(OFF); refusedOff++; }
            else await expect(q(s), s).resolves.toBeDefined();
          }
      });
    } finally { await setSdd("on"); }
    expect(refusedOff).toBeGreaterThan(declaredKinds.filter((k) => k.module === "sdd").length);   // most of SDD's statements reach the guard
  });
  it("SDD off: the owner's role (the restore's and the upgrade's session) writes every record kind; it owns every guarded table", async () => {
    expect(await q(`select c.relname as t from pg_class c join module_record_kinds k on ('public.' || k.record_kind)::regclass = c.oid
        where not pg_has_role(session_user, c.relowner, 'MEMBER')`)).toEqual([]);
    await setSdd("off");
    try {
      for (const { record_kind: t } of declaredKinds) for (const s of zeroRow(t)) await expect(q(s), s).resolves.toBeDefined();
    } finally { await setSdd("on"); }
  });
  it("a request that passed the route's guard before S switched off stores nothing: the transition is refused whole", async () => {
    await setSdd("off");
    const before = await q<{ p: number; l: number }>(`select (select count(*)::int from packages) as p, (select count(*)::int from request_log) as l`);
    try {
      const rid = randomUUID();
      // through a security-definer function, as a route calls it: the definer's current_user (the owner) does not pass, the
      // session's role (service_role) decides (ADR-014 point 4; review round 1, M1)
      const err = await asService(() => q(`select create_package($1, 'While off', $2, $3)`, [project, U.stephen, rid])).catch((e: Error) => e);
      expect(err).toBeInstanceOf(Error); expect((err as Error).message).toMatch(OFF);
      // the route maps it to 422 with the reason module:module_off and the module named (src/domain/errors.ts)
      expect(fromPostgres({ message: (err as Error).message })).toMatchObject({ code: "UNPROCESSABLE", reason: "module:module_off", module: "sdd" });
      expect(await q(`select (select count(*)::int from packages) as p, (select count(*)::int from request_log) as l`)).toEqual(before);
    } finally { await setSdd("on"); }
    expect((await q<{ r: { package_id: string } }>(`select create_package($1, 'On again', $2, $3) as r`, [project, U.stephen, randomUUID()]))[0].r.package_id).toBeTruthy();
  });
});

describe("the declared core writers write while SDD is off (ADR-014 point 4)", () => {
  it("end_admission ends a member's admission, ending the SDD memberships, and its mark is gone when its transaction ends", async () => {
    const leaver = randomUUID();
    await q(`insert into users (id, email, admitted_at) values ($1, 'leaver.synthetic@example.test', now())`, [leaver]);
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, leaver, U.stephen]);
    await setSdd("off");
    try {
      // under service_role, as the admission route calls it: its own mark passes it, not the owner's role (review round 8, H1)
      const r = (await asService(() => q<{ r: Record<string, unknown> }>(`select end_admission($1, 'left the organization', $2, $3) as r`, [leaver, U.stephen, randomUUID()])))[0].r;
      expect(r).toMatchObject({ status: "ended", user_id: leaver, memberships_ended: 1 });
      expect(await q(`select count(*)::int as n from memberships where user_id = $1 and effective_to is null`, [leaver])).toEqual([{ n: 0 }]);
      // transaction-scoped: the next statement is no core writer's
      expect(await q(`select coalesce(current_setting('cyberos.core_write', true), '') as w`)).toEqual([{ w: "" }]);
      await expect(asService(() => q(zeroRow("memberships")[1]))).rejects.toThrow(OFF);
    } finally { await setSdd("on"); }
  });
  // the owner identity check reads auth.users and auth.identities: PGlite's stand-in (as tests/ui/owner_handover.test.ts)
  it.skipIf(!!process.env.STAGING_DATABASE_URL)("the owner's handover moves the owner role and back while SDD is off", async () => {
    await db.exec(AUTH_STAND_IN);
    const next = randomUUID();
    await q(`insert into users (id, email, admitted_at) values ($1, 'next.owner.synthetic@example.test', now())`, [next]);
    for (const id of [next, U.stephen]) {
      const email = (await q<{ e: string }>(`select email as e from users where id = $1`, [id]))[0].e;
      await q(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [id, email]);
      await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
    }
    await setSdd("off");
    try {
      // under service_role, as the handover route calls it (review round 8, H1)
      expect((await asService(() => q<{ r: { status: string } }>(`select hand_over_org_admin($1, $2, $3) as r`, [next, U.stephen, randomUUID()])))[0].r.status).toBe("moved");
      expect((await asService(() => q<{ r: { status: string } }>(`select hand_over_org_admin($1, $2, $3) as r`, [U.stephen, next, randomUUID()])))[0].r.status).toBe("moved");
    } finally { await setSdd("on"); }
  });
  it("under service_role a transaction marked with a function writer's name writes; with an owner session's name, any other, or none, it is refused", async () => {
    await setSdd("off");
    try {
      const upd = zeroRow("projects")[1];
      await asService(async () => {
        await expect(db.exec(`select set_config('cyberos.core_write', 'end_admission', true); ${upd};`)).resolves.toBeDefined();
        // `restore` and `upgrade` are declared, but of kind owner session: a name alone never passes (revision v0.26.1)
        for (const name of ["restore", "upgrade", "someone", "END_ADMISSION", "restore ", "core"])
          await expect(db.exec(`select set_config('cyberos.core_write', '${name}', true); ${upd};`), name).rejects.toThrow(OFF);
        await expect(q(upd)).rejects.toThrow(OFF);   // the declared mark above lasted its own transaction only
      });
    } finally { await setSdd("on"); }
  });
  it("the owner-session way applies only while module_core_writers lists a writer of that kind (DEC-248 clause 1)", async () => {
    const upd = zeroRow("projects")[1];
    await withRollback(db, async () => {
      await q(`insert into module_switches (module, state, set_by, request_id) values ('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
      await expect(q(upd)).resolves.toBeDefined();   // the owner's role, both owner-session writers listed
      await q(`alter table module_core_writers disable trigger module_core_writers_immutable`);
      await q(`delete from module_core_writers where kind = 'owner session'`);
      await expect(q(upd)).rejects.toThrow(OFF);   // the same role, no such writer listed: refused (the last statement here)
    });
    expect(await q(`select name from module_core_writers where kind = 'owner session' order by name`)).toEqual([{ name: "restore" }, { name: "upgrade" }]);
  });
  it("no client role can write a record kind, read the declaration or call the acceptance; the declaration never changes", async () => {
    for (const role of ["anon", "authenticated"] as const)
      await expect(asRole(db, role, () => q(zeroRow("projects")[1]))).rejects.toThrow(/permission denied/);
    for (const role of ["anon", "authenticated", "service_role"])
      for (const t of ["module_record_kinds", "module_core_writers"])
        for (const priv of ["select", "insert", "update", "delete", "truncate"])
          expect((await q<{ ok: boolean }>(`select has_table_privilege($1, $2, $3) as ok`, [role, `public.${t}`, priv]))[0].ok, `${role} ${t} ${priv}`).toBe(false);
    for (const fn of ["module_write_allowed(text, regclass)", "module_record_guard()"])
      for (const role of ["anon", "authenticated"])
        expect((await q<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, `public.${fn}`]))[0].ok, `${role} ${fn}`).toBe(false);
    for (const t of ["module_record_kinds", "module_core_writers"]) {
      await expect(q(`update ${t} set ${t === "module_record_kinds" ? "module = 'core'" : "does = 'x'"}`)).rejects.toThrow(/immutable/);
      await expect(q(`delete from ${t}`)).rejects.toThrow(/immutable/);
      await expect(q(`truncate ${t}`)).rejects.toThrow();
    }
  });
});

describe("the restore path is the declared writer `restore` (installer/restore-export.mjs)", () => {
  it("an export taken while SDD is off restores whole into an empty database, its load marked `restore` after begin", async () => {
    const source = await openLocal(); await seed(source);
    await source.query(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
    const snap = (await source.query<{ s: Snapshot }>(`select export_snapshot() as s`)).rows[0].s;
    for (const t of MIGRATION_DECLARED) expect(snap.tables.map((x) => x.name)).toContain(t);
    const dir = mkdtempSync(join(tmpdir(), "module-restore-"));
    try {
      const e = buildExport(snap, { identity: "x", exportId: "20261203T000000000Z", startedAt: "2026-12-03T00:00:00.000Z" });
      const at = e.files[0].path.indexOf("tables/");
      for (const f of e.files) { const p = join(dir, f.path.slice(at)); mkdirSync(join(p, ".."), { recursive: true }); writeFileSync(p, f.bytes); }
      writeFileSync(join(dir, "manifest.json"), e.manifestBytes);
      const target = await openRestoreTarget(); const seen: Array<[string, unknown]> = [];
      const traced = { query: (sql: string, p?: unknown[]) => { seen.push([sql, p]); return target.query(sql, p); } };
      await restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: traced, log: () => {} });
      const begin = seen.findIndex(([s]) => s === "begin"), mark = seen.findIndex(([s]) => /set_config\('cyberos\.core_write'/.test(s));
      expect(begin).toBeGreaterThanOrEqual(0); expect(mark).toBeGreaterThan(begin);
      expect(seen[mark][1]).toEqual([CORE_WRITER]); expect(CORE_WRITER).toBe("restore");
      expect(seen.findIndex(([s]) => /^insert into/i.test(s))).toBeGreaterThan(mark);
      const read = async (sql: string) => (await target.query<Record<string, unknown>>(sql)).rows;
      await entitleModules(target, ["sdd", "evolve"]);   // the export's files name the source's id: a file for the target's own
      expect(await read(`select module_state('sdd') as s`)).toEqual([{ s: "off" }]);
      expect(await read(`select count(*)::int as n from projects`)).toEqual(await (async () => (await source.query(`select count(*)::int as n from projects`)).rows)());
      expect(await read(`select count(*)::int as n from module_record_kinds`)).toEqual([{ n: switchableKinds.length }]);
      // after the restore its mark is gone: the restored installation's SDD refuses a request's write as it did in the source
      await expect(asRole(target, "service_role", () => target.query(zeroRow("projects")[1]))).rejects.toThrow(OFF);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it("the script's declared path is the file that marks its load (an owner session: the mark changes nothing the trigger decides)", () => {
    const w = (CORE.coreWriters ?? []).find((x) => x.name === "restore");
    expect(w).toMatchObject({ by: "owner session", path: "installer/restore-export.mjs" });
    expect(readFileSync(join(APP, "installer/restore-export.mjs"), "utf8")).toMatch(/await db\.query\("begin"\);[\s\S]{0,400}set_config\('cyberos\.core_write', \$1, true\)", \[CORE_WRITER\]\)/);
  });
});

describe("only the declared writers set the mark, and only the acceptance and the GOD acts' guard read it (DEC-248 clauses 2 and 3)", () => {
  const FLAG = "cyberos.core_write";
  it("two functions read the mark, module_write_allowed and, for the restore alone, god_acts_guard; module_record_guard asks module_write_allowed alone", () => {
    const readers = functionPairs.filter(([, b]) => b.includes(`current_setting('${FLAG}'`)).map(([n]) => n);
    // one other reader, by name and for one writer only: the GOD acts' guard lets the restore of a backup, the declared core writer
    // `restore`, load acts in any state (migration 0148; ADR-014 point 4; T-GOD02-03 review round 1, H1), and only in a session of
    // the table owner's role, never by the name alone (review round 2, H-A), and while `restore` is a declared core writer (round 3,
    // L3). At the merge with T-MOD01-03's rework (owner-session check inline in module_write_allowed), god_acts_guard stays a named
    // second reader and this test names both (DEC-248 clause 2): its check (the mark `restore`, the session in the owner's role and
    // `restore` declared) is stricter than module_write_allowed's owner-session branch, which accepts the owner's role without a
    // mark, and no shared owner-session function exists that it could call without changing #637's module_write_allowed
    expect(readers.sort()).toEqual(["god_acts_guard", "module_write_allowed"]);
    const god = functionBodies.get("god_acts_guard")!;
    expect(god.split(`current_setting('${FLAG}'`).length - 1).toBe(1);
    expect(god.replace(/\s+/g, " ")).toContain(`if current_setting('${FLAG}', true) = 'restore' and pg_has_role(coalesce(nullif(current_setting('role'), 'none'), session_user::text)::name, (select c.relowner from pg_class c where c.oid = tg_relid), 'member') then if exists (select 1 from public.module_core_writers w where w.name = 'restore') then return new; end if; end if;`);
    expect(functionBodies.get("module_record_guard")).toMatch(/if not module_write_allowed\(v_module, tg_relid\) then/);
    expect(functionBodies.get("module_record_guard")).not.toContain(FLAG);
    // the owner-session way reads the session's role (the role setting, else the login role) and the guarded table's owner
    const allowed = functionBodies.get("module_write_allowed")!;
    expect(allowed).toContain(`coalesce(nullif(current_setting('role'), 'none'), session_user)`);
    expect(allowed).toMatch(/kind = 'owner session'\)\s+and pg_has_role\(v_role, \(select relowner from pg_class where oid = p_table\), 'MEMBER'\)/);
    expect(allowed).toMatch(/name = v_writer and kind = 'function'/);
  });
  it("the functions that set the mark are the declared function writers, each with its own name as a literal or '' to clear it, nothing else", () => {
    const setters = functionPairs.filter(([, b]) => b.includes(FLAG) && !b.includes(`current_setting('${FLAG}'`));
    expect(setters.map(([n]) => n).sort()).toEqual((CORE.coreWriters ?? []).filter((w) => w.by === "function").map((w) => w.name).sort());
    for (const [name, body] of setters) {
      const uses = body.split(FLAG).length - 1;
      // each use sets the writer's own name or clears the mark to '' after the write it is for (agt01-r2-l1, 0214; sm2-god-batch DB2-12, 0215)
      const values = [...body.matchAll(/set_config\('cyberos\.core_write', '([a-z_]*)', true\)/g)].map((m) => m[1]);
      expect(values.length, name).toBe(uses);
      expect(values.filter((v) => v !== ""), name).toEqual(values.filter((v) => v !== "").map(() => name));
    }
  });
  it("a setter clears the mark after the writes it is for: the last use in its body is the clear (agt01-r2-l1, 0214; DB2-12, 0215)", () => {
    const setters = functionPairs.filter(([, b]) => b.includes(FLAG) && !b.includes(`current_setting('${FLAG}'`));
    for (const [name, body] of setters) {
      const values = [...body.matchAll(/set_config\('cyberos\.core_write', '([a-z_]*)', true\)/g)].map((m) => m[1]);
      expect(values.at(-1), name).toBe("");
      expect(values.filter((v) => v === name).length, name).toBeGreaterThanOrEqual(1);
    }
  });
  it("every function of the snapshot is read as one (name, header, body), overloads included (review round 9, L1)", () => {
    expect(functionDefs.length).toBe((snapshot.match(/^CREATE (?:OR REPLACE )?FUNCTION /gm) ?? []).length);
    // each match is one function: its header holds its own RETURNS and LANGUAGE and runs into no other definition (review round 10, L3)
    for (const d of functionDefs) {
      expect(d.header, d.name).toMatch(/\bRETURNS\b[\s\S]*\bLANGUAGE\b/);
      expect(d.header, d.name).not.toMatch(/CREATE (?:OR REPLACE )?FUNCTION/);
    }
    expect(functionDefs.some((d) => /SET search_path TO 'public'/.test(d.header))).toBe(true);   // a header's clauses are what is read
    expect(functionDefs.some((d) => d.body.includes("pg_advisory_xact_lock_shared"))).toBe(true);
  });
  it("no function of the schema sets the session's role, which the owner-session way reads (review round 8, L2; round 9, L1 and L2)", () => {
    // PostgreSQL refuses any change of the role inside a security-definer function, whatever the means; only a function that runs
    // as its invoker can change it, by a statement, by set_config on the role setting, or by its own role clause. None may exist in
    // any function, so no call moves a request to the owner's role. The probe strings are assembled so that privileges.test.ts's
    // scan of the tests (F-09) does not read them as one.
    // A set_config whose setting is not a literal could name the role, so none is allowed; the role setting quoted is the role
    // (review round 10, L3).
    // every set_config whose first argument is not one plain literal other than the role setting, the name quoted or not and
    // spaced or not (review round 11, L-d)
    const sets = /"?set_config"?\s*\(\s*(?!'(?!role')[a-z_.]+'\s*,)|\bset\s+(local\s+|session\s+)?"?role"?(?![a-z_])|\breset\s+"?role"?(?![a-z_])/i;
    const sql = (b: string) => b.replace(/--.*$/gm, "");   // comments aside (module_write_allowed's names the statement)
    expect(functionDefs.filter((d) => sets.test(sql(d.body))).map((d) => d.name)).toEqual([]);
    expect(functionDefs.filter((d) => /\bSET\s+"?role"?(?![a-z_])/i.test(d.header)).map((d) => d.name)).toEqual([]);
    expect(snapshot).not.toMatch(/\bALTER\s+FUNCTION\b[^;]*\bSET\s+role\b/i);
    // dynamic SQL is what a text scan cannot read: the functions that run it are pinned, so a new one is read before it is added
    // (export_snapshot, a security-definer function, which could not change the role, builds its reads of each table from the catalog;
    // the GOD acts' functions of 0148 and 0149 (god_subject_project), each security definer, read and lock the act's subject by its declared table name, and
    // god_run_operation calls the declared core operation by name; pinned at the merge with SDD-GOD-02; god_set_aside_record (0156)
    // reads the checked row by its declared table name, to compare it with the act's subject;
    // god_change, god_delete and god_delete_row (T-GOD02-05) change or delete a row of the act's subject kind by name, and
    // god_subject_row reads it for god_read; god_delete_files (0157), which god_dependents calls, walks the subject's dependents)
    // god_act_subject_lock (T-CH01-01, 0163) locks the act's subject by its declared table name for approve_god_act and propose_god_act;
    // T-GOD03-04 (0182): god_row_id and god_key_record put a key into the kind's row type, and god_statement reads the row through
    // god_subject_row; T-GOD03-10 (0185): agent_has_runner reads public.runners only when to_regclass finds it, by a fixed text
    // with the user passed through USING (no caller input in the text); T-GOD03-06 (0249): god_change_loses_audit_value compares the
    // fields of a change with a row of one of the three declared kinds of god_audit_trail_kinds(), its values passed through USING
    // T-NOTE01-01: note_content_lines reads each table that note_records() declares, for the project-content rule of a note; the
    // projects, the lines and the person are passed through USING (no caller input in the text)
    // 0277: project_delete_reaches reads the two tables of each foreign key, by their names in the catalog; the project is passed through USING
    const dynamic = ["agent_has_runner", "export_snapshot", "god_act_subject_lock", "god_change", "god_change_loses_audit_value", "god_delete", "god_delete_files", "god_delete_row", "god_key_record", "god_row_id",
      "god_run_operation", "god_set_aside_record", "god_subject_project", "god_subject_row", "god_subject_sha256", "note_content_lines", "project_delete_reaches"];
    expect(functionDefs.filter((d) => /\bexecute\b/i.test(sql(d.body))).map((d) => d.name).sort()).toEqual(dynamic);
    for (const n of dynamic) for (const d of functionDefs.filter((x) => x.name === n)) expect(d.header, n).toMatch(/\bSECURITY DEFINER\b/);   // why none can change the role
    // the scan is not blind
    const r = "ro" + "le";
    expect(sets.test(`perform set_config('${r}', 'postgres', true);`)).toBe(true);
    expect(sets.test(`set local ${r} postgres;`)).toBe(true);
    expect(sets.test(`reset ${r};`)).toBe(true);
    expect(sets.test(`set "${r}" to postgres;`)).toBe(true);
    expect(sets.test(`set local "${r}" postgres;`)).toBe(true);
    expect(sets.test(`perform set_config(v_setting, 'postgres', true);`)).toBe(true);
    expect(sets.test(`perform set_config( '${r}', 'postgres', true);`)).toBe(true);
    const sc = "set_" + "config";
    expect(sets.test(`perform ${sc} ('${r}', 'postgres', true);`)).toBe(true);
    expect(sets.test(`perform ${sc}('ro' || 'le', 'postgres', true);`)).toBe(true);
    expect(sets.test(`perform "${sc}"('${r}', 'postgres', true);`)).toBe(true);
    expect(sets.test(`perform set_config('cyberos.core_write', 'x', true);`)).toBe(false);
    expect(sets.test(`update users set ${r}s = 1;`)).toBe(false);
    expect(sets.test(sql(`-- what set ${r} sets`))).toBe(false);
  });
  it("nothing the application serves names the mark in its code (comments aside): no route, page or job can set it", () => {
    const hits: string[] = [];
    const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (code(readFileSync(p, "utf8")).includes(FLAG)) hits.push(p); } };
    walk(join(APP, "src"));
    expect(hits).toEqual([]);
  });
});

// review round 1, L2: TRUNCATE is a write too. Revision v0.26.1 (review rounds 2 to 5, M-1): the owner's role passes the module
// guard by the owner-session way (forbid_truncate still refusing on the tables 0064 and 0073 guard), the staging reset included;
// any other role is refused, by the guard or by PostgreSQL before it (privilege, foreign key), whatever cyberos.staging_reset says
describe("a TRUNCATE of an off module's record kind passes for the owner's role only", () => {
  /** SDD's kinds no foreign key references and no other trigger guards against TRUNCATE: what reaches module_record_guard alone. */
  const leaves = async () => (await q<{ t: string }>(`select k.record_kind as t from module_record_kinds k where k.module = 'sdd'
      and not exists (select 1 from pg_constraint f where f.contype = 'f' and f.confrelid = ('public.' || k.record_kind)::regclass)
      and not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid where g.tgrelid = ('public.' || k.record_kind)::regclass
                      and (g.tgtype::int & 32) <> 0 and p.proname <> 'module_record_guard')
    order by 1`)).map((r) => r.t);
  const rows = async (t: string) => (await q<{ n: number }>(`select count(*)::int as n from public."${t}"`))[0].n;
  it("SDD off, under service_role: every guarded table's TRUNCATE is refused and leaves it unchanged, cyberos.staging_reset on or not", async () => {
    const before = new Map<string, number>();
    for (const t of switchableKinds) before.set(t, await rows(t));
    await setSdd("off");
    try {
      for (const t of switchableKinds)
        for (const reset of [false, true]) {
          const err = await asService(async () => {
            const e = await db.exec(`begin; ${reset ? "set local cyberos.staging_reset = 'on'; " : ""}truncate public."${t}";`).then(() => null, (x: Error) => x);
            await db.exec("rollback");   // ends the transaction, refused or not, so asRole can reset the role
            return e;
          });
          expect(err, `${t} reset=${reset}`).toBeInstanceOf(Error);   // by the module guard or by PostgreSQL before it: not asserted which
        }
    } finally { await setSdd("on"); }
    for (const t of switchableKinds) expect(await rows(t), t).toBe(before.get(t));
  });
  it("SDD off: the owner's role passes the module guard for each kind it alone guards, with or without the staging setting", async () => {
    const kinds = await leaves();
    expect(kinds.length).toBeGreaterThan(0);
    await setSdd("off");
    try {
      for (const t of kinds) {
        await expect(db.exec(`begin; truncate public."${t}"; rollback;`), t).resolves.toBeDefined();
        await expect(db.exec(`begin; set local cyberos.staging_reset = 'on'; truncate public."${t}"; rollback;`), t).resolves.toBeDefined();
      }
    } finally { await db.exec("rollback").catch(() => undefined); await setSdd("on"); }
  });
  it("the guard keeps no exit of its own for the staging reset", () => {
    expect(functionBodies.get("module_record_guard")).not.toContain("staging_reset");
    expect(functionBodies.get("module_write_allowed")).not.toContain("staging_reset");
  });
});

// review round 1, H2: a member's own session reads some record kinds under row-level security (the drafts and discovery screens,
// the drafts route); while SDD is off a restrictive policy hides every row of each SDD kind from that session
describe("while SDD is off a member's own session reads no row of SDD's record kinds (REQ-MOD-04)", () => {
  it("every switchable record kind carries one restrictive SELECT policy for authenticated, asking module_readable for its module", async () => {
    // roles is name[]: node-postgres has no parser for it (OID 1003) and hands back the text '{authenticated}'; as text[] it parses
    const rows = await q<{ t: string; name: string; permissive: string; roles: string[]; cmd: string; qual: string }>(`select tablename as t, policyname as name,
      permissive, roles::text[] as roles, cmd, qual from pg_policies where schemaname = 'public' and policyname like '%\\_module\\_readable' order by tablename`);
    expect(rows.map((r) => r.t)).toEqual(switchableKinds);
    const moduleOf = new Map(declaredKinds.map((k) => [k.record_kind, k.module]));
    for (const r of rows) {
      expect(r, r.t).toMatchObject({ name: `${r.t}_module_readable`, permissive: "RESTRICTIVE", roles: ["authenticated"], cmd: "SELECT" });
      expect(r.qual, r.t).toContain(`module_readable('${moduleOf.get(r.t)}'::text)`);
    }
  });
  it("as an authenticated member: SDD on, the readable kinds return rows; off, every SDD kind returns none; on again, the same rows", async () => {
    const readable: string[] = [];
    for (const t of switchableKinds)
      if ((await q<{ ok: boolean }>(`select has_any_column_privilege('authenticated', $1, 'select') as ok`, [`public.${t}`]))[0].ok) readable.push(t);
    expect(readable).toEqual(expect.arrayContaining(["projects", "memberships", "drafts", "packages", "inference_jobs", "devices"]));
    const counts = () => asRole(db, "authenticated", async () => {
      const out: Record<string, number> = {};
      for (const t of readable) out[t] = (await q<{ n: number }>(`select count(*)::int as n from public."${t}"`))[0].n;
      return out;
    }, { sub: U.stephen });
    const on = await counts();
    expect(on.projects).toBeGreaterThan(0); expect(on.memberships).toBeGreaterThan(0);
    await setSdd("off");
    try { expect(await counts()).toEqual(Object.fromEntries(readable.map((t) => [t, 0]))); }
    finally { await setSdd("on"); }
    expect(await counts()).toEqual(on);
  });
  it("module_readable is callable by authenticated and says only whether a module is on; anon cannot call it", async () => {
    expect((await q<{ ok: boolean }>(`select has_function_privilege('authenticated', 'public.module_readable(text)', 'execute') as ok`))[0].ok).toBe(true);
    expect((await q<{ ok: boolean }>(`select has_function_privilege('anon', 'public.module_readable(text)', 'execute') as ok`))[0].ok).toBe(false);
    expect(await asRole(db, "authenticated", () => q(`select module_readable('sdd') as r, module_readable('evolve') as e`), { sub: U.stephen })).toEqual([{ r: true, e: false }]);
  });
});

// review round 1, L4: two changes with the same set_at are ordered by insertion (seq), so the newer one is the state
describe("module_state orders two changes with the same time by insertion", () => {
  it("of two rows with equal set_at the later insert decides, in either order of states", async () => {
    for (const [first, second] of [["off", "on"], ["on", "off"]] as const) {
      await withRollback(db, async () => {
        for (const s of [first, second])
          await q(`insert into module_switches (module, state, set_by, set_at, request_id) values ('sdd', $1, $2, '2999-01-01T00:00:00Z', $3)`, [s, U.stephen, randomUUID()]);
        expect(await q(`select module_state('sdd') as s`), `${first} then ${second}`).toEqual([{ s: second }]);
      });
    }
  });
});

// review round 2, H1: a switch and the writes of a switchable module's record kinds are ordered by the switch's advisory lock
// `module:switch`. set_module_state takes it exclusively; the record-kind guard takes it shared before it reads the state and holds
// it to commit; set_profile_enabled takes it shared before it reads SDD's state. So a writer that passed the guard commits before
// the switch-off takes effect, or waits for it and is refused; and no SDD event lands after module_switched(sdd, off) (0145).
describe("the switch waits for the writers it would refuse, and the writers after it read its result (review round 2, H1)", () => {
  /** The advisory locks on a key this backend holds, by mode (PGlite's one backend shows its locks with no pid). */
  const held = (key: string) => q<{ mode: string }>(`select mode from pg_locks where locktype = 'advisory' and objsubid = 1
      and coalesce(pid, pg_backend_pid()) = pg_backend_pid()
      and classid = ((hashtextextended($1, 0) >> 32) & 4294967295)::oid and objid = (hashtextextended($1, 0) & 4294967295)::oid order by mode`, [key]);
  const takes = (body: string) => [...body.matchAll(/(pg_advisory_xact_lock(?:_shared)?)\(hashtextextended\('([a-z:]+)', 0\)\)/g)].map((m) => `${m[1]} ${m[2]}`);

  it("a write of an SDD record kind holds the switch's lock shared until its transaction ends; a core kind's write takes none", async () => {
    await withRollback(db, async () => {
      expect(await held("module:switch")).toEqual([]);
      await q(`update public.users set email = email where false`);   // a core kind: no guard, no lock
      expect(await held("module:switch")).toEqual([]);
      await q(`update public.packages set title = title where false`);   // a zero-row statement still meets the per-statement guard
      expect(await held("module:switch")).toEqual([{ mode: "ShareLock" }]);
      await q(`insert into memberships (project_id, user_id, created_by) select $1, $2, $3 where false`, [project, U.outsider, U.stephen]);
      expect(await held("module:switch")).toEqual([{ mode: "ShareLock" }]);   // taken again by the same transaction: still one lock
    });
    expect(await held("module:switch")).toEqual([]);   // released with the transaction
  });
  it("a declared core writer's write while SDD is off holds it shared too; set_module_state holds it exclusively", async () => {
    await withRollback(db, async () => {
      await q(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
      expect(await held("module:switch")).toEqual([{ mode: "ExclusiveLock" }]);
    });
    await withRollback(db, async () => {
      await q(`insert into module_switches (module, state, set_by, request_id) values ('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
      await db.exec(`select set_config('cyberos.core_write', 'end_admission', true)`);
      await asService(() => q(`update memberships set effective_to = effective_to where false`));   // passes by the mark alone
      expect(await held("module:switch")).toEqual([{ mode: "ShareLock" }]);
    });
  });
  it("the guard takes the lock before it reads the state; set_profile_enabled before it reads SDD's; only the switch takes it exclusively", () => {
    const guard = functionBodies.get("module_record_guard")!;
    expect(takes(guard)).toEqual(["pg_advisory_xact_lock_shared module:switch"]);
    expect(guard.indexOf("pg_advisory_xact_lock_shared")).toBeLessThan(guard.indexOf("module_write_allowed(v_module, tg_relid)"));
    const profile = functionBodies.get("set_profile_enabled")!;
    expect(takes(profile)).toEqual(["pg_advisory_xact_lock_shared module:switch"]);
    expect(profile.indexOf("pg_advisory_xact_lock_shared")).toBeLessThan(profile.indexOf("module_state('sdd')"));
    const sw = functionBodies.get("set_module_state")!;
    expect(takes(sw)).toEqual(["pg_advisory_xact_lock module:switch"]);
    expect(sw.indexOf("pg_advisory_xact_lock")).toBeLessThan(sw.indexOf("module_state(p_module)"));
    // install_entitlement takes it exclusively too: a file that ends a module's entitlement is ordered against writes under way
    // (ADR-018 point 3; T-ENT01-01)
    const install = functionBodies.get("install_entitlement")!;
    expect(takes(install)).toEqual(["pg_advisory_xact_lock module:switch"]);
    expect(functionPairs.filter(([, b]) => b.includes("'module:switch'")).map(([n]) => n).sort())
      .toEqual(["install_entitlement", "module_record_guard", "set_module_state", "set_profile_enabled"]);
  });
  it("lock order: set_module_state takes the switch's lock before it publishes (the stream's lock); publish_event never takes the switch's", () => {
    const sw = functionBodies.get("set_module_state")!;
    expect(sw.indexOf("'module:switch'")).toBeLessThan(sw.indexOf("publish_event("));
    expect(functionBodies.get("publish_event")).not.toContain("'module:switch'");   // a writer reaches the stream holding it already
  });
  it("one lock order in every function (review round 3, M-A): GOD record's lock first, then module:switch, then module:events last", () => {
    const keys = (body: string) => [...body.matchAll(/pg_advisory_xact_lock(?:_shared)?\(hashtextextended\('([a-z_:]+)', 0\)\)/g)].map((m) => m[1]);
    // set_module_state: the switch's lock, then the stream's (taken inside publish_event, which it calls after), and no other
    const sw = functionBodies.get("set_module_state")!;
    expect(keys(sw)).toEqual(["module:switch"]);
    expect(sw.indexOf("'module:switch'")).toBeLessThan(sw.indexOf("publish_event("));
    // publish_event: the stream's lock only, so it is always the last one a transaction takes
    expect(keys(functionBodies.get("publish_event")!)).toEqual(["module:events"]);
    // no function takes the stream's lock and then the switch's
    for (const [name, body] of functionPairs) {
      const k = keys(body);
      if (k.includes("module:events") && k.includes("module:switch")) expect(k.indexOf("module:switch"), name).toBeLessThan(k.indexOf("module:events"));
    }
    // the GOD record's lock (0146, ADR-016 point 3): taken first wherever it is taken, before any other lock and any publish; 0237: create_direction_token too, just before use_god_act does
    const god = functionPairs.filter(([, b]) => keys(b).some((x) => x.startsWith("god")));
    expect(god.map(([n]) => n).sort()).toEqual(["append_god_entry", "approve_god_act", "connector_claim", "correct_god_entry", "create_direction_token", "end_admission", "grant_god", "grant_god", "hand_over_org_admin", "move_org_admin", "propose_god_act", "record_god_restore", "recover_owner", "retire_service_identity", "revoke_direction_token", "revoke_god", "rotate_service_credential", "set_answerable_person", "use_god_act"]);   // 0147: the holding's writers; 0148: the GOD act functions; 0149: the restore entry; 0150: not pair_device, which takes it only through use_god_act (review5 low 5); 0157: connector_claim, in its shared form before connector_identity and expire_jobs
    for (const [name, body] of god) {
      expect(keys(body)[0], name).toBe("god:record");
      if (body.includes("publish_event(")) expect(body.indexOf("'god:record'"), name).toBeLessThan(body.indexOf("publish_event("));
    }
  });
  it("set_profile_enabled holds it shared when it disables a profile, whatever SDD's state", async () => {
    for (const sdd of ["on", "off"] as const) await withRollback(db, async () => {
      const profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('switch-lock-local', 'ollama', 'local', 'm', true, 'T1') returning id`))[0].id;
      if (sdd === "off") await q(`insert into module_switches (module, state, set_by, request_id) values ('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
      expect(await held("module:switch"), sdd).toEqual([]);
      const r = await q<{ r: { status: string } }>(`select set_profile_enabled($1, false, null, $2, $3) as r`, [profile, U.stephen, randomUUID()]);
      expect(r[0].r.status, sdd).toBe("disabled");
      expect(await held("module:switch"), sdd).toEqual([{ mode: "ShareLock" }]);
    });
  });

  // two sessions on the staging branch (PGlite is one connection, so nothing interleaves there): the remote suite runs these
  const remote = !process.env.STAGING_DATABASE_URL;
  const switched = async (state: "on" | "off") => (await q<{ seq: number }>(`select seq::int as seq from module_events where module = 'core' and kind = 'module_switched'
      and subject_id = (select id from module_switches where module = 'sdd' and state = $1 order by set_at desc, seq desc limit 1)`, [state]))[0].seq;
  const sddAfter = async (seq: number) => (await q<{ n: number }>(`select count(*)::int as n from module_events where module = 'sdd' and seq > $1`, [seq]))[0].n;
  const waitsOnAdvisory = async (pid: number) => {
    for (let i = 0; i < 100; i++) {
      if ((await q<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [pid]))[0]?.w === "advisory") return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return false;
  };
  it.skipIf(remote)("a writer past the guard before the switch commits first: the switch waits for it, and its event precedes module_switched", async () => {
    const x = randomUUID();
    await q(`insert into users (id, email, admitted_at) values ($1, 'switch.race.a@example.test', now())`, [x]);
    try {
      // the writer runs as a route's request does (service_role); the switch as the login role, as set_module_state's tests do
      await withSessions(db, 1, async ([owner]) => withSessions(db, 1, async ([writer]) => {
        await writer.query("begin");
        await writer.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, x, U.stephen]);   // past the guard
        const off = owner.query(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
        expect(await waitsOnAdvisory(owner.pid)).toBe(true);   // the switch waits for the writer
        await writer.query("commit"); await off;
      }, { role: "service_role" }));
      expect(await q(`select count(*)::int as n from memberships where user_id = $1 and effective_to is null`, [x])).toEqual([{ n: 1 }]);
      const seq = await switched("off");
      expect(await sddAfter(seq)).toBe(0);
      const started = await q<{ seq: number }>(`select seq::int as seq from module_events where kind = 'membership_started'
          and subject_id = (select id from memberships where user_id = $1)`, [x]);
      expect(started.length).toBe(1); expect(started[0].seq).toBeLessThan(seq);
    } finally { await setSdd("on"); }
  });
  it.skipIf(remote)("a writer after the switch waits for its commit and is refused [module:sdd:off]; nothing of SDD is published after it", async () => {
    const x = randomUUID();
    await q(`insert into users (id, email, admitted_at) values ($1, 'switch.race.b@example.test', now())`, [x]);
    try {
      await withSessions(db, 1, async ([owner]) => withSessions(db, 1, async ([writer]) => {
        await owner.query("begin");
        await owner.query(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
        await writer.query("begin");
        const write = writer.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, x, U.stephen])
          .then(() => null, (e: Error) => e);
        expect(await waitsOnAdvisory(writer.pid)).toBe(true);   // the writer waits for the switch
        await owner.query("commit");
        const err = await write;
        expect(err?.message).toMatch(OFF);
        await writer.query("rollback");
      }, { role: "service_role" }));
      expect(await q(`select count(*)::int as n from memberships where user_id = $1`, [x])).toEqual([{ n: 0 }]);
      expect(await sddAfter(await switched("off"))).toBe(0);
    } finally { await setSdd("on"); }
  });
});

// review round 2, L2: is_member_here, which the member-read policies and the attachments' storage policy call as the session,
// answers false while SDD is off
describe("is_member_here says nothing of SDD's memberships while SDD is off (review round 2, L2)", () => {
  it("as the member: true while on, false while off, true again when on", async () => {
    const asMember = () => asRole(db, "authenticated", () => q<{ m: boolean }>(`select is_member_here($1) as m`, [project]), { sub: U.stephen });
    expect(await asMember()).toEqual([{ m: true }]);
    await setSdd("off");
    try { expect(await asMember()).toEqual([{ m: false }]); }
    finally { await setSdd("on"); }
    expect(await asMember()).toEqual([{ m: true }]);
    expect(functionBodies.get("is_member_here")).toMatch(/module_readable\('sdd'\) and is_current_member\(p_project, auth\.uid\(\)\)/);
  });
});
