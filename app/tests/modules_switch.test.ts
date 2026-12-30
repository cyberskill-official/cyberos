// T-MOD01-02 deciding evidence, plan §6 rows MOD-02 and 85, the database part (spec REQ-MOD-03, REQ-MOD-09, AC-MOD-02, AC-85;
// ADR-014 point 2; DEC-248 clauses 1 to 3; migration 0143): the database's switchable module ids equal the declaration's
// (app/src/domain/modules.ts; the record-kind half waits for migration 0144, T-MOD01-03); module_state is the one function that
// says whether a module is on, and the only one that reads module_switches; with no row, `sdd` reads on and `evolve` off, on a
// fresh installation and on one upgraded from the release before (the migrations up to 0142, with records); only S switches
// (set_module_state refuses `[module:not_owner]` for a member, an approver, a GOD holder who is not S and an unadmitted user, and
// stores nothing); each change is one history row with actor and time; an unchanged state writes nothing; the history is
// append-only; no client role holds anything on the table or the functions.
import { onlyAsKindMapKey } from "./kind-map";
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, openLocalAt, seed, U, type Db } from "./db";
import { MODULES, MODULE_STATES, switchableIds } from "@/domain/modules";

const APP = join(__dirname, "..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
/** Each function of the snapshot with its final definition (the snapshot prints one per name). */
const functionBodies = new Map([...snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\([\s\S]*?\$function\$([\s\S]*?)\$function\$;/gm)].map((m) => [m[1], m[2]]));

let db: Db; let approver: string; let god: string;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const count = async (where = "true") => (await q<{ n: number }>(`select count(*)::int as n from module_switches where ${where}`))[0].n;
const state = async (m: string) => (await q<{ s: string }>(`select module_state($1) as s`, [m]))[0].s;
const setState = async (m: string, s: string, actor: string, rid = randomUUID()) =>
  (await q<{ r: Record<string, unknown> }>(`select set_module_state($1, $2, $3, $4) as r`, [m, s, actor, rid]))[0].r;

beforeAll(async () => {
  db = await open(); await seed(db);
  approver = randomUUID(); god = randomUUID();
  await q(`insert into users (id, email, admitted_at) values ($1, 'approver3@example.test', now()), ($2, 'god3@example.test', now())`, [approver, god]);
  const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Modules', $1) returning id`, [U.stephen]))[0].id;
  await q(`select appoint_approver($1, $2, $3, $4)`, [p, approver, U.stephen, randomUUID()]);
  await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [god, U.stephen]);
});

describe("the database's module ids equal the declaration (AC-85; DEC-248 clause 1)", () => {
  it("the check constraint on module_switches lists exactly the switchable ids of the declaration", async () => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'module_switches_module_check'`))[0].d;
    const ids = [...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]);
    expect(ids.sort()).toEqual(switchableIds().sort());
    const st = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'module_switches_state_check'`))[0].d;
    expect([...st.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort()).toEqual([...MODULE_STATES].sort());
  });
  it("module_state answers for each switchable id and for no other: the core and an undeclared id are not found", async () => {
    for (const id of switchableIds()) expect(MODULE_STATES, id).toContain(await state(id));
    for (const id of [...MODULES.filter((m) => !m.switchable).map((m) => m.id), "rehearsal", "SDD", ""])
      await expect(q(`select module_state($1)`, [id]), id).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(q(`select module_state(null)`)).rejects.toThrow(/ERR_NOT_FOUND/);
  });
});

