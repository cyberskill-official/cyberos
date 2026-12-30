#!/usr/bin/env node
// Start schema (DEC-660, open item schema-squash): one file that makes the database that the full list of migrations makes, and
// the proof that the two databases are equal.
//
//   node scripts/start-schema.mjs write --out <file> [--migrations <folder>]
//       applies the migrations to an empty database, and makes the start schema from the catalog of that database.
//       Then it compares. It writes the file only when there is no difference. Two runs give the same bytes.
//   node scripts/start-schema.mjs compare --start <file or folder> [--migrations <folder>]
//       makes one database from the migrations and one from the start schema (a folder: the start schema and the migrations
//       after it), and names each difference.
//   Both print each fresh value (see below) with its expression. A person compares it with the migration that inserts the row.
//   Exit code: 0 equal, 1 different, 2 not done (wrong arguments, a file that does not apply, or a value that a list must name).
//
// The databases are in-process (PGlite). Nothing here connects to a server, and no migration file changes: the tool refuses an
// output file in the folder of the migrations.
//
// Two platforms. The result of a migration can depend on what the platform gives. So each list is applied to two platforms, and the
// two comparisons must both pass: "bare" (the roles and auth.uid() only) and "hosted" (also the default privileges of Supabase
// and the storage schema). A right that is not the same on the two platforms comes from the platform: the start schema leaves it.
//
// Fresh values. Some rows that the migrations insert hold the time of the run or a random value (the key of the MCP clients). A
// second build of the same list finds them: the cell is not equal in the two builds. The start schema never holds such a value. It
// holds the expression that FRESH_EXPRESSIONS gives for the column. A fresh value in another column stops both commands.
//
// What the comparison reads: see KINDS and readCatalog. An object that is in another catalog, or that is new in pg_catalog or
// information_schema, is a difference too ("other object"). The comparison does NOT read these things:
//   - the expression of a fresh value: it only sees that the value is new in each build, so a person reads the printed list
//   - a value of the build environment in a row (session_user, current_database(), the server version, a month): it is equal in two
//     builds, so the start schema holds it as a constant
//   - a change of a system object that is not its owner, its rights, its settings or "security definer", and a comment on it
//   - "alter system", "depends on extension", the functions of a base type, and the version of PostgreSQL
//   - tablespaces (owner, rights and options) and replication origins
//   - a real Supabase project: the two platforms are stand-ins
import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "migrations");

/** The roles of the API, as the platform names them. */
const API_ROLES = ["anon", "authenticated", "service_role"];
const GRANTEES = ["PUBLIC", ...API_ROLES];

/** The columns that can hold a fresh value, and the expression that makes it. The expression is the text of the migration that inserts
 *  the row, or "default" when that migration uses the default of the column. Add a line only after you read the migration. */
export const FRESH_EXPRESSIONS = {
  "public.org_policy.updated_at": "default",   // 0005
  "storage.buckets.created_at": "default", "storage.buckets.updated_at": "default",   // 0051
  "cyberos_private.mcp_client_key.key": "sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()))",   // 0252
};

/** The columns in which a day near today is a constant of a migration, not the day of the run. Add a line only after you read the migration. */
export const FIXED_DAYS = [];

// ---------- the platforms ----------
const BARE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
// the hosted parts as tests/db.ts makes them, cut to what the migrations use
const HOSTED = `${BARE}
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text not null unique, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  grant usage on schema storage to anon, authenticated, service_role;
  grant all on storage.objects to anon, authenticated, service_role;
  grant select on storage.buckets to anon, authenticated; grant all on storage.buckets to service_role;`;
const PLATFORMS = { bare: BARE, hosted: HOSTED };

/** The SQL files of a source, in order: each .sql file of a folder, or one file. */
export function readSource(path) {
  const files = statSync(path).isDirectory() ? readdirSync(path).filter((f) => f.endsWith(".sql")).sort().map((f) => join(path, f)) : [path];
  if (!files.length) throw new Error(`${path} holds no .sql file`);
  return files.map((f) => ({ name: basename(f), sql: readFileSync(f, "utf8") }));
}

/** An empty database of one platform with the files applied. */
export async function buildDatabase(platform, files) {
  const db = new PGlite();
  try {
    await db.exec(PLATFORMS[platform]);
    for (const f of files) {
      try { await db.exec(f.sql); }
      catch (e) { throw new Error(`${f.name} does not apply to an empty ${platform} database: ${e.message}`, { cause: e }); }
    }
    return db;
  } catch (e) { await db.close(); throw e; }
}

// ---------- the catalog ----------
/** The schemas that hold objects of the migrations or of the platform stand-in. */
const OWN = (oid) => `${oid} in (select oid from pg_namespace where nspname !~ '^pg_' and nspname <> 'information_schema')`;
/** The rights of an object, one entry for each role; "*" is the grant option, and "/role" a grantor that is not the owner. */
const ACL = (acl, kind, owner) => `(select jsonb_object_agg(x.grantee, x.rights) from (
    select case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end as grantee,
      string_agg(lower(a.privilege_type) || case when a.is_grantable then '*' else '' end
        || case when a.grantor <> ${owner} then '/' || a.grantor::regrole::text else '' end, ', ' order by a.privilege_type) as rights
    from aclexplode(${kind ? `coalesce(${acl}, acldefault(${kind}, ${owner}))` : acl}) a group by 1) x)`;

