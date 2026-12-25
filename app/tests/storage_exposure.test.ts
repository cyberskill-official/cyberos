// storage-api-exposure-check (DEC-602): the platform gives anon and authenticated TRUNCATE on the storage tables. That is accepted
// while the API gateway serves no schema, view or routine through which a client can use it. scripts/storage-exposure.mjs finds a
// change of this condition: here in CI on config.toml and the migrated database, and in readonly-checks.mjs on a hosted database.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, withRollback, type Db } from "./db";
import { apiLists, configExposure, databaseExposure, routineReason, withoutComments, CONFIG_FILE, NOT_SEEN, PLATFORM_SCHEMAS, REVIEWED_ROUTINES } from "../scripts/storage-exposure.mjs";

const REMOTE = !!process.env.STAGING_DATABASE_URL;   // a real platform decides who holds TRUNCATE; the stand-in of tests/db.ts gives it
let db: Db;
beforeAll(async () => { db = await open(); });
afterAll(async () => { await db.close?.(); });

const SERVED = ["public", "graphql_public"];
const EXTRA = configExposure().searchPath;
const problems = async (schemas: string[] = SERVED) => (await databaseExposure(db, schemas, EXTRA)).problems;
/** The problems after `sql`, in a transaction that is undone. */
const after = async (sql: string, schemas?: string[]) => {
  let out: string[] = [];
  await withRollback(db, async () => { await db.exec(sql); out = await problems(schemas); });
  return out;
};

describe("config.toml: the schemas that the API serves", () => {
  it("the repository's file serves public and graphql_public, and the storage is in no list", () => {
    expect(configExposure()).toEqual({ schemas: SERVED, searchPath: ["public", "extensions"], problems: [] });
    expect(readFileSync(CONFIG_FILE, "utf8")).toMatch(/^\[api\]$/m);
  });
  it.each([
    ["in schemas", `[api]\nschemas = ["public", "storage"]`, "[api] schemas has the schema storage"],
    ["in a list of more than one line, with a comment", `[api]\nschemas = [\n  "public", # "x"\n  'storage',\n]`, "[api] schemas has the schema storage"],
    ["in the extra search path", `[api]\nschemas = ["public"]\nextra_search_path = ["public", "storage"]`, "[api] extra_search_path has the schema storage"],
    ["in the part of one hosted branch", `[api]\nschemas = ["public"]\n[remotes.staging.api]\nschemas = ["storage"]`, "[remotes.staging.api] schemas has the schema storage"],
    ["as a dotted key", `api.schemas = ["storage"]`, "[api] schemas has the schema storage"],
    ["as each schema", `[api]\nschemas = ["*"]`, "[api] schemas has the schema storage"],
  ])("the storage %s fails", (_what, toml, problem) => {
    expect(configExposure(toml).problems).toEqual([`config.toml: ${problem}`]);
  });
  it.each([
    ["no list", `[api]\nenabled = true`, "[api] does not declare schemas"],
    ["a value from the environment", `[api]\nschemas = ["env(SCHEMAS)"]`, "api.schemas is not a list of plain strings"],
    ["a string with an escape", `[api]\nschemas = ["\\u0073torage"]`, "api.schemas is not a list of plain strings"],
    ["an inline table", `api = { schemas = ["storage"] }`, "api is an inline table, which this check does not read"],
    ["an inline table of one hosted branch", `[api]\nschemas = ["public"]\n[remotes]\nstaging = { api = { schemas = ["storage"] } }`, "remotes.staging is an inline table, which this check does not read"],
    ["an inline table of each hosted branch", `api.schemas = ["public"]\nremotes = { staging = { api = { schemas = ["storage"] } } }`, "remotes is an inline table, which this check does not read"],
    ["a key with an escape", `[api]\nschemas = ["public"]\n"\\u0061"."b" = 1`, 'the key "\\u0061"."b" has an escape, which this check does not read'],
    ["a table with an escape", `[api]\nschemas = ["public"]\n["\\u0061pi"]\nx = 1`, 'the table "\\u0061pi" has an escape, which this check does not read'],
  ])("%s fails, because the check cannot read it", (_what, toml, problem) => {
    expect(configExposure(toml).problems).toEqual([`config.toml: ${problem}`]);
  });
  it("a commented line is not read", () => {
    expect(apiLists(`[api]\n# schemas = ["storage"]\nschemas = ["public"]`)).toEqual({ lists: [{ table: "api", key: "schemas", value: ["public"] }], problems: [] });
  });
});

