// The condition of DEC-602 (storage-api-exposure-check). The platform gives anon and authenticated the privilege TRUNCATE on the
// tables of the schema storage, and no migration can take it away: supabase_storage_admin owns the tables and made the grant. The
// privilege is accepted, because the API gateway does not serve the schema storage and has no command that empties a table. This
// module finds a change of that condition. readonly-checks.mjs runs it on a database, and tests/storage_exposure.test.ts runs it in CI.
//
// What it reads
//   - supabase/config.toml: the schemas that the API serves, and the extra search path.
//   - the settings pgrst.* that a database keeps for a role or for the database, which PostgREST reads over its own configuration.
//   - each view, materialized view and foreign table of a served schema that a client role can use and that reads the storage.
//   - each routine that a client request can start: a routine of a served schema that a client role can execute, a routine that a
//     policy, a default, a constraint, a view or a trigger of a client's relation calls, and each routine that one of these names.
//     A routine fails when its text names the schema storage or TRUNCATE, when it runs dynamic SQL, when its search path has the
//     schema storage, or when its text cannot be read (a language other than SQL and PL/pgSQL).
// The reading is by words and not by meaning, so it can fail for a routine that does no harm, for example for a comment that names
// the storage. Then a person looks at the routine and adds it to REVIEWED_ROUTINES with the reason.
//
// What it cannot see: see NOT_SEEN.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CONFIG_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "config.toml");

/** What the check cannot see on a hosted project. readonly-checks.mjs prints each line. */
export const NOT_SEEN = Object.freeze([
  "The schemas that a hosted project serves. They are a setting of the project (dashboard, Data API settings, \"Exposed schemas\"), and the database does not hold them. config.toml is the setting of the repository, and a person can change the project without it. Look at the setting: it must be public and graphql_public, and the extra search path must not have storage.",
  "The other services of the project, for example the Storage API and an Edge Function. They have their own roles and their own code.",
  "A routine that is called only through an operator, a cast, a type or an extension.",
  "A routine that only service_role can execute. The server of the application holds that key, and a client does not.",
]);

/** Routines that a person looked at, with the reason. Key: schema.name(argument types). */
export const REVIEWED_ROUTINES = Object.freeze({
  "graphql_public.graphql(text, text, jsonb, jsonb)": "the platform's entry of pg_graphql: it has no operation that empties a table, and it serves only the schemas of the search path, which this check reads",
});

const CLIENT_ROLES = ["anon", "authenticated"];

/** The value of a TOML array of strings, from the text after the "=", or null when it is not one. */
function stringArray(text) {
  const out = [];
  let i = 0;
  const skip = () => { for (;;) { while (/\s/.test(text[i] ?? "")) i++; if (text[i] !== "#") return; while (i < text.length && text[i] !== "\n") i++; } };
  if (text[i] !== "[") return null;
  i++;
  for (;;) {
    skip();
    if (text[i] === "]") return out;
    const m = /^(?:"([^"\\\n]*)"|'([^'\n]*)')/.exec(text.slice(i));   // a string with an escape is not read: it fails closed
    if (!m) return null;
    out.push(m[1] ?? m[2]); i += m[0].length;
    skip();
    if (text[i] === ",") i++; else if (text[i] !== "]") return null;
  }
}

/** The API lists of a config.toml: one entry for [api] and one for each [remotes.<name>.api].
 *  { lists: [{ table, key, value }], problems }. A form that this reader does not know is a problem, never a pass. */