/** Each kind of object: the query gives an id, the fields to compare, and the rights ("acl"). */
const KINDS = {
  "schema": `select quote_ident(nspname) as id, nspowner::regrole::text as owner, ${ACL("nspacl", `'n'`, "nspowner")} as acl from pg_namespace where ${OWN("oid")}`,
  "extension": `select extname as id, extversion as version, extowner::regrole::text as owner, extnamespace::regnamespace::text as schema from pg_extension`,
  // the row types of the tables and the array types come with their tables and element types
  "type": `select t.oid::regtype::text as id, t.typowner::regrole::text as owner, t.typtype::text as type, format_type(t.typbasetype, t.typtypmod) as base,
      t.typnotnull as not_null, t.typdefault as "default", t.typcollation::regcollation::text as collation,
      (select jsonb_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid) as labels, (select format_type(r.rngsubtype, null) || ' ' || r.rngcollation::regcollation || ' ' || (select opcname from pg_opclass where oid = r.rngsubopc) || ' ' || r.rngcanonical || ' ' || r.rngsubdiff from pg_range r where r.rngtypid = t.oid) as range_of,
      (select jsonb_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || coalesce(' collate ' || nullif(a.attcollation, 0)::regcollation, '') order by a.attnum) from pg_attribute a where a.attrelid = t.typrelid and a.attnum > 0 and not a.attisdropped) as attributes,
      ${ACL("t.typacl", `'T'`, "t.typowner")} as acl
    from pg_type t left join pg_class c on c.oid = t.typrelid where ${OWN("t.typnamespace")} and not exists (select 1 from pg_type e where e.typarray = t.oid) and (c.oid is null or c.relkind = 'c')`,
  "table": `select c.oid::regclass::text as id, c.relnamespace::regnamespace::text as schema, c.relkind::text as kind, c.relowner::regrole::text as owner, c.relpersistence::text as persistence,
      c.relrowsecurity as row_security, c.relforcerowsecurity as forced_row_security, c.relreplident::text as replica_identity, to_jsonb(c.reloptions) as options, c.relispopulated as populated,
      (select to_jsonb(x.reloptions) from pg_class x where x.oid = c.reltoastrelid) as toast_options, (select x.relacl::text from pg_class x where x.oid = c.reltoastrelid) as toast_rights,
      ${ACL("(select t.typacl from pg_type t where t.oid = c.reltype)", `'T'`, "c.relowner")} as row_type_rights,
      (select amname from pg_am where oid = c.relam) as access_method, (select spcname from pg_tablespace where oid = c.reltablespace) as tablespace,
      (select jsonb_agg(i.inhparent::regclass::text order by i.inhseqno) from pg_inherits i where i.inhrelid = c.oid) as parents, pg_get_partkeydef(c.oid) as partition_key,
      pg_get_expr(c.relpartbound, c.oid) as partition_bound, case when c.relkind in ('v', 'm') then pg_get_viewdef(c.oid) end as query,
      (select jsonb_agg(pg_get_ruledef(r.oid) || r.ev_enabled::text order by r.rulename) from pg_rewrite r where r.ev_class = c.oid) as rules, ${ACL("c.relacl", `'r'`, "c.relowner")} as acl
    from pg_class c where ${OWN("c.relnamespace")} and c.relkind in ('r', 'p', 'v', 'm', 'f')`,
  "column": `select c.oid::regclass::text || '.' || quote_ident(a.attname) as id, c.oid::regclass::text as table, a.attname::text as name,
      (select count(*)::int from pg_attribute b where b.attrelid = c.oid and b.attnum between 1 and a.attnum and not b.attisdropped) as position,
      format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as not_null, pg_get_expr(d.adbin, d.adrelid) as "default", a.attidentity::text as identity, a.attgenerated::text as generated,
      nullif(a.attcollation, 0)::regcollation::text as collation, a.attstorage::text as storage, a.attcompression::text as compression, a.attstattarget as statistics_target, to_jsonb(a.attoptions) as options,
      a.attislocal as is_local, ${ACL("a.attacl", "", "c.relowner")} as acl
    from pg_attribute a join pg_class c on c.oid = a.attrelid left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where ${OWN("c.relnamespace")} and c.relkind in ('r', 'p', 'v', 'm', 'f') and a.attnum > 0 and not a.attisdropped`,
  "constraint": `select quote_ident(conname) || ' on ' || coalesce(nullif(conrelid, 0)::regclass::text, contypid::regtype::text) as id, quote_ident(conname) as name, nullif(conrelid, 0)::regclass::text as table,
      contype::text as type, pg_get_constraintdef(oid) as definition, convalidated as validated, condeferrable as deferrable, condeferred as deferred, connoinherit as no_inherit, conislocal as is_local,
      nullif(conindid, 0)::regclass::text as index
    from pg_constraint where ${OWN("connamespace")}`,
  "index": `select i.indexrelid::regclass::text as id, i.indrelid::regclass::text as table, pg_get_indexdef(i.indexrelid) as definition, i.indisvalid as valid, i.indisclustered as clustered, i.indisreplident as replica_identity,
      i.indimmediate as immediate, c.relowner::regrole::text as owner, (select spcname from pg_tablespace where oid = c.reltablespace) as tablespace,
      (select jsonb_agg(a.attstattarget order by a.attnum) from pg_attribute a where a.attrelid = c.oid) as statistics_targets, exists (select 1 from pg_constraint k where k.conindid = i.indexrelid and k.contype in ('p', 'u', 'x')) as of_constraint
    from pg_index i join pg_class c on c.oid = i.indexrelid where ${OWN("c.relnamespace")}`,
  "sequence": `select c.oid::regclass::text as id, c.relnamespace::regnamespace::text as schema, c.relowner::regrole::text as owner, c.relpersistence::text as persistence, format_type(s.seqtypid, null) as type, s.seqstart::text as start, s.seqincrement::text as increment,
      s.seqmin::text as minimum, s.seqmax::text as maximum, s.seqcache::text as cache, s.seqcycle as cycle,
      (select a.attrelid::regclass::text || '.' || quote_ident(a.attname) from pg_depend d join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
        where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.refclassid = 'pg_class'::regclass and d.deptype in ('a', 'i')) as owned_by, ${ACL("c.relacl", `'s'`, "c.relowner")} as acl
    from pg_class c join pg_sequence s on s.seqrelid = c.oid where ${OWN("c.relnamespace")}`,
  "function": `select p.oid::regprocedure::text as id, p.pronamespace::regnamespace::text as schema, p.prokind::text as kind, p.proowner::regrole::text as owner, p.prosecdef as security_definer, to_jsonb(p.proconfig) as settings,
      p.prosrc as body, l.lanname::text as language, p.provolatile::text as volatility, p.proisstrict as strict, p.proparallel::text as parallel, p.proleakproof as leakproof, p.procost as cost, p.prorows as rows,
      pg_get_function_arguments(p.oid) as arguments, pg_get_function_result(p.oid) as result, case when p.prokind <> 'a' then pg_get_functiondef(p.oid) end as definition,
      (select to_jsonb(g) - 'aggfnoid' || jsonb_build_object('aggtranstype', g.aggtranstype::regtype, 'aggmtranstype', g.aggmtranstype::regtype, 'aggsortop', g.aggsortop::regoperator) from pg_aggregate g where g.aggfnoid = p.oid) as aggregate,
      exists (select 1 from pg_depend d join pg_type t on t.oid = d.refobjid left join pg_type e on e.oid = t.typelem where d.classid = 'pg_proc'::regclass and d.objid = p.oid
        and d.refclassid = 'pg_type'::regclass and (t.typrelid <> 0 or e.typrelid <> 0)) as uses_a_table, ${ACL("p.proacl", `'f'`, "p.proowner")} as acl
    from pg_proc p join pg_language l on l.oid = p.prolang where ${OWN("p.pronamespace")}`,
  // the internal triggers are those of the foreign keys: their names hold a number of the database, so the function names them
  "trigger": `select case when t.tgisinternal then 'of ' || quote_ident(k.conname) || ', ' || t.tgfoid::regproc::text else quote_ident(t.tgname) end || ' on ' || t.tgrelid::regclass::text as id, quote_ident(t.tgname) as name,
      t.tgrelid::regclass::text as table, t.tgisinternal as internal, case when not t.tgisinternal then pg_get_triggerdef(t.oid) end as definition, t.tgenabled::text as enabled, t.tgdeferrable as deferrable, t.tginitdeferred as deferred
    from pg_trigger t join pg_class c on c.oid = t.tgrelid left join pg_constraint k on k.oid = t.tgconstraint where ${OWN("c.relnamespace")}`,
  "policy": `select quote_ident(polname) || ' on ' || polrelid::regclass::text as id, quote_ident(polname) as name, polrelid::regclass::text as table, polcmd::text as command, polpermissive as permissive,
      (select jsonb_agg(case r when 0 then 'PUBLIC' else r::regrole::text end order by 1) from unnest(polroles) r) as roles, pg_get_expr(polqual, polrelid) as using, pg_get_expr(polwithcheck, polrelid) as check
    from pg_policy`,
  "default rights": `select defaclrole::regrole::text || ', ' || coalesce(nullif(defaclnamespace, 0)::regnamespace::text, 'all schemas') || ', ' || defaclobjtype::text as id, ${ACL("defaclacl", "", "defaclrole")} as acl from pg_default_acl`,
  "comment": `select o.type || ' ' || o.identity as id, o.type as type, o.identity as identity, d.description as text from (
      select classoid, objoid, objsubid, description from pg_description union all select classoid, objoid, 0, description from pg_shdescription) d
    cross join lateral pg_identify_object(d.classoid, d.objoid, d.objsubid) o where d.objoid >= 16384 or d.classoid = 'pg_database'::regclass or (d.classoid = 'pg_namespace'::regclass and d.objoid = 'public'::regnamespace)`,
  "role": `select r.rolname::text as id, to_jsonb(r) - 'oid' - 'rolpassword' || jsonb_build_object('has_password', r.rolpassword is not null) as attributes, (select jsonb_agg(m.roleid::regrole::text || ' ' || m.admin_option || m.inherit_option || m.set_option order by m.roleid::regrole::text) from pg_auth_members m where m.member = r.oid) as member_of
    from pg_authid r`,
  "setting": `select coalesce((select datname from pg_database where oid = setdatabase), 'each database') || ', ' || coalesce(nullif(setrole, 0)::regrole::text, 'each role') as id, to_jsonb(setconfig) as settings from pg_db_role_setting`,
  "database": `select datname::text as id, datdba::regrole::text as owner, datconnlimit as connection_limit, ${ACL("datacl", `'d'`, "datdba")} as acl from pg_database where datname = current_database()`,
  "security label": `select objoid::text || ' ' || classoid::regclass::text as id, provider, label from pg_seclabel`,
  // the system objects (oid below 16384) that have rights, another owner than the first role, or "security definer"; the others are built-in
  "system object": `select oid::regprocedure::text as id, proowner::regrole::text as owner, prosecdef as security_definer, to_jsonb(proconfig) as settings, ${ACL("proacl", "", "proowner")} as acl
      from pg_proc where oid < 16384 and (proacl is not null or proowner <> 10 or prosecdef or proconfig is not null)
    union all select oid::regclass::text, relowner::regrole::text, relrowsecurity, null, ${ACL("relacl", "", "relowner")} from pg_class where oid < 16384 and (relacl is not null or relowner <> 10 or relrowsecurity)
    union all select 'column ' || attrelid::regclass || '.' || quote_ident(attname), null, null, null, ${ACL("attacl", "", "(select relowner from pg_class where oid = attrelid)")} from pg_attribute where attrelid < 16384 and attacl is not null
    union all select 'type ' || oid::regtype, typowner::regrole::text, null, null, ${ACL("typacl", "", "typowner")} from pg_type where oid < 16384 and (typacl is not null or typowner <> 10)
    union all select 'schema ' || quote_ident(nspname), nspowner::regrole::text, null, null, ${ACL("nspacl", `'n'`, "nspowner")} from pg_namespace where oid < 16384 and nspname <> 'public'
    union all select 'language ' || quote_ident(lanname), lanowner::regrole::text, lanpltrusted, null, ${ACL("lanacl", `'l'`, "lanowner")} from pg_language`,
};
/** The catalogs that KINDS reads. An object of another catalog is an "other object". */
const READ_CATALOGS = ["pg_attrdef", "pg_authid", "pg_auth_members", "pg_class", "pg_constraint", "pg_default_acl", "pg_enum", "pg_extension", "pg_namespace", "pg_policy", "pg_proc", "pg_rewrite", "pg_trigger", "pg_type"];