describe("the database: what a client request can reach", () => {
  it("the migrated database passes, the accepted grant is there, and the check read the two routines and what they call", async () => {
    const r = await databaseExposure(db, configExposure().schemas, EXTRA);
    expect(r.problems).toEqual([]);
    if (!REMOTE) expect(r.holders).toEqual(expect.arrayContaining(["anon storage.objects", "authenticated storage.objects"]));
    expect(r.routines).toBeGreaterThanOrEqual(4);   // is_member_here, is_current_member, module_readable, module_state
  });
  it("the storage as a served schema or in the extra search path fails", async () => {
    const line = ["the schema storage is served or in the extra search path"];
    expect(await problems(["public", "storage"])).toEqual(line);
    expect((await databaseExposure(db, SERVED, ["public", "Storage"])).problems).toEqual(line);
  });
  // PGlite only: the platform gives no role of ours these schemas or the catalog
  it.skipIf(REMOTE)("the platform's own view of the storage, and an object of an extension in the extra search path, are not problems", async () => {
    expect(await after(`create schema if not exists realtime; create view realtime.probe_v as select id from storage.objects;`)).toEqual([]);
    const own = `create schema inside; create function inside.ext() returns void language plpgsql as $f$ begin execute 'select 1'; end $f$; grant execute on function inside.ext() to anon;`;
    const extension = `insert into pg_depend (classid, objid, objsubid, refclassid, refobjid, refobjsubid, deptype) select 'pg_proc'::regclass, 'inside.ext()'::regprocedure, 0, 'pg_extension'::regclass, oid, 0, 'e' from pg_extension limit 1;`;
    const look = async (sql: string) => { let out: string[] = []; await withRollback(db, async () => { await db.exec(sql); out = (await databaseExposure(db, SERVED, ["inside"])).problems; }); return out; };
    expect(await look(own)).toEqual(["inside.ext() is open to a client role: it runs dynamic SQL"]);
    expect(await look(own + extension)).toEqual([]);
  });

  const fn = (body: string, more = "") => `create function public.probe() returns void language plpgsql ${more} as $f$ begin ${body} end $f$; grant execute on function public.probe() to anon;`;
  it.each([
    ["names the storage", fn("delete from storage.objects;"), "its text names the schema storage"],
    ["has TRUNCATE on a name with no schema", fn("truncate objects;"), "its text has TRUNCATE"],
    ["runs dynamic SQL", fn("execute 'trun' || 'cate x';"), "it runs dynamic SQL"],
    ["has the storage in its search path", fn("delete from objects;", "set search_path = public, storage"), "its search path has the schema storage"],
    ["has a body of standard SQL", `create function public.probe() returns bigint language sql begin atomic select count(*) from storage.objects; end; grant execute on function public.probe() to anon;`, "its text names the schema storage"],
    // the platform gives no role of ours the language internal, so this case runs on PGlite only; the aggregate below runs on both
    ...(REMOTE ? [] : [["is in a language that the check does not read", `create function public.probe() returns integer language internal as 'pg_backend_pid'; grant execute on function public.probe() to anon;`, "its text cannot be read (language internal)"]]),
  ])("a routine of a client that %s fails", async (_what, sql, reason) => {
    expect(await after(sql)).toEqual([`public.probe() is open to a client role: ${reason}`]);
  });
  it("an aggregate of a client fails, because its text cannot be read", async () => {
    expect(await after(`create aggregate public.probe(integer) (sfunc = int4pl, stype = integer); grant execute on function public.probe(integer) to anon;`))
      .toEqual(["public.probe(integer) is open to a client role: its text cannot be read (an aggregate)"]);
  });
  it("the same routine fails also when no client role can execute it, because nobody reviewed it; one that names nothing passes", async () => {
    const inside = (body: string) => `create schema inside; ${fn(body).replaceAll("public.", "inside.")}`;
    expect(await after(inside("truncate storage.objects;"))).toEqual(["inside.probe() is not reviewed: its text names the schema storage"]);
    expect(await after(inside("truncate storage.objects;"), ["public", "inside"])).toEqual(["inside.probe() is open to a client role: its text names the schema storage"]);
    expect(await after(inside("execute 'select 1';"))).toEqual([]);   // no path of a client comes to it
    expect(await after(inside("execute 'select 1';"), ["public", "inside"])).toEqual(["inside.probe() is open to a client role: it runs dynamic SQL"]);
  });

  // the end of each path is a routine that only rule 2 finds: its text names nothing
  const hidden = `create schema inside; create function inside.empty_it() returns void language plpgsql as $f$ begin execute 'trun' || 'cate stor' || 'age.objects'; end $f$;`;
  const at = (via: string, name = "inside.empty_it()") => [`${name} (through ${via}) is open to a client role: it runs dynamic SQL`];
  it("a routine that a client's routine calls fails, also two steps away", async () => {
    expect(await after(`${hidden} create function inside.step() returns void language sql as 'select inside.empty_it()'; ${fn("perform inside.step();")}`)).toEqual(at("inside.step()"));
  });
  it("a word that is no call is not followed, and a call with a schema is the routine of that schema only", async () => {
    expect(await after(`${hidden} ${fn("raise notice 'empty_it';")}`)).toEqual([]);
    expect(await after(`${hidden} create function public.empty_it() returns void language sql as 'select 1'; ${fn("perform public.empty_it();")}`)).toEqual([]);
    expect(await after(`${hidden} ${fn(`perform "inside" . "empty_it" ();`)}`)).toEqual(at("public.probe()"));
  });
  it("each form of a call is followed: a quoted name, a schema with an upper-case letter, a comment, a routine of a row", async () => {
    const other = (name: string) => hidden.replace("inside.empty_it", name).replace("create schema inside;", `create schema inside; create schema "Inside";`);
    expect(await after(`${other(`inside."empty-it"`)} ${fn(`perform inside."empty-it"();`)}`)).toEqual(at("public.probe()", "inside.empty-it()"));
    expect(await after(`${other(`"Inside".gone`)} ${fn(`perform "Inside".gone();`)}`)).toEqual(at("public.probe()", "Inside.gone()"));
    expect(await after(`${hidden} ${fn("perform inside.empty_it /* a /* b */ */ (); -- x\n")}`)).toEqual(at("public.probe()"));
    expect(await after(`${hidden} ${fn("perform '--'; perform inside.empty_it();")}`)).toEqual(at("public.probe()"));
    expect(await after(`${hidden} create table inside.q (id int); create function inside.go(inside.q) returns int language plpgsql as $f$ begin perform inside.empty_it(); return 1; end $f$;
      ${fn("perform (x).go from (select null::inside.q as x) y;")}`)).toEqual(at("inside.go(inside.q)"));
  });
  it.each([
    ["query_to_xml", "perform query_to_xml('select inside.' || 'empty_it' || '()', false, false, '');", "it runs dynamic SQL"],
    ["ts_stat", "perform * from ts_stat('sel' || 'ect 1');", "it runs dynamic SQL"],
    ["a new search path", "perform set_config('search_path', 'stor' || 'age', true); delete from objects;", "it changes its search path"],
    ["a name with an escape", `delete from U&"\\0073torage".objects;`, "it has a name or a string with an escape, which this check does not read"],
  ])("a routine of a client that hides a name by %s fails", async (_what, body, reason) => {
    expect(await after(fn(body))).toEqual([`public.probe() is open to a client role: ${reason}`]);
  });
  it("a routine that a policy, a default, a view or a trigger of a client's table calls fails; a trigger only when a client can write", async () => {
    const table = `${hidden} create table public.probe_t (id int); grant select on public.probe_t to anon; revoke insert, update, delete, truncate on public.probe_t from anon, authenticated;`;
    const trg = `create function inside.on_write() returns trigger language plpgsql as $f$ begin perform inside.empty_it(); return new; end $f$; create trigger t before insert on public.probe_t for each row execute function inside.on_write();`;
    expect(await after(`${table} create policy p on public.probe_t for select using (inside.empty_it() is null);`)).toEqual(at("public.probe_t"));
    expect(await after(`${table} create view public.probe_v as select inside.empty_it() is null as x; grant select on public.probe_v to anon;`)).toEqual(at("public.probe_v"));
    expect(await after(`${table} ${trg}`)).toEqual([]);
    expect(await after(`${table} ${trg} grant insert on public.probe_t to anon;`)).toEqual(at("inside.on_write()"));
    expect(await after(`${table} ${trg} ${fn("insert into public.probe_t values (1);", "security definer")}`)).toEqual(at("inside.on_write()"));
  });
  // review of 74358662f, H-1: a relation that a routine or a policy uses is part of the path
  it("a relation that a client's routine or a policy uses is followed: a view, a default, and a cascade that starts a trigger", async () => {
    const view = `${hidden} create view inside.look as select inside.empty_it() is null as x;`;
    expect(await after(`${view} ${fn("perform x from inside.look;", "security definer")}`)).toEqual(at("inside.look"));
    expect(await after(`${view} create table public.probe_t (id int); grant select on public.probe_t to anon; create policy p on public.probe_t for select using (exists (select 1 from inside.look));`)).toEqual(at("inside.look"));
    expect(await after(`${hidden} create function inside.next() returns int language plpgsql as $f$ begin perform inside.empty_it(); return 1; end $f$; create table inside.t (id int default inside.next(), n int);
      ${fn("insert into inside.t (n) values (1);", "security definer")}`)).toEqual(at("inside.next()"));
    const family = `${hidden} create table public.probe_p (id int primary key); create table inside.child (p int references public.probe_p on delete cascade);
      create function inside.on_gone() returns trigger language plpgsql as $f$ begin perform inside.empty_it(); return old; end $f$; create trigger t after delete on inside.child for each row execute function inside.on_gone();
      revoke all on public.probe_p from anon, authenticated;`;
    expect(await after(`${family} ${fn("delete from public.probe_p;", "security definer")}`)).toEqual(at("inside.on_gone()"));
    expect(await after(`${family} grant select on public.probe_p to anon;`)).toEqual([]);
    expect(await after(`${family} grant select, delete on public.probe_p to anon;`)).toEqual(at("inside.on_gone()"));
  });
  // review of fd7e552ca, M-3, M-4 and L-4
  it("a double quote inside a string does not hide a name, and a dollar quote with a letter outside ASCII is a string", async () => {
    const view = `${hidden} create view inside.look as select inside.empty_it() is null as x;`;
    const read = `perform replace('a', '"', ''); perform x from inside.look; perform replace('a', '"', '');`;
    expect(await after(`${view} ${fn(read, "security definer")}`)).toEqual(at("inside.look"));
    expect(await after(`${hidden} ${fn(`perform '"', inside.empty_it(), lower('"');`)}`)).toEqual(at("public.probe()"));
    expect(withoutComments("$\u00e9$/*$\u00e9$ a")).toBe("$\u00e9$/*$\u00e9$ a");
    expect(await after(fn("perform $\u00e9$/*$\u00e9$; truncate storage.objects;"))).toEqual(["public.probe() is open to a client role: its text names the schema storage"]);
  });
  it("a quoted name with a special character is found after a double quote in a string, and a call after two dots is a call (review of 3398d8230, L-7)", async () => {
    const special = `${hidden} create view inside."lo-ok" as select inside.empty_it() is null as x;`;
    expect(await after(`${special} ${fn(`perform replace('a', '"', ''); perform x from inside."lo-ok"; perform replace('a', '"', '');`, "security definer")}`)).toEqual(at("inside.lo-ok"));
    expect(await after(`${hidden.replace("returns void", "returns int").replace("end $f$", "return 1; end $f$")} ${fn("for i in 1..inside.empty_it() loop null; end loop;")}`)).toEqual(at("public.probe()"));
  });
  it("a call that also names the database is followed (review of 23dacc5ac, L-9)", async () => {
    const [{ d }] = (await db.query<{ d: string }>("select current_database() as d")).rows;
    for (const call of [`${d}.inside.empty_it()`, `"${d}" . "inside" . "empty_it" ()`]) {
      expect(await after(`${hidden} ${fn(`perform ${call};`, "security definer")}`), call).toEqual(at("public.probe()"));
    }
  });
  it("the default of an argument is followed, also of a routine that a client's routine calls", async () => {
    const head = hidden.replaceAll("returns void", "returns int").replace("end $f$", "return 1; end $f$");
    expect(await after(`${head} create function public.probe(a int default inside.empty_it()) returns void language sql as 'select 1'; grant execute on function public.probe(int) to anon;`)).toEqual(at("public.probe(integer)"));
    expect(await after(`${head} create function inside.step(a int default inside.empty_it()) returns void language sql as 'select 1'; ${fn("perform inside.step();")}`)).toEqual(at("inside.step(integer)"));
  });
  it("the condition of a trigger, the trigger of a partition and of an heir, and an index are followed", async () => {
    const quiet = "revoke all on public.probe_t from anon, authenticated;", none = `create function inside.none() returns trigger language plpgsql as $f$ begin return new; end $f$;`;
    const go = `create function inside.on_write() returns trigger language plpgsql as $f$ begin perform inside.empty_it(); return new; end $f$;`;
    const seen = `create function inside.look(int) returns int immutable language plpgsql as $f$ begin perform inside.empty_it(); return 1; end $f$;`;
    const when = `${hidden} ${none} ${seen} create table public.probe_t (id int); ${quiet} create trigger t before insert on public.probe_t for each row when (inside.look(new.id) = 1) execute function inside.none();`;
    expect(await after(`${when} grant select on public.probe_t to anon;`)).toEqual([]);
    expect(await after(`${when} grant insert on public.probe_t to anon;`)).toEqual(at("inside.look(integer)"));
    const trigger = (t: string) => `create trigger t before insert or update on ${t} for each row execute function inside.on_write(); grant insert, update on public.probe_t to anon;`;
    expect(await after(`${hidden} ${go} create table public.probe_t (id int) partition by list (id); ${quiet} create table inside.part partition of public.probe_t default; ${trigger("inside.part")}`)).toEqual(at("inside.on_write()"));
    expect(await after(`${hidden} ${go} create table public.probe_t (id int); ${quiet} create table inside.heir () inherits (public.probe_t); ${trigger("inside.heir")}`)).toEqual(at("inside.on_write()"));
    expect(await after(`${hidden} ${seen} create table public.probe_t (id int); ${quiet} create index on public.probe_t (inside.look(id)); grant insert on public.probe_t to anon;`)).toEqual(at("inside.look(integer)"));
    expect(await after(`${hidden} ${seen} create table public.probe_t (id int) partition by list (inside.look(id)); ${quiet} grant insert on public.probe_t to anon;`)).toEqual(at("inside.look(integer)"));
  });
  it("a routine of each type that is called as a field is followed", async () => {
    expect(await after(`${hidden} create table inside.q (id int); create function inside.go(anyelement) returns int language plpgsql as $f$ begin perform inside.empty_it(); return 1; end $f$;
      ${fn("perform (x).go from (select null::inside.q as x) y;")}`)).toEqual(at("inside.go(anyelement)"));
  });
  it("a view of the storage fails: in a served schema, through a second view, and also when no client role can use it", async () => {
    const view = `create schema inside; create view inside.files as select id from storage.objects;`, open = `create view public.files as select id from inside.files;`;
    const own = "a rule of inside.files reads storage.objects";
    expect(await after(`${view} ${open} grant select on public.files to authenticated;`)).toEqual(["inside.files is open to a client role and gives storage.objects"]);
    expect(await after(`${view} ${open} revoke all on public.files from anon, authenticated;`)).toEqual([own]);
    expect(await after(`${view} ${fn("delete from inside.files;", "security definer")}`)).toEqual(["inside.files is open to a client role and gives storage.objects"]);
  });
  it("a policy and a rule that use the storage fail", async () => {
    const table = `create table public.probe_t (id int); revoke all on public.probe_t from anon, authenticated;`;
    const policy = `${table} create policy p on public.probe_t for select using (exists (select 1 from storage.objects));`;
    expect(await after(policy)).toEqual(["a policy of public.probe_t reads storage.objects"]);
    expect(await after(`${policy} grant select on public.probe_t to anon;`)).toEqual(["public.probe_t is open to a client role and gives storage.objects"]);
    expect(await after(`${table} create rule r as on insert to public.probe_t do instead delete from storage.objects;`)).toEqual(["a rule of public.probe_t reads storage.objects"]);
  });
  it("a schema of the extra search path is read as a served one, because GraphQL serves it", async () => {
    const files = `${hidden} create view inside.look as select inside.empty_it() is null as x; grant select on inside.look to anon;`;
    expect(await after(files)).toEqual([]);
    await withRollback(db, async () => { await db.exec(files); expect((await databaseExposure(db, SERVED, ["public", "inside"])).problems).toEqual(at("inside.look")); });
  });
  it("a reviewed routine fails when its text changes to one that empties a table; a trigger function is not started by a request", async () => {
    expect(await after(`create or replace function public.forbid_truncate() returns trigger language plpgsql as $f$ begin truncate drafts; return null; end $f$;`)).toEqual(["public.forbid_truncate() is not reviewed: its text has TRUNCATE"]);
    expect(await after(`create function public.probe_trg() returns trigger language plpgsql as $f$ begin execute 'select 1'; return null; end $f$; grant execute on function public.probe_trg() to anon;`)).toEqual([]);
  });
  // PGlite only: on a Supabase database the function belongs to supabase_admin, and the tests cannot change it
  it.skipIf(REMOTE)("a reviewed routine that calls the platform fails when its text names the storage, runs dynamic SQL or calls a hidden routine", async () => {
    const graphql = (body: string) => `create schema if not exists graphql_public; drop function if exists graphql_public.graphql(text, text, jsonb, jsonb);
      create function graphql_public.graphql("operationName" text default null, query text default null, variables jsonb default null, extensions jsonb default null) returns jsonb language plpgsql as $f$ begin ${body} return null; end $f$;
      grant execute on function graphql_public.graphql(text, text, jsonb, jsonb) to anon;`;
    const name = "graphql_public.graphql(text, text, jsonb, jsonb) is open to a client role:";
    expect(await after(graphql("return graphql.resolve(query);"))).toEqual([]);
    expect(await after(graphql("truncate storage.objects;"))).toEqual([`${name} its text names the schema storage`]);
    expect(await after(graphql("execute query;"))).toEqual([`${name} it runs dynamic SQL`]);
    expect(await after(`${hidden} ${graphql("perform inside.empty_it();")}`)).toEqual(at("graphql_public.graphql(text, text, jsonb, jsonb)"));
  });

  it("a setting of PostgREST in the database fails when it serves the storage; another schema there is read as a served one", async () => {
    // the role of the platform; the test database has none, and a real one has it
    const role = `do $d$ begin if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator; end if; end $d$;`;
    const set = (name: string, value: string) => `${role} alter role authenticator set pgrst.${name} = '${value}';`;
    expect((await after(set("db_schemas", "public, storage")))[0]).toBe("the setting pgrst.db_schemas of authenticator has the schema storage");
    expect(await after(set("db_extra_search_path", "public,storage"))).toEqual(["the setting pgrst.db_extra_search_path of authenticator has the schema storage"]);
    expect(await after(set("db_pre_config", "inside.config"))).toEqual(["the setting pgrst.db_pre_config of authenticator names a routine that can change the served schemas"]);
    expect(await after(`${hidden} ${set("db_pre_request", "inside.empty_it")}`)).toEqual(at("the setting pgrst.db_pre_request"));
    expect(await after(`create schema inside; ${fn("truncate storage.objects;").replaceAll("public.", "inside.")} ${set("db_schemas", "public,inside")}`))
      .toEqual(["inside.probe() is open to a client role: its text names the schema storage"]);
    expect(await after(`${hidden} create view inside.look as select inside.empty_it() is null as x; grant select on inside.look to anon; ${set("db_extra_search_path", "public,inside")}`)).toEqual(at("inside.look"));
    expect(await after(set("db_max_rows", "100"))).toEqual([]);
  });
});

