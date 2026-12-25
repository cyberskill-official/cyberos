// The condition of DEC-602 (storage-api-exposure-check). The platform gives anon and authenticated the privilege TRUNCATE on the
// tables of the schema storage. No migration can take it away, because supabase_storage_admin owns the tables and made the grant.
// The privilege is accepted. The API gateway does not serve the schema storage, and it has no command that empties a table. This module
// finds a change of that condition. readonly-checks.mjs runs it on a database, and tests/storage_exposure.test.ts runs it in CI.
//
// Two rules, and each one is enough to fail
//   1. The objects. Outside the schemas of the platform (PLATFORM_SCHEMAS), no view, rule or policy reads the storage. No routine there
//      has the word storage or TRUNCATE in its text. This rule does not ask who can use the object, so it does not depend on a path.
//   2. The paths. The check starts at each relation and each routine that a client role can use in a served schema. It follows the
//      calls, the relations that a text names, the views, the policies, the defaults, the constraints, the indexes, the triggers, the
//      partitions and the cascades.
//      A routine on such a path fails when it runs dynamic SQL, when it changes its search path, or when its text cannot be read.
// The check also reads supabase/config.toml, and the settings pgrst.* that a database keeps and that PostgREST reads over its own.
// The reading is by words and not by meaning. So it can fail for a routine that does no harm. The change that adds
// such a routine then adds it to REVIEWED_ROUTINES with the reason, and the review of that change reads it.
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
  "A routine that is called only through an operator, a cast or a type, and that does not name the storage or TRUNCATE.",
  "A routine that changes its search path with a name that it builds from parts, and that does not name the storage or TRUNCATE.",
  "An event trigger, which starts when a routine changes the schema of the database.",
  "The objects of an extension in the extra search path, for example in the schema extensions. The platform installs them.",
  "A routine that only service_role can execute, when it runs dynamic SQL. The server of the application holds that key, and a client does not.",
]);

/** The schemas of the platform. Its own parts in them name the storage. A client's path into them is still followed. */
export const PLATFORM_SCHEMAS = Object.freeze(["storage", "auth", "extensions", "graphql", "graphql_public", "realtime", "_realtime", "vault", "pgsodium",
  "pgbouncer", "net", "cron", "supabase_functions", "supabase_migrations", "_analytics"]);

/** The reviewed routines, each with its reason. A new entry comes with a reviewed change. Key: schema.name(argument types). `text`: the
 *  parts of its text that the review accepted; the rest is still checked. `calls`: the schemas of its calls that are not followed. */