/**
 * All that a migration can make, as {kind: Map(id -> fields)}, and the rows of each table and the state of each sequence as
 * {rows: Map(table -> {columns, rows})}. The names are complete (no search_path), so the text of two databases can be compared.
 */
export async function readCatalog(db) {
  const q = async (sql) => (await db.query(sql)).rows;
  await db.exec("set search_path = ''; set timezone = 'UTC'; set datestyle = 'ISO, YMD'; set bytea_output = 'hex'; set extra_float_digits = 1");
  const catalog = {};
  for (const [kind, sql] of Object.entries(KINDS)) {
    const objects = catalog[kind] = new Map();
    for (const { id, acl, ...fields } of await q(sql)) {
      for (const [role, rights] of Object.entries(acl ?? {})) fields[`rights of ${role}`] = rights;
      let key = id; for (let n = 2; objects.has(key); n++) key = `${id} (${n})`;   // no object hides another one
      objects.set(key, fields);
    }
  }
  const others = catalog["other object"] = new Map();
  for (const { name } of await q(`select c.relname::text as name from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'oid' and a.attnum > 0
      where c.relnamespace = 'pg_catalog'::regnamespace and c.relkind = 'r' order by 1`)) {
    if (READ_CATALOGS.includes(name)) continue;
    for (const o of await q(`select coalesce(o.type || ' ' || o.identity, '${name} ' || x.oid) as id from pg_catalog.${name} x cross join lateral pg_identify_object('pg_catalog.${name}'::regclass, x.oid, 0) o where x.oid >= 16384`)) others.set(o.id, {});
  }
  for (const o of await q(`select o.type || ' ' || o.identity as id from (select 'pg_proc'::regclass as c, oid, pronamespace as n from pg_proc
        union all select 'pg_class'::regclass, oid, relnamespace from pg_class union all select 'pg_type'::regclass, oid, typnamespace from pg_type where typrelid = 0 and typelem = 0) x
      cross join lateral pg_identify_object(x.c, x.oid, 0) o where x.oid >= 16384 and x.n in ('pg_catalog'::regnamespace, 'information_schema'::regnamespace)`)) others.set(o.id, {});
  const rows = new Map(), columns = Map.groupBy(catalog.column.entries(), ([, c]) => c.table);
  for (const [table, t] of catalog.table) {
    if (t.kind !== "r") continue;   // the rows of a view and of a partitioned table are the rows of other tables
    const of = (columns.get(table) ?? []).map(([id, c]) => ({ id, name: `"${c.name.replaceAll('"', '""')}"`, type: c.type })).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (!of.length) continue;
    const got = await db.query(`select ${of.map((c) => `${c.name}::text`).join(", ")} from ${table}`, [], { rowMode: "array" });
    if (got.rows.length) rows.set(table, { columns: of, rows: got.rows });
  }
  for (const [name, s] of catalog.sequence) Object.assign(s, (await q(`select last_value::text as last_value, is_called from ${name}`))[0]);
  await settleChecks(db, catalog.constraint);
  await db.exec("reset search_path; reset timezone; reset datestyle; reset bytea_output; reset extra_float_digits");
  return { ...catalog, rows };
}

