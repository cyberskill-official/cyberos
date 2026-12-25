// T-MOD01-05 deciding evidence, plan §6 row MOD-05, the reader part (spec §24 REQ-MOD-02, REQ-MOD-07, AC-MOD-05; ADR-015
// point 3 and point 5; DEC-248 clauses 1 and 4; migration 0145). Who may read a module's events is the publisher's own list in the
// declaration (app/src/domain/modules.ts, streamReaders: REQ-MOD-02 "which other module may read its events"), mirrored in the
// database by module_stream_readers() and tested equal to the file. In the first release no module lists a reader. The synthetic
// reader `probe` is declared only here: a third module added to a copy of the declaration, named by SDD's and EVOLVE's entries
// and by nothing else, whose mirror is installed in one transaction that is rolled back, so no other test and no installation
// ever sees it. With its entry it reads every event of `sdd` (and `evolve`, which publishes nothing until revision v0.27) and
// none of the core's, in order and by pages; without it, and for any other name, read_module_events refuses
// `[module:stream_not_permitted]`, which the route layer maps to that code. No route reaches the read function, and nothing the
// application serves can grant a reader.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { entitleModules, open, seed, U, withRollback, type Db } from "./db";
import { MODULES, type ModuleEntry } from "@/domain/modules";
import { fromPostgres } from "@/domain/errors";

const APP = join(__dirname, "..");
const REFUSED = /ERR_FORBIDDEN: \[module:stream_not_permitted\]/;

/** The declaration with the test reader: `probe`, a third module, and SDD's and EVOLVE's entries listing it as their reader. */
const PROBE: ModuleEntry = { id: "probe", name: "PROBE", switchable: true, screens: [], operations: [], jobs: [], recordKinds: [], eventKinds: [], streamReaders: [], terms: [] };
const WITH_PROBE: readonly ModuleEntry[] = [...MODULES.map((m) => (m.switchable ? { ...m, streamReaders: [...m.streamReaders, "probe"] } : m)), PROBE];
/** A declaration's (publishing module, permitted reader) pairs, as module_stream_readers() returns them. */
const pairs = (modules: readonly ModuleEntry[]) => modules.flatMap((m) => m.streamReaders.map((r) => ({ module: m.id, reader: r })))
  .sort((a, b) => `${a.module}/${a.reader}`.localeCompare(`${b.module}/${b.reader}`));
/** The database's mirror of a declaration's readers, as a migration would write it. */
const readersFunction = (modules: readonly ModuleEntry[]) => {
  const rows = pairs(modules).map((p) => `('${p.module}', '${p.reader}')`);
  return `create or replace function module_stream_readers() returns table (module text, reader text)
    language sql immutable set search_path = public as $$ ${rows.length ? `values ${rows.join(", ")}` : "select null::text, null::text where false"} $$`;
};

/** The rest of the probe module's mirror, as a migration would write it for a new switchable module: module_status knows its
 *  default (off, as EVOLVE's) and the switch's history may name it. Used with readersFunction inside a rolled-back transaction. */
const probeSwitchable = async () => {
  const def = (await q<{ d: string }>(`select pg_get_functiondef('public.module_status(text)'::regprocedure) as d`))[0].d;
  const withProbe = def.replace("when 'evolve' then 'off'", "when 'evolve' then 'off' when 'probe' then 'off'");
  expect(withProbe).not.toBe(def);
  await db.exec(withProbe);
  await db.exec(`alter table module_switches drop constraint module_switches_module_check,
    add constraint module_switches_module_check check (module in ('sdd', 'evolve', 'probe'))`);
  await entitleModules(db, ["sdd", "evolve", "probe"]);   // and the entitlement file names it (T-ENT01-01, ADR-018 point 2)
};
const setProbe = (state: "on" | "off") => q(`select set_module_state('probe', $1, $2, $3)`, [state, U.stephen, randomUUID()]);

type Ev = { seq: number; module: string; kind: string; occurred_at: string; actor_id: string | null; subject_id: string; record_sha256: string };
let db: Db;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const read = (reader: string, after = 0, limit = 1000) => q<Ev>(`select seq::int as seq, module, kind, occurred_at::text as occurred_at, actor_id, subject_id, record_sha256
  from read_module_events($1, $2, $3)`, [reader, after, limit]);
