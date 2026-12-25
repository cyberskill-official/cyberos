// storage-api-exposure-check (DEC-602): the platform gives anon and authenticated TRUNCATE on the storage tables. That is accepted
// while the API gateway serves no schema, view or routine through which a client can use it. scripts/storage-exposure.mjs finds a
// change of this condition: here in CI on config.toml and the migrated database, and in readonly-checks.mjs on a hosted database.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, withRollback, type Db } from "./db";
import { apiLists, configExposure, databaseExposure, routineReason, CONFIG_FILE, NOT_SEEN, REVIEWED_ROUTINES } from "../scripts/storage-exposure.mjs";

const REMOTE = !!process.env.STAGING_DATABASE_URL;   // a real platform decides who holds TRUNCATE; the stand-in of tests/db.ts gives it
let db: Db;
beforeAll(async () => { db = await open(); });
afterAll(async () => { await db.close?.(); });

const SERVED = ["public", "graphql_public"];
const problems = async (schemas: string[] = SERVED) => (await databaseExposure(db, schemas)).problems;
/** The problems after `sql`, in a transaction that is undone. */
const after = async (sql: string, schemas?: string[]) => {
  let out: string[] = [];
  await withRollback(db, async () => { await db.exec(sql); out = await problems(schemas); });
  return out;
};

describe("config.toml: the schemas that the API serves", () => {
  it("the repository's file serves public and graphql_public, and the storage is in no list", () => {
    expect(configExposure()).toEqual({ schemas: SERVED, problems: [] });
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
  ])("%s fails, because the check cannot read it", (_what, toml, problem) => {
    expect(configExposure(toml).problems).toEqual([`config.toml: ${problem}`]);
  });
  it("a commented line is not read", () => {
    expect(apiLists(`[api]\n# schemas = ["storage"]\nschemas = ["public"]`)).toEqual({ lists: [{ table: "api", key: "schemas", value: ["public"] }], problems: [] });
  });
});

describe("the database: what a client request can reach", () => {
  it("the migrated database passes, the accepted grant is there, and the check read the two routines and what they call", async () => {
    const r = await databaseExposure(db, configExposure().schemas);
    expect(r.problems).toEqual([]);
    if (!REMOTE) expect(r.holders).toEqual(expect.arrayContaining(["anon storage.objects", "authenticated storage.objects"]));
    expect(r.routines).toBeGreaterThanOrEqual(4);   // is_member_here, is_current_member, module_readable, module_state
  });
  it("the storage as a served schema fails: its table and its routine are open to a client", async () => {
    expect(await problems(["public", "storage"])).toEqual(expect.arrayContaining(["storage.objects is open to a client role and gives storage.objects"]));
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
  it("the same routine passes when no client role can execute it, and when its schema is not served", async () => {
    const closed = fn("truncate storage.objects;").replace("to anon", "to service_role");
    expect(await after(`${closed} revoke execute on function public.probe() from public, anon, authenticated;`)).toEqual([]);
    expect(await after(`create schema inside; ${fn("truncate storage.objects;").replaceAll("public.", "inside.")}`)).toEqual([]);
    expect(await after(`create schema inside; ${fn("truncate storage.objects;").replaceAll("public.", "inside.")}`, ["public", "inside"]))
      .toEqual(["inside.probe() is open to a client role: its text names the schema storage"]);
  });

  const hidden = `create schema inside; create function inside.empty_it() returns void language sql as 'truncate storage.objects';`;
  const at = (via: string) => [`inside.empty_it() (through ${via}) is open to a client role: its text names the schema storage`];
  it("a routine that a client's routine calls fails, also two steps away", async () => {
    expect(await after(`${hidden} create function inside.step() returns void language sql as 'select inside.empty_it()'; ${fn("perform inside.step();")}`)).toEqual(at("inside.step()"));
  });
  it("a word that is no call is not followed, and a call with a schema is the routine of that schema only", async () => {
    expect(await after(`${hidden} ${fn("raise notice 'empty_it';")}`)).toEqual([]);
    expect(await after(`${hidden} create function public.empty_it() returns void language sql as 'select 1'; ${fn("perform public.empty_it();")}`)).toEqual([]);
    expect(await after(`${hidden} ${fn(`perform "inside" . "empty_it" ();`)}`)).toEqual(at("public.probe()"));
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
  it("a view of the storage in a served schema fails, also through a second view; it passes when no client role can use it", async () => {
    const view = `create schema inside; create view inside.files as select id from storage.objects; create view public.files as select id from inside.files;`;
    expect(await after(`${view} grant select on public.files to authenticated;`)).toEqual(["public.files is open to a client role and gives storage.objects"]);
    expect(await after(`${view} revoke all on public.files from anon, authenticated;`)).toEqual([]);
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
    expect(await after(set("db_max_rows", "100"))).toEqual([]);
  });
});

describe("readonly-checks.mjs and the limits of the check", () => {
  it("the script runs both parts, fails on their problems and prints what it cannot see", () => {
    const script = readFileSync(join(__dirname, "..", "scripts", "readonly-checks.mjs"), "utf8");
    expect(script).toMatch(/const config = configExposure\(\);/);
    expect(script).toMatch(/databaseExposure\(client, config\.schemas\)/);
    expect(script).toMatch(/for \(const p of \[\.\.\.config\.problems, \.\.\.exposure\.problems\]\) \{.*problems\.push\(`storage and the API/);
    expect(script).toMatch(/for \(const n of NOT_SEEN\) console\.log\(/);
    expect(NOT_SEEN[0]).toMatch(/Exposed schemas/);
  });
  it("a reviewed routine has a reason, and a text that names nothing of the storage has no finding", () => {
    for (const [name, reason] of Object.entries(REVIEWED_ROUTINES)) { expect(name).toMatch(/^[a-z_]+\.[a-z_]+\(.*\)$/); expect(reason.length).toBeGreaterThan(20); }
    expect(routineReason({ body: "select 1", config: "", language: "sql", aggregate: false })).toBeNull();
  });
});
