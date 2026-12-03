// T-MOD01-03 deciding evidence, the database part (spec §24 REQ-MOD-04, REQ-MOD-05, REQ-MOD-09, AC-MOD-03, AC-MOD-04, AC-85;
// ADR-014 points 1, 4 and 6; DEC-248 clauses 1 to 3; migration 0144). The database's declared record kinds and core writers equal
// the declaration (app/src/domain/modules.ts), and every table is declared once (the record-kind half T-MOD01-01 left); every
// record kind of a switchable module, and only those, carries the statement trigger; while SDD is off an insert, an update and a
// delete of each of its record kinds is refused `[module:sdd:off]` (zero-row statements: the trigger is per statement, so the
// refusal does not depend on any row), a request that reached a transition function stores nothing, and the core's record kinds
// are untouched by the switch; the declared core writers (end_admission, the owner's handover, the restore path) still write;
// a transaction marked with an undeclared name is refused; the mark lasts one transaction; only module_write_allowed reads it
// and only the declared writers set it, each its own name, and nothing under src/ names it (no route sets it).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AUTH_STAND_IN, open, openLocal, seed, U, asRole, withRollback, type Db } from "../db";
import { MODULES, switchableIds, type CoreWriter } from "@/domain/modules";
import { fromPostgres } from "@/domain/errors";
import { buildExport, type Snapshot } from "@/domain/export";
import { CORE_WRITER, MIGRATION_DECLARED, dirSource, restoreExport } from "../../installer/restore-export.mjs";