const stream = (modules: string[]) => q<Ev>(`select seq::int as seq, module, kind, occurred_at::text as occurred_at, actor_id, subject_id, record_sha256
  from module_events where module = any($1) order by seq`, [modules]);

beforeAll(async () => {
  db = await open(); await seed(db);   // seed's memberships and approver assignment publish SDD's events
  for (const s of ["off", "on"]) await q(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);   // and the core's
});
afterAll(async () => { await db.close?.(); });

describe("the readers are the publisher's list, equal in the database and the file (REQ-MOD-02; DEC-248 clause 1)", () => {
  it("in the first release no module lists a reader, and the database lists none", async () => {
    expect(pairs(MODULES)).toEqual([]);
    expect(await q(`select module, reader from module_stream_readers()`)).toEqual(pairs(MODULES));
  });
  it("the test declaration differs from the release's only by the probe entry and the publishers' lists naming it", () => {
    expect(WITH_PROBE.filter((m) => m.id !== "probe").map((m) => ({ ...m, streamReaders: m.streamReaders.filter((r) => r !== "probe") }))).toEqual([...MODULES]);
    expect(pairs(WITH_PROBE)).toEqual([{ module: "evolve", reader: "probe" }, { module: "sdd", reader: "probe" }]);
    for (const m of WITH_PROBE) for (const r of m.streamReaders) expect(WITH_PROBE.map((x) => x.id)).toContain(r);
  });
});

describe("the test reader probe (AC-MOD-05; ADR-015 points 3 and 5)", () => {
  it("is refused [module:stream_not_permitted] while no entry gives it permission, as is every other name", async () => {
    for (const reader of ["probe", "sdd", "evolve", "core", "PROBE", ""])
      await expect(read(reader), reader).rejects.toThrow(REFUSED);
    const err = await read("probe").catch((e: Error) => e);
    expect(fromPostgres({ message: (err as Error).message })).toMatchObject({ code: "FORBIDDEN", reason: "module:stream_not_permitted" });
  });
  it("with its entry reads every event of sdd and evolve, in order and by pages, and none of the core's", async () => {
    const sdd = await stream(["sdd", "evolve"]);
    expect(sdd.length).toBeGreaterThanOrEqual(4);   // seed's three memberships and its approver
    expect(await stream(["core"])).toHaveLength(2);
    await withRollback(db, async () => {
      await db.exec(readersFunction(WITH_PROBE));
      expect(await q(`select module, reader from module_stream_readers() order by module`)).toEqual(pairs(WITH_PROBE));
      expect(await read("probe")).toEqual(sdd);
      const first = await read("probe", 0, 2), rest = await read("probe", first[1].seq, 1000);
      expect([...first, ...rest]).toEqual(sdd);
      expect(await read("probe", sdd[sdd.length - 1].seq)).toEqual([]);
      for (const limit of [0, -1, 1001]) {
        await db.exec("savepoint s");
        await expect(read("probe", 0, limit), String(limit)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: limit must be 1 to 1000/);
        await db.exec("rollback to savepoint s");
      }
      // still only probe: the publishers' list names no other reader
      await db.exec("savepoint s");
      await expect(read("sdd")).rejects.toThrow(REFUSED);
      await db.exec("rollback to savepoint s");
    });
    await expect(read("probe")).rejects.toThrow(REFUSED);   // the rollback took the test declaration away
    expect(await q(`select module, reader from module_stream_readers()`)).toEqual([]);
  });
  it("a reader listed by sdd alone reads sdd's events and no other module's", async () => {
    await withRollback(db, async () => {
      await db.exec(readersFunction([...MODULES.map((m) => (m.id === "sdd" ? { ...m, streamReaders: ["probe"] } : m)), PROBE]));
      expect(await read("probe")).toEqual(await stream(["sdd"]));
    });
  });
});