/**
 * PostgreSQL prints "x between 1 and 9 and y" as "((x >= 1) and (x <= 9)) and y", and reads that text back with no inner parentheses.
 * So the text of a check is not stable at its first print. This gives each check the text that PostgreSQL prints after it read its own
 * text one time. The checks for it are made in a transaction that is rolled back. Two checks can be different only in such inner
 * parentheses of "and". PostgreSQL does not keep them, so the comparison does not show that difference. It shows each other one.
 */
async function settleChecks(db, constraints) {
  const checks = [...constraints.values()].filter((c) => c.type === "c" && c.table);
  await db.exec("begin");
  try {
    await db.exec(checks.map((c, i) => `alter table ${c.table} add constraint settled_check_${i} ${c.definition.replace(/ NOT VALID$/, "")} not valid;`).join("\n"));
    const made = (await db.query(`select conname, pg_get_constraintdef(oid) as definition from pg_constraint where conname ~ '^settled_check_[0-9]+$'`)).rows;
    const definition = new Map(made.map((m) => [m.conname, m.definition.replace(/ NOT VALID$/, "")]));
    checks.forEach((c, i) => { c.definition = definition.get(`settled_check_${i}`) + (c.validated ? "" : " NOT VALID"); });
  } finally { await db.exec("rollback"); }
}