export function apiLists(toml) {
  const lists = [], problems = [];
  const lines = toml.split("\n");
  let table = "", at = 0;
  for (const line of lines) {
    const start = at; at += line.length + 1;
    const head = /^\s*\[\[?\s*([^\]]*?)\s*\]/.exec(line);
    if (head) { table = head[1].replace(/["'\s]/g, ""); continue; }
    const kv = /^\s*([A-Za-z0-9_."' -]+?)\s*=\s*/.exec(line);
    if (!kv) continue;
    const path = [table, kv[1].replace(/["'\s]/g, "")].filter(Boolean).join(".");
    const m = /^((?:.*\.)?api)\.(schemas|extra_search_path)$/.exec(path);
    if (!m) {
      if (/^(?:.*\.)?api$/.test(path)) problems.push(`config.toml: ${path} is an inline table, which this check does not read`);
      continue;
    }
    const value = stringArray(toml.slice(start + kv[0].length));
    if (!value || value.some((v) => /^env\(/.test(v))) problems.push(`config.toml: ${path} is not a list of plain strings`);
    else lists.push({ table: m[1], key: m[2], value });
  }
  if (!lists.some((l) => l.table === "api" && l.key === "schemas") && problems.length === 0) problems.push("config.toml: [api] does not declare schemas");
  return { lists, problems };
}

const hasStorage = (schemas) => schemas.some((s) => { const n = s.trim().replace(/^"|"$/g, "").toLowerCase(); return n === "storage" || n === "*"; });
const splitList = (v) => v.split(",").map((s) => s.trim().replace(/^"|"$/g, "")).filter(Boolean);

/** The problems of config.toml, and the schemas it serves. */
export function configExposure(toml = readFileSync(CONFIG_FILE, "utf8")) {
  const { lists, problems } = apiLists(toml);
  const out = [...problems];
  for (const l of lists) if (hasStorage(l.value)) out.push(`config.toml: [${l.table}] ${l.key} has the schema storage`);
  return { schemas: [...new Set(lists.filter((l) => l.key === "schemas").flatMap((l) => l.value))], problems: out };
}

const ROUTINES_SQL = `
  select p.oid::int as oid, n.nspname as schema, p.proname as name,
         n.nspname || '.' || p.proname || '(' || oidvectortypes(p.proargtypes) || ')' as object,
         l.lanname as language, coalesce(nullif(p.prosrc, ''), pg_get_function_sqlbody(p.oid), '') as body,
         coalesce(array_to_string(p.proconfig, E'\\n'), '') as config, p.prokind = 'a' as aggregate,
         has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') as client
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
  where n.nspname not in ('pg_catalog', 'information_schema')`;

// The relations of a served schema that a client role can use, and if the role can write to them. $1: the served schemas.
const CLIENT_RELATIONS = `
  select c.oid, c.relkind, n.nspname || '.' || c.relname as object, bool_or(p.priv <> 'SELECT') as writes
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join unnest(array['anon', 'authenticated']) r(role) cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p(priv)
  where n.nspname = any($1::text[]) and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and (has_table_privilege(r.role, c.oid, p.priv) or (p.priv <> 'DELETE' and has_any_column_privilege(r.role, c.oid, p.priv)))
  group by c.oid, c.relkind, n.nspname, c.relname`;

// Each relation that a client reaches through the relations above: a view reads the relations and the views of its rule.
const REACHED_RELATIONS = `
  with recursive client as (${CLIENT_RELATIONS}), reached(oid, via, writes) as (
    select oid, object, writes from client
    union
    select d.refobjid, r.via, r.writes from reached r join pg_rewrite w on w.ev_class = r.oid
      join pg_depend d on d.classid = 'pg_rewrite'::regclass and d.objid = w.oid and d.refclassid = 'pg_class'::regclass and d.refobjid <> r.oid)`;

const STORAGE_RELATIONS_SQL = `${REACHED_RELATIONS}
  select distinct r.via, n.nspname || '.' || c.relname as object from reached r join pg_class c on c.oid = r.oid join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'storage' or c.relkind = 'f' order by 1, 2`;

// The routines that the catalog ties to a reached relation: its policies, defaults, constraints and rules, and its triggers when a
// client can write.
const TIED_ROUTINES_SQL = `${REACHED_RELATIONS}
  select distinct d.refobjid::int as oid, r.via from reached r join pg_depend d on d.refclassid = 'pg_proc'::regclass and (
       (d.classid = 'pg_policy'::regclass and d.objid in (select oid from pg_policy where polrelid = r.oid))
    or (d.classid = 'pg_attrdef'::regclass and d.objid in (select oid from pg_attrdef where adrelid = r.oid))
    or (d.classid = 'pg_constraint'::regclass and d.objid in (select oid from pg_constraint where conrelid = r.oid))
    or (d.classid = 'pg_rewrite'::regclass and d.objid in (select oid from pg_rewrite where ev_class = r.oid)))
  union
  select t.tgfoid::int, r.via from reached r join pg_trigger t on t.tgrelid = r.oid where r.writes and not t.tgisinternal`;

const TRIGGERS_SQL = `
  select c.relname as relation, t.tgfoid::int as oid from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal`;

/** The settings of PostgREST that the database keeps (alter role authenticator set pgrst.db_schemas = ...). */
const SETTINGS_SQL = `
  select coalesce(r.rolname, 'each role') as role, s.setting from pg_db_role_setting d left join pg_roles r on r.oid = d.setrole
    cross join unnest(d.setconfig) s(setting)
  where (d.setdatabase = 0 or d.setdatabase = (select oid from pg_database where datname = current_database())) and s.setting ilike 'pgrst.%'
  order by 1, 2`;

/** Why a routine can reach the storage, or null. */
export function routineReason(r) {
  const words = new Set((r.body.toLowerCase().match(/[a-z_][a-z0-9_$]*/g) ?? []));
  if (/^search_path=.*\bstorage\b/im.test(r.config)) return "its search path has the schema storage";
  if (r.aggregate || !["sql", "plpgsql"].includes(r.language)) return `its text cannot be read (${r.aggregate ? "an aggregate" : `language ${r.language}`})`;
  if (words.has("storage")) return "its text names the schema storage";
  if (words.has("truncate")) return "its text has TRUNCATE";
  if (words.has("execute")) return "it runs dynamic SQL";
  return null;
}

/** The condition of DEC-602 on a database. `db` has query(sql, params), and nothing is written. The result:
 *  schemas   the served schemas that the check read
 *  holders   the client roles that hold TRUNCATE on a table of the storage ("role table")
 *  settings  the settings pgrst.* of the database
 *  routines  the number of routines that the check read
 *  problems  what fails; empty when the condition is as accepted */
export async function databaseExposure(db, configSchemas) {
  const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
  const problems = [];
  const holders = (await rows(`select r.role || ' ' || n.nspname || '.' || c.relname as h from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join unnest($1::text[]) r(role) where n.nspname = 'storage' and c.relkind in ('r', 'p') and has_table_privilege(r.role, c.oid, 'TRUNCATE') order by 1`, [CLIENT_ROLES])).map((r) => r.h);

  const schemas = new Set(configSchemas);
  const settings = await rows(SETTINGS_SQL), atRequest = [];   // atRequest: the routines that PostgREST calls for a request
  for (const { role, setting } of settings) {
    const [name, value] = [setting.slice(0, setting.indexOf("=")).toLowerCase(), setting.slice(setting.indexOf("=") + 1)];
    if (["pgrst.db_schemas", "pgrst.db_schema", "pgrst.db_extra_search_path"].includes(name)) {
      if (hasStorage(value.split(","))) problems.push(`the setting ${name} of ${role} has the schema storage`);
      if (name !== "pgrst.db_extra_search_path") for (const s of splitList(value)) schemas.add(s);
    }
    // this routine makes the configuration when PostgREST starts, so the served schemas are not known from the settings
    if (name === "pgrst.db_pre_config") problems.push(`the setting ${name} of ${role} names a routine that can change the served schemas`);
    if (["pgrst.db_pre_request", "pgrst.db_root_spec"].includes(name)) atRequest.push({ name, routine: splitList(value.replaceAll(".", ",")).pop() ?? "" });
  }
  const served = [...schemas].sort();

  for (const r of await rows(STORAGE_RELATIONS_SQL, [served]))
    problems.push(r.object.startsWith("storage.") ? `${r.via} is open to a client role and gives ${r.object}`
      : `${r.via} is open to a client role and gives the foreign table ${r.object}, whose source is not in this database`);

  const all = await rows(ROUTINES_SQL);
  const byOid = new Map(all.map((r) => [r.oid, r])), byName = new Map();
  for (const r of all) byName.set(r.name.toLowerCase(), [...(byName.get(r.name.toLowerCase()) ?? []), r]);
  const triggers = new Map();
  for (const t of await rows(TRIGGERS_SQL)) triggers.set(t.relation.toLowerCase(), [...(triggers.get(t.relation.toLowerCase()) ?? []), t.oid]);

  const seen = new Map();   // oid -> how a client request comes to it
  const queue = [];
  const add = (oid, via) => { if (byOid.has(oid) && !seen.has(oid)) { seen.set(oid, via); queue.push(oid); } };
  for (const r of all) if (r.client && schemas.has(r.schema)) add(r.oid, null);
  for (const t of await rows(TIED_ROUTINES_SQL, [served])) add(t.oid, t.via);
  for (const a of atRequest) for (const f of byName.get(a.routine.toLowerCase()) ?? []) add(f.oid, `the setting ${a.name}`);
  const found = [];
  while (queue.length) {
    const r = byOid.get(queue.shift());
    if (Object.hasOwn(REVIEWED_ROUTINES, r.object)) continue;
    const reason = routineReason(r);
    if (reason) { found.push(`${r.object}${seen.get(r.oid) ? ` (through ${seen.get(r.oid)})` : ""} is open to a client role: ${reason}`); continue; }
    const words = new Set(r.body.toLowerCase().match(/[a-z_][a-z0-9_$]*/g) ?? []);
    const writes = ["insert", "update", "delete", "merge"].some((w) => words.has(w));
    // a call: a name before a parenthesis. A name with its schema is only the routine of that schema
    for (const [, schema, name] of r.body.toLowerCase().matchAll(/(?:([a-z_][a-z0-9_$]*)"?\s*\.\s*"?)?([a-z_][a-z0-9_$]*)"?\s*\(/g))
      for (const f of byName.get(name) ?? []) if (!schema || f.schema === schema) add(f.oid, r.object);
    if (writes) for (const w of words) for (const oid of triggers.get(w) ?? []) add(oid, r.object);
  }
  return { schemas: served, holders, settings: settings.map((s) => `${s.role}: ${s.setting}`), routines: seen.size, problems: [...problems, ...found.sort()] };
}
