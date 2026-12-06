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

  /** An unquoted name as PostgreSQL reads it: a letter, an underscore or a non-ASCII character first, then also digits and $. */
  const WORD = String.raw`[a-z_\u{80}-\u{10ffff}][a-z0-9_$\u{80}-\u{10ffff}]*`;
  const ident = String.raw`(?:"(?:[^"]|"")+"|${WORD})`;
  const qualified = String.raw`${ident}(?:\s*\.\s*${ident})?`;
  const WRITES = new RegExp(String.raw`\b(?:insert\s+into|update|delete\s+from|merge\s+into)\s+(?:only\s+)?(${qualified})`, "gu");
  const truncated = String.raw`(?:only\s+)?${qualified}(?:\s*\*)?`;
  const TRUNCATES = new RegExp(String.raw`\btruncate(?:\s+table)?\s+(${truncated}(?:\s*,\s*${truncated})*)`, "gu");
  /** The names in a lexed body. A double-quoted name counts without its quotes. An unquoted word counts too, also a word in a
   *  double-quoted name. The two passes are separate, so an unpaired double quote in a literal cannot hide a word. */
  const UNQUOTED = new RegExp(String.raw`(?<![a-z0-9_$\u{80}-\u{10ffff}])${WORD}`, "gu");
  const names = (text: string): Set<string> =>
    new Set([...[...text.matchAll(/"((?:[^"]|"")+)"/g)].map((m) => m[1].replace(/""/g, '"')), ...(text.match(UNQUOTED) ?? [])]);
  /** The tables that a lexed body writes to, by name without the schema. A truncate can name a list of tables, each with an
   *  optional only, an optional schema and an optional *; each table of the list counts (review of 78cc0e6bd, M-1). */
  const writtenTables = (text: string): string[] =>
    [...[...text.matchAll(WRITES)].map((m) => m[1]), ...[...text.matchAll(TRUNCATES)].flatMap((m) => m[1].split(","))].map(tableName);
  /** A table of a write or a truncate list, by name without only, the schema, the * and the double quotes. */
  function tableName(t: string): string {
    const last = t.trim().replace(/^only\s+/, "").replace(/\s*\*$/, "").split(".").pop()!.trim();
    return last.startsWith('"') ? last.slice(1, -1).replace(/""/g, '"') : last;
  }

  type Walk = (roots: string[], texts?: Array<[string, string]>) => Map<string, string>;
  /** walker() reads the catalog once and returns the walk. The walk gives the functions and views that `roots` reach, each with
   *  its body as lex() gives it. `texts` are more start points. Each is a label and a text. The walk lexes the text, keeps it
   *  under the label and follows it.
   *  What the walk does:
   *  - It reads the functions of every schema except pg_catalog and information_schema. It also reads each trigger function.
   *  - It takes a function's body from prosrc. When prosrc is empty (a BEGIN ATOMIC body), it takes pg_get_functiondef.
   *  - It splits each lexed body into names. A name is a double-quoted name without its quotes, or an unquoted word: a letter,
   *    an underscore or a non-ASCII character, then also digits and $. The walk follows each name that is the name of a
   *    function or view that it read. The name does not have to be a call. A column, a variable, a part of a qualified name or
   *    a word in a literal with that name counts too. A word in a literal must count: a literal can go to a helper that runs it
   *    (execute) or to a function that runs a query text (query_to_xml).
   *  - It compares names in lower case on both sides, also a double-quoted name. PostgreSQL folds only an unquoted name, so the
   *    walk can follow a function that differs only in case from the name in the body. It does not miss a name.
   *  - When a body writes to a table (insert into, update, delete from, merge into, truncate of one table or of a list), the
   *    walk also reads the text of each trigger of that table and the default expressions of its columns. The trigger text is
   *    pg_get_triggerdef from FOR EACH on: the WHEN clause, the trigger function and its arguments (review of 3c4fc55f8, M-2).
   *  - When a body writes to a view, the walk also takes each table and view that the view's _RETURN rule refers to as written
   *    (pg_depend). Thus it reads the triggers and the column defaults of the base table of an updatable view (review of
   *    3c4fc55f8, M-1).
   *  - The walk follows a trigger on a view as a trigger of the table name.
   *  - It skips literals in two functions, by name. These are the same kind of named exception as export_excluded_tables in
   *    the check below.
   *    - In god_set_aside, it skips the text = 'god_delete'. There god_set_aside compares an act's operation with that value.
   *      The comparison calls nothing.
   *    - In god_acts_guard, it skips each literal. The literals hold the names of act functions. Some literals are compared
   *      with the session's act function, and some are error messages. Neither calls a function. The walk asserts that
   *      god_acts_guard holds no sink that runs a text (execute, *_to_xml, ts_stat, ts_rewrite). Thus an edit that adds
   *      dynamic SQL to god_acts_guard makes the test fail.
   *  What the walk does not do:
   *  - It does not follow a name that a body builds at run time. An example is format('select %I()', 'probe' || '_leak').
   *    No static walk can follow such a name.
   *  - It does not decode an escape in an escape string: \xHH, an octal escape such as \160, \uXXXX or \UXXXXXXXX. It decodes a
   *    Unicode string (U&'...') and a Unicode name (U&"...") only with the default escape character. It does not decode them
   *    after a UESCAPE clause. Such a literal or name can spell a name with escapes, and the walk does not see that name.
   *  - It does not read pg_catalog or information_schema.
   *  - It follows a name by its text only. It does not resolve overloads, schemas or search_path. Thus it can follow more
   *    functions than a call reaches. It finds the triggers, the column defaults and the base tables of a table by the table
   *    name only, for the same reason.
   *  - It does not read the code that PostgreSQL runs without a call by name in a body that the walk reads. blindRoutes() below
   *    walks each such text from the catalog (implicitTexts()). It also lists the routes that have no text. */
  async function walker(db: Db): Promise<Walk> {
    const defs = new Map<string, string>();
    // Each name is in lower case by toLowerCase, as the lexed bodies are. SQL lower() can leave a non-ASCII letter as it is.
    for (const r of (await db.query<{ name: string; body: string }>(`select p.proname as name,
          string_agg(case when p.prosrc ~ '\\S' then p.prosrc else pg_get_functiondef(p.oid) end, E'\\n') as body
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname not in ('pg_catalog', 'information_schema') or p.oid in (select tgfoid from pg_trigger) group by 1
      union all select viewname, definition from pg_views where schemaname not in ('pg_catalog', 'information_schema')`)).rows) {
      const name = r.name.toLowerCase(); const old = defs.get(name);
      defs.set(name, old === undefined ? r.body : `${old}\n${r.body}`);
    }
    const byTable = async (sql: string, lower: boolean) => {
      const m = new Map<string, string[]>();
      for (const r of (await db.query<{ tbl: string; v: string }>(sql)).rows) {
        const tbl = r.tbl.toLowerCase(); const v = lower ? r.v.toLowerCase() : r.v;
        m.set(tbl, [...(m.get(tbl) ?? []), v]);
      }
      return m;
    };
    const triggers = await byTable(`select c.relname as tbl, ${TRIGGER_TEXT("t.oid")} as v from pg_trigger t
        join pg_class c on c.oid = t.tgrelid where not t.tgisinternal`, false);
    const defaults = await byTable(`select c.relname as tbl, pg_get_expr(d.adbin, d.adrelid) as v
        from pg_attrdef d join pg_class c on c.oid = d.adrelid`, false);
    const bases = await byTable(`select distinct v.relname as tbl, b.relname as v from pg_rewrite r
        join pg_class v on v.oid = r.ev_class and v.relkind = 'v'
        join pg_depend d on d.classid = 'pg_rewrite'::regclass and d.objid = r.oid and d.refclassid = 'pg_class'::regclass
        join pg_class b on b.oid = d.refobjid and b.oid <> v.oid where r.rulename = '_RETURN'`, true);
    /** The table, and when it is a view, the tables and views that the view refers to, step by step. */
    const written = (tbl: string): Set<string> => {
      const out = new Set([tbl]); const todo = [tbl];
      while (todo.length) for (const b of bases.get(todo.pop()!) ?? []) if (!out.has(b)) { out.add(b); todo.push(b); }
      return out;
    };
    return (roots, texts = []) => {
      const seen = new Map<string, string>(); const todo = roots.map((r) => r.toLowerCase());
      const keep = (key: string, text: string) => { if (!seen.has(key)) { const e = lex(text); seen.set(key, e); follow(e); } };
      const follow = (text: string) => {
        for (const w of names(text)) { const k = w.toLowerCase(); if (defs.has(k) && !seen.has(k)) todo.push(k); }
        for (const tbl of writtenTables(text)) for (const t of written(tbl)) {
          if (triggers.has(t)) keep(`triggers of ${t}`, triggers.get(t)!.join("\n"));
          if (defaults.has(t)) keep(`column defaults of ${t}`, defaults.get(t)!.join("\n"));
        }
      };
      for (const [key, text] of texts) keep(key, text);
      while (todo.length) {
        const name = todo.pop()!;
        if (seen.has(name) || !defs.has(name)) continue;
        const body = lex(defs.get(name)!);
        expect(body.trim().length, `${name} has a body`).toBeGreaterThan(0);
        seen.set(name, body);
        follow(name === "god_set_aside" ? body.replace(/(?<![:<>!])=\s*'god_delete'/g, "= ''") : name === "god_acts_guard" ? withoutLiterals(body) : body);
      }
      return seen;
    };
  }
  /** god_acts_guard's lexed body without its literals. The literals hold act function names; the walk does not follow them.
   *  The body must hold no sink that runs a text: execute (other than execute function), a function that runs a query text
   *  (query_to_xml and each other *_to_xml), ts_stat or ts_rewrite. */
  function withoutLiterals(body: string): string {
    expect(body.match(/\bexecute\b(?!\s+function\b)|\w*_to_xml\w*|\bts_stat\b|\bts_rewrite\b/g), "god_acts_guard holds a sink that runs a text").toBeNull();
    return body.replace(/'[^']*'/g, "''");
  }
  /** SQL: the text of trigger `oid` from FOR EACH on. It holds the WHEN clause, the trigger function and its arguments. It
   *  leaves out the table name: the trigger belongs to the table, and the table name there is not a read. */
  const TRIGGER_TEXT = (oid: string) => `regexp_replace(pg_get_triggerdef(${oid}), '^.*? FOR EACH ', 'FOR EACH ')`;
  /** The walk from `roots`, on a catalog that reachable() reads for this call. */
  async function reachable(db: Db, roots: string[]): Promise<Map<string, string>> {
    return (await walker(db))(roots);
  }
  /** The reached functions whose body names provider_keys or the secret function, except export_excluded_tables. */
  const readers = (seen: Map<string, string>) =>
    [...seen].filter(([name, body]) => name !== "export_excluded_tables" && READS_KEYS.test(body)).map(([n]) => n);
  /** A body that names provider_keys or the secret function, or that calls a function that copies a whole schema or database
   *  (schema_to_xml, database_to_xml and their _and_xmlschema forms). Those copy provider_keys without its name. */
  const READS_KEYS = /\bprovider_keys\b|provider_key_secret|\b(?:schema|database)_to_xml(?:_and_xmlschema)?\b/;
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
    // L-2) found these routes. Seed z1 shows that the walk reads a view. Review of 3c4fc55f8 found seeds v1 to v4 (M-1, M-2).
    // Review of 2c0c029b9 found seeds m1a to m1c (M-1), m2a and m2b (M-2) and l1a and l1b (L-1). A seed with `reader` must reach
    // that function.
    const pl = (body: string) => `language plpgsql as $f$ declare n bigint; begin ${body} end $f$`;
    const seeds: Array<{ id: string; leak: boolean; reader?: string; sql: string }> = [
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
      { id: "v1: an insert into an updatable view whose base table has a trigger", leak: true, sql: `returns void ${pl(`insert into probe_vw values (1);`)}` },
      { id: "v2: an insert into an updatable view whose base table has a column default", leak: true,
        sql: `returns void ${pl(`insert into probe_vw2 (n) values (1);`)}` },
      { id: "v3: a trigger WHEN clause on a table the builder writes to", leak: true, sql: `returns void ${pl(`insert into probe_tw values (1);`)}` },
      { id: "v4: a trigger argument that the trigger function executes", leak: true, sql: `returns void ${pl(`insert into probe_ta values (1);`)}` },
      { id: "m1a: a $ in the name of the reader", leak: true, reader: "probe$leak", sql: `returns bigint language sql as $f$ select probe$leak() $f$` },
      { id: "m1b: a double-quoted name with a hyphen", leak: true, reader: "probe-leak", sql: `returns bigint language sql as $f$ select "probe-leak"() $f$` },
      { id: "m1c: a non-ASCII letter in the name of the reader", leak: true, reader: "probe_l\u00ebak",
        sql: `returns bigint language sql as $f$ select probe_l\u00ebak() $f$` },
      { id: "m2a: schema_to_xml copies each table of the schema", leak: false,
        sql: `returns xml language sql as $f$ select schema_to_xml('public', true, false, '') $f$` },
      { id: "m2b: database_to_xml copies each table", leak: false, sql: `returns xml language sql as $f$ select database_to_xml(true, false, '') $f$` },
      { id: "l1a: a Unicode name for the table", leak: false, sql: `returns bigint language sql as $f$ select count(*) from U&"provider\\005fkeys" $f$` },
      { id: "l1b: a Unicode string that execute runs", leak: true, sql: `returns void ${pl(`execute U&'select probe\\005fleak()';`)}` },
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
        create view probe_v as select probe_leak() as n;
        create function probe_noop() returns trigger language plpgsql as $$ begin return new; end $$;
        create function probe_targ() returns trigger language plpgsql as $$ begin execute tg_argv[0]; return new; end $$;
        create table probe_vb (n int);
        create trigger probe_vb_before before insert on probe_vb for each row execute function probe_trigger();
        create view probe_vw as select n from probe_vb;
        create table probe_vb2 (n int, k bigint default probe_leak());
        create view probe_vw2 as select n from probe_vb2;
        create table probe_tw (n int);
        create trigger probe_tw_before before insert on probe_tw for each row when (probe_leak() >= 0) execute function probe_noop();
        create table probe_ta (n int);
        create trigger probe_ta_before before insert on probe_ta for each row execute function probe_targ('select probe_leak()');
        create function probe$leak() returns bigint language sql as $$ select count(*) from provider_keys $$;
        create function "probe-leak"() returns bigint language sql as $$ select count(*) from provider_keys $$;
        create function probe_l\u00ebak() returns bigint language sql as $$ select count(*) from provider_keys $$;`);
      for (const [i, s] of seeds.entries()) await clean.db.exec(`create function probe_builder_${i}() ${s.sql}`);
      const misses: string[] = [];
      for (const [i, s] of seeds.entries()) {
        const root = `probe_builder_${i}`; const found = readers(await reachable(clean.db, [root]));
        if (!found.includes(s.reader ?? (s.leak ? "probe_leak" : root))) misses.push(s.id);
      }
      expect(misses).toEqual([]);
    } finally {
      await clean.db.exec("rollback");
    }
  });

  const SYSTEM = `('pg_catalog', 'information_schema')`;
  /** SQL: true when the function `oid` is in a schema other than pg_catalog and information_schema. Oid 0 (no function) is
   *  false. */
  const userFn = (oid: string) =>
    `exists (select 1 from pg_proc uf join pg_namespace un on un.oid = uf.pronamespace where uf.oid = ${oid} and un.nspname not in ${SYSTEM})`;
  /** SQL: true when the namespace `oid` is not pg_catalog or information_schema. */
  const userNs = (oid: string) => `${oid} in (select oid from pg_namespace where nspname not in ${SYSTEM})`;

  /** The texts in the catalog that PostgreSQL can run without a call by name in a body that the walk reads. Each item is a
   *  label and a text, from every schema except pg_catalog and information_schema. blindRoutes() walks each text. The text
   *  of a trigger, an index and a rule starts after the name of the table that the object belongs to. That name is not a read.
   *  T1. Row-level security policy: pg_policies qual and with_check. A read or a write of the table runs them.
   *  T2. Check and exclusion constraint, also a domain check: pg_get_constraintdef. A write runs it.
   *  T3. Argument default: pg_get_expr of pg_proc.proargdefaults. A call that leaves out an argument runs it. The walk reads
   *      prosrc, not proargdefaults.
   *  T4. Trigger: pg_get_triggerdef from FOR EACH on (the WHEN clause, the function and its arguments). A write to the table
   *      runs it. T4 holds each trigger. A write can come without the table name in a body: from a foreign key action, a
   *      TRUNCATE ... CASCADE, an inheritance parent, a partitioned table, dynamic SQL or the application code. The walk skips
   *      the literals of god_acts_guard. Those literals hold act function names, in comparisons and in error messages.
   *  T5. Column default and generated column: pg_get_expr of pg_attrdef. A SET DEFAULT foreign key action runs a default without
   *      the table name in a body.
   *  T6. Index expression and partial index predicate: pg_get_indexdef from USING on, for an index with an expression or a
   *      predicate. A write runs them. An exclusion constraint keeps its expressions here too.
   *  T7. Partition key: pg_get_partkeydef. A write to the partitioned table runs its expressions (review of 3c4fc55f8, M-3).
   *  T8. View and materialized view: pg_get_viewdef. A policy, a rule or a refresh runs it.
   *  T9. Rewrite rule other than the _RETURN rule of a view: pg_get_ruledef after "TO <table> ", that is the condition (if
   *      any) and the commands. A write runs it. In PostgreSQL's regular expressions, the first quantifier sets the greed of
   *      the whole expression. Thus ".*?" makes each quantifier lazy, and the literal space after the table name ends it. */
  async function implicitTexts(db: Db): Promise<Array<[string, string]>> {
    return (await db.query<{ label: string; text: string }>(`
        select 'policy ' || o.policyname || ' on ' || o.tablename as label, concat_ws(E'\\n', o.qual, o.with_check) as text
          from pg_policies o where o.schemaname not in ${SYSTEM}
      union all select 'constraint ' || k.conname || ' on ' || coalesce(c.relname, format_type(k.contypid, null)), pg_get_constraintdef(k.oid)
          from pg_constraint k left join pg_class c on c.oid = k.conrelid where k.contype in ('c', 'x') and ${userNs("k.connamespace")}
      union all select 'argument defaults of ' || f.proname, pg_get_expr(f.proargdefaults, 0)
          from pg_proc f where f.proargdefaults is not null and ${userNs("f.pronamespace")}
      union all select 'trigger ' || t.tgname || ' on ' || c.relname, ${TRIGGER_TEXT("t.oid")}
          from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and ${userNs("c.relnamespace")}
      union all select case when t.attgenerated <> '' then 'generated column ' else 'default of ' end || c.relname || '.' || t.attname,
            pg_get_expr(a.adbin, a.adrelid)
          from pg_attrdef a join pg_attribute t on t.attrelid = a.adrelid and t.attnum = a.adnum join pg_class c on c.oid = a.adrelid
          where ${userNs("c.relnamespace")}
      union all select 'index ' || c.relname, regexp_replace(pg_get_indexdef(i.indexrelid), '^.*? USING ', 'USING ')
          from pg_index i join pg_class c on c.oid = i.indexrelid
          where (i.indexprs is not null or i.indpred is not null) and ${userNs("c.relnamespace")}
      union all select 'partition key of ' || c.relname, pg_get_partkeydef(c.oid) from pg_class c where c.relkind = 'p' and ${userNs("c.relnamespace")}
      union all select case c.relkind when 'm' then 'materialized view ' else 'view ' end || c.relname, pg_get_viewdef(c.oid)
          from pg_class c where c.relkind in ('v', 'm') and ${userNs("c.relnamespace")}
      union all select 'rule ' || r.rulename || ' on ' || c.relname, regexp_replace(pg_get_ruledef(r.oid), '^CREATE RULE .*? TO [^ ]+ ', '')
          from pg_rewrite r join pg_class c on c.oid = r.ev_class where r.rulename <> '_RETURN' and ${userNs("c.relnamespace")}`))
      .rows.map((r) => [r.label, r.text]);
  }

  /** The guard. It reports each object of implicitTexts() whose text names provider_keys or the secret function, or whose walk
   *  reaches a reader. It also reports each object of a route that has no text. This is the closed list of those routes. Each
   *  entry gives the catalog that the guard reads and the reason why the walk does not see the route. "User" means a schema
   *  other than pg_catalog and information_schema. A "user function" is a function in such a schema.
   *  1. Aggregate, also an ordered-set aggregate (pg_aggregate). A call runs the transition, final, combine, serial,
   *     deserial and moving-aggregate functions. The walk reads only the aggregate's name. pg_proc has no body for it.
   *  2. Window function (pg_proc.prokind = 'w'). Only C code (language c or internal) can be a window function. The walk
   *     reads no C code.
   *  3. Planner support function (pg_proc.prosupport). The planner calls it when it plans a call of the function.
   *  4. Operator (pg_operator: oprcode, oprrest, oprjoin). An operator calls its function. The planner calls its estimators.
   *     The walk sees only the symbol of the operator, which is not a word.
   *  5. Operator class support function (pg_amproc). An index, a sort or a hash calls it, without a name in a body.
   *  6. Access method (pg_am.amhandler). Each use of a table or an index of that method runs the handler.
   *  7. Cast (pg_cast.castfunc). A cast or an assignment calls the cast function. The walk sees only the type name.
   *  8. Domain (pg_type, typtype = 'd'). Its default and its checks run when a value takes the type. T2 walks its checks.
   *  9. Type function (pg_type: typinput, typoutput, typreceive, typsend, typmodin, typmodout, typanalyze, typsubscript).
   *     Each conversion of a value to or from text or binary calls them. A base type has such functions. A composite type and
   *     a range type always use built-in functions.
   *  10. Range type function (pg_range: rngcanonical, rngsubdiff). Each range value and each GiST index on it calls them.
   *  11. Event trigger (pg_event_trigger). DDL runs it, without a name in a body.
   *  12. Foreign table and foreign-data wrapper (pg_foreign_table; pg_foreign_data_wrapper: fdwhandler, fdwvalidator). A read
   *      of a foreign table runs the wrapper's handler. The handler is C code.
   *  13. Transform (pg_transform). A call of a function that names the transform runs its functions.
   *  14. Procedural language (pg_language: lanplcallfoid, laninline, lanvalidator). Each function of the language runs
   *      through its handler.
   *  15. Text search parser and template (pg_ts_parser, pg_ts_template). A text search with a configuration that uses them
   *      calls their functions.
   *  16. Encoding conversion (pg_conversion.conproc). A conversion between encodings calls it.
   *  17. Extended statistics (pg_statistic_ext, through pg_depend). ANALYZE computes their expressions.
   *  18. A parent or a child of provider_keys (pg_inherits, also a partition). A read of a parent reads the rows of
   *      provider_keys without its name. Each read of provider_keys also returns the rows of a child, so a child can hold
   *      key rows under another name. The real schema has neither (review of 2c0c029b9, M-3).
   *  The guard has no entry for these. The reason follows each item.
   *  - A foreign key action, a TRUNCATE ... CASCADE, an inheritance child and a partition. Each runs triggers, defaults,
   *    generated columns, checks and indexes of a table that no body names. The guard walks the checks, the defaults, the
   *    indexes and the triggers of each table (T2, T5, T6, T4).
   *  - A publication (pg_publication). Its row filter can call only immutable built-in functions. A publication runs no code
   *    at a write.
   *  - A subscription (pg_subscription). Its apply worker runs outside each builder call. The application makes no
   *    subscription.
   *  PGlite has each of these catalogs. */
  async function blindRoutes(db: Db): Promise<string[]> {
    const walk = await walker(db); const done = new Map<string, string[]>();
    const routes: string[] = [];
    for (const [label, text] of await implicitTexts(db)) {
      if (!done.has(text)) done.set(text, readers(walk([], [["its own text", text]])).sort());
      if (done.get(text)!.length) routes.push(`${label} reaches ${done.get(text)!.join(", ")}`);
    }
    routes.push(...(await db.query<{ route: string }>(`
        select 'aggregate ' || g.aggfnoid::regproc::text as route from pg_aggregate g join pg_proc f on f.oid = g.aggfnoid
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
      union all select 'event trigger ' || e.evtname from pg_event_trigger e
      union all select 'foreign table ' || (select relname from pg_class where oid = ft.ftrelid) from pg_foreign_table ft
      union all select 'foreign-data wrapper ' || w.fdwname from pg_foreign_data_wrapper w where ${userFn("w.fdwhandler")} or ${userFn("w.fdwvalidator")}
      union all select 'transform for ' || format_type(x.trftype, null) from pg_transform x
      union all select 'language ' || l.lanname from pg_language l
          where ${userFn("l.lanplcallfoid")} or ${userFn("l.laninline")} or ${userFn("l.lanvalidator")}
      union all select 'text search parser ' || s.prsname from pg_ts_parser s
          where ${["prsstart", "prstoken", "prsend", "prsheadline", "prslextype"].map((c) => userFn(`s.${c}`)).join(" or ")}
      union all select 'text search template ' || s.tmplname from pg_ts_template s where ${userFn("s.tmplinit")} or ${userFn("s.tmpllexize")}
      union all select 'conversion ' || v.conname from pg_conversion v where ${userFn("v.conproc")}
      union all select distinct 'statistics ' || s.stxname || ' calls ' || p.proname from pg_statistic_ext s
          join pg_depend d on d.classid = 'pg_statistic_ext'::regclass and d.objid = s.oid and d.refclassid = 'pg_proc'::regclass
          join pg_proc p on p.oid = d.refobjid and ${userNs("p.pronamespace")}
      union all select 'parent of provider_keys ' || h.inhparent::regclass::text from pg_inherits h where h.inhrelid = 'public.provider_keys'::regclass
      union all select 'child of provider_keys ' || h.inhrelid::regclass::text from pg_inherits h where h.inhparent = 'public.provider_keys'::regclass`))
      .rows.map((r) => r.route));
    return routes.sort();
  }
  it("no catalog text that PostgreSQL runs without a call by name reaches a reader; no route of the closed list appears in the schema (reviews of 78cc0e6bd, c683b85f1 and 3c4fc55f8)", async () => {
    expect(await blindRoutes(clean.db), "an object that the walk does not read reaches provider_keys, or a route without text appears").toEqual([]);
    // The guard reads the texts of the real schema: each policy, each check constraint, the defaults and the triggers.
    const texts = await implicitTexts(clean.db);
    const count = (kind: string) => texts.filter(([label]) => label.startsWith(kind)).length;
    expect(count("policy ")).toBeGreaterThan(100);
    expect(count("trigger ")).toBeGreaterThan(0);
    expect(count("default of ")).toBeGreaterThan(0);
    expect(texts.map(([label]) => label)).toEqual(expect.arrayContaining(["constraint profiles_endpoint_check on profiles",
      "constraint overrides_rule_in_closed_list on overrides"]));
    // The walk from those texts reaches the functions that they call: the policy functions and the check functions.
    const walk = await walker(clean.db);
    const fromPolicies = walk([], texts.filter(([label]) => label.startsWith("policy ")));
    for (const f of ["is_member_here", "module_readable", "uid"]) expect(fromPolicies.has(f), f).toBe(true);
    const fromChecks = walk([], texts.filter(([label]) => label.startsWith("constraint ")));
    for (const f of ["cloud_adapter_host", "override_rules"]) expect(fromChecks.has(f), f).toBe(true);
  });
  it("the guard reports each text that reaches a reader and each route of the closed list (the guard is not blind)", async () => {
    await clean.db.exec("begin");
    try {
      // probe_gr, probe_g and probe_gki read provider_keys. A text seed reaches one of them. A route seed without text needs no
      // reader. probe_g and probe_gki name the schema: PostgreSQL 17 builds an index with search_path pg_catalog, pg_temp.
      await clean.db.exec(`
        create function probe_gr() returns bigint language sql as $$ select count(*) from provider_keys $$;
        create function probe_g(x int) returns boolean language sql immutable as $$ select x > (select count(*) from public.provider_keys) $$;
        create function probe_gki(x int) returns int language sql immutable as $$ select x + (select count(*) from public.provider_keys)::int $$;
        create function probe_g2(a int, b int) returns boolean language sql immutable as $$ select a > b $$;
        create function probe_gs(s int, x int) returns int language sql as $$ select s $$;
        create function probe_gdef(x boolean default probe_g(1)) returns boolean language sql as $$ select x $$;
        create aggregate probe_gagg(int) (sfunc = probe_gs, stype = int);
        create function probe_gwin() returns bigint language internal window as 'window_row_number';
        create function probe_gsup(internal) returns internal language internal as 'textlike_support';
        alter function probe_g2(int, int) support probe_gsup;
        create function probe_gsd(x int default 1) returns int language sql as $$ select x $$;
        alter function probe_gsd(int) support probe_gsup;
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
        create function probe_gtr() returns trigger language plpgsql as $$ begin perform probe_gr(); return null; end $$;
        create trigger probe_gc_before before delete on probe_gc for each row execute function probe_gtr();
        create table probe_gd (pid int default probe_gr() references probe_gp on delete set default);
        create table probe_gn (pid int references probe_gp on delete set null, g boolean generated always as (probe_g(pid)) stored);
        create table probe_gtp (id int primary key);
        create table probe_gtc (pid int references probe_gtp);
        create trigger probe_gtc_truncate before truncate on probe_gtc for each statement execute function probe_gtr();
        create table probe_gpar (n int);
        create table probe_gchi () inherits (probe_gpar);
        create trigger probe_gchi_before before delete on probe_gchi for each row execute function probe_gtr();
        create table probe_gpp (n int) partition by list (n);
        create table probe_gpp1 partition of probe_gpp for values in (1);
        create trigger probe_gpp1_before before update on probe_gpp1 for each row execute function probe_gtr();
        create rule probe_grule as on insert to probe_gk do also select probe_g(1);
        alter table probe_gk enable row level security;
        create policy probe_gpol on probe_gk using (probe_g(n));
        create view probe_gv as select probe_gr() as n;
        create materialized view probe_gmv as select probe_g(1) as n with no data;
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
        create event trigger probe_gevt on ddl_command_start execute function probe_get();
        -- Review of 3c4fc55f8: texts that reach a reader through a WHEN clause, a trigger argument, a partition key, a view in a
        -- policy, or a query text in a literal that a built-in function runs (query_to_xml).
        create function probe_gnoop() returns trigger language plpgsql as $$ begin return new; end $$;
        create function probe_gtarg() returns trigger language plpgsql as $$ begin execute tg_argv[0]; return new; end $$;
        create table probe_gtw (pid int references probe_gp on delete cascade);
        create trigger probe_gtw_when before delete on probe_gtw for each row when (probe_gr() >= 0) execute function probe_gnoop();
        create table probe_gta (pid int references probe_gp on delete cascade);
        create trigger probe_gta_arg before delete on probe_gta for each row execute function probe_gtarg('select probe_gr()');
        create table probe_gpk (n int) partition by range ((probe_gki(n)));
        create table probe_gpk1 partition of probe_gpk for values from (0) to (100);
        create view probe_gpv as select probe_gr() as n;
        create table probe_gpt (n int);
        alter table probe_gpt enable row level security;
        create policy probe_gpt_view on probe_gpt for select using (exists (select 1 from probe_gpv));
        create policy probe_gpt_text on probe_gpt for select using (query_to_xml('select probe_gr()', true, false, '') is not null);
        create policy probe_gpt_direct on probe_gpt for select using (exists (select 1 from provider_keys));
        create table probe_gck (n int constraint probe_gck_text check (query_to_xml('select probe_gr()', true, false, '') is not null));
        create function probe_gad(x xml default query_to_xml('select probe_gr()', true, false, '')) returns int language plpgsql as
          $$ begin return length(x::text); end $$;
        -- Review of 2c0c029b9: a trigger on a table with no foreign key and no parent (H-1), and a parent and a child of
        -- provider_keys (M-3). The rollback below removes them.
        create table probe_gdw (n int);
        create trigger probe_gdw_before before insert on probe_gdw for each row execute function probe_gtr();
        create table probe_kpar (like provider_keys);
        alter table provider_keys inherit probe_kpar;
        create table probe_kchi () inherits (provider_keys);`);
      const found = await blindRoutes(clean.db);
      const routes = [
        // the texts (implicitTexts(), T1 to T9)
        "policy probe_gpol on probe_gk reaches probe_g",                      // T1
        "constraint probe_gk_check on probe_gk reaches probe_g",              // T2
        "constraint probe_gx_excl on probe_gx reaches probe_g",
        "argument defaults of probe_gdef reaches probe_g",                    // T3
        "trigger probe_gc_before on probe_gc reaches probe_gr",               // T4: a foreign key action runs it
        "trigger probe_gtc_truncate on probe_gtc reaches probe_gr",           //     TRUNCATE ... CASCADE runs it
        "trigger probe_gchi_before on probe_gchi reaches probe_gr",           //     an inheritance child
        "trigger probe_gpp1_before on probe_gpp1 reaches probe_gr",           //     a partition
        "default of probe_gd.pid reaches probe_gr",                           // T5: a SET DEFAULT foreign key action runs it
        "generated column probe_gn.g reaches probe_g",                        //     a SET NULL foreign key action runs it
        "index probe_gx_excl reaches probe_g",                                // T6 (the exclusion constraint's expression)
        "index probe_gi_expr reaches probe_g", "index probe_gi_part reaches probe_g",
        "partition key of probe_gpk reaches probe_gki",                       // T7 (review of 3c4fc55f8, M-3)
        "view probe_gv reaches probe_gr", "materialized view probe_gmv reaches probe_g",   // T8
        "rule probe_grule on probe_gk reaches probe_g",                       // T9
        // review of 3c4fc55f8: seeds B, C, E, E2, E3, F, G
        "trigger probe_gtw_when on probe_gtw reaches probe_gr",               // B: a WHEN clause
        "trigger probe_gta_arg on probe_gta reaches probe_gr",                // C: an argument that the trigger function executes
        "policy probe_gpt_view on probe_gpt reaches probe_gr",                // E: a view in a policy
        "policy probe_gpt_text on probe_gpt reaches probe_gr",                // E2: a query text in a literal
        "policy probe_gpt_direct on probe_gpt reaches its own text",          // E3: the policy names provider_keys
        "constraint probe_gck_text on probe_gck reaches probe_gr",            // F: a query text in a literal
        "argument defaults of probe_gad reaches probe_gr",                    // G: a query text in a literal, plpgsql
        // review of 2c0c029b9
        "trigger probe_gdw_before on probe_gdw reaches probe_gr",             // H-1: no foreign key, no parent
        "parent of provider_keys probe_kpar", "child of provider_keys probe_kchi",   // M-3 (18)
        // the routes without text (the closed list of blindRoutes())
        "aggregate probe_gagg",                                               // 1
        "window function probe_gwin",                                         // 2
        "support function of probe_g2", "support function of probe_gsd",      // 3
        "operator ===",                                                       // 4
        "operator class support function probe_gcmp",                         // 5
        "access method probe_gam",                                            // 6
        "cast integer as probe_gcomp calls probe_gcast",                      // 7
        "domain probe_gdom",                                                  // 8
        "type function of probe_gbt",                                         // 9
        "range type function of probe_grng",                                  // 10
        "event trigger probe_gevt",                                           // 11
        "foreign table probe_gft", "foreign-data wrapper probe_gw",           // 12
        "transform for integer",                                              // 13
        "language probe_gl",                                                  // 14
        "text search parser probe_gprs", "text search template probe_gtmpl",  // 15
        "conversion probe_gconv",                                             // 16
        "statistics probe_gstx calls probe_g",                                // 17
        // a schema other than public (review of c683b85f1, M-1)
        "domain probe_gdom2", "argument defaults of probe_gdef2 reaches probe_g", "index probe_gi2_expr reaches probe_g",
      ];
      expect(routes.filter((k) => !found.includes(k))).toEqual([]);
      // A text that reaches no reader is not a report: the support function of probe_gsd is not in its argument default
      // (review of 3c4fc55f8, L-1), and the default 1 reaches nothing.
      expect(found.filter((k) => /probe_gsd/.test(k))).toEqual(["support function of probe_gsd"]);
    } finally {
      await clean.db.exec("rollback");
    }
  });
  it("the walk fails when god_acts_guard holds a sink that runs a text (its literals are skipped only while it has none)", async () => {
    for (const sink of ["execute 'select 1';", "perform query_to_xml('select 1', true, false, '');", "perform ts_stat('select 1');"]) {
      await clean.db.exec("begin");
      try {
        await clean.db.exec(`create or replace function god_acts_guard() returns trigger language plpgsql as $f$ begin ${sink} return new; end $f$`);
        await expect(reachable(clean.db, ["god_acts_guard"]), sink).rejects.toThrow(/god_acts_guard holds a sink that runs a text/);
      } finally {
        await clean.db.exec("rollback");
      }
    }
    expect(readers(await reachable(clean.db, ["god_acts_guard"]))).toEqual([]);
  });
});
