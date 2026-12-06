// T-KEYS01-07 deciding evidence, builder part (spec REQ-KEY-08; AC-KEY-03 scan part; plan §6 row KEY-03; ADR-010 point 6; migration
// 0118): project archives, task bundles, handoffs and projections never read provider_keys, and the recovery export and the
// installer's backup leave the table out through export_excluded_tables(). With an organization key and a member key saved, each
// builder's output holds no key (plain, base64, hex, URL-encoded or a part of it), no ciphertext or nonce of a provider_keys row and
// no provider_keys table; none of the builder modules, nor any database function or view they reach, names provider_keys. The
// proof that the check catches a leak: on a database where the approved revision carries the key and export_excluded_tables()
// lists nothing, the same scan reports every builder.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openLocal, seed, U, type Db } from "./db";
import { MemoryExportStore, rpcClient } from "./mirror-fakes";
import { KEK_ENV, KEY_MEMBER, KEY_ORG, scan, type Output } from "./keys_seed";
import { saveKey } from "@/domain/keys";
import { exportProjectArchive, exportTaskBundle } from "@/domain/exports";
import { createHandoff, handoffFiles } from "@/domain/handoffs";
import { projectRevision, setAdapterConfig } from "@/domain/projections";
import { runExport, SCHEMA_MIGRATION } from "@/domain/export";
import { takeBackup } from "../installer/backup.mjs";
import { lexSql } from "./support/sql_text";

const BUILDERS = ["task bundle", "project archive", "handoff", "projection", "recovery export", "installer backup"] as const;
type Builder = (typeof BUILDERS)[number];
type World = { db: Db; outputs: Record<Builder, Output[]>; secrets: Record<string, string> };

