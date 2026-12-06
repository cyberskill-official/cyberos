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
  it("the recovery export's and the backup's manifests list every table but provider_keys (export_excluded_tables)", () => {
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

  /** One left-to-right pass over a function or view body. It drops a "--" comment and a block comment that are outside a
   *  literal. Block comments can nest. It keeps the text of each literal: a single-quoted string, an escape string (E'...',
   *  with backslash escapes) and a dollar-quoted string ($$...$$ or $tag$...$tag$). It writes each literal as '<text>'. In that
   *  text, each quote and each escaped character becomes a space, so a literal cannot look like a second literal. It keeps a
   *  double-quoted name as it is. It returns the result in lower case. */
  function lex(src: string): string {
    const word = (ch: string | undefined) => ch !== undefined && /[A-Za-z0-9_$]/.test(ch);
    let out = ""; let i = 0; const n = src.length;
    while (i < n) {
      const c = src[i]; const d = src[i + 1];
      if (c === "-" && d === "-") { const e = src.indexOf("\n", i); i = e < 0 ? n : e; out += " "; continue; }
      if (c === "/" && d === "*") {
        let depth = 1; i += 2;
        while (i < n && depth > 0) {
          if (src.startsWith("/*", i)) { depth++; i += 2; } else if (src.startsWith("*/", i)) { depth--; i += 2; } else i++;
        }
        out += " "; continue;
      }
      const escape = (c === "e" || c === "E") && d === "'" && !word(src[i - 1]);
      if (c === "'" || escape) {
        i += escape ? 2 : 1; let s = "";
        while (i < n) {
          if (escape && src[i] === "\\") { s += " "; i += 2; continue; }
          if (src[i] === "'") { if (src[i + 1] === "'") { s += " "; i += 2; continue; } i++; break; }
          s += src[i++];
        }
        out += `'${s}'`; continue;
      }
      const tag = c === "$" && !word(src[i - 1]) ? /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(src.slice(i, i + 65))?.[0] : undefined;
      if (tag) {
        const e = src.indexOf(tag, i + tag.length); const end = e < 0 ? n : e;
        out += `'${src.slice(i + tag.length, end).replace(/'/g, " ")}'`; i = e < 0 ? n : end + tag.length; continue;
      }
      if (c === '"') {
        let j = i + 1;
        while (j < n && !(src[j] === '"' && src[j + 1] !== '"')) j += src[j] === '"' ? 2 : 1;
        out += src.slice(i, j + 1); i = j + 1; continue;
      }
      out += c; i++;
    }
    return out.toLowerCase();
  }

  /** The functions and views that `roots` reach, each with its body as lex() gives it.
   *  What the walk does:
   *  - It reads the functions of every schema but pg_catalog and information_schema. It also reads each trigger function.
   *  - It takes a function's body from prosrc. When prosrc is empty (a BEGIN ATOMIC body), it takes pg_get_functiondef.
   *  - It follows every name in a body that is the name of a function or view. A name in a literal counts too: a literal can go
   *    to a helper that runs it (execute) or to a function that runs a query text (query_to_xml).
   *  - When a body writes to a table (insert into, update, delete from, merge into, truncate), it also follows the trigger
   *    functions of that table and reads the default expressions of its columns.
   *  - It skips one compared literal, by name: in god_set_aside, the text = 'god_delete'. There god_set_aside compares an act's
   *    operation with that value. The comparison calls nothing. This is the same kind of named exception as
   *    export_excluded_tables in the check below.
   *  What the walk does not do:
   *  - It does not follow a name that a body builds at run time. An example is format('select %I()', 'probe' || '_leak').
   *    No static walk can follow such a name.
   *  - It does not read pg_catalog or information_schema. It does not read rewrite rules or policies.
   *  - It follows a name by its text only. It does not resolve overloads, schemas or search_path. Thus it can follow more
   *    functions than a call reaches. It finds a table's triggers and column defaults by the table name only, for the same
   *    reason. */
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
    const ident = String.raw`(?:"[^"]+"|[a-z_][a-z0-9_$]*)`;
    const writes = new RegExp(String.raw`\b(?:insert\s+into|update|delete\s+from|merge\s+into|truncate(?:\s+table)?)\s+(?:only\s+)?(${ident}(?:\s*\.\s*${ident})?)`, "g");
    const seen = new Map<string, string>(); const todo = [...roots.map((r) => r.toLowerCase())];
    const follow = (text: string) => {
      for (const w of new Set(text.match(/\b[a-z_][a-z0-9_]*\b/g) ?? [])) if (defs.has(w) && !seen.has(w)) todo.push(w);
      for (const m of text.matchAll(writes)) {
        const tbl = m[1].split(".").pop()!.trim().replace(/"/g, "");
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
  /** The reached functions whose body names provider_keys or the secret function, but export_excluded_tables. */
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
    // Seeded leaks. Each seed is a builder function that reaches a read of provider_keys. A seed with `leak` reaches probe_leak,
    // which reads the table. A seed without `leak` names the table in its own body. For each seed, the walk must reach a
    // function that the check reports. Reviews of 2d9270e22 (M-A) and bf7a7daff (M-1, M-2, M-3, L-4) found these routes.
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
    ];
    await clean.db.exec("begin");
    try {
      await clean.db.exec(`
        create function probe_leak() returns bigint language sql as $$ select count(*) from provider_keys $$;
        create function probe_run(q text) returns void language plpgsql as $$ begin execute q; end $$;
        create table probe_t (id int);
        create function probe_trigger() returns trigger language plpgsql as $$ begin perform probe_leak(); return new; end $$;
        create trigger probe_t_before before insert on probe_t for each row execute function probe_trigger();
        create table probe_d (n bigint default probe_leak());`);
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
});
