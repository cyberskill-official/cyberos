// The start schema and its proof (DEC-660, open item schema-squash; scripts/start-schema.mjs): two runs give the same bytes, the start
// schema of the real migrations gives an equal database, a planted difference of each kind that the comparison reads is found and named,
// and the installer works with a release that holds only the start schema.
import { PGlite } from "@electric-sql/pglite";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { main } from "../installer/cli.mjs";
import { keyFingerprint } from "../installer/entitlement.mjs";
import { releaseName, type Manifest } from "../installer/preflight.mjs";
import { buildSnapshot } from "../scripts/schema-snapshot.mjs";
import { FIXED_DAYS, FRESH, FRESH_EXPRESSIONS, MIGRATIONS_DIR, buildDatabase, compareCatalogs, compareLists, makeStartSchema, markFresh, readCatalog, readSource, type Catalog, type Rows } from "../scripts/start-schema.mjs";
import { PRIVILEGE_CATALOG } from "../supabase/privilege-catalog";
import { openLocalAt, seed } from "./db";
import { ENT_KEY, entitlementText } from "./installer/_entitlement";
import { archiveOf, makeSigner, release, sshsig } from "./installer/_release";
import { configFile, tmp, world } from "./installer/_world";

const dir = mkdtempSync(join(tmpdir(), "start-schema-"));
const migrations = readSource(MIGRATIONS_DIR);
let sql: string, fresh: string[], image: Blob, base: Catalog;