describe("the defaults by absence (REQ-MOD-03, AC-MOD-02; plan §22)", () => {
  it("a fresh installation has no history row and reads sdd on and evolve off", async () => {
    expect(await count()).toBe(0);
    expect([await state("sdd"), await state("evolve")]).toEqual(["on", "off"]);
  });
  it("an installation of the release before, with records, upgraded by 0143 reads the same with no history row", async () => {
    const old = await openLocalAt("0142");
    try {
      await seed(old);
      expect((await old.query<{ n: number }>(`select count(*)::int as n from projects`)).rows[0].n).toBeGreaterThan(0);
      await old.exec(readFileSync(join(APP, "supabase/migrations/0143_module_switch.sql"), "utf8"));
      expect((await old.query<{ n: number }>(`select count(*)::int as n from module_switches`)).rows[0].n).toBe(0);
      const read = async (m: string) => (await old.query<{ s: string }>(`select module_state($1) as s`, [m])).rows[0].s;
      expect([await read("sdd"), await read("evolve")]).toEqual(["on", "off"]);
    } finally { await old.close(); }
  });
  it("module_status's defaults name exactly the switchable ids, each with a declared state, in both directions (mod01-audit-monthly, audit L-8)", () => {
    const body = functionBodies.get("module_status")!;
    const arms = /v_default := case p_module((?:\s+when '[a-z_]+' then '[a-z_]+')+)\s+end;/.exec(body);
    expect(arms, "the defaults' CASE of module_status").not.toBeNull();
    const pairs = [...arms![1].matchAll(/when '([a-z_]+)' then '([a-z_]+)'/g)].map((m) => [m[1], m[2]] as const);
    expect(pairs.map(([id]) => id).sort()).toEqual(switchableIds().sort());
    for (const [id, st] of pairs) expect(MODULE_STATES, id).toContain(st);
  });
  it("nothing but module_status decides the default: no other function reads module_switches, module_state is its state column, and set_module_state only writes it", () => {
    // a function that names module_switches only as a key of its literal map of record kinds names the kind and does not read the
    // table (god_kind_names, 0148; tests/kind-map.ts)
    const readers = [...functionBodies].filter(([, body]) => /\bmodule_switches\b/.test(body) && !onlyAsKindMapKey(body, "module_switches")).map(([name]) => name).sort();
    // god_rule_records (revision v0.47) has the name in its list of records, and god_act_unnamed_codes (0278) names the kind of an act; neither reads the table
    expect(functionBodies.get("god_act_unnamed_codes")).not.toMatch(/\b(from|join|update|into)\s+module_switches\b/i);
    expect(readers).toEqual(["god_act_moves_switch", "god_act_unnamed_codes", "god_rule_records", "module_newest_switch", "module_status", "set_module_state"]);
    expect(functionBodies.get("god_rule_records")).not.toMatch(/\b(from|join|update|into)\b/i);
    expect(onlyAsKindMapKey(functionBodies.get("god_kind_names")!, "module_switches")).toBe(true);
    expect(functionBodies.get("module_state")?.trim()).toBe("select state from module_status(p_module);");
    expect(functionBodies.get("set_module_state")).not.toMatch(/\bfrom\s+module_switches\b/i);
    expect(functionBodies.get("set_module_state")).toMatch(/v_current := module_state\(p_module\)/);
  });
});

describe("only S switches (REQ-MOD-03, AC-MOD-02)", () => {
  it("a member, an approver, a GOD holder who is not S, an unadmitted user and no one are refused [module:not_owner], storing nothing", async () => {
    for (const who of [U.demo, approver, god, U.pending, U.outsider, null])
      for (const m of ["sdd", "evolve"]) for (const s of ["on", "off"])
        await expect(q(`select set_module_state($1, $2, $3, $4)`, [m, s, who, randomUUID()]), `${who} ${m} ${s}`)
          .rejects.toThrow(/ERR_FORBIDDEN: \[module:not_owner\] Only the organization owner switches a module on or off\./);
    expect(await count()).toBe(0);
    expect((await q<{ n: number }>(`select count(*)::int as n from request_log where operation = 'set_module_state'`))[0].n).toBe(0);
  });
  it("S switches: each change one history row with actor and time; an unchanged state writes nothing; a replay answers the same", async () => {
    const off = await setState("sdd", "off", U.stephen);
    expect([off.status, off.module, off.state]).toEqual(["set", "sdd", "off"]);
    expect(await state("sdd")).toBe("off");
    expect(await setState("sdd", "off", U.stephen)).toEqual({ status: "unchanged", module: "sdd", state: "off" });
    expect(await setState("evolve", "off", U.stephen)).toEqual({ status: "unchanged", module: "evolve", state: "off" });   // its default
    expect(await count()).toBe(1);
    const rid = randomUUID();
    const on = await setState("sdd", "on", U.stephen, rid);
    expect(await setState("sdd", "on", U.stephen, rid)).toEqual(on);
    const ev = await setState("evolve", "on", U.stephen);
    expect([ev.status, ev.state, await state("evolve"), await state("sdd")]).toEqual(["set", "on", "on", "on"]);
    const rows = await q<{ module: string; state: string; set_by: string; at: boolean }>(`select module, state, set_by, set_at is not null as at from module_switches order by set_at`);
    expect(rows).toEqual([{ module: "sdd", state: "off", set_by: U.stephen, at: true }, { module: "sdd", state: "on", set_by: U.stephen, at: true },
      { module: "evolve", state: "on", set_by: U.stephen, at: true }]);
    expect((await q<{ n: number }>(`select count(*)::int as n from request_log where operation = 'set_module_state'`))[0].n).toBe(3);
    await setState("evolve", "off", U.stephen);   // back to the defaults' states for the files that follow
  });
  it("S is refused a module that is not switchable (not found) and a state other than on or off (unprocessable)", async () => {
    await expect(setState("core", "off", U.stephen)).rejects.toThrow(/ERR_NOT_FOUND/);
    await expect(setState("rehearsal", "on", U.stephen)).rejects.toThrow(/ERR_NOT_FOUND/);
    for (const s of ["ON", "", "paused"]) await expect(setState("sdd", s, U.stephen)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: state must be on or off/);
    await expect(q(`select set_module_state('sdd', null, $1, $2)`, [U.stephen, randomUUID()])).rejects.toThrow(/ERR_UNPROCESSABLE/);
  });
});