const call = async (db: Db, fn: string, args: unknown[]) =>   // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a transition function's jsonb answer
  (await db.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const json = (v: unknown) => JSON.stringify(v);

/** A database with both keys saved and an approved revision, and every builder's output from it. `leak`: the revision carries
 *  the organization's key and export_excluded_tables() lists nothing, the two leaks the scan must catch. */
async function world(leak: boolean): Promise<World> {
  const db = await openLocal(); const { project } = await seed(db); const c: SupabaseClient = rpcClient(db);
  const profile = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
    values ('cloud-scan', 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`)).rows[0].id;
  const statement = (await db.query<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`)).rows[0].s;
  expect(await call(db, "set_member_keys", [profile, true, statement, U.stephen, randomUUID()])).toMatchObject({ status: "allowed" });
  expect(await saveKey(c, { profileId: profile, ownerKind: "organization", key: KEY_ORG, actorId: U.stephen, requestId: randomUUID() })).toMatchObject({ status: "saved" });
  expect(await saveKey(c, { profileId: profile, ownerKind: "member", key: KEY_MEMBER, actorId: U.demo, requestId: randomUUID() })).toMatchObject({ status: "saved" });
  const rows = (await db.query<{ id: string; ciphertext: string; nonce: string }>(`select id, ciphertext, nonce from provider_keys order by owner_kind`)).rows;
  expect(rows).toHaveLength(2);
  const secrets: Record<string, string> = { "organization key": KEY_ORG, "member key": KEY_MEMBER, "the table provider_keys": "provider_keys" };
  rows.forEach((r, i) => { secrets[`ciphertext ${i}`] = r.ciphertext; secrets[`nonce ${i}`] = r.nonce; });
  if (leak) await db.exec(`create or replace function export_excluded_tables() returns text[] language sql immutable security definer set search_path = public as $$ select array[]::text[] $$`);

  const pkg = (await call(db, "create_package", [project, "P", U.stephen, randomUUID()])).package_id;
  const content = json({ spec_set: { title: "P", text: leak ? `pasted by mistake: ${KEY_ORG}` : "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [],
    plan: { text: "p" }, tasks: [{ id: "T-1", criteria: ["AC-KEY-03"] }], criteria: [{ id: "AC-KEY-03", text: "t", check: "c" }] });
  const rev = await call(db, "create_revision", [pkg, null, content, U.demo, randomUUID()]);
  await call(db, "declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await call(db, "mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await call(db, "gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);

  const handoff = await createHandoff(c, rev.revision_id, { taskIds: ["T-1"], baseRef: "main@abc", requestId: randomUUID() }, U.demo, "https://sdd.example.org");
  await setAdapterConfig(c, project, { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: randomUUID() }, U.stephen);
  const projection = await projectRevision(c, rev.revision_id, { adapter: "speckit", requestId: randomUUID() }, U.demo);
  const store = new MemoryExportStore();
  await runExport(c, store, { identity: "0123456789abcdef" });
  const dir = join(mkdtempSync(join(tmpdir(), "keys-denylist-")), "backup");
  await takeBackup(db, { dir, migration: SCHEMA_MIGRATION });
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
  const outputs: Record<Builder, Output[]> = {
    "task bundle": [["task bundle", json(await exportTaskBundle(c, { revisionId: rev.revision_id, taskIds: null, actorId: U.demo, requestId: randomUUID() }))]],
    "project archive": [["project archive", json(await exportProjectArchive(c, { projectId: project, actorId: U.stephen, requestId: randomUUID() }))]],
    handoff: [["handoff", json(handoff)], ["handoff files", json(await handoffFiles(c, handoff.handoff_id, U.demo))]],
    projection: [["projection", json(projection)], ["projection files", json(await call(db, "projection_files", [projection.projection_id, U.demo]))]],
    "recovery export": [...store.files].map(([p, f]) => [`recovery export ${p}`, f.bytes] as const),
    "installer backup": files(dir).map((p) => [`installer backup ${relative(dir, p)}`, readFileSync(p)] as const),
  };
  for (const b of BUILDERS) expect(outputs[b].length, b).toBeGreaterThan(0);
  return { db, outputs, secrets };
}

let clean: World; let leaky: World;
beforeAll(async () => {
  Object.assign(process.env, KEK_ENV);
  clean = await world(false); leaky = await world(true);
}, 120_000);
afterAll(() => { for (const k of Object.keys(KEK_ENV)) delete process.env[k]; });

describe("each builder's output holds no provider key (REQ-KEY-08, AC-KEY-03)", () => {
  it.each(BUILDERS)("%s: no key in any form, no ciphertext or nonce, no provider_keys table", (b) => {
    expect(scan(clean.outputs[b], clean.secrets)).toEqual([]);
  });
  it("the recovery export's and the backup's manifests list every table except provider_keys (export_excluded_tables)", () => {
    const manifest = (o: Output[], name: string) => JSON.parse(Buffer.from(o.find(([l]) => l.endsWith(name))![1]).toString("utf8")) as { tables: Array<{ name: string }> };
    for (const [b, name] of [["recovery export", "/manifest.json"], ["installer backup", "manifest.json"]] as const) {
      const tables = manifest(clean.outputs[b], name).tables.map((t) => t.name);
      expect(tables, b).toContain("provider_key_events");   // the history is copied: it holds no key material
      expect(tables, b).not.toContain("provider_keys");
    }
  });
});

describe("a seeded leak makes the check fail (the proof it would catch one)", () => {
  it.each(BUILDERS)("%s: the scan reports the leak", (b) => {
    const hits = scan(leaky.outputs[b], leaky.secrets);
    expect(hits.length, b).toBeGreaterThan(0);
    // the revision's pasted key reaches the four project builders; the emptied exclusion list brings provider_keys' rows into the copies
    if (b === "recovery export" || b === "installer backup") expect(hits.some((h) => /ciphertext \d as plain/.test(h)), b).toBe(true);
    else expect(hits.some((h) => h.endsWith("organization key as plain")), b).toBe(true);
  });
});

describe("no builder reads provider_keys (source check)", () => {
  const APP = join(__dirname, "..");
  const READS = /\bprovider_keys\b|provider_key_secret|decryptForSend|\bciphertext\b/;
  const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");   // comments may name the table
  it("the builder modules and their routes name neither the table, the secret function, the decryption nor the ciphertext", () => {
    const tree = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? tree(join(d, f)) : /\.(ts|tsx|mjs)$/.test(f) ? [join(d, f)] : []));
    const modules = [
      ...["exports.ts", "handoffs.ts", "projections.ts", "export.ts"].map((f) => join(APP, "src", "domain", f)),
      ...tree(join(APP, "src", "handoff")), ...tree(join(APP, "src", "adapters")),
      ...["exports", "handoffs", "projections", "revisions", "cron/export"].flatMap((d) => tree(join(APP, "src", "app", "api", "v1", d))),
      ...["backup.mjs", "restore-export.mjs"].map((f) => join(APP, "installer", f)), join(APP, "scripts", "restore-export.mjs"),
    ];
    expect(modules.length).toBeGreaterThan(15);
    expect(modules.filter((p) => READS.test(code(readFileSync(p, "utf8")))).map((p) => relative(APP, p))).toEqual([]);
  });

  /** lex() makes one left-to-right pass over a function or view body (tests/support/sql_text.ts). It drops each comment that is
   *  outside a literal and keeps the text of each literal, also of an escape string and a dollar-quoted string. It returns the
   *  result in lower case. */
  const lex = lexSql;

  const ident = String.raw`(?:"[^"]+"|[a-z_][a-z0-9_$]*)`;
  const qualified = String.raw`${ident}(?:\s*\.\s*${ident})?`;
  const WRITES = new RegExp(String.raw`\b(?:insert\s+into|update|delete\s+from|merge\s+into)\s+(?:only\s+)?(${qualified})`, "g");
  const truncated = String.raw`(?:only\s+)?${qualified}(?:\s*\*)?`;
  const TRUNCATES = new RegExp(String.raw`\btruncate(?:\s+table)?\s+(${truncated}(?:\s*,\s*${truncated})*)`, "g");
  /** The tables that a lexed body writes to, by name without the schema. A truncate can name a list of tables, each with an
   *  optional only, an optional schema and an optional *; each table of the list counts (review of 78cc0e6bd, M-1). */
  const writtenTables = (text: string): string[] =>
    [...[...text.matchAll(WRITES)].map((m) => m[1]), ...[...text.matchAll(TRUNCATES)].flatMap((m) => m[1].split(","))].map(tableName);
  /** A table of a write or a truncate list, by name without only, the schema, the * and the double quotes. */
  function tableName(t: string): string {
    return t.trim().replace(/^only\s+/, "").replace(/\s*\*$/, "").split(".").pop()!.trim().replace(/"/g, "");
  }
  /** A truncate with CASCADE. Group 1 is the list of tables. */
  const CASCADES = new RegExp(String.raw`\btruncate(?:\s+table)?\s+(${truncated}(?:\s*,\s*${truncated})*)(?:\s+(?:restart|continue)\s+identity)?\s+cascade\b`, "g");

  /** The functions and views that `roots` reach, each with its body as lex() gives it.
   *  What the walk does:
   *  - It reads the functions of every schema except pg_catalog and information_schema. It also reads each trigger function.
   *  - It takes a function's body from prosrc. When prosrc is empty (a BEGIN ATOMIC body), it takes pg_get_functiondef.
   *  - It splits each lexed body into words. A word is a letter or an underscore, then letters, digits or underscores. The walk
   *    follows each word that is the name of a function or view that it read. The word does not have to be a call: a column,
   *    a variable, a part of a qualified name or a word in a literal with that name counts too. A word in a literal must count:
   *    a literal can go to a helper that runs it (execute) or to a function that runs a query text (query_to_xml).
   *  - When a body writes to a table (insert into, update, delete from, merge into, truncate of one table or of a list), the
   *    walk also follows the trigger functions of that table and reads the default expressions of its columns.
   *  - It skips one compared literal, by name: in god_set_aside, the text = 'god_delete'. There god_set_aside compares an act's
   *    operation with that value. The comparison calls nothing. This is the same kind of named exception as
   *    export_excluded_tables in the check below.
   *  What the walk does not do:
   *  - It does not follow a name that a body builds at run time. An example is format('select %I()', 'probe' || '_leak').
   *    No static walk can follow such a name.
   *  - It does not decode an escape in an escape string: \xHH, an octal escape such as \160, \uXXXX or \UXXXXXXXX. It does not
   *    decode a Unicode string (U&'...'). Such a literal can spell a name with escapes, and the walk does not see that name.
   *  - It does not read pg_catalog or information_schema.
   *  - It follows a name by its text only. It does not resolve overloads, schemas or search_path. Thus it can follow more
   *    functions than a call reaches. It finds a table's triggers and column defaults by the table name only, for the same
   *    reason.
   *  - It does not read the routes of the closed list at blindRoutes() below: the routes where PostgreSQL runs user code
   *    without a call by name in a body that the walk reads. The guard test below fails when one of them appears in a schema
   *    other than pg_catalog and information_schema. */
  async function reachable(db: Db, roots: string[]): Promise<Map<string, string>> {
    const defs = new Map<string, string>();
    for (const r of (await db.query<{ name: string; body: string }>(`select lower(p.proname) as name,
          string_agg(case when p.prosrc ~ '\\S' then p.prosrc else pg_get_functiondef(p.oid) end, E'\\n') as body
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname not in ('pg_catalog', 'information_schema') or p.oid in (select tgfoid from pg_trigger) group by 1
      union all select lower(viewname), definition from pg_views where schemaname not in ('pg_catalog', 'information_schema')`)).rows) {
      const old = defs.get(r.name);
      defs.set(r.name, old === undefined ? r.body : `${old}\n${r.body}`);
    }
    const triggers = new Map<string, string[]>(); const defaults = new Map<string, string[]>();
    for (const r of (await db.query<{ tbl: string; fn: string }>(`select lower(c.relname) as tbl, lower(p.proname) as fn from pg_trigger t
        join pg_class c on c.oid = t.tgrelid join pg_proc p on p.oid = t.tgfoid where not t.tgisinternal`)).rows)
      triggers.set(r.tbl, [...(triggers.get(r.tbl) ?? []), r.fn]);
    for (const r of (await db.query<{ tbl: string; expr: string }>(`select lower(c.relname) as tbl, pg_get_expr(d.adbin, d.adrelid) as expr
        from pg_attrdef d join pg_class c on c.oid = d.adrelid`)).rows)
      defaults.set(r.tbl, [...(defaults.get(r.tbl) ?? []), r.expr]);
    const seen = new Map<string, string>(); const todo = [...roots.map((r) => r.toLowerCase())];
    const follow = (text: string) => {
      for (const w of new Set(text.match(/\b[a-z_][a-z0-9_]*\b/g) ?? [])) if (defs.has(w) && !seen.has(w)) todo.push(w);
      for (const tbl of writtenTables(text)) {
        for (const fn of triggers.get(tbl) ?? []) if (!seen.has(fn)) todo.push(fn);
        const key = `column defaults of ${tbl}`;
        if (defaults.has(tbl) && !seen.has(key)) { const e = lex(defaults.get(tbl)!.join("\n")); seen.set(key, e); follow(e); }
      }
    };
    while (todo.length) {
      const name = todo.pop()!;
      if (seen.has(name) || !defs.has(name)) continue;
      const body = lex(defs.get(name)!);
      expect(body.trim().length, `${name} has a body`).toBeGreaterThan(0);
      seen.set(name, body);
      follow(name === "god_set_aside" ? body.replace(/(?<![:<>!])=\s*'god_delete'/g, "= ''") : body);
    }
    return seen;
  }
  /** The reached functions whose body names provider_keys or the secret function, except export_excluded_tables. */
  const readers = (seen: Map<string, string>) =>
    [...seen].filter(([name, body]) => name !== "export_excluded_tables" && /\bprovider_keys\b|provider_key_secret/.test(body)).map(([n]) => n);
  const BUILDER_FUNCTIONS = ["export_task_bundle", "export_project_archive", "trace_revision", "handoff_source", "record_handoff", "handoff_files",
    "projection_source", "record_projection", "projection_files", "export_snapshot", "record_export_run"];
  it("no database function or view a builder reaches names provider_keys or the secret function; the declared list is the one exception", async () => {
    const seen = await reachable(clean.db, BUILDER_FUNCTIONS);
    for (const f of BUILDER_FUNCTIONS) expect(seen.has(f), f).toBe(true);
    expect(seen.size).toBeGreaterThan(BUILDER_FUNCTIONS.length);   // helpers are followed (membership, replay, maintenance_guard...)
    expect(readers(seen)).toEqual([]);
    expect(seen.get("export_excluded_tables")).toMatch(/^\s*select array\['provider_keys'\]\s*$/);   // names the table only to leave it out
    expect((await clean.db.query(`select export_excluded_tables() as t`)).rows).toEqual([{ t: ["provider_keys"] }]);
  });
  it("the same walk finds the key functions that do read the table (the check is not blind)", async () => {
    const seen = await reachable(clean.db, ["save_provider_key", "provider_key_secret"]);
    expect(readers(seen)).toEqual(expect.arrayContaining(["save_provider_key", "provider_key_secret"]));
    // These are seeded leaks. Each seed is a builder function that reaches a read of provider_keys. A seed with `leak` reaches
    // probe_leak, which reads the table. A seed without `leak` names the table in its own body. For each seed, the walk must
    // reach a function that the check reports. Reviews of 2d9270e22 (M-A), bf7a7daff (M-1, M-2, M-3, L-4) and 78cc0e6bd (M-1,
    // L-2) found these routes. Seed z1 shows that the walk reads a view (blindRoutes(), the routes that are not in the list).
    const pl = (body: string) => `language plpgsql as $f$ declare n bigint; begin ${body} end $f$`;
    const seeds: Array<{ id: string; leak: boolean; sql: string }> = [
      { id: "a: a table name in a literal that query_to_xml runs", leak: false,
        sql: `returns xml language sql as $f$ select query_to_xml('select ciphertext from provider_keys', true, false, '') $f$` },
      { id: "b: execute of a literal query", leak: false, sql: `returns void ${pl(`execute 'select count(*) from provider_keys' into n;`)}` },
      { id: "c: a literal given to a helper that runs it", leak: true, sql: `returns void ${pl(`perform probe_run('select probe_leak()');`)}` },
      { id: "d: query_to_xml runs the literal", leak: true, sql: `returns xml language sql as $f$ select query_to_xml('select probe_leak()', true, false, '') $f$` },
      { id: "e: an escape string with an escaped quote and = in it", leak: true,
        sql: `returns void ${pl(`if n = E'a\\' = ' then null; end if; perform probe_leak(); if n = 'z' then null; end if;`)}` },
      { id: "f: execute of a literal call", leak: true, sql: `returns void ${pl(`execute 'select probe_leak()';`)}` },
      { id: "n1: an assignment, then execute", leak: true, sql: `returns void language plpgsql as $f$ declare q text; begin q := 'select probe_leak()'; execute q; end $f$` },
      { id: "n1b: a DECLARE default, then execute", leak: true, sql: `returns void language plpgsql as $f$ declare q text := 'select probe_leak()'; begin execute q; end $f$` },
      { id: "n2: a literal that is compared and then executed", leak: true,
        sql: `returns void language plpgsql as $f$ declare q text := current_setting('x.q', true); begin if q = 'select probe_leak()' then execute q; end if; end $f$` },
      { id: "n3c: a dollar string that holds = '", leak: true,
        sql: `returns void ${pl(`perform length($q$ = '$q$); perform probe_leak(); if n = 'z' then null; end if;`)}` },
      { id: "n5: a block comment that holds a quote", leak: true, sql: `returns void ${pl(`/* = ' */ perform probe_leak(); if n = 'z' then null; end if;`)}` },
      { id: "n6: '--' in a literal, then a call on the same line", leak: true, sql: `returns void ${pl(`perform length('a--b'); perform probe_leak();`)}` },
      { id: "n6b: '--' in a literal before a read on the same line", leak: false,
        sql: `returns table (a text, id uuid) language sql as $f$ select '--' as a, k.id from provider_keys k $f$` },
      { id: "n7: a block comment that holds --", leak: true, sql: `returns void ${pl(`/* -- */ perform probe_leak();`)}` },
      { id: "n8: an upper-case call", leak: true, sql: `returns void ${pl(`PERFORM PROBE_LEAK();`)}` },
      { id: "n9: an upper-case table name", leak: false, sql: `returns bigint language sql as $f$ SELECT count(*) FROM PROVIDER_KEYS $f$` },
      { id: "n12: a BEFORE INSERT trigger on a table the builder writes to", leak: true, sql: `returns void ${pl(`insert into probe_t values (1);`)}` },
      { id: "n12b: a column default on a table the builder writes to", leak: true, sql: `returns void ${pl(`insert into probe_d default values;`)}` },
      { id: "x7: a truncate of two tables, where the second table has a BEFORE TRUNCATE trigger", leak: true,
        sql: `returns void ${pl(`truncate only probe_x, public.probe_tt;`)}` },
      { id: "y1: a BEGIN ATOMIC body", leak: true, sql: `returns bigint language sql begin atomic select probe_leak(); end` },
      { id: "y2: a function in another schema", leak: true, sql: `returns bigint language sql as $f$ select probe_s.probe_other() $f$` },
      { id: "y3: -- in a dollar string, then a call", leak: true, sql: `returns void ${pl(`perform length($q$--$q$); perform probe_leak();`)}` },
      { id: "y4: -- after an escaped quote in an escape string, then a call", leak: true,
        sql: `returns void ${pl(`perform length(E'\\'--'); perform probe_leak();`)}` },
      { id: "z1: a view whose definition calls the reader (the walk reads pg_views)", leak: true,
        sql: `returns bigint language sql as $f$ select n from probe_v $f$` },
    ];
    await clean.db.exec("begin");
    try {
      await clean.db.exec(`
        create function probe_leak() returns bigint language sql as $$ select count(*) from provider_keys $$;
        create function probe_run(q text) returns void language plpgsql as $$ begin execute q; end $$;
        create table probe_t (id int);
        create function probe_trigger() returns trigger language plpgsql as $$ begin perform probe_leak(); return new; end $$;
        create trigger probe_t_before before insert on probe_t for each row execute function probe_trigger();
        create table probe_d (n bigint default probe_leak());
        create table probe_x (n int); create table probe_tt (n int);
        create function probe_truncate() returns trigger language plpgsql as $$ begin perform probe_leak(); return null; end $$;
        create trigger probe_tt_before before truncate on probe_tt for each statement execute function probe_truncate();
        create schema probe_s;
        create function probe_s.probe_other() returns bigint language sql as $$ select probe_leak() $$;
        create view probe_v as select probe_leak() as n;`);
      for (const [i, s] of seeds.entries()) await clean.db.exec(`create function probe_builder_${i}() ${s.sql}`);
      const misses: string[] = [];
      for (const [i, s] of seeds.entries()) {
        const root = `probe_builder_${i}`; const found = readers(await reachable(clean.db, [root]));
        if (!found.includes(s.leak ? "probe_leak" : root)) misses.push(s.id);
      }
      expect(misses).toEqual([]);
    } finally {
      await clean.db.exec("rollback");
    }
  });

  /** The tables whose check constraint can call a function outside pg_catalog and information_schema. The walk does not read
   *  check constraints. Thus each entry is safe only while no builder writes to the table; the guard test below checks that
   *  with the walk. A foreign key action or an inheritance that writes to such a table is a route of its own (see
   *  blindRoutes()). */
  const CHECK_ALLOW: Record<string, string> = {
    // profiles_endpoint_check calls cloud_adapter_host(). No builder writes to profiles.
    profiles: "profiles_endpoint_check",
    // overrides_rule_in_closed_list calls override_rules(). No builder writes to overrides.
    overrides: "overrides_rule_in_closed_list",
  };
  /** The functions that a row-level security policy can call. A read of a table with a policy runs the policy's expression,
   *  and the walk does not read pg_policy. Thus the guard test below walks from these functions and requires that none of them
   *  reaches a reader of provider_keys. */
  const POLICY_ALLOW: Record<string, string> = {
    // The project membership check: module_readable('sdd') and is_current_member(p_project, auth.uid()).
    is_member_here: "the member read policies",
    // The module switch check: module_state(p_module) = 'on'.
    module_readable: "the module read policies",
    // auth.uid(): the user of the session.
    uid: "the self read policies",
  };
  const SYSTEM = `('pg_catalog', 'information_schema')`;
  /** SQL: true when the function `oid` is in a schema other than pg_catalog and information_schema. Oid 0 (no function) is
   *  false. */
  const userFn = (oid: string) =>
    `exists (select 1 from pg_proc uf join pg_namespace un on un.oid = uf.pronamespace where uf.oid = ${oid} and un.nspname not in ${SYSTEM})`;
  /** SQL: true when the namespace `oid` is not pg_catalog or information_schema. */
  const userNs = (oid: string) => `${oid} in (select oid from pg_namespace where nspname not in ${SYSTEM})`;
  /** SQL joins: the functions outside pg_catalog and information_schema that object `objid` of catalog `cls` calls. pg_depend
   *  records each function that an expression of the object calls. The function is `p`. */
  const calls = (cls: string, objid: string) => `join pg_depend d on d.classid = '${cls}'::regclass and d.objid = ${objid}
      and d.refclassid = 'pg_proc'::regclass join pg_proc p on p.oid = d.refobjid and ${userNs("p.pronamespace")}`;
  /** SQL: the tables where a write runs user code that the walk reads only when a body names the table. These are a table
   *  with a trigger, a generated column that calls a user function, a check or exclusion constraint that calls a user function
   *  (also on a table of CHECK_ALLOW), or an index that calls a user function. */
  const CODED = `(select t.tgrelid from pg_trigger t where not t.tgisinternal
      union select a.adrelid from pg_attrdef a join pg_attribute t on t.attrelid = a.adrelid and t.attnum = a.adnum and t.attgenerated <> ''
        ${calls("pg_attrdef", "a.oid")}
      union select k.conrelid from pg_constraint k ${calls("pg_constraint", "k.oid")} where k.contype in ('c', 'x')
      union select i.indrelid from pg_index i ${calls("pg_class", "i.indexrelid")})`;
  const textArray = (list: string[]) => `array[${list.map((v) => `'${v.replace(/'/g, "''")}'`).join(", ")}]::text[]`;

  /** The routes where PostgreSQL runs user code without a call by name in a body that the walk reads. This is the closed list.
   *  Each entry gives the catalog that the guard reads and the reason why the walk does not see the route. "User" means a
   *  schema other than pg_catalog and information_schema, and a "user function" is a function in such a schema. pg_depend
   *  gives the functions that an expression calls.
   *  1. Argument default (pg_proc.proargdefaults). A call that leaves out an argument runs the default expression. The walk
   *     reads prosrc, not proargdefaults.
   *  2. Aggregate, also an ordered-set aggregate (pg_aggregate). A call runs the transition, final, combine, serial,
   *     deserial and moving-aggregate functions. The walk reads only the aggregate's name, and pg_proc has no body for it.
   *  3. Window function (pg_proc.prokind = 'w'). Only C code (language c or internal) can be a window function, and the walk
   *     reads no C code.
   *  4. Planner support function (pg_proc.prosupport). The planner calls it when it plans a call of the function.
   *  5. Operator (pg_operator: oprcode, oprrest, oprjoin). An operator calls its function, and the planner calls its
   *     estimators. The walk sees only the symbol of the operator, which is not a word.
   *  6. Operator class support function (pg_amproc). An index, a sort or a hash calls it, without a name in a body.
   *  7. Access method (pg_am.amhandler). Each use of a table or an index of that method runs the handler.
   *  8. Cast (pg_cast.castfunc). A cast or an assignment calls the cast function, and the walk sees only the type name.
   *  9. Domain (pg_type, typtype = 'd'). Its default and its checks run when a value takes the type. They are in pg_type and
   *     pg_constraint.
   *  10. Type function (pg_type: typinput, typoutput, typreceive, typsend, typmodin, typmodout, typanalyze, typsubscript).
   *      Each conversion of a value to or from text or binary calls them. A base type has such functions. A composite type and
   *      a range type use built-in functions, unless someone changes them.
   *  11. Range type function (pg_range: rngcanonical, rngsubdiff). Each range value and each GiST index on it calls them.
   *  12. Check or exclusion constraint (pg_constraint, contype c or x). A write to the table runs it. The guard lets a check
   *      constraint call a user function only on a table of CHECK_ALLOW.
   *  13. Index expression and the predicate of a partial index (pg_index, through pg_depend on the index). A write to the
   *      table runs them. An exclusion constraint keeps its expressions here too.
   *  14. Generated column (pg_attribute.attgenerated, the expression in pg_attrdef). A write to the row computes it. The walk
   *      reads it when a body names the table, but a foreign key action (15) or an inheritance (17) writes to the table
   *      without its name.
   *  15. Foreign key action (pg_constraint: confdeltype, confupdtype). CASCADE, SET NULL and SET DEFAULT write to the child
   *      table. The guard reports such a key when the child has user code (CODED: a trigger, a generated column, a check
   *      or exclusion constraint, an index). It reports each SET DEFAULT, since that runs the child's column defaults.
   *  16. TRUNCATE ... CASCADE in a body that the builders reach (the reached bodies, with pg_constraint and pg_trigger). It
   *      truncates each table that refers to a truncated table, whatever the foreign key action, and the truncate triggers of
   *      those tables run. The walk follows only the tables that the truncate names.
   *  17. Inheritance and partitions (pg_inherits). A write to the parent writes to a child, and the child's user code runs.
   *      The guard reports a child with user code (CODED).
   *  18. Rewrite rule (pg_rewrite, a rule other than the _RETURN rule of a view). A write to the table runs the rule's
   *      actions. The walk does not read pg_rewrite.
   *  19. Row-level security policy (pg_policy). A read or a write of the table runs its expressions. The guard lets a policy
   *      call only a function of POLICY_ALLOW, and the guard test walks from those functions.
   *  20. Event trigger (pg_event_trigger). DDL runs it, without a name in a body.
   *  21. Materialized view (pg_matviews). Its query is not in pg_views, and a refresh runs it.
   *  22. Foreign table and foreign-data wrapper (pg_foreign_table; pg_foreign_data_wrapper: fdwhandler, fdwvalidator). A read
   *      of a foreign table runs the wrapper's handler, which is C code.
   *  23. Transform (pg_transform). A call of a function that names the transform runs its functions.
   *  24. Procedural language (pg_language: lanplcallfoid, laninline, lanvalidator). Each function of the language runs
   *      through its handler.
   *  25. Text search parser and template (pg_ts_parser, pg_ts_template). A text search with a configuration that uses them
   *      calls their functions.
   *  26. Encoding conversion (pg_conversion.conproc). A conversion between encodings calls it.
   *  27. Extended statistics (pg_statistic_ext, through pg_depend). ANALYZE computes their expressions.
   *  These are not routes, and the guard does not read them:
   *  - A view (pg_views). The walk reads its definition, and a word of it that names a function is followed (seed z1 in the
   *    test above). A trigger on a view is followed as a trigger of the table name.
   *  - A trigger and a column default of a table that a body names. The walk reads them (seeds n12, n12b, x7).
   *  - A publication (pg_publication). Its row filter can call only immutable built-in functions, and a publication runs
   *    no code at a write.
   *  - A subscription (pg_subscription). Its apply worker runs outside each builder call, and the application makes none.
   *  PGlite has each of these catalogs. */
  async function blindRoutes(db: Db, reached: Map<string, string>,
    allow: { checks: string[]; policies: string[] } = { checks: Object.keys(CHECK_ALLOW), policies: Object.keys(POLICY_ALLOW) }): Promise<string[]> {
    const rel = (oid: string) => `(select relname from pg_class where oid = ${oid})`;
    const routes = (await db.query<{ route: string }>(`
        select distinct 'argument default of ' || f.proname || ' calls ' || p.proname as route from pg_proc f ${calls("pg_proc", "f.oid")}
          where f.proargdefaults is not null and ${userNs("f.pronamespace")}
      union all select 'aggregate ' || g.aggfnoid::regproc::text from pg_aggregate g join pg_proc f on f.oid = g.aggfnoid
          where ${userNs("f.pronamespace")} or ${["aggtransfn", "aggfinalfn", "aggcombinefn", "aggserialfn", "aggdeserialfn", "aggmtransfn",
            "aggminvtransfn", "aggmfinalfn"].map((c) => userFn(`g.${c}`)).join(" or ")}
      union all select 'window function ' || f.proname from pg_proc f where f.prokind = 'w' and ${userNs("f.pronamespace")}
      union all select 'support function of ' || f.proname from pg_proc f where ${userFn("f.prosupport")}
      union all select 'operator ' || o.oprname from pg_operator o
          where ${userNs("o.oprnamespace")} or ${userFn("o.oprcode")} or ${userFn("o.oprrest")} or ${userFn("o.oprjoin")}
      union all select distinct 'operator class support function ' || a.amproc::regproc::text from pg_amproc a where ${userFn("a.amproc")}
      union all select 'access method ' || m.amname from pg_am m where ${userFn("m.amhandler")}
      union all select 'cast ' || format_type(c.castsource, null) || ' as ' || format_type(c.casttarget, null) || ' calls ' || c.castfunc::regproc::text
          from pg_cast c where ${userFn("c.castfunc")}
      union all select 'domain ' || t.typname from pg_type t where t.typtype = 'd' and ${userNs("t.typnamespace")}
      union all select 'type function of ' || t.typname from pg_type t where ${["typinput", "typoutput", "typreceive", "typsend", "typmodin",
            "typmodout", "typanalyze", "typsubscript"].map((c) => userFn(`t.${c}`)).join(" or ")}
      union all select 'range type function of ' || r.rngtypid::regtype::text from pg_range r where ${userFn("r.rngcanonical")} or ${userFn("r.rngsubdiff")}
      union all select distinct 'constraint ' || k.conname || ' on ' || c.relname || ' calls ' || p.proname from pg_constraint k
          join pg_class c on c.oid = k.conrelid and c.relname <> all(${textArray(allow.checks)}) ${calls("pg_constraint", "k.oid")}
          where k.contype in ('c', 'x')
      union all select distinct 'index ' || c.relname || ' calls ' || p.proname from pg_index i join pg_class c on c.oid = i.indexrelid
          ${calls("pg_class", "i.indexrelid")}
      union all select distinct 'generated column ' || c.relname || '.' || t.attname || ' calls ' || p.proname from pg_attrdef a
          join pg_attribute t on t.attrelid = a.adrelid and t.attnum = a.adnum and t.attgenerated <> '' join pg_class c on c.oid = a.adrelid
          ${calls("pg_attrdef", "a.oid")}
      union all select 'foreign key ' || k.conname || ' writes to ' || ${rel("k.conrelid")} from pg_constraint k
          where k.contype = 'f' and ((k.confdeltype in ('c', 'n', 'd') or k.confupdtype in ('c', 'n', 'd')) and k.conrelid in ${CODED}
            or 'd' in (k.confdeltype, k.confupdtype))
      union all select 'inheritance: ' || ${rel("h.inhrelid")} || ' (a child of ' || ${rel("h.inhparent")} || ') has user code' from pg_inherits h
          where h.inhrelid in ${CODED}
      union all select 'rule ' || r.rulename || ' on ' || c.relname from pg_rewrite r join pg_class c on c.oid = r.ev_class
          where r.rulename <> '_RETURN' and ${userNs("c.relnamespace")}
      union all select distinct 'policy ' || o.polname || ' on ' || c.relname || ' calls ' || p.proname from pg_policy o
          join pg_class c on c.oid = o.polrelid ${calls("pg_policy", "o.oid")} where p.proname <> all(${textArray(allow.policies)})
      union all select 'event trigger ' || e.evtname from pg_event_trigger e
      union all select 'materialized view ' || v.matviewname from pg_matviews v where v.schemaname not in ${SYSTEM}
      union all select 'foreign table ' || ${rel("ft.ftrelid")} from pg_foreign_table ft
      union all select 'foreign-data wrapper ' || w.fdwname from pg_foreign_data_wrapper w where ${userFn("w.fdwhandler")} or ${userFn("w.fdwvalidator")}
      union all select 'transform for ' || format_type(x.trftype, null) from pg_transform x
      union all select 'language ' || l.lanname from pg_language l
          where ${userFn("l.lanplcallfoid")} or ${userFn("l.laninline")} or ${userFn("l.lanvalidator")}
      union all select 'text search parser ' || s.prsname from pg_ts_parser s
          where ${["prsstart", "prstoken", "prsend", "prsheadline", "prslextype"].map((c) => userFn(`s.${c}`)).join(" or ")}
      union all select 'text search template ' || s.tmplname from pg_ts_template s where ${userFn("s.tmplinit")} or ${userFn("s.tmpllexize")}
      union all select 'conversion ' || v.conname from pg_conversion v where ${userFn("v.conproc")}
      union all select distinct 'statistics ' || s.stxname || ' calls ' || p.proname from pg_statistic_ext s ${calls("pg_statistic_ext", "s.oid")}`)).rows.map((r) => r.route);
    // Entry 16: a TRUNCATE ... CASCADE in a reached body, and the tables that refer to its tables, step by step.
    const refs = (await db.query<{ child: string; parent: string }>(`select lower(c.relname) as child, lower(p.relname) as parent
        from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_class p on p.oid = k.confrelid where k.contype = 'f'`)).rows;
    const truncateTriggers = new Set((await db.query<{ tbl: string }>(`select distinct lower(c.relname) as tbl from pg_trigger t
        join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and t.tgtype & 32 <> 0`)).rows.map((r) => r.tbl));   // 32: TRUNCATE
    for (const [fn, body] of reached) for (const m of body.matchAll(CASCADES)) {
      const named = new Set(m[1].split(",").map(tableName)); const hit = new Set(named); const todo = [...named];
      while (todo.length) { const t = todo.pop()!; for (const r of refs) if (r.parent === t && !hit.has(r.child)) { hit.add(r.child); todo.push(r.child); } }
      for (const t of hit) if (!named.has(t) && truncateTriggers.has(t)) routes.push(`truncate cascade in ${fn} reaches ${t}, which has a truncate trigger`);
    }
    return routes.sort();
  }
  it("no route of the closed list appears in the schema; no builder writes to a table of the check allow list; the policy functions reach no reader (reviews of 78cc0e6bd, M-2, M-3, and c683b85f1, M-1 to M-5)", async () => {
    const message = "a route appears that the walk does not read: extend the walk or the allow list";
    const reached = await reachable(clean.db, BUILDER_FUNCTIONS);
    expect(await blindRoutes(clean.db, reached), message).toEqual([]);
    // Each entry of the check allow list has its check constraint, so the list cannot keep an entry that is not necessary.
    expect(await blindRoutes(clean.db, reached, { checks: [], policies: Object.keys(POLICY_ALLOW) }), message).toEqual([
      "constraint overrides_rule_in_closed_list on overrides calls override_rules", "constraint profiles_endpoint_check on profiles calls cloud_adapter_host"]);
    const written = new Set([...reached.values()].flatMap(writtenTables));
    expect(written.size).toBeGreaterThan(3);   // the builders write their own rows (exports, handoffs, projections...)
    expect(Object.keys(CHECK_ALLOW).filter((t) => written.has(t)), message).toEqual([]);
    // Each function of the policy allow list is in use, and no policy function reaches a reader of provider_keys.
    const policyCalls = (await blindRoutes(clean.db, reached, { checks: Object.keys(CHECK_ALLOW), policies: [] })).map((r) => /^policy .* calls (\S+)$/.exec(r)?.[1]);
    expect([...new Set(policyCalls)].sort()).toEqual(Object.keys(POLICY_ALLOW).sort());
    const fromPolicies = await reachable(clean.db, Object.keys(POLICY_ALLOW));
    for (const f of Object.keys(POLICY_ALLOW)) expect(fromPolicies.has(f), f).toBe(true);
    expect(readers(fromPolicies)).toEqual([]);
  });
  it("the guard reports each route of the closed list (the guard is not blind)", async () => {
    await clean.db.exec("begin");
    try {
      await clean.db.exec(`
        create function probe_g(x int) returns boolean language sql immutable as $$ select x > 0 $$;
        create function probe_g2(a int, b int) returns boolean language sql immutable as $$ select a > b $$;
        create function probe_gs(s int, x int) returns int language sql as $$ select s $$;
        create function probe_gdef(x boolean default probe_g(1)) returns boolean language sql as $$ select x $$;
        create aggregate probe_gagg(int) (sfunc = probe_gs, stype = int);
        create function probe_gwin() returns bigint language internal window as 'window_row_number';
        create function probe_gsup(internal) returns internal language internal as 'textlike_support';
        alter function probe_g(int) support probe_gsup;
        create operator === (leftarg = int, rightarg = int, function = probe_g2);
        create function probe_gcmp(a int, b int) returns int language sql immutable as $$ select case when a < b then -1 when a > b then 1 else 0 end $$;
        create operator class probe_goc for type int using btree as operator 1 <, operator 2 <=, operator 3 =, operator 4 >=, operator 5 >,
          function 1 probe_gcmp(int, int);
        create function probe_gamh(internal) returns table_am_handler language internal as 'heap_tableam_handler';
        create access method probe_gam type table handler probe_gamh;
        create type probe_gcomp as (n int);
        create function probe_gcast(int) returns probe_gcomp language sql as $$ select row($1)::probe_gcomp $$;
        create cast (int as probe_gcomp) with function probe_gcast(int);
        create domain probe_gdom as int;
        create type probe_gbt;
        create function probe_gbin(cstring) returns probe_gbt language internal immutable strict as 'int4in';
        create function probe_gbout(probe_gbt) returns cstring language internal immutable strict as 'int4out';
        create type probe_gbt (input = probe_gbin, output = probe_gbout, internallength = 4, passedbyvalue, alignment = int4);
        create function probe_grd(a int, b int) returns float8 language sql immutable as $$ select (a - b)::float8 $$;
        create type probe_grng as range (subtype = int, subtype_diff = probe_grd);
        create table probe_gk (n int constraint probe_gk_check check (probe_g(n)));
        create table probe_gx (n int, constraint probe_gx_excl exclude using btree ((probe_g(n)) with =));
        create table probe_gi (n int);
        create index probe_gi_expr on probe_gi ((probe_g(n)));
        create index probe_gi_part on probe_gi (n) where probe_g(n);
        create table probe_gp (id int primary key);
        create table probe_gc (pid int references probe_gp on delete cascade);
        create function probe_gtr() returns trigger language plpgsql as $$ begin return null; end $$;
        create trigger probe_gc_before before delete on probe_gc for each row execute function probe_gtr();
        create table probe_gd (pid int default 0 references probe_gp on delete set default);
        create table probe_gn (pid int references probe_gp on delete set null, g boolean generated always as (probe_g(pid)) stored);
        create table probe_gtp (id int primary key);
        create table probe_gtc (pid int references probe_gtp);
        create trigger probe_gtc_truncate before truncate on probe_gtc for each statement execute function probe_gtr();
        create function probe_gtb() returns void language plpgsql as $$ begin truncate probe_gtp cascade; end $$;
        create table probe_gpar (n int);
        create table probe_gchi () inherits (probe_gpar);
        create trigger probe_gchi_before before delete on probe_gchi for each row execute function probe_gtr();
        create table probe_gpp (n int) partition by list (n);
        create table probe_gpp1 partition of probe_gpp for values in (1);
        create trigger probe_gpp1_before before update on probe_gpp1 for each row execute function probe_gtr();
        create rule probe_grule as on insert to probe_gk do also select probe_g(1);
        alter table probe_gk enable row level security;
        create policy probe_gpol on probe_gk using (probe_g(n));
        create materialized view probe_gmv as select 1 as n;
        create function probe_gfv(text[], oid) returns void language plpgsql as $$ begin end $$;
        create foreign data wrapper probe_gw validator probe_gfv;
        create server probe_gsrv foreign data wrapper probe_gw;
        create foreign table probe_gft (n int) server probe_gsrv;
        create function probe_gtf(internal) returns internal language internal immutable as 'textlike_support';
        create transform for int language plpgsql (from sql with function probe_gtf(internal));
        create function probe_glv(oid) returns void language plpgsql as $$ begin end $$;
        create language probe_gl handler plpgsql_call_handler validator probe_glv;
        create function probe_gps(internal, int4) returns internal language internal as 'prsd_start';
        create function probe_gpt(internal, internal, internal) returns internal language internal as 'prsd_nexttoken';
        create function probe_gpe(internal) returns void language internal as 'prsd_end';
        create function probe_gpl(internal) returns internal language internal as 'prsd_lextype';
        create text search parser probe_gprs (start = probe_gps, gettoken = probe_gpt, end = probe_gpe, lextypes = probe_gpl);
        create function probe_glx(internal, internal, internal, internal) returns internal language internal as 'dsimple_lexize';
        create text search template probe_gtmpl (lexize = probe_glx);
        create function probe_gcv(integer, integer, cstring, internal, integer, boolean) returns integer language internal as 'textlike_support';
        create conversion probe_gconv for 'UTF8' to 'LATIN1' from probe_gcv;
        create statistics probe_gstx on (probe_g(n)) from probe_gi;
        create schema probe_gsch;
        create domain probe_gsch.probe_gdom2 as int;
        create function probe_gsch.probe_gdef2(x boolean default probe_g(2)) returns boolean language sql as $$ select x $$;
        create table probe_gsch.probe_gi2 (n int);
        create index probe_gi2_expr on probe_gsch.probe_gi2 ((probe_g(n)));
        create function probe_get() returns event_trigger language plpgsql as $$ begin end $$;
        create event trigger probe_gevt on ddl_command_start execute function probe_get();`);
      const found = await blindRoutes(clean.db, await reachable(clean.db, ["probe_gtb"]));
      const routes = [
        "argument default of probe_gdef calls probe_g",                       // 1
        "aggregate probe_gagg",                                               // 2
        "window function probe_gwin",                                         // 3
        "support function of probe_g",                                        // 4
        "operator ===",                                                       // 5
        "operator class support function probe_gcmp",                         // 6
        "access method probe_gam",                                            // 7
        "cast integer as probe_gcomp calls probe_gcast",                      // 8 (review of c683b85f1, M-4)
        "domain probe_gdom",                                                  // 9
        "type function of probe_gbt",                                         // 10
        "range type function of probe_grng",                                  // 11
        "constraint probe_gk_check on probe_gk calls probe_g",                // 12
        "index probe_gx_excl calls probe_g",                                  // 13 (the exclusion constraint's expression)
        "index probe_gi_expr calls probe_g", "index probe_gi_part calls probe_g",
        "generated column probe_gn.g calls probe_g",                          // 14 (review of c683b85f1, M-5)
        "foreign key probe_gc_pid_fkey writes to probe_gc",                   // 15
        "foreign key probe_gd_pid_fkey writes to probe_gd",
        "foreign key probe_gn_pid_fkey writes to probe_gn",                   //    (review of c683b85f1, M-5: SET NULL, generated column)
        "truncate cascade in probe_gtb reaches probe_gtc, which has a truncate trigger",   // 16 (review of c683b85f1, M-2)
        "inheritance: probe_gchi (a child of probe_gpar) has user code",      // 17 (review of c683b85f1, M-3)
        "inheritance: probe_gpp1 (a child of probe_gpp) has user code",
        "rule probe_grule on probe_gk",                                       // 18
        "policy probe_gpol on probe_gk calls probe_g",                        // 19
        "event trigger probe_gevt",                                           // 20
        "materialized view probe_gmv",                                        // 21
        "foreign table probe_gft", "foreign-data wrapper probe_gw",           // 22
        "transform for integer",                                              // 23
        "language probe_gl",                                                  // 24
        "text search parser probe_gprs", "text search template probe_gtmpl",  // 25
        "conversion probe_gconv",                                             // 26
        "statistics probe_gstx calls probe_g",                                // 27
        // a schema other than public (review of c683b85f1, M-1)
        "domain probe_gdom2", "argument default of probe_gdef2 calls probe_g", "index probe_gi2_expr calls probe_g",
      ];
      expect(routes.filter((k) => !found.includes(k))).toEqual([]);
    } finally {
      await clean.db.exec("rollback");
    }
  });
});