beforeAll(async () => {
  const made = await makeStartSchema(migrations);
  expect(made.differences).toEqual([]);
  sql = made.sql; fresh = made.fresh;
  const db = await buildDatabase("hosted", [{ name: "start", sql }]);
  image = await db.dumpDataDir("none"); await db.close();
  base = await planted("");
}, 300_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** The catalog of the start schema's database after one more change. Each call loads a copy of the same image. */
async function planted(change: string): Promise<Catalog> {
  const db = new PGlite({ loadDataDir: image });
  try { await db.exec(change); return await readCatalog(db); } finally { await db.close(); }
}

describe("the start schema of the real migrations", () => {
  it("has the same bytes in a second run", async () => {
    expect((await makeStartSchema(migrations)).sql).toBe(sql);
  }, 300_000);

  it("gives the same schema snapshot, read by the other tool of the repository", async () => {
    const one = join(dir, "one"); mkdirSync(one); writeFileSync(join(one, "0001_start_schema.sql"), sql);
    // the header names the files, and PostgreSQL prints a check with "between" another way after it reads its own text (settleChecks)
    const lines = (t: string) => t.split("\n").filter((l) => !l.startsWith("-- Migrations applied") && !/^ {2}CONSTRAINT \S+ CHECK /.test(l));
    expect(lines((await buildSnapshot(one)).text)).toEqual(lines((await buildSnapshot()).text));
  });

  it("names its source, holds no generated key, and holds the expressions of the migrations", () => {
    expect(sql).toContain(`${migrations.length} migrations make: ${migrations[0].name} to ${migrations.at(-1)!.name}`);
    expect(sql).toMatch(/insert into cyberos_private\.mcp_client_key \("id", "key"\) values\n {2}\('1', sha256\(uuid_send\(gen_random_uuid\(\)\) \|\| uuid_send\(gen_random_uuid\(\)\)\)\);/);
    for (const e of Object.values(FRESH_EXPRESSIONS).filter((x) => x !== "default")) expect(migrations.some((m) => m.sql.includes(e))).toBe(true);
    // each line of the two lists has its cell
    expect(fresh.map((f) => f.split("   in the row ")[0])).toEqual(Object.entries(FRESH_EXPRESSIONS).map(([c, e]) => `${c}: ${e}`).sort());
    for (const id of FIXED_DAYS) expect(base.rows.get(id.slice(0, id.lastIndexOf(".")))?.columns.map((c) => c.id), id).toContain(id);
  });
});

describe("a planted difference of each kind that the comparison reads is found and named", () => {
  it("finds nothing when nothing is planted", async () => { expect(compareCatalogs(base, await planted(""))).toEqual([]); });

  const users = "public.users", fn = "public.is_current_member(uuid, uuid)";
  it.each<[string, string, string]>([
    ["table (more)", "create table public.planted (id int)", "table public.planted: only the start schema has it"],
    ["table (less)", "drop table public.lessons cascade", "table public.lessons: the start schema does not have it"],
    ["table owner", `alter table ${users} owner to service_role`, "table public.users: owner: migrations postgres; start schema service_role"],
    ["table options", `alter table ${users} set (fillfactor = 50)`, "table public.users: options"],
    ["view", "create view public.planted as select 1 as n", "table public.planted: only the start schema has it"],
    ["column (more)", `alter table ${users} add column planted text`, "column public.users.planted: only the start schema has it"],
    ["column type", "alter table public.org_policy alter column id type bigint", "column public.org_policy.id: type: migrations integer; start schema bigint"],
    ["column default", "alter table public.org_policy alter column cap_usd set default 7", "column public.org_policy.cap_usd: default"],
    ["column not null", "alter table public.org_policy alter column cap_usd drop not null", "column public.org_policy.cap_usd: not_null: migrations true; start schema false"],
    ["type", "create type public.planted as enum ('a')", "type public.planted: only the start schema has it"],
    ["domain", "create domain public.planted as int check (value > 0)", "constraint planted_check on public.planted: only the start schema has it"],
    ["constraint (check)", "alter table public.org_policy add constraint planted check (cap_usd < 5)", "constraint planted on public.org_policy: only the start schema has it"],
    ["constraint (foreign key rule)", "alter table public.bootstrap_provenance drop constraint bootstrap_provenance_load_id_fkey, add constraint bootstrap_provenance_load_id_fkey foreign key (load_id) references public.bootstrap_loads(id)",
      "constraint bootstrap_provenance_load_id_fkey on public.bootstrap_provenance: deferrable: migrations true; start schema false"],
    ["constraint (validated)", "alter table public.decisions validate constraint decisions_team_label_shape", "constraint decisions_team_label_shape on public.decisions: validated: migrations false; start schema true"],
    ["index", `create index planted on ${users} (id)`, "index public.planted: only the start schema has it"],
    ["sequence options", "alter sequence public.proofs_seq_seq increment by 2", "sequence public.proofs_seq_seq: increment: migrations 1; start schema 2"],
    ["sequence owner column", "alter sequence public.proofs_seq_seq owned by none", "sequence public.proofs_seq_seq: owned_by"],
    ["sequence state", "select nextval('public.proofs_seq_seq')", "sequence public.proofs_seq_seq: is_called"],
    ["function (more)", "create function public.planted() returns int language sql as 'select 1'", "function public.planted(): only the start schema has it"],
    ["function body", "do $$ begin execute replace(pg_get_functiondef('public.trim_commit(text)'::regprocedure), '$function$', '$function$ '); end $$", "function public.trim_commit(text): body"],
    ["function owner", `alter function ${fn} owner to service_role`, "function public.is_current_member(uuid,uuid): owner"],
    ["function security definer", `alter function ${fn} security invoker`, "function public.is_current_member(uuid,uuid): security_definer: migrations true; start schema false"],
    ["function search_path", `alter function ${fn} set search_path = public, pg_temp`, "function public.is_current_member(uuid,uuid): settings"],
    ["function volatility", `alter function ${fn} volatile`, "function public.is_current_member(uuid,uuid): volatility"],
    ["trigger (more)", `create trigger planted before update on ${users} for each row execute function suppress_redundant_updates_trigger()`, "trigger planted on public.users: only the start schema has it"],
    ["trigger (off)", "alter table public.god_record disable trigger user", "trigger god_record_no_change on public.god_record: enabled: migrations A; start schema D"],
    ["row security", `alter table ${users} disable row level security`, "table public.users: row_security: migrations true; start schema false"],
    ["forced row security", `alter table ${users} force row level security`, "table public.users: forced_row_security"],
    ["policy (more)", `create policy planted on ${users} for select to anon using (true)`, "policy planted on public.users: only the start schema has it"],
    ["policy (rule)", "do $$ declare p record; begin select polname, polrelid::regclass as t into p from pg_policy where polrelid = 'public.users'::regclass order by 1 limit 1; execute format('alter policy %I on %s using (true)', p.polname, p.t); end $$",
      " on public.users: using: migrations"],
    ["policy of storage", "create policy planted on storage.objects for select to anon using (true)", "policy planted on storage.objects: only the start schema has it"],
    ["right on a table", "grant select on public.pairing_codes to anon", "table public.pairing_codes: rights of anon: migrations none; start schema select"],
    ["right with grant option", `grant select on ${users} to authenticated with grant option`, "table public.users: rights of authenticated: migrations select; start schema select*"],
    ["right on a column", "grant select (used_at) on public.pairing_codes to anon", "column public.pairing_codes.used_at: rights of anon"],
    ["right on a function", "grant execute on function public.trim_commit(text) to PUBLIC", "function public.trim_commit(text): rights of PUBLIC: migrations none; start schema execute"],
    ["right on a sequence", "grant usage on sequence public.proofs_seq_seq to anon", "sequence public.proofs_seq_seq: rights of anon"],
    ["right on a schema", "grant usage on schema cyberos_private to service_role", "schema cyberos_private: rights of service_role: migrations none; start schema usage"],
    ["right on a system function", "revoke execute on function pg_catalog.gen_random_uuid() from PUBLIC", "system object gen_random_uuid(): only the start schema has it"],
    ["owner of a system function", "alter function pg_catalog.gen_random_uuid() owner to anon", "system object gen_random_uuid(): only the start schema has it"],
    ["security definer of a system function", "alter function pg_catalog.pg_read_file(text) security definer", "system object pg_read_file(text): security_definer: migrations false; start schema true"],
    ["right on pg_catalog", "grant create on schema pg_catalog to anon", "system object schema pg_catalog: rights of anon: migrations none; start schema create"],
    ["right on information_schema", "revoke usage on schema information_schema from PUBLIC", "system object schema information_schema: rights of PUBLIC: migrations usage; start schema none"],
    ["right on a view of information_schema", "revoke select on information_schema.columns from PUBLIC", "system object information_schema.columns: rights of PUBLIC"],
    ["right on a system column", "grant select (rolpassword) on pg_catalog.pg_authid to anon", "system object column pg_authid.rolpassword: only the start schema has it"],
    ["right on a system type", "revoke usage on type pg_catalog.text from PUBLIC", "system object type text: only the start schema has it"],
    ["owner of a language", "alter language plpgsql owner to anon", "system object language plpgsql: owner: migrations postgres; start schema anon"],
    ["new function in pg_catalog", "create function pg_catalog.planted() returns int language sql as 'select 1'", "other object function pg_catalog.planted(): only the start schema has it"],
    ["new table in information_schema", "create table information_schema.planted (id int)", "other object table information_schema.planted: only the start schema has it"],
    ["domain over an array", "create domain public.planted as text[]", "type public.planted: only the start schema has it"],
    ["right on a row type", "grant usage on type public.users to anon", `table public.users: row_type_rights: migrations {"PUBLIC":"usage","postgres":"usage"}; start schema {"anon":"usage"`],
    ["toast options", "alter table public.journal set (toast.autovacuum_enabled = false)", `table public.journal: toast_options: migrations none; start schema ["autovacuum_enabled=false"]`],
    ["comment on the database", "do $$ begin execute format('comment on database %I is %L', current_database(), 'planted'); end $$", "start schema planted"],
    ["connection limit", "update pg_database set datconnlimit = 5 where datname = current_database()", "connection_limit: migrations -1; start schema 5"],
    ["default rights", "alter default privileges in schema public grant select on tables to anon", "default rights postgres, public, r: rights of anon: migrations none; start schema select"],
    ["extension", "drop extension plpgsql cascade", "extension plpgsql: the start schema does not have it"],
    ["row (more)", "insert into public.module_record_kinds (record_kind, module) values ('planted', 'sdd')", `row of public.module_record_kinds: only the start schema has {"module":"sdd","record_kind":"planted"}`],
    ["row (value)", "update public.org_policy set cap_usd = 5", "row of public.org_policy: the start schema does not have"],
    ["storage bucket", "update storage.buckets set public = true", "row of storage.buckets: only the start schema has"],
    ["comment", `comment on table ${users} is 'planted'`, "comment table public.users: only the start schema has it"],
    ["role", "create role planted login", "role planted: only the start schema has it"],
    ["role attribute", "alter role anon bypassrls", "role anon: attributes"],
    ["role password", "alter role anon password 'planted'", '"has_password":true'],
    ["role membership", "grant service_role to anon", "role anon: member_of"],
    ["setting", "alter role anon set statement_timeout = '1s'", "setting each database, anon: only the start schema has it"],
    ["publication", "create publication planted for table public.users", "other object publication planted: only the start schema has it"],
    ["statistics", `create statistics public.planted on id, email from ${users}`, "other object statistics object public.planted: only the start schema has it"],
    ["cast", "create cast (text as bytea) without function", "other object cast (pg_catalog.text AS pg_catalog.bytea): only the start schema has it"],
  ])("%s", async (_name, change, expected) => {
    expect(compareCatalogs(base, await planted(change)).join("\n")).toContain(expected);
  });

  it.each<[string, string, string, string]>([
    ["aggregate function", "create aggregate public.p(int) (sfunc = int4pl, stype = int, initcond = '0')", "create aggregate public.p(int) (sfunc = int4mi, stype = int, initcond = '0')", "function public.p(integer): aggregate: "],
    ["aggregate start value", "create aggregate public.p(int) (sfunc = int4pl, stype = int, initcond = '0')", "create aggregate public.p(int) (sfunc = int4pl, stype = int, initcond = '9')", "function public.p(integer): aggregate: "],
    ["domain over an array", "create domain public.p as text[]", "create domain public.p as text[] not null", "type public.p: not_null: migrations false; start schema true"],
    ["collation of an attribute", "create type public.p as (a text)", `create type public.p as (a text collate "C")`, `type public.p: attributes: migrations ["a text collate \\"default\\""]; start schema ["a text collate \\"C\\""]`],
    ["range", "create type public.p as range (subtype = text)", `create type public.p as range (subtype = text, collation = "C")`, "type public.p: range_of: "],
    ["materialized view with data", "create materialized view public.p as select 1 as n with no data", "create materialized view public.p as select 1 as n", "table public.p: populated: migrations false; start schema true"],
  ])("two objects of one name: %s", async (_name, one, two, expected) => {
    expect(compareCatalogs(await planted(one), await planted(two)).join("\n")).toContain(expected);
  });

  it("prints no byte of a key", async () => {
    const out = compareCatalogs(base, await planted("update cyberos_private.mcp_client_key set key = sha256('planted')")).join("\n");
    expect(out).toContain("row of cyberos_private.mcp_client_key: only the start schema has");
    expect(out).toMatch(/<bytes, SHA-256 [0-9a-f]{12}>/);
    expect(out).not.toContain("\\\\x");
  });
});

describe("fresh values", () => {
  const t = (...rows: unknown[][]): Rows => ({ columns: ["t.a", "t.b"].map((id) => ({ id, name: id.slice(2), type: "text" })), rows });
  it("marks only the cells that two builds make differently", () => {
    expect(markFresh("t", t(["x", "1"], ["y", "2"]), t(["y", "2"], ["x", "9"]))).toEqual([["x", FRESH], ["y", "2"]]);
    expect(markFresh("t", t(["x", "1"], ["x", "2"]), t(["x", "3"], ["x", "4"]))).toEqual([["x", FRESH], ["x", FRESH]]);
  });
  it("stops when it cannot pair the rows, or when their number is not the same", () => {
    expect(() => markFresh("t", t(["x", "1"], ["x", "2"]), t(["x", "1"], ["x", "4"]))).toThrow("t.b: some values are fresh and some are not");
    expect(() => markFresh("t", t(["x", "1"]), t())).toThrow("give 1 and 0 rows");
  });
});

describe("a value that two builds cannot prove stops the tool", () => {
  const one = (text: string) => [{ name: "0001_a.sql", sql: text }];
  const DAYS = "create table t (id int, ends_at timestamptz default now()); insert into t values (1, now() + interval '30 days');";
  // the two cases of the review: the column has a default, and the migration does not use it
  it.each([
    ["ends_at", DAYS],
    ["info", "create table t (id int, info jsonb default jsonb_build_object('at', now())); insert into t values (1, jsonb_build_object('at', now(), 'level', 'admin'));"],
  ])("write and compare stop at the fresh column %s that the list does not name", async (column, text) => {
    const message = `public.t.${column} holds a value that is new in each build. Read the migration that inserts it. Then name its expression in FRESH_EXPRESSIONS`;
    await expect(makeStartSchema(one(text))).rejects.toThrow(message);
    await expect(compareLists(one(text), one(text))).rejects.toThrow(message);
  });

  it("writes the expression that the list names, and gives it back with its row", async () => {
    const r = await makeStartSchema(one(DAYS), { fresh: { "public.t.ends_at": "now() + interval '30 days'" } });
    expect(r.differences).toEqual([]);
    expect(r.sql).toContain("(now() + interval '30 days', '1')");
    expect(r.fresh).toEqual([`public.t.ends_at: now() + interval '30 days'   in the row {"ends_at":"<fresh>","id":"1"}`]);
    await expect(makeStartSchema(one("create table t (k uuid); insert into t values (gen_random_uuid());"), { fresh: { "public.t.k": "default" } })).rejects.toThrow("public.t.k has no default");
  });

  it("stops at a day near today, and takes it as a constant when the list names the column", async () => {
    const text = `create table t (d date); insert into t values ('${new Date().toISOString().slice(0, 10)}');`;
    await expect(makeStartSchema(one(text))).rejects.toThrow("public.t.d holds a day near today. It can be the day of the run, which a second build on the same day does not show. Read the migration that inserts it. When the day is a constant there, name the column in FIXED_DAYS");
    expect((await makeStartSchema(one(text), { fixedDays: ["public.t.d"] })).differences).toEqual([]);
  });

  it("stops at an aggregate and names it", async () => {
    await expect(makeStartSchema(one("create aggregate p(int) (sfunc = int4pl, stype = int);"))).rejects.toThrow("function public.p(integer) is an aggregate: this tool writes no aggregate");
  });
});

// The last run of schema-squash gives a release with one migration, and its name is not "entitlement". The installer asks the database.
describe("the installer with a release that holds only the start schema", () => {
  const SIGNER = makeSigner(), START = "0900_start_schema", NEXT = "0901_next";
  const list = async (db: PGlite) => (await db.query<{ f: string }>(`select version || '_' || name || '.sql' as f from supabase_migrations.schema_migrations`)).rows.map((r) => r.f);
  async function run(db: PGlite, mode: "install" | "upgrade", names: string[], signer: string, extra: string[] = []) {
    const w = world(), d = tmp(), a = join(d, "sdd.tar.gz");
    w.io.signer = SIGNER.line; w.io.entitlementSigner = signer;
    w.io.connect = () => ({ connect: async () => {}, query: (q: string, params?: unknown[]) => db.query(q, params) as never, end: async () => {} });
    w.io.runCli = async (args, { cwd }) => {   // the stand-in for the Supabase CLI applies the staged files
      const staged = join(cwd, "supabase", "migrations"), applied = await list(db), pending = readdirSync(staged).sort().filter((f) => !applied.includes(f));
      if (args.includes("--dry-run")) return { status: 0, stdout: pending.map((f) => ` • ${f}`).join("\n") };
      for (const f of pending) {
        await db.exec(readFileSync(join(staged, f), "utf8"));
        await db.query("insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)", [f.slice(0, 4), f.slice(5, -4)]);
      }
      return { status: 0, stdout: "Finished supabase db push." };
    };
    const r = release({ migrations: names, edit: (x) => {
      x.files.set(`migrations/${START}.sql`, Buffer.from(sql));
      x.files.set("privilege-catalog.json", Buffer.from(JSON.stringify(PRIVILEGE_CATALOG) + "\n"));
      x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, b]) => ({ path, sha256: createHash("sha256").update(b).digest("hex"), size: b.length }));
    } });
    const bytes = archiveOf(r), report = join(d, `${mode}-report.json`);
    writeFileSync(a, bytes); writeFileSync(`${a}.sig`, sshsig(bytes, SIGNER));
    const code = await main([mode, "--archive", a, "--signature", `${a}.sig`, "--config", configFile(d), "--operator", "approver.synthetic@example.test", "--report", report,
      ...(mode === "upgrade" ? ["--target", releaseName(r.manifest as Manifest), "--backup", join(d, "backup"), ...extra] : [])], w.io);
    return { code, out: w.output(), steps: existsSync(report) ? (JSON.parse(readFileSync(report, "utf8")) as { steps: { step: string; result: string; detail: string }[] }).steps : [] };
  }

  // the database has the table from a push without the installer, so nothing made the id
  it("an upgrade of a database without an installation id stops and shows a new id, and then stores it", async () => {
    const db = await openLocalAt("0000");
    await db.exec("create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)");
    await db.exec(sql);
    await db.query("insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)", [START.slice(0, 4), START.slice(5)]);
    await seed(db);
    const ids = async () => (await db.query<{ id: string }>("select id::text as id from installation")).rows.map((r) => r.id);
    const one = await run(db, "upgrade", [START, NEXT], ENT_KEY.line);
    expect(one.code, one.out).not.toBe(0);
    const id = /The new installation id is ([0-9a-f-]{36})\. /.exec(one.out)?.[1];
    expect(id, one.out).toBeDefined();
    expect([await ids(), await list(db)]).toEqual([[], [`${START}.sql`]]);   // nothing was changed
    const two = await run(db, "upgrade", [START, NEXT], ENT_KEY.line, ["--installation-id", id!, "--entitlement", "core"]);
    expect(two.code, two.out).toBe(0);
    expect(await ids()).toEqual([id]);
  });

  it("an install stores an installation id, and an upgrade to a release with another key says that the modules turn off", async () => {
    const db = await openLocalAt("0000");
    await db.exec("create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)");
    const i = await run(db, "install", [START], ENT_KEY.line);
    expect(i.code, i.out).toBe(0);
    const ids = (await db.query<{ id: string }>("select id::text as id from installation")).rows;
    expect(ids).toHaveLength(1);
    expect(i.steps.find((s) => s.step === "installation id")).toMatchObject({ result: "ok", detail: expect.stringContaining(ids[0].id) });

    await db.query("insert into entitlement_signers (fingerprint, release) values ($1, 'test release')", [keyFingerprint(ENT_KEY.line)]);
    await db.query("select install_entitlement($1::jsonb, $2, 'installer')", [entitlementText({ id: ids[0].id }), keyFingerprint(ENT_KEY.line)]);
    await seed(db);   // the operator of an upgrade is an organization admin
    const u = await run(db, "upgrade", [START, NEXT], makeSigner("the later entitlement key").line);
    expect(u.code, u.out).toBe(0);
    expect(u.steps.find((s) => s.step === "entitlement key")).toMatchObject({ result: "ok", detail: expect.stringContaining("has a serial above 1") });
  });
});

