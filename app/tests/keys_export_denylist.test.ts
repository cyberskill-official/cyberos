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

  /** Every function and view of public reachable from `roots` by name, with its body (comments removed). The walk follows every
   *  name in a body, also a name in a string literal: a literal can go to a helper that runs it (execute) or to a function that
   *  runs a query text (query_to_xml). The one literal it does not follow is a compared one (= 'god_delete', <> '...', != '...'):
   *  a compared value calls nothing (god_set_aside compares an act's operation with 'god_delete'). An escape string (E'...') is
   *  first read without its backslash escapes, so an escaped quote does not end it early and hide a call after it.
   *  The check of what a reached body names reads the whole body, its literals included. */
  async function reachable(db: Db, roots: string[]): Promise<Map<string, string>> {
    const defs = new Map<string, string>();
    for (const r of (await db.query<{ name: string; body: string }>(`select p.proname as name, string_agg(p.prosrc, E'\\n') as body from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' group by p.proname
      union all select viewname, definition from pg_views where schemaname = 'public'`)).rows)
      defs.set(r.name, r.body.replace(/--.*$/gm, ""));
    const seen = new Map<string, string>(); const todo = [...roots];
    while (todo.length) {
      const name = todo.pop()!;
      if (seen.has(name) || !defs.has(name)) continue;
      const body = defs.get(name)!; seen.set(name, body);
      const plain = body.replace(/\b[eE]'((?:[^'\\]|\\[\s\S]|'')*)'/g, (_, s: string) => `'${s.replace(/\\[\s\S]/g, " ")}'`);
      const code = plain.replace(/(=|<>|!=)\s*'(?:[^']|'')*'/g, "$1 ''");
      for (const w of new Set(code.match(/\b[a-z_][a-z0-9_]*\b/g) ?? [])) if (defs.has(w) && !seen.has(w)) todo.push(w);
    }
    return seen;
  }
  const BUILDER_FUNCTIONS = ["export_task_bundle", "export_project_archive", "trace_revision", "handoff_source", "record_handoff", "handoff_files",
    "projection_source", "record_projection", "projection_files", "export_snapshot", "record_export_run"];
  it("no database function or view a builder reaches names provider_keys or the secret function; the declared list is the one exception", async () => {
    const seen = await reachable(clean.db, BUILDER_FUNCTIONS);
    for (const f of BUILDER_FUNCTIONS) expect(seen.has(f), f).toBe(true);
    expect(seen.size).toBeGreaterThan(BUILDER_FUNCTIONS.length);   // helpers are followed (membership, replay, maintenance_guard...)
    expect([...seen].filter(([name, body]) => name !== "export_excluded_tables" && /\bprovider_keys\b|provider_key_secret/.test(body)).map(([n]) => n)).toEqual([]);
    expect(seen.get("export_excluded_tables")).toMatch(/^\s*select array\['provider_keys'\]\s*$/);   // names the table only to leave it out
    expect((await clean.db.query(`select export_excluded_tables() as t`)).rows).toEqual([{ t: ["provider_keys"] }]);
  });
  it("the same walk finds the key functions that do read the table (the check is not blind)", async () => {
    const seen = await reachable(clean.db, ["save_provider_key", "provider_key_secret"]);
    expect([...seen].filter(([, body]) => /\bprovider_keys\b/.test(body)).map(([n]) => n)).toEqual(expect.arrayContaining(["save_provider_key", "provider_key_secret"]));
    // seeded leaks that call by a name in a literal (review of 2d9270e22, M-A): (c) a builder gives 'select probe_leak()' to a
    // helper that runs it; (d) query_to_xml runs the literal; (e) an escape string with an escaped quote and a '= ' in it is
    // followed by a real call. The walk must reach probe_leak, which reads the table, from each of them.
    const probes = ["probe_builder_c", "probe_builder_d", "probe_builder_e"];
    await clean.db.exec(`
      create function probe_leak() returns bigint language sql as $$ select count(*) from provider_keys $$;
      create function probe_run(q text) returns void language plpgsql as $$ begin execute q; end $$;
      create function probe_builder_c() returns void language plpgsql as $$ begin perform probe_run('select probe_leak()'); end $$;
      create function probe_builder_d() returns xml language sql as $$ select query_to_xml('select probe_leak()', true, false, '') $$;
      create function probe_builder_e(v text) returns void language plpgsql as $$
        begin if v = E'a\\' = ' then null; end if; perform probe_leak(); if v = 'z' then null; end if; end $$;`);
    try {
      for (const p of probes) expect((await reachable(clean.db, [p])).has("probe_leak"), p).toBe(true);
    } finally {
      await clean.db.exec(`drop function ${probes.map((p) => (p === "probe_builder_e" ? `${p}(text)` : `${p}()`)).join(", ")}, probe_run(text), probe_leak()`);
    }
  });
});