export const REVIEWED_ROUTINES = Object.freeze({
  "graphql_public.graphql(text, text, jsonb, jsonb)": { calls: ["graphql"],
    reason: "The platform's entry of pg_graphql. It has no operation that empties a table. It serves the schemas of the extra search path, which this check reads." },
  "public.bind_attachment(uuid, bigint, text, uuid, uuid)": { text: ["the staged object was not found in storage; upload the bytes"],
    reason: "The word is in the sentence of a refusal." },
  "public.forbid_truncate()": { text: ["rows are immutable; TRUNCATE is refused"], reason: "The trigger that refuses a TRUNCATE. The word is in its message." },
  "public.module_write_allowed(text, regclass)": { text: ["<> 'TRUNCATE' then"], reason: "It compares the name of an operation with the word, and runs none." },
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
    if (head) {
      if (head[1].includes("\\")) problems.push(`config.toml: the table ${head[1]} has an escape, which this check does not read`);
      table = head[1].replace(/["'\s]/g, ""); continue;
    }
    const kv = /^\s*([A-Za-z0-9_."'\\ -]+?)\s*=\s*/.exec(line);
    if (!kv) continue;
    if (kv[1].includes("\\")) problems.push(`config.toml: the key ${kv[1]} has an escape, which this check does not read`);
    const path = [table, kv[1].replace(/["'\s]/g, "")].filter(Boolean).join(".");
    const m = /^((?:.*\.)?api)\.(schemas|extra_search_path)$/.exec(path);
    if (!m) {
      // the settings of one hosted branch can hold a table api, at each depth of an inline table
      if (/^(?:.*\.)?api$/.test(path) || (/^remotes(\.|$)/.test(path) && line.slice(kv[0].length).startsWith("{"))) problems.push(`config.toml: ${path} is an inline table, which this check does not read`);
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

/** The problems of config.toml, the schemas it serves, and the extra search path, whose schemas GraphQL serves. */
export function configExposure(toml = readFileSync(CONFIG_FILE, "utf8")) {
  const { lists, problems } = apiLists(toml);
  const out = [...problems];
  for (const l of lists) if (hasStorage(l.value)) out.push(`config.toml: [${l.table}] ${l.key} has the schema storage`);
  const all = (key) => [...new Set(lists.filter((l) => l.key === key).flatMap((l) => l.value))];
  return { schemas: all("schemas"), searchPath: all("extra_search_path"), problems: out };
}

const ROUTINES_SQL = `
  select p.oid::int as oid, n.nspname as schema, p.proname as name,
         n.nspname || '.' || p.proname || '(' || oidvectortypes(p.proargtypes) || ')' as object,
         l.lanname as language, coalesce(nullif(p.prosrc, ''), pg_get_function_sqlbody(p.oid), '') as body,
         coalesce(array_to_string(p.proconfig, E'\\n'), '') as config, p.prokind = 'a' as aggregate,
         p.pronargs = 1 and exists (select 1 from pg_type t where t.oid = p.proargtypes[0] and t.typtype in ('c', 'p')) as field,
         exists (select 1 from pg_depend e where e.classid = 'pg_proc'::regclass and e.objid = p.oid and e.deptype = 'e') as extension,
         -- PostgreSQL refuses the direct call of a trigger function, so only a trigger starts it
         p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
           and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) as client
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
  where n.nspname not in ('pg_catalog', 'information_schema')`;

// Each relation, with what a client role can do with it. reads: a read or a write. writes: a write.
const RELATIONS_SQL = `
  select c.oid::int as oid, n.nspname as schema, c.relname as name, c.relkind = 'f' as foreign_table, coalesce(bool_or(p.priv is not null), false) as reads,
         coalesce(bool_or(p.priv <> 'SELECT'), false) as writes,
         exists (select 1 from pg_depend e where e.classid = 'pg_class'::regclass and e.objid = c.oid and e.deptype = 'e') as extension
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
    left join (unnest(array['anon', 'authenticated']) r(role) cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p(priv))
      on has_table_privilege(r.role, c.oid, p.priv) or (p.priv <> 'DELETE' and has_any_column_privilege(r.role, c.oid, p.priv))
  where c.relkind in ('r', 'p', 'v', 'm', 'f') and n.nspname not in ('pg_catalog', 'information_schema')
  group by c.oid, n.nspname, c.relname, c.relkind`;

// What the catalog ties to a relation: the relations and the routines of its policies, defaults, constraints, indexes, triggers and rules (a
// view is a rule). A trigger has its function and the routines of its condition
const TIES_SQL = `
  with part(classid, objid, relation, what) as (
    select 'pg_policy'::regclass, oid, polrelid, 'policy' from pg_policy
    union all select 'pg_attrdef'::regclass, oid, adrelid, 'default' from pg_attrdef
    union all select 'pg_constraint'::regclass, oid, conrelid, 'constraint' from pg_constraint where conrelid <> 0
    union all select 'pg_class'::regclass, indexrelid, indrelid, 'index' from pg_index
    union all select 'pg_class'::regclass, partrelid, partrelid, 'partition key' from pg_partitioned_table
    union all select 'pg_trigger'::regclass, oid, tgrelid, 'trigger' from pg_trigger where not tgisinternal
    union all select 'pg_rewrite'::regclass, oid, ev_class, 'rule' from pg_rewrite)
  select distinct p.relation::int as relation, p.what, case d.refclassid when 'pg_proc'::regclass then 'routine' else 'relation' end as kind, d.refobjid::int as oid
  from part p join pg_depend d on d.classid = p.classid and d.objid = p.objid
  where d.refclassid in ('pg_proc'::regclass, 'pg_class'::regclass) and not (d.refclassid = 'pg_class'::regclass and d.refobjid = p.relation)`;

// What the catalog ties to a routine, for example the default of an argument
const ROUTINE_TIES_SQL = `
  select distinct objid::int as routine, case refclassid when 'pg_proc'::regclass then 'routine' else 'relation' end as kind, refobjid::int as oid
  from pg_depend where classid = 'pg_proc'::regclass and refclassid in ('pg_proc'::regclass, 'pg_class'::regclass)`;
// A write to the parent writes to the child: the actions cascade, set null and set default of a foreign key, and a partition or an heir
const CHILDREN_SQL = `
  select confrelid::int as parent, conrelid::int as child from pg_constraint where contype = 'f' and (confdeltype in ('c', 'n', 'd') or confupdtype in ('c', 'n', 'd'))
  union select inhparent::int, inhrelid::int from pg_inherits`;

/** The settings of PostgREST that the database keeps (alter role authenticator set pgrst.db_schemas = ...). */
const SETTINGS_SQL = `
  select coalesce(r.rolname, 'each role') as role, s.setting from pg_db_role_setting d left join pg_roles r on r.oid = d.setrole
    cross join unnest(d.setconfig) s(setting)
  where (d.setdatabase = 0 or d.setdatabase = (select oid from pg_database where datname = current_database())) and s.setting ilike 'pgrst.%'
  order by 1, 2`;

/** The text of a routine without its comments. A string keeps its content, because the content can be a query. */
export function withoutComments(text) {
  let out = "", i = 0;
  while (i < text.length) {
    const two = text.slice(i, i + 2), ch = text[i];
    if (two === "--") { while (i < text.length && text[i] !== "\n") i++; out += " "; continue; }
    if (two === "/*") {
      let depth = 0;
      do { const t = text.slice(i, i + 2); if (t === "/*") { depth++; i += 2; } else if (t === "*/") { depth--; i += 2; } else i++; } while (depth > 0 && i < text.length);
      out += " "; continue;
    }
    const tag = ch === "$" && !/[\w$\u0080-\uffff]/.test(text[i - 1] ?? "") ? /^\$(?:[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$/.exec(text.slice(i))?.[0] : null;
    let end = i + 1;
    if (tag) { const e = text.indexOf(tag, i + tag.length); end = e < 0 ? text.length : e + tag.length; }
    else if (ch === "'" || ch === '"') {
      const escapes = ch === "'" && /(^|[^\w$])e$/i.test(text.slice(Math.max(0, i - 2), i));
      while (end < text.length && text[end] !== ch) end += escapes && text[end] === "\\" ? 2 : 1;
      end++;
    }
    out += text.slice(i, end); i = end;
  }
  return out;
}

const ID = `(?:"(?:[^"]|"")+"|(?<![\\w$\\u0080-\\uffff])[A-Za-z_\\u0080-\\uffff][\\w$\\u0080-\\uffff]*)`;
/** The matches from each position of the text, so that they can overlap. A double quote inside a string then hides no name. */
const scan = (text, form) => [...text.matchAll(new RegExp(`(?=${form})`, "g"))];
/** A name, with its schema or not, before a parenthesis. The name of the database can come before the schema. A name after one dot is the second part; two dots are a range (1..f()). */
const CALL = `(?<!(?<!\\.)\\.\\s*)(?:${ID}\\s*\\.\\s*)??(${ID})(?:\\s*\\.\\s*(${ID}))?\\s*\\(`;
/** The name that PostgreSQL looks for: a quoted name as it is, another name in lower case. */
const nameOf = (id) => (id.startsWith('"') ? id.slice(1, -1).replaceAll('""', '"') : id.toLowerCase());
const wordsOf = (text) => new Set(text.toLowerCase().match(/[a-z_][a-z0-9_$]*/g) ?? []);
/** The functions of PostgreSQL that run a query from a text or a name. */
const RUNS_TEXT = ["query_to_xml", "query_to_xmlschema", "query_to_xml_and_xmlschema", "table_to_xml", "table_to_xml_and_xmlschema", "schema_to_xml",
  "schema_to_xml_and_xmlschema", "database_to_xml", "database_to_xml_and_xmlschema", "cursor_to_xml", "ts_stat", "ts_rewrite"];

/** The text of a routine that is left to check: no comment, and no part that the review accepted. */
const textOf = (r) => (REVIEWED_ROUTINES[r.object]?.text ?? []).reduce((t, part) => t.replaceAll(part, " "), withoutComments(r.body));

/** Rule 1: why the text of a routine names the storage or empties a table, or null. */
export function storageReason(r) {
  const words = wordsOf(textOf(r));
  if (/^search_path=.*\bstorage\b/im.test(r.config)) return "its search path has the schema storage";
  if (words.has("storage")) return "its text names the schema storage";
  if (words.has("truncate")) return "its text has TRUNCATE";
  return null;
}
/** Rule 2: why a routine on a client's path can reach the storage, or null. */
export function routineReason(r) {
  const named = storageReason(r), text = textOf(r), words = wordsOf(text);
  if (r.aggregate || !["sql", "plpgsql"].includes(r.language)) return `its text cannot be read (${r.aggregate ? "an aggregate" : `language ${r.language}`})`;
  if (named) return named;
  if (words.has("execute") || RUNS_TEXT.some((w) => words.has(w))) return "it runs dynamic SQL";
  if (words.has("search_path")) return "it changes its search path";
  if (/u&["']/i.test(text)) return "it has a name or a string with an escape, which this check does not read";
  return null;
}

/** The condition of DEC-602 on a database. `db` has query(sql, params), and nothing is written. `searchPath`: the extra search path of
 *  the API, whose schemas GraphQL serves. The result:
 *  schemas   the served schemas that the check read, the extra search path included
 *  holders   the client roles that hold TRUNCATE on a table of the storage ("role table")
 *  settings  the settings pgrst.* of the database
 *  routines  the number of routines that a client request can start
 *  problems  what fails; empty when the condition is as accepted */
export async function databaseExposure(db, configSchemas, searchPath = []) {
  const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
  const problems = [];
  const holders = (await rows(`select r.role || ' ' || n.nspname || '.' || c.relname as h from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join unnest($1::text[]) r(role) where n.nspname = 'storage' and c.relkind in ('r', 'p') and has_table_privilege(r.role, c.oid, 'TRUNCATE') order by 1`, [CLIENT_ROLES])).map((r) => r.h);

  const schemas = new Set(configSchemas), extra = new Set(searchPath);
  if (hasStorage([...schemas, ...extra])) problems.push("the schema storage is served or in the extra search path");
  const settings = await rows(SETTINGS_SQL), atRequest = [];   // atRequest: the routines that PostgREST calls for a request
  for (const { role, setting } of settings) {
    const [name, value] = [setting.slice(0, setting.indexOf("=")).toLowerCase(), setting.slice(setting.indexOf("=") + 1)];
    if (["pgrst.db_schemas", "pgrst.db_schema", "pgrst.db_extra_search_path"].includes(name)) {
      if (hasStorage(value.split(","))) problems.push(`the setting ${name} of ${role} has the schema storage`);
      for (const s of splitList(value)) (name === "pgrst.db_extra_search_path" ? extra : schemas).add(s);
    }
    // this routine makes the configuration when PostgREST starts, so the served schemas are not known from the settings
    if (name === "pgrst.db_pre_config") problems.push(`the setting ${name} of ${role} names a routine that can change the served schemas`);
    if (["pgrst.db_pre_request", "pgrst.db_root_spec"].includes(name)) atRequest.push({ name, routine: splitList(value.replaceAll(".", ",")).pop() ?? "" });
  }
  // the storage as a served schema has its own line
  const isServed = (o) => o.schema !== "storage" && (schemas.has(o.schema) || (extra.has(o.schema) && !o.extension));

  const group = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
  const routines = await rows(ROUTINES_SQL), relations = (await rows(RELATIONS_SQL)).map((r) => ({ ...r, object: `${r.schema}.${r.name}` }));
  const routine = new Map(routines.map((r) => [r.oid, r])), relation = new Map(relations.map((r) => [r.oid, r]));
  const routinesOf = group(routines, (r) => r.name), relationsOf = group(relations.filter((r) => r.schema !== "storage"), (r) => r.name);
  const ties = await rows(TIES_SQL), tiesOf = group(ties, (t) => t.relation), routineTiesOf = group(await rows(ROUTINE_TIES_SQL), (t) => t.routine);
  const childrenOf = group(await rows(CHILDREN_SQL), (c) => c.parent);

  // rule 2: the paths. A relation can come two times: for a read, and later for a write
  const queue = [], seen = new Set(), started = new Set(), found = new Map();   // found: object -> the problem
  const add = (kind, oid, via, writes = false) => {
    if (!(kind === "routine" ? routine : relation).has(oid)) return;
    const key = `${kind} ${oid} ${writes}`;
    if (!seen.has(key) && !seen.has(`${kind} ${oid} true`)) { seen.add(key); queue.push({ kind, oid, via, writes }); }
  };
  for (const r of relations) if (r.reads && isServed(r)) add("relation", r.oid, null, r.writes);
  for (const r of routines) if (r.client && isServed(r)) add("routine", r.oid, null);
  for (const a of atRequest) for (const f of routines.filter((r) => r.name.toLowerCase() === a.routine.toLowerCase())) add("routine", f.oid, `the setting ${a.name}`);
  while (queue.length) {
    const { kind, oid, via, writes } = queue.shift();
    if (kind === "relation") {
      const r = relation.get(oid), from = via ?? r.object;
      if (r.schema === "storage") { found.set(from, `${from} is open to a client role and gives ${r.object}`); continue; }
      if (r.foreign_table) { found.set(r.object, `${from} is open to a client role and gives the foreign table ${r.object}, whose source is not in this database`); continue; }
      for (const t of tiesOf.get(oid) ?? []) if (t.what !== "trigger" || writes) add(t.kind, t.oid, r.object, t.kind === "relation" && t.what === "rule" && writes);   // a write through a view
      if (writes) for (const c of childrenOf.get(oid) ?? []) add("relation", c.child, r.object, true);
      continue;
    }
    const r = routine.get(oid);
    started.add(oid);
    const reason = routineReason(r);
    if (reason) { found.set(r.object, `${r.object}${via ? ` (through ${via})` : ""} is open to a client role: ${reason}`); continue; }
    const text = textOf(r), words = wordsOf(text), accepted = REVIEWED_ROUTINES[r.object]?.calls ?? [];
    // a call: a name before a parenthesis. A name with its schema is only the routine of that schema
    for (const [, first, second] of scan(text, CALL)) {
      const [schema, name] = second ? [nameOf(first), nameOf(second)] : [null, nameOf(first)];
      if (schema && accepted.includes(schema)) continue;
      for (const f of routinesOf.get(name) ?? []) if (!schema || f.schema === schema) add("routine", f.oid, r.object);
    }
    for (const t of routineTiesOf.get(oid) ?? []) add(t.kind, t.oid, r.object);
    const ids = new Set(scan(text, `(${ID})`).map((m) => nameOf(m[1])));
    const write = ["insert", "update", "delete", "merge"].some((w) => words.has(w));
    for (const id of ids) {
      for (const t of relationsOf.get(id) ?? []) add("relation", t.oid, r.object, write);
      for (const f of routinesOf.get(id) ?? []) if (f.field) add("routine", f.oid, r.object);   // (row).name calls a routine of the row
    }
  }

  // rule 1: the objects, with no question about a path. An object that rule 2 found has its line already
  const ours = (o) => !PLATFORM_SCHEMAS.includes(o.schema) && !o.extension;
  for (const t of ties) {
    const r = relation.get(t.relation), to = t.kind === "relation" ? relation.get(t.oid) : null;
    if (r && ours(r) && to?.schema === "storage" && !found.has(r.object)) found.set(r.object, `a ${t.what} of ${r.object} reads ${to.object}`);
  }
  for (const r of routines) {
    const reason = ours(r) && !found.has(r.object) ? storageReason(r) : null;
    if (reason) found.set(r.object, `${r.object} is not reviewed: ${reason}`);
  }
  return { schemas: [...new Set([...schemas, ...extra])].sort(), holders, settings: settings.map((s) => `${s.role}: ${s.setting}`), routines: started.size, problems: [...problems, ...[...found.values()].sort()] };
}