describe("the command", () => {
  const list = join(dir, "list"), start = join(dir, "start.sql");
  const run = (...args: string[]) => spawnSync(process.execPath, [join(__dirname, "..", "scripts", "start-schema.mjs"), ...args], { encoding: "utf8" });
  beforeAll(() => {
    mkdirSync(list);
    writeFileSync(join(list, "0001_a.sql"), `create table t (id int generated always as identity primary key, at timestamptz not null default now(), n int check (n between 1 and 9 and n <> 5), note text default 'a\\b');
      create function f(x t) returns int language sql as $$ select x.n $$; create view v as select n from t;`);
    writeFileSync(join(list, "0002_b.sql"), "drop view v; alter table t add column s text generated always as (upper(note)) stored; alter table t enable row level security; create policy p on t using (n = 1);");
  });

  it("writes a file with exit code 0, and the comparison of the file gives exit code 0", () => {
    const w = run("write", "--migrations", list, "--out", start);
    expect(w.stderr).toBe(""); expect(w.status).toBe(0);
    expect(w.stdout).toContain("equal: 2 migrations (0001_a.sql to 0002_b.sql)");
    expect(run("compare", "--migrations", list, "--start", start).status).toBe(0);
  });

  it("gives exit code 1 and names the difference, and also for a folder with a migration after the start schema", () => {
    const after = join(dir, "after"); mkdirSync(after);
    writeFileSync(join(after, "0001_start.sql"), readFileSync(start)); writeFileSync(join(after, "0002_more.sql"), "drop policy p on t;");
    const c = run("compare", "--migrations", list, "--start", after);
    expect(c.status).toBe(1);
    expect(c.stderr).toContain("[bare] policy p on public.t: the start schema does not have it\n[hosted] policy p on public.t: the start schema does not have it\nNOT EQUAL: 2 differences");
  });

  it("finds a fixed value where the migrations make a fresh one", () => {
    const more = join(dir, "fresh"), fixed = join(dir, "fixed.sql"); mkdirSync(more);
    writeFileSync(join(more, "0001_a.sql"), "create table org_policy (id int primary key, updated_at timestamptz default now()); insert into org_policy (id) values (1);");
    writeFileSync(fixed, "create table org_policy (id int primary key, updated_at timestamptz default now()); insert into org_policy values (1, '2020-01-01');");
    const c = run("compare", "--migrations", more, "--start", fixed);
    expect(c.status).toBe(1);
    expect(c.stdout).toContain(`fresh values: 1. Compare each expression with the migration that inserts the row.\n  public.org_policy.updated_at: default   in the row {"id":"1","updated_at":"<fresh>"}`);
    expect(c.stderr).toContain(`row of public.org_policy: the start schema does not have {"id":"1","updated_at":"<fresh>"}`);
    writeFileSync(join(more, "0002_b.sql"), "create table u (k uuid); insert into u values (gen_random_uuid());");
    for (const args of [["write", "--out", join(dir, "none.sql")], ["compare", "--start", fixed]]) {
      const w = run(...args, "--migrations", more);
      expect(w.status).toBe(2);
      expect(w.stderr).toContain("public.u.k holds a value that is new in each build. Read the migration that inserts it.");
    }
    expect(existsSync(join(dir, "none.sql"))).toBe(false);
  });

  it("writes no file when the start schema is not equal", () => {
    const view = join(dir, "view"), out = join(dir, "view.sql"); mkdirSync(view);
    writeFileSync(join(view, "0001_a.sql"), "create view v as select 1 as n;");
    const w = run("write", "--migrations", view, "--out", out);
    expect(w.status).toBe(1); expect(w.stderr).toContain("table public.v: the start schema does not have it");
    expect(w.stderr).toContain("no file written"); expect(existsSync(out)).toBe(false);
  });

  it("gives exit code 2 for wrong arguments, a file that does not apply, and an output in the folder of the migrations", () => {
    const bad = join(dir, "bad.sql"); writeFileSync(bad, "create tabel t ();");
    const link = join(dir, "link.sql"); symlinkSync(join(list, "0002_b.sql"), link);
    const before = readdirSync(MIGRATIONS_DIR), text = readFileSync(join(list, "0002_b.sql"), "utf8");
    for (const [args, message] of [
      [[], "usage:"], [["write"], "usage:"], [["write", "--start", start], "usage:"], [["compare", "--start"], "usage:"],
      [["compare", "--migrations", list, "--start", bad], "bad.sql does not apply to an empty bare database"],
      [["compare", "--migrations", list, "--start", join(dir, "absent.sql")], "absent.sql"],
      [["write", "--migrations", list, "--out", join(list, "0003_c.sql")], "is in the folder of the migrations"],
      [["write", "--migrations", list, "--out", link], "is in the folder of the migrations"],
      [["write", "--migrations", list, "--out", join(MIGRATIONS_DIR, "0001_start.sql")], "is in the folder of the migrations"],
    ] as [string[], string][]) {
      const r = run(...args);
      expect(r.status, args.join(" ")).toBe(2); expect(r.stderr).toContain(message);
    }
    expect(readdirSync(MIGRATIONS_DIR)).toEqual(before); expect(readdirSync(list)).toEqual(["0001_a.sql", "0002_b.sql"]);
    expect(readFileSync(join(list, "0002_b.sql"), "utf8")).toBe(text);
  });
});