// review round 2, L7: a reader that is itself a switchable module reads nothing while it is off
describe("a reader module that is off reads nothing (review round 2, L7)", () => {
  it("probe, switchable and listed, is refused [module:probe:off] while off, and reads the same events once switched on", async () => {
    const sdd = await stream(["sdd", "evolve"]);
    await withRollback(db, async () => {
      await db.exec(readersFunction(WITH_PROBE));
      await probeSwitchable();
      expect(await q(`select module_state('probe') as s`)).toEqual([{ s: "off" }]);   // its default, read through module_status
      await db.exec("savepoint s");
      const err = await read("probe").catch((e: Error) => e);
      expect((err as Error).message).toMatch(/ERR_UNPROCESSABLE: \[module:probe:off\] this module is off on this installation/);
      expect(fromPostgres({ message: (err as Error).message })).toMatchObject({ code: "UNPROCESSABLE", reason: "module:module_off", module: "probe" });
      await db.exec("rollback to savepoint s");
      await setProbe("on");
      expect(await read("probe")).toEqual(sdd);
      await setProbe("off");
      await db.exec("savepoint s");
      await expect(read("probe")).rejects.toThrow(/\[module:probe:off\]/);
      await db.exec("rollback to savepoint s");
    });
    expect(await q(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'module_switches_module_check'`))
      .toEqual([{ d: "CHECK ((module = ANY (ARRAY['sdd'::text, 'evolve'::text])))" }]);   // the rollback took the mirror away
  });
  it("a reader that is not entitled is refused entitlement_missing with its reason, never told to be switched on (ADR-018 point 5)", async () => {
    await withRollback(db, async () => {
      await db.exec(readersFunction(WITH_PROBE));
      await probeSwitchable();
      await setProbe("on");
      const refusal = async () => { await db.exec("savepoint s"); const e = await read("probe").catch((x: Error) => x); await db.exec("rollback to savepoint s"); return fromPostgres({ message: (e as Error).message }); };
      await entitleModules(db, ["sdd", "evolve"]);   // the file does not name the reader
      const missing = await refusal();
      expect(missing).toMatchObject({ code: "UNPROCESSABLE", reason: "entitlement:entitlement_missing" });
      expect(missing.message).not.toMatch(/switches it on/);
      // a file that names it again: the module stays off until S switches it on, so it is the module-off refusal
      await entitleModules(db, ["sdd", "evolve", "probe"]);
      expect(await refusal()).toMatchObject({ reason: "module:module_off", module: "probe" });
      await setProbe("on");
      expect(await read("probe")).toEqual(await stream(["sdd", "evolve"]));
    });
  });
  it("a reader the state function does not know is not switchable, so never off; the permission is checked first", async () => {
    await withRollback(db, async () => {
      await db.exec(readersFunction(WITH_PROBE));
      expect(await read("probe")).toEqual(await stream(["sdd", "evolve"]));
    });
    await expect(read("probe")).rejects.toThrow(REFUSED);   // not listed: stream_not_permitted, whatever its state
  });
});

describe("no request reads the stream or grants a reader (REQ-MOD-07; ADR-015 point 3)", () => {
  it("read_module_events is the service role's alone, and no client role may call it or change the readers", async () => {
    const can = async (role: string, fn: string) => (await q<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, `public.${fn}`]))[0].ok;
    for (const role of ["anon", "authenticated"]) expect(await can(role, "read_module_events(text, bigint, integer)"), role).toBe(false);
    expect(await can("service_role", "read_module_events(text, bigint, integer)")).toBe(true);
    for (const role of ["anon", "authenticated", "service_role"]) expect(await can(role, "module_stream_readers()"), role).toBe(false);
  });
  it("nothing under src/ names the reader or the readers' mirror (comments aside); the release's declaration has no probe", () => {
    const hits: string[] = [];
    const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/read_module_events|module_stream_readers/.test(code(readFileSync(p, "utf8")))) hits.push(p); } };
    walk(join(APP, "src"));
    expect(hits).toEqual([]);
    expect(MODULES.map((m) => m.id)).not.toContain("probe");
    expect(MODULES.flatMap((m) => m.streamReaders)).toEqual([]);
  });
  it("only migration 0145 defines the readers' mirror: a reader changes only with a release", () => {
    const dir = join(APP, "supabase/migrations");
    expect(readdirSync(dir).filter((f) => /function\s+module_stream_readers\b/.test(readFileSync(join(dir, f), "utf8")))).toEqual(["0145_module_events.sql"]);
  });
});