describe("the history is append-only and the server's alone (ADR-014 point 2)", () => {
  it("no update, delete or truncate, even by the table's owner", async () => {
    const n = await count();
    await expect(q(`update module_switches set state = 'off'`)).rejects.toThrow();
    await expect(q(`delete from module_switches`)).rejects.toThrow();
    await expect(q(`truncate module_switches`)).rejects.toThrow();
    expect(await count()).toBe(n);
  });
  it("no client role holds a privilege on the table or the functions, and the service role reads the table only through module_status", async () => {
    for (const role of ["anon", "authenticated", "service_role"])
      for (const priv of ["select", "insert", "update", "delete", "truncate"])
        expect((await q<{ ok: boolean }>(`select has_table_privilege($1, 'public.module_switches', $2) as ok`, [role, priv]))[0].ok, `${role} ${priv}`).toBe(false);
    for (const fn of ["module_status(text)", "module_state(text)","set_module_state(text, text, uuid, uuid, text)"]) {
      for (const role of ["anon", "authenticated"])
        expect((await q<{ ok: boolean }>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, `public.${fn}`]))[0].ok, `${role} ${fn}`).toBe(false);
      expect((await q<{ ok: boolean }>(`select has_function_privilege('service_role', $1, 'execute') as ok`, [`public.${fn}`]))[0].ok, fn).toBe(true);
    }
    expect((await q<{ rls: boolean }>(`select relrowsecurity as rls from pg_class where oid = 'public.module_switches'::regclass`))[0].rls).toBe(true);
    expect((await q<{ n: number }>(`select count(*)::int as n from pg_policies where tablename = 'module_switches'`))[0].n).toBe(0);
  });
  it("set_module_state carries the maintenance guard first: while recovery is in progress S's switch is refused and nothing is stored", async () => {
    const n = await count();
    await q(`select set_maintenance(true, 'module drill', $1, $2)`, [U.stephen, randomUUID()]);
    try { await expect(setState("sdd", "off", U.stephen)).rejects.toThrow(/ERR_MAINTENANCE/); }
    finally { await q(`select set_maintenance(false, null, $1, $2)`, [U.stephen, randomUUID()]); }
    expect(await count()).toBe(n);
    expect(await state("sdd")).toBe("on");   // reads keep working
  });
});