/** The mark of a cell that is not equal in two builds of one list. */
export const FRESH = Object.freeze({ fresh: true });
const text = (v) => JSON.stringify(v) ?? "null";
const byText = (key) => (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

/**
 * The rows of one table of a build, with FRESH in each cell that a second build of the same list gives another value. The columns with
 * the same values in the two builds pair the rows.
 */
export function markFresh(table, one, two) {
  if (!two || one.rows.length !== two.rows.length) throw new Error(`${table}: two builds of the same list give ${one.rows.length} and ${two?.rows.length ?? 0} rows`);
  const values = (t, c) => t.rows.map((r) => text(r[c])).sort();
  const stable = one.columns.map((_, c) => c).filter((c) => text(values(one, c)) === text(values(two, c)));
  const key = (r) => text(stable.map((c) => r[c]));
  const a = [...one.rows].sort(byText(key)), b = [...two.rows].sort(byText(key));
  const groups = Map.groupBy(a, key);
  return a.map((row, i) => {
    if (key(row) !== key(b[i])) throw new Error(`${table}: the rows of two builds of the same list cannot be paired`);
    const group = groups.get(key(row));
    return row.map((v, c) => {
      if (stable.includes(c)) return v;
      // rows that only a fresh cell tells apart: when the two builds share a value there, no pairing is certain
      if (group.length > 1) {
        const other = new Set(b.filter((r) => key(r) === key(row)).map((r) => r[c]));
        if (group.some((r) => other.has(r[c]))) throw new Error(`${one.columns[c].id}: some values are fresh and some are not, and nothing pairs the rows of two builds`);
      }
      return v === b[i][c] ? v : FRESH;
    });
  });
}

/** The catalog of a list on one platform, with the fresh cells marked by a second build. It stops at two cells that a list must name:
 *  a fresh cell, and a cell with a day near today. That day can be the day of the run, and two builds of one day do not show it. */
function withFreshRows(first, second, { fresh, fixedDays }) {
  const rows = new Map(), days = [-1, 0, 1].map((d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10));
  for (const table of [...second.rows.keys()].filter((t) => !first.rows.has(t))) throw new Error(`${table}: two builds of the same list give 0 and ${second.rows.get(table).rows.length} rows`);
  for (const [table, t] of first.rows) {
    const marked = markFresh(table, t, second.rows.get(table));
    for (const r of marked) r.forEach((v, i) => {
      const { id } = t.columns[i];
      if (v === FRESH && !fresh[id]) throw new Error(`${id} holds a value that is new in each build. Read the migration that inserts it. Then name its expression in FRESH_EXPRESSIONS ("default" only when the migration uses the default of the column)`);
      if (typeof v === "string" && !fixedDays.includes(id) && days.some((d) => v.includes(d)))
        throw new Error(`${id} holds a day near today. It can be the day of the run, which a second build on the same day does not show. Read the migration that inserts it. When the day is a constant there, name the column in FIXED_DAYS`);
    });
    rows.set(table, { columns: t.columns, rows: marked });
  }
  return { ...first, rows };
}

/** The lists that name the values that two builds cannot prove. A test gives its own. */
const LISTS = { fresh: FRESH_EXPRESSIONS, fixedDays: FIXED_DAYS };

/** The catalogs of a list: {bare, hosted}. */
export async function readList(files, lists = {}) {
  const read = async (platform) => { const db = await buildDatabase(platform, files); try { return await readCatalog(db); } finally { await db.close(); } };
  const out = {};
  for (const platform of Object.keys(PLATFORMS)) out[platform] = withFreshRows(await read(platform), await read(platform), { ...LISTS, ...lists });
  return out;
}

// ---------- the comparison ----------
/** A value in a message. A long text gives its first line that is different; bytes are never printed, because they can be a key. */
function show(value, other) {
  if (value === undefined || value === null) return "none";
  if (typeof value !== "string") return text(value);
  if (!value.includes("\n") && value.length < 200) return value;
  const a = value.split("\n"), b = typeof other === "string" ? other.split("\n") : [];
  const i = a.findIndex((l, n) => l !== b[n]);
  return i < 0 ? `the same text up to line ${a.length}, where it ends` : `line ${i + 1} "${a[i].trim().slice(0, 160)}"`;
}
const cell = (v, type) => (v === FRESH ? "<fresh>" : type === "bytea" && v !== null ? `<bytes, SHA-256 ${createHash("sha256").update(v).digest("hex").slice(0, 12)}>` : v);

/** A row of a table as an object that a message can show. */
const shown = (t, table, r) => Object.fromEntries(t.columns.map((c, i) => [c.id.slice(table.length + 1), cell(r[i], c.type)]));

/** Each fresh cell of a list with its expression and its row, in words, so that a person can compare it with the migration. */
export function freshCells({ hosted }, lists = {}) {
  const { fresh } = { ...LISTS, ...lists };
  return [...hosted.rows].flatMap(([table, t]) => t.rows.flatMap((r) => t.columns.filter((_, i) => r[i] === FRESH).map((c) => `${c.id}: ${fresh[c.id]}   in the row ${text(shown(t, table, r))}`))).sort();
}

/** Each difference between two catalogs, in words. An empty list: equal. */
export function compareCatalogs(old, start) {
  const out = [];
  for (const kind of [...Object.keys(KINDS), "other object"]) {
    const a = old[kind], b = start[kind];
    for (const id of [...new Set([...a.keys(), ...b.keys()])].sort()) {
      const x = a.get(id), y = b.get(id);
      if (kind === "other object") out.push(`${kind} ${id}: ${x ? (y ? "both have it" : "only the migrations have it") : "only the start schema has it"}; this comparison does not read its definition`);
      else if (!y) out.push(`${kind} ${id}: the start schema does not have it`);
      else if (!x) out.push(`${kind} ${id}: only the start schema has it`);
      else for (const f of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort())
        if (text(x[f]) !== text(y[f]) && !(kind === "trigger" && x.internal && f === "name")) out.push(`${kind} ${id}: ${f}: migrations ${show(x[f], y[f])}; start schema ${show(y[f], x[f])}`);
    }
  }
  for (const table of [...new Set([...old.rows.keys(), ...start.rows.keys()])].sort()) {
    const lines = (t) => (t?.rows ?? []).map((r) => text(shown(t, table, r))).sort();
    const a = lines(old.rows.get(table)), b = lines(start.rows.get(table));
    for (const l of [...a]) { const i = b.indexOf(l); if (i >= 0) { b.splice(i, 1); a.splice(a.indexOf(l), 1); } }
    for (const l of a) out.push(`row of ${table}: the start schema does not have ${l}`);
    for (const l of b) out.push(`row of ${table}: only the start schema has ${l}`);
  }
  return out;
}

const compareAll = (a, b) => Object.keys(PLATFORMS).flatMap((p) => compareCatalogs(a[p], b[p]).map((d) => `[${p}] ${d}`));

/** Each difference between two lists of files on each platform, and the fresh cells of the first list. */
export async function compareLists(migrations, start, lists = {}) {
  const old = await readList(migrations, lists);
  return { differences: compareAll(old, await readList(start, lists)), fresh: freshCells(old, lists) };
}

// ---------- the start schema ----------
const literal = (v) => (v === null ? "null" : `'${v.replaceAll("'", "''")}'`);

/** The text of the start schema, from the catalogs of the full list on the two platforms (readList) and the platforms as they are
 *  before a migration (each from readCatalog). It holds no time of the run, so the same migrations give the same bytes. */
export function renderStartSchema({ bare, hosted }, empty, source, lists = {}) {
  const { fresh } = { ...LISTS, ...lists };
  const out = [];
  const line = (...s) => out.push(...s);
  const section = (title) => line("", `-- ---------- ${title} ----------`);
  const made = (kind) => [...bare[kind]].filter(([id]) => !empty.bare[kind].has(id)).sort(byText(([id]) => id));
  // a kind that this function does not write (a view, a type, an extension) is absent from the text, and the proof names it
  const tables = made("table").filter(([, t]) => t.kind === "r"), constraints = made("constraint").filter(([, c]) => c.table && c.type !== "t"), functions = made("function");
  const identity = new Set(made("column").filter(([, c]) => c.identity).map(([id]) => id));
  const sequences = made("sequence");
  const sequenceOptions = (s) => `as ${s.type} start with ${s.start} increment by ${s.increment} minvalue ${s.minimum} maxvalue ${s.maximum} cache ${s.cache}${s.cycle ? " cycle" : ""}`;

  line("-- CyberOS start schema (DEC-660). app/scripts/start-schema.mjs made this file from the migrations. Do not change it by hand.",
    `-- It makes the database that these ${source.length} migrations make: ${source[0].name} to ${source.at(-1).name}`,
    `-- (SHA-256 of their names and texts ${createHash("sha256").update(source.map((f) => `${f.name}\0${f.sql}\0`).join("")).digest("hex")}).`,
    "-- The proof: node scripts/start-schema.mjs compare --start <this file> --migrations <the folder of those migrations>.",
    "", "set check_function_bodies = off;   -- a function can name a table that a later line makes; reset at the end");

  // The default rights come first, because they give each new object its first rights.
  section("default rights of the role that applies this file");
  const TYPES = { r: "tables", S: "sequences", f: "functions" };
  for (const scope of ["all schemas", "public"]) for (const [letter, type] of Object.entries(TYPES)) {
    // an entry that is absent: the built-in rights for all schemas (PUBLIC executes each function), nothing more in one schema
    const rights = (c, role) => { const e = c["default rights"].get(`postgres, ${scope}, ${letter}`); return (e ? e[`rights of ${role}`] : scope === "all schemas" && letter === "f" && role === "PUBLIC" ? "execute" : undefined) ?? ""; };
    const to = `alter default privileges${scope === "public" ? " in schema public" : ""}`;
    for (const role of GRANTEES) {
      const want = [rights(bare, role), rights(hosted, role)], had = [rights(empty.bare, role), rights(empty.hosted, role)];
      if (want[0] !== want[1] || (text(want) === text(had) && role === "service_role")) continue;   // the platform gives it: left as it is
      line(`${to} revoke all on ${type} from ${role};`);
      if (want[0]) line(`${to} grant ${want[0]} on ${type} to ${role};`);
    }
  }

  section("schemas");
  for (const [id] of made("schema")) line(`create schema ${id};`);
  for (const [id, s] of bare.schema) for (const role of GRANTEES) {
    const want = s[`rights of ${role}`];
    if (want && want !== empty.bare.schema.get(id)?.[`rights of ${role}`]) line(`grant ${want} on schema ${id} to ${role};`);
  }

  const free = sequences.filter(([, s]) => !identity.has(s.owned_by));
  section(`sequences (${free.length})`);
  for (const [id, s] of free) line(`create sequence ${id} ${sequenceOptions(s)};`);

  const define = ([id, f]) => {
    if (f.kind === "a") throw new Error(`function ${id} is an aggregate: this tool writes no aggregate`);
    line("", `${f.definition.trimEnd()};`);
  };
  const early = functions.filter(([, f]) => !f.uses_a_table), late = functions.filter(([, f]) => f.uses_a_table);
  section(`functions that use no table in their arguments or result (${early.length})`);
  early.forEach(define);

  section(`tables (${tables.length})`);
  const columnsOf = Map.groupBy(made("column"), ([, c]) => c.table), sequenceOf = new Map(sequences.map(([id, s]) => [s.owned_by, [id, s]]));
  for (const [table, t] of tables) {
    const lines = (columnsOf.get(table) ?? []).sort(byText(([, c]) => String(c.position).padStart(5, "0"))).map(([id, c]) => {
      const seq = sequenceOf.get(id);
      return `  ${id.slice(table.length + 1)} ${c.type}` +
        (c.identity ? ` generated ${c.identity === "a" ? "always" : "by default"} as identity (sequence name ${seq[0]} ${sequenceOptions(seq[1]).replace(/^as \S+ /, "")})` : "") +
        (c.generated ? ` generated always as (${c.default}) stored` : c.default !== null ? ` default ${c.default}` : "") + (c.not_null ? " not null" : "");
    });
    // a constraint that is not validated cannot be a part of "create table"; a foreign key needs the other table
    for (const [, c] of constraints.filter(([, c]) => c.table === table && c.type !== "f" && c.validated)) lines.push(`  constraint ${c.name} ${c.definition}`);
    line("", `create table ${table} (`, lines.join(",\n"), ");");
    if (t.row_security) line(`alter table ${table} enable row level security;`);
    if (t.forced_row_security) line(`alter table ${table} force row level security;`);
  }
  for (const [id, s] of free) if (s.owned_by) line(`alter sequence ${id} owned by ${s.owned_by};`);

  section(`functions that use a table in their arguments or result (${late.length})`);
  late.forEach(define);

  section("rows");
  const value = (c, v) => {
    if (v !== FRESH) return literal(v);
    if (fresh[c.id] === "default" && !bare.column.get(c.id)?.default) throw new Error(`${c.id} has no default, and FRESH_EXPRESSIONS names "default" for it`);
    return fresh[c.id];
  };
  for (const [table, t] of [...bare.rows].sort(byText(([n]) => n))) {
    const names = t.columns.map((c) => c.name).join(", ");
    line(`insert into ${table} (${names}) values`, t.rows.map((r) => `  (${r.map((v, i) => value(t.columns[i], v)).join(", ")})`).sort().join(",\n") + ";");
  }
  for (const [id, s] of sequences) if (s.is_called) line(`select pg_catalog.setval('${id.replaceAll("'", "''")}', ${s.last_value}, true);`);

  const after = constraints.filter(([, c]) => c.type === "f" || !c.validated);
  section(`foreign keys, and constraints that are not validated (${after.length})`);
  for (const [, c] of after) line(`alter table ${c.table} add constraint ${c.name} ${c.definition};`);

  const indexes = made("index").filter(([, i]) => !i.of_constraint);
  section(`indexes (${indexes.length})`);
  for (const [, i] of indexes) line(`${i.definition};`);

  const triggers = made("trigger").filter(([, t]) => !t.internal);
  section(`triggers (${triggers.length})`);
  for (const [, t] of triggers) {
    line(`${t.definition};`);
    if (t.enabled !== "O") line(`alter table ${t.table} ${{ D: "disable", A: "enable always", R: "enable replica" }[t.enabled]} trigger ${t.name};`);
  }

  const policies = made("policy");
  section(`policies (${policies.length})`);
  const COMMANDS = { r: "select", a: "insert", w: "update", d: "delete", "*": "all" };
  for (const [, p] of policies) line(`create policy ${p.name} on ${p.table} as ${p.permissive ? "permissive" : "restrictive"} for ${COMMANDS[p.command]} to ${p.roles.join(", ")}` +
    `${p.using ? ` using (${p.using})` : ""}${p.check ? ` with check (${p.check})` : ""};`);

  section("rights: first none, then only these");
  for (const [schema] of made("schema").concat([...bare.schema].filter(([id]) => id === "public"))) {
    for (const [kind, words, word] of [["table", "tables", "table"], ["sequence", "sequences", "sequence"], ["function", "routines", "function"]]) {
      const objects = made(kind).filter(([, o]) => o.schema === schema);
      if (!objects.length) continue;
      // a right that is not the same on the two platforms comes from the platform
      const own = GRANTEES.filter((role) => objects.every(([id, o]) => o[`rights of ${role}`] === hosted[kind].get(id)?.[`rights of ${role}`]));
      if (own.length) line(`revoke all on all ${words} in schema ${schema} from ${own.join(", ")};`);
      for (const [id, o] of objects) for (const role of own) if (o[`rights of ${role}`]) line(`grant ${o[`rights of ${role}`]} on ${word} ${id} to ${role};`);
    }
  }
  for (const [, c] of made("column")) for (const role of GRANTEES) if (c[`rights of ${role}`]) line(`grant ${c[`rights of ${role}`].split(", ").map((r) => `${r} ("${c.name}")`).join(", ")} on table ${c.table} to ${role};`);

  const comments = made("comment");
  section(`comments (${comments.length})`);
  const WORDS = { "table column": "column", "table constraint": "constraint" };
  for (const [, c] of comments) line(`comment on ${WORDS[c.type] ?? c.type} ${c.identity} is ${literal(c.text)};`);

  // the storage schema is of the platform: a database without it gets no bucket, as with the migrations
  const buckets = hosted.rows.get("storage.buckets");
  if (buckets) {
    section(`storage buckets (${buckets.rows.length})`);
    const keep = buckets.columns.map((c, i) => [c, i]).filter(([c, i]) => fresh[c.id] !== "default" || buckets.rows.some((r) => r[i] !== FRESH));
    const names = keep.map(([c]) => c.name);
    line("do $do$", "begin", "  if to_regclass('storage.buckets') is null then", "    raise notice 'storage schema absent: bucket skipped';", "    return;", "  end if;",
      `  insert into storage.buckets (${names.join(", ")}) values`, buckets.rows.map((r) => `    (${keep.map(([, i]) => (r[i] === FRESH ? fresh[buckets.columns[i].id] : literal(r[i]))).join(", ")})`).sort().join(",\n"),
      `    on conflict (id) do update set ${names.filter((n) => n !== '"id"').map((n) => `${n} = excluded.${n}`).join(", ")};`, "end", "$do$;");
  }
  line("", "reset check_function_bodies;");
  return out.join("\n") + "\n";
}

/** The start schema of a list of files, and each difference that the comparison finds. */
export async function makeStartSchema(files, lists = {}) {
  const empty = {};
  for (const platform of Object.keys(PLATFORMS)) { const db = await buildDatabase(platform, []); try { empty[platform] = await readCatalog(db); } finally { await db.close(); } }
  const old = await readList(files, lists);
  const sql = renderStartSchema(old, empty, files, lists);
  return { sql, differences: compareAll(old, await readList([{ name: "the start schema", sql }], lists)), fresh: freshCells(old, lists) };
}

// ---------- the command ----------
const USAGE = "usage: node scripts/start-schema.mjs write --out <file> [--migrations <folder>]\n       node scripts/start-schema.mjs compare --start <file or folder> [--migrations <folder>]";
/** Whether a file is in a folder, also through a symbolic link. The file does not have to exist. */
const inside = (file, dir) => {
  const at = resolve(file), path = existsSync(at) ? realpathSync(at) : join(existsSync(dirname(at)) ? realpathSync(dirname(at)) : dirname(at), basename(at));
  return path.startsWith(realpathSync(dir) + sep);
};

async function main([mode, ...rest]) {
  const need = { write: "--out", compare: "--start" }[mode], opts = { "--migrations": MIGRATIONS_DIR };
  for (let i = 0; i < rest.length; i += 2) { if (![need, "--migrations"].includes(rest[i]) || !rest[i + 1]) throw new Error(USAGE); opts[rest[i]] = rest[i + 1]; }
  if (!need || !opts[need]) throw new Error(USAGE);
  const files = readSource(opts["--migrations"]);
  if (mode === "write" && [opts["--migrations"], MIGRATIONS_DIR].some((d) => inside(opts["--out"], d))) throw new Error(`${opts["--out"]} is in the folder of the migrations: the tool changes nothing there`);
  const { sql, differences, fresh } = mode === "write" ? await makeStartSchema(files) : await compareLists(files, readSource(opts["--start"]));
  console.log(`fresh values: ${fresh.length}. Compare each expression with the migration that inserts the row.`);
  for (const f of fresh) console.log(`  ${f}`);
  if (differences.length) {
    for (const d of differences) console.error(d);
    console.error(`NOT EQUAL: ${differences.length} differences between ${files.length} migrations and the start schema${mode === "write" ? "; no file written" : ""}`);
    return 1;
  }
  if (mode === "write") writeFileSync(opts["--out"], sql);
  console.log(`equal: ${files.length} migrations (${files[0].name} to ${files.at(-1).name}) and the start schema give the same database` + (mode === "write" ? `; wrote ${opts["--out"]}, SHA-256 ${createHash("sha256").update(sql).digest("hex")}` : ""));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(e.message ?? e); process.exitCode = 2; });
}