describe("readonly-checks.mjs and the limits of the check", () => {
  it("the script runs both parts, fails on their problems and prints what it cannot see", () => {
    const script = readFileSync(join(__dirname, "..", "scripts", "readonly-checks.mjs"), "utf8");
    expect(script).toMatch(/const config = configExposure\(\);/);
    expect(script).toMatch(/databaseExposure\(client, config\.schemas, config\.searchPath\)/);
    expect(script).toMatch(/for \(const p of \[\.\.\.config\.problems, \.\.\.exposure\.problems\]\) \{.*problems\.push\(`storage and the API/);
    expect(script).toMatch(/for \(const n of NOT_SEEN\) console\.log\(/);
    expect(NOT_SEEN[0]).toMatch(/Exposed schemas/);
  });
  it("a reviewed routine has a reason, and each part of its text that the review accepted is in the text now", async () => {
    for (const [name, r] of Object.entries(REVIEWED_ROUTINES)) {
      expect(name).toMatch(/^[a-z_]+\.[a-z_]+\(.*\)$/); expect(r.reason).toMatch(/^[A-Z].{20,}\.$/);
      if (name.startsWith("public.")) {
        const { rows } = await db.query<{ t: string }>(`select prosrc as t from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname || '.' || p.proname || '(' || oidvectortypes(p.proargtypes) || ')' = $1`, [name]);
        for (const part of r.text ?? []) expect(rows[0]?.t, name).toContain(part);
      }
    }
    expect(PLATFORM_SCHEMAS).not.toContain("public");
    expect(routineReason({ object: "x.y()", body: "select 1 -- storage", config: "", language: "sql", aggregate: false })).toBeNull();
  });
  it("a comment is left out, and a string that looks like one is not", () => {
    expect(withoutComments("a -- b\nc /* d /* e */ f */ g")).toBe("a  \nc   g");
    expect(withoutComments("a '--' b \"/*\" c $t$ -- $t$ d")).toBe("a '--' b \"/*\" c $t$ -- $t$ d");
    expect(withoutComments("e'\\'--' x -- y")).toBe("e'\\'--' x  ");
    expect(withoutComments("'it''s -- x' -- y")).toBe("'it''s -- x'  ");
  });
});