const APP = join(__dirname, "../..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
/** Each function of the snapshot with its final definition (the snapshot prints one per name). */
const functionBodies = new Map([...snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\([\s\S]*?\$function\$([\s\S]*?)\$function\$;/gm)].map((m) => [m[1], m[2]]));
const CORE = MODULES.find((m) => m.id === "core")!;
const declaredKinds = MODULES.flatMap((m) => m.recordKinds.map((k) => ({ record_kind: k, module: m.id }))).sort((a, b) => a.record_kind.localeCompare(b.record_kind));
const switchableKinds = MODULES.filter((m) => m.switchable).flatMap((m) => m.recordKinds).sort();
const OFF = /ERR_UNPROCESSABLE: \[module:sdd:off\] this module is off on this installation/;

let db: Db; let project: string;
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
  it("module_core_writers holds exactly the core's declared writers, by name and what each does", async () => {
    expect(await q(`select name, does from module_core_writers order by name`))
      .toEqual([...(CORE.coreWriters ?? [])].map((w: CoreWriter) => ({ name: w.name, does: w.does })).sort((a, b) => a.name.localeCompare(b.name)));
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
  it("SDD off: each of SDD's record kinds refuses insert, update and delete [module:sdd:off]; each of the core's passes", async () => {
    await setSdd("off");
    try {
      for (const { record_kind: t, module } of declaredKinds)
        for (const s of zeroRow(t)) {
          if (module === "sdd") await expect(q(s), s).rejects.toThrow(OFF);
          else await expect(q(s), s).resolves.toBeDefined();
        }
    } finally { await setSdd("on"); }
  });
  it("a request that passed the route's guard before S switched off stores nothing: the transition is refused whole", async () => {
    await setSdd("off");
    const before = await q<{ p: number; l: number }>(`select (select count(*)::int from packages) as p, (select count(*)::int from request_log) as l`);
    try {
      const rid = randomUUID();
      const err = await q(`select create_package($1, 'While off', $2, $3)`, [project, U.stephen, rid]).catch((e: Error) => e);
      expect(err).toBeInstanceOf(Error); expect((err as Error).message).toMatch(OFF);
      // the route maps it to 422 with the reason module_off and the module named (src/domain/errors.ts)
      expect(fromPostgres({ message: (err as Error).message })).toMatchObject({ code: "UNPROCESSABLE", reason: "module_off", module: "sdd" });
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
      const r = (await q<{ r: Record<string, unknown> }>(`select end_admission($1, 'left the organization', $2, $3) as r`, [leaver, U.stephen, randomUUID()]))[0].r;
      expect(r).toMatchObject({ status: "ended", user_id: leaver, memberships_ended: 1 });
      expect(await q(`select count(*)::int as n from memberships where user_id = $1 and effective_to is null`, [leaver])).toEqual([{ n: 0 }]);
      // transaction-scoped: the next statement is no core writer's
      expect(await q(`select coalesce(current_setting('cyberos.core_write', true), '') as w`)).toEqual([{ w: "" }]);
      await expect(q(zeroRow("memberships")[1])).rejects.toThrow(OFF);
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
      expect((await q<{ r: { status: string } }>(`select hand_over_org_admin($1, $2, $3) as r`, [next, U.stephen, randomUUID()]))[0].r.status).toBe("moved");
      expect((await q<{ r: { status: string } }>(`select hand_over_org_admin($1, $2, $3) as r`, [U.stephen, next, randomUUID()]))[0].r.status).toBe("moved");
    } finally { await setSdd("on"); }
  });
  it("a transaction marked with a declared writer's name writes; with any other name, or none, it is refused", async () => {
    await setSdd("off");
    try {
      const upd = zeroRow("projects")[1];
      await expect(db.exec(`select set_config('cyberos.core_write', 'end_admission', true); ${upd};`)).resolves.toBeDefined();
      for (const name of ["someone", "END_ADMISSION", "restore ", "core"])
        await expect(db.exec(`select set_config('cyberos.core_write', '${name}', true); ${upd};`), name).rejects.toThrow(OFF);
      await expect(q(upd)).rejects.toThrow(OFF);   // the declared mark above lasted its own transaction only
    } finally { await setSdd("on"); }
  });
  it("no client role can write a record kind, read the declaration or call the acceptance; the declaration never changes", async () => {
    for (const role of ["anon", "authenticated"] as const)
      await expect(asRole(db, role, () => q(zeroRow("projects")[1]))).rejects.toThrow(/permission denied/);
    for (const role of ["anon", "authenticated", "service_role"])
      for (const t of ["module_record_kinds", "module_core_writers"])
        for (const priv of ["select", "insert", "update", "delete", "truncate"])
          expect((await q<{ ok: boolean }>(`select has_table_privilege($1, $2, $3) as ok`, [role, `public.${t}`, priv]))[0].ok, `${role} ${t} ${priv}`).toBe(false);
    for (const fn of ["module_write_allowed(text)", "module_record_guard()"])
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
      const target = await openLocal(); const seen: Array<[string, unknown]> = [];
      const traced = { query: (sql: string, p?: unknown[]) => { seen.push([sql, p]); return target.query(sql, p); } };
      await restoreExport({ source: dirSource(dir), db: traced, log: () => {} });
      const begin = seen.findIndex(([s]) => s === "begin"), mark = seen.findIndex(([s]) => /set_config\('cyberos\.core_write'/.test(s));
      expect(begin).toBeGreaterThanOrEqual(0); expect(mark).toBeGreaterThan(begin);
      expect(seen[mark][1]).toEqual([CORE_WRITER]); expect(CORE_WRITER).toBe("restore");
      expect(seen.findIndex(([s]) => /^insert into/i.test(s))).toBeGreaterThan(mark);
      const read = async (sql: string) => (await target.query<Record<string, unknown>>(sql)).rows;
      expect(await read(`select module_state('sdd') as s`)).toEqual([{ s: "off" }]);
      expect(await read(`select count(*)::int as n from projects`)).toEqual(await (async () => (await source.query(`select count(*)::int as n from projects`)).rows)());
      expect(await read(`select count(*)::int as n from module_record_kinds`)).toEqual([{ n: switchableKinds.length }]);
      // after the restore its mark is gone: the restored installation's SDD refuses as it did in the source
      await expect(target.query(zeroRow("projects")[1])).rejects.toThrow(OFF);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it("the script's declared path is the file that marks its load", () => {
    const w = (CORE.coreWriters ?? []).find((x) => x.name === "restore");
    expect(w).toMatchObject({ by: "script", path: "installer/restore-export.mjs" });
    expect(readFileSync(join(APP, "installer/restore-export.mjs"), "utf8")).toMatch(/await db\.query\("begin"\);[\s\S]{0,400}set_config\('cyberos\.core_write', \$1, true\)", \[CORE_WRITER\]\)/);
  });
});

describe("only the declared writers set the mark and only the acceptance reads it (DEC-248 clauses 2 and 3)", () => {
  const FLAG = "cyberos.core_write";
  it("module_write_allowed is the one function that reads the mark, and module_record_guard asks it alone", () => {
    const readers = [...functionBodies].filter(([, b]) => b.includes(`current_setting('${FLAG}'`)).map(([n]) => n);
    expect(readers).toEqual(["module_write_allowed"]);
    expect(functionBodies.get("module_record_guard")).toMatch(/if not module_write_allowed\(v_module\) then/);
    expect(functionBodies.get("module_record_guard")).not.toContain(FLAG);
  });
  it("the functions that set the mark are the declared function writers, each with its own name as a literal, nothing else", () => {
    const setters = [...functionBodies].filter(([, b]) => b.includes(FLAG) && !b.includes(`current_setting('${FLAG}'`));
    expect(setters.map(([n]) => n).sort()).toEqual((CORE.coreWriters ?? []).filter((w) => w.by === "function").map((w) => w.name).sort());
    for (const [name, body] of setters) {
      const uses = body.split(FLAG).length - 1;
      expect([...body.matchAll(/set_config\('cyberos\.core_write', '([a-z_]+)', true\)/g)].map((m) => m[1]), name).toEqual(Array(uses).fill(name));
    }
  });
  it("nothing the application serves names the mark in its code (comments aside): no route, page or job can set it", () => {
    const hits: string[] = [];
    const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (code(readFileSync(p, "utf8")).includes(FLAG)) hits.push(p); } };
    walk(join(APP, "src"));
    expect(hits).toEqual([]);
  });
});

// review round 1, L2: TRUNCATE is a write too. No client role holds it (0064), so only the database's owner can try; the trigger
// refuses it while the module is off, except in the staging reset (tests/db.ts), which empties every table whatever the switch says
describe("a TRUNCATE of an off module's record kind is refused, outside the staging reset", () => {
  /** SDD's kinds no foreign key references and no other trigger guards against TRUNCATE: what reaches module_record_guard alone. */
  const leaves = async () => (await q<{ t: string }>(`select k.record_kind as t from module_record_kinds k where k.module = 'sdd'
      and not exists (select 1 from pg_constraint f where f.contype = 'f' and f.confrelid = ('public.' || k.record_kind)::regclass)
      and not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid where g.tgrelid = ('public.' || k.record_kind)::regclass
                      and (g.tgtype::int & 32) <> 0 and p.proname <> 'module_record_guard')
    order by 1`)).map((r) => r.t);
  it("SDD off: each such kind refuses TRUNCATE [module:sdd:off] and keeps its rows; SDD on, and the staging reset while off, pass", async () => {
    const kinds = await leaves();
    expect(kinds.length).toBeGreaterThan(0);
    for (const t of kinds) {
      await setSdd("off");
      try {
        await expect(q(`truncate public."${t}"`), t).rejects.toThrow(OFF);
        await expect(db.exec(`begin; set local cyberos.staging_reset = 'on'; truncate public."${t}"; rollback;`), t).resolves.toBeDefined();
      } finally { await db.exec("rollback").catch(() => undefined); await setSdd("on"); }
      await expect(db.exec(`begin; truncate public."${t}"; rollback;`), t).resolves.toBeDefined();
    }
  });
});

// review round 1, H2: a member's own session reads some record kinds under row-level security (the drafts and discovery screens,
// the drafts route); while SDD is off a restrictive policy hides every row of each SDD kind from that session
describe("while SDD is off a member's own session reads no row of SDD's record kinds (REQ-MOD-04)", () => {
  it("every switchable record kind carries one restrictive SELECT policy for authenticated, asking module_readable for its module", async () => {
    const rows = await q<{ t: string; name: string; permissive: string; roles: string[]; cmd: string; qual: string }>(`select tablename as t, policyname as name,
      permissive, roles, cmd, qual from pg_policies where schemaname = 'public' and policyname like '%\\_module\\_readable' order by tablename`);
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
      if ((await q<{ ok: boolean }>(`select has_table_privilege('authenticated', $1, 'select') as ok`, [`public.${t}`]))[0].ok) readable.push(t);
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