describe("god_dependents reads module_switches only to list a user's dependents (0148, 0157; ADR-014 point 2)", () => {
  // god_dependents reads module_switches through dynamic SQL, never by name: it walks every foreign key to the subject from the
  // catalog, and module_switches.set_by references users, so a user's dependents include the switch rows that user set. It lists
  // each row's kind, key and digest and never decides a module's state; the textual guard above cannot see this read, so it is
  // held here. Since migration 0157 (T-GOD02-05), god_dependents only calls god_delete_files and returns its "removed" list.
  // god_delete_files does the dynamic read. The statement and god_delete share this one walk. So the test reads its body.
  it("its body never names the table, a module state column or a function that decides a module's state", () => {
    expect(functionBodies.get("god_dependents")!).toMatch(/^\s*begin\s*(--[^\n]*\n\s*)?return god_delete_files\(p_kind, p_id\)->'removed';\s*end\s*$/);
    const body = functionBodies.get("god_delete_files")!;
    // each dependent row keyed as an act names it (god_row_id, T-GOD03-04), else by its digest
    expect(body).toMatch(/execute format\('select j, sha, k from \(select to_jsonb\(t\) as j, module_record_sha256\(t\) as sha, god_row_id\(%L, to_jsonb\(t\)\) as k'\s*\|\| ' from public\.%I t/);
    expect(body).not.toMatch(/\bmodule_switches\b|\bstate\b|\bmodule_state\b|\bmodule_status\b/);
    // what it lists of a row is its kind, its key and its digest
    const listed = [...body.matchAll(/v_(?:out|with) := v_(?:out|with) \|\| jsonb_build_array\(jsonb_build_object\(([^\n]*?)\)\)/g)];
    expect(listed).toHaveLength(3);
    for (const m of listed) expect(m[1], m[0]).toMatch(/^'kind', [^,]+, 'key', [^,]+, 'sha256', [a-z_.0-9]+$/);
    // and those three are its only appends: every assignment to v_out or v_with is one of them, or the reset of v_with to an empty
    // list (review round 1 of T-GOD02-06, L6)
    const assignments = [...body.matchAll(/\bv_(?:out|with) :=[^;]*;/g)].map((m) => m[0]);
    expect(assignments).toHaveLength(4);
    expect(assignments.filter((a) => a === "v_with := '[]'::jsonb;")).toHaveLength(1);
    expect(assignments.filter((a) => a !== "v_with := '[]'::jsonb;").every((a) => listed.some((m) => a.startsWith(m[0])))).toBe(true);
  });
  it("a user's switch rows (written last in this file, after the history checks) are listed as kind, key and digest only, with no state", async () => {
    const actor = randomUUID();
    await q(`insert into users (id, email, admitted_at) values ($1, 'switcher@example.test', now())`, [actor]);
    await q(`insert into module_switches (module, state, set_by, request_id) values ('evolve', 'off', $1, $2)`, [actor, randomUUID()]);
    const d = (await q<{ d: Array<Record<string, unknown>> }>(`select god_dependents('users', $1) as d`, [actor]))[0].d;
    const rows = d.filter((x) => x.kind === "module_switches");
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(["key", "kind", "sha256"]);
    expect(JSON.stringify(d)).not.toMatch(/"state"|"off"|"on"/);
  });
});

describe("the readers guards' one exemption: a table named only as a key of a literal map of kinds (review round 3, L1)", () => {
  it("onlyAsKindMapKey holds only when every mention is a line-exact key", () => {
    const map = `  select '{\n    "module_status": "x",\n    "module_switches": "module switches",\n    "users": "people"\n  }'::jsonb;`;
    expect(onlyAsKindMapKey(map, "module_switches")).toBe(true);
    expect(onlyAsKindMapKey(`${map}\n  select 1 from module_switches;`, "module_switches")).toBe(false);   // a read besides the key
    expect(onlyAsKindMapKey(map.replace('"module switches"', '"module_switches"'), "module_switches")).toBe(false);   // a second mention on the line
    expect(onlyAsKindMapKey(map.replace('    "module_switches"', '    "x": 1, "module_switches"'), "module_switches")).toBe(false);   // not line-exact
    expect(onlyAsKindMapKey("select 1;", "module_switches")).toBe(false);   // no mention: not exempt, simply not a reader
    expect(onlyAsKindMapKey(`execute format('select * from %I', 'module_switches');`, "module_switches")).toBe(false);
    // review round 4, L3: the key on its own line and a dynamic read that never spells the name: a reader, never exempt
    expect(onlyAsKindMapKey(`${map}\n  execute format('select count(*) from %I', 'module_' || 'switches');`, "module_switches")).toBe(false);
    expect(onlyAsKindMapKey(`${map}\n  perform 1 FROM pg_class;`, "module_switches")).toBe(false);
    expect(onlyAsKindMapKey(`${map}\n  select 1 from a Join b on true;`, "module_switches")).toBe(false);
  });
});
