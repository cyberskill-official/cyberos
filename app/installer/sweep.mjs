// The catalog sweep (T-SEC01-04, AC-39; ADR-008 point 5), one implementation for the test suite (tests/privileges.test.ts)
// and the installer's verify step (T-DIST01-05, AC-DIST-03). Lists every privilege PUBLIC, anon and authenticated hold on
// the tables, views, sequences, columns and functions of schema public, every default privilege granted to them (explicit
// rows of pg_default_acl, and the built-in defaults of the migration role and of every owner of public objects where no
// global row replaces them), and every privilege anon or authenticated hold effectively (through PUBLIC or role
// membership). Compares them with a declared catalog (supabase/privilege-catalog.ts, shipped in a release as
// privilege-catalog.json): any privilege outside it, and any declared privilege the database does not hold, is reported.
// `db` is anything with query(sql, params) → {rows}: a pg client, or the test harness's PGlite.

const KIND = { r: "table", p: "table", v: "view", m: "materialized view", f: "foreign table", S: "sequence" };
const DEFAULT_WHAT = { r: "tables", S: "sequences", f: "functions" };
const ACLDEFAULT_CODE = { r: "r", S: "s", f: "f" };   // pg_default_acl objtype → acldefault() code

// aclexplode() rows for the three grantees; grantee 0 is PUBLIC.
const GRANTEE_SQL = `case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end`;
const GRANTEE_FILTER = `(a.grantee = 0 or a.grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated')))`;

/** The schema of the values that no role of the API reads: today the key of the MCP client ids (0241). The catalog, the export and
 *  a GOD act cover `public` only, so this schema has its own check, privateSchemaAccess. */
export const PRIVATE_SCHEMA = "cyberos_private";

export const key = (e) => `${e.kind}|${e.grantee}|${e.object}|${e.privilege}`;

/** Everything the three grantees hold in schema public, read from the system catalog. */
export async function heldPrivileges(db) {
  const out = [];
  const rel = await db.query(`
    select c.relkind::text as relkind, n.nspname || '.' || c.relname as object, ${GRANTEE_SQL} as grantee, a.privilege_type as privilege
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(coalesce(c.relacl, acldefault((case when c.relkind = 'S' then 's' else 'r' end)::"char", c.relowner))) a
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S') and ${GRANTEE_FILTER}`);
  for (const r of rel.rows) out.push({ grantee: r.grantee, kind: KIND[r.relkind], object: r.object, privilege: r.privilege, source: "acl" });

  const col = await db.query(`
    select n.nspname || '.' || c.relname || '.' || att.attname as object, ${GRANTEE_SQL} as grantee, a.privilege_type as privilege
    from pg_attribute att join pg_class c on c.oid = att.attrelid join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(att.attacl) a
    where n.nspname = 'public' and att.attnum > 0 and not att.attisdropped and att.attacl is not null and ${GRANTEE_FILTER}`);
  for (const r of col.rows) out.push({ grantee: r.grantee, kind: "column", object: r.object, privilege: r.privilege, source: "acl" });

  const fn = await db.query(`
    select n.nspname || '.' || p.proname || '(' || oidvectortypes(p.proargtypes) || ')' as object, ${GRANTEE_SQL} as grantee,
           a.privilege_type as privilege, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f'::"char", p.proowner))) a
    where n.nspname = 'public' and ${GRANTEE_FILTER}`);
  for (const r of fn.rows) out.push({ grantee: r.grantee, kind: "function", object: r.object, privilege: r.privilege, source: r.is_trigger ? "acl (trigger function)" : "acl" });

  // Explicit default privileges: rows for schema public and global rows (namespace 0), any owner role.
  const def = await db.query(`
    select pg_get_userbyid(d.defaclrole) as role, coalesce(n.nspname, '*') as schema, d.defaclobjtype::text as objtype,
           ${GRANTEE_SQL} as grantee, a.privilege_type as privilege
    from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
    cross join lateral aclexplode(d.defaclacl) a
    where (d.defaclnamespace = 0 or n.nspname = 'public') and d.defaclobjtype in ('r', 'S', 'f') and ${GRANTEE_FILTER}`);
  for (const r of def.rows) out.push({ grantee: r.grantee, kind: "default", object: `default:${r.role}:${r.schema}:${DEFAULT_WHAT[r.objtype]}`, privilege: r.privilege, source: "pg_default_acl" });

  // Built-in defaults (no global pg_default_acl row replaces them) of the migration role and of every owner of
  // objects in public — e.g. EXECUTE to PUBLIC on every new function. A per-schema row can only add to these.
  const builtin = await db.query(`
    with owners as (
      select current_user::name as role
      union select pg_get_userbyid(c.relowner) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public'
      union select pg_get_userbyid(p.proowner) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'),
    kinds(objtype, code) as (values ('r', 'r'), ('S', 's'), ('f', 'f'))
    select o.role, k.objtype, ${GRANTEE_SQL} as grantee, a.privilege_type as privilege
    from owners o cross join kinds k
    cross join lateral aclexplode(acldefault(k.code::"char", (select oid from pg_roles where rolname = o.role))) a
    where not exists (select 1 from pg_default_acl d where d.defaclrole = (select oid from pg_roles where rolname = o.role)
                        and d.defaclnamespace = 0 and d.defaclobjtype::text = k.objtype)
      and ${GRANTEE_FILTER}`);
  for (const r of builtin.rows) out.push({ grantee: r.grantee, kind: "default", object: `default:${r.role}:*:${DEFAULT_WHAT[r.objtype]}`, privilege: r.privilege, source: `built-in default (${ACLDEFAULT_CODE[r.objtype]})` });
  return out;
}

/** Privileges anon/authenticated hold *effectively* (via PUBLIC, membership or a direct grant) on public objects. */
export async function effectivePrivileges(db) {
  const v = Number((await db.query(`select current_setting('server_version_num')::int as n`)).rows[0].n);
  const tablePrivs = ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", ...(v >= 170000 ? ["MAINTAIN"] : [])];
  const r = await db.query(`
    select g.rolname as grantee, c.relkind::text as relkind, n.nspname || '.' || c.relname as object, p.priv as privilege
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) g
    cross join unnest($1::text[]) as p(priv)
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and has_table_privilege(g.rolname, c.oid, p.priv)
    union all
    select g.rolname, 'S', n.nspname || '.' || c.relname, p.priv
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) g
    cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) as p(priv)
    where n.nspname = 'public' and c.relkind = 'S' and has_sequence_privilege(g.rolname, c.oid, p.priv)
    union all
    select g.rolname, 'F', n.nspname || '.' || pr.proname || '(' || oidvectortypes(pr.proargtypes) || ')', 'EXECUTE'
    from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
    cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) g
    where n.nspname = 'public' and has_function_privilege(g.rolname, pr.oid, 'EXECUTE')`, [tablePrivs]);
  return r.rows.map((x) => ({ grantee: x.grantee, kind: x.relkind === "F" ? "function" : KIND[x.relkind], object: x.object, privilege: x.privilege, source: "effective" }));
}

/** Each privilege that anon, authenticated or service_role holds, directly or through PUBLIC or a role, on the private schema,
 *  its tables, their columns and its functions. The correct answer is an empty list: only the owner has access. */
export async function privateSchemaAccess(db) {
  const v = Number((await db.query(`select current_setting('server_version_num')::int as n`)).rows[0].n);
  const tablePrivs = ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", ...(v >= 170000 ? ["MAINTAIN"] : [])];
  const r = await db.query(`
    with g as (select oid, rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')),
         n as (select oid, nspname from pg_namespace where nspname = $2)
    select g.rolname as grantee, 'schema' as kind, n.nspname::text as object, p.priv as privilege
    from g cross join n cross join unnest(array['USAGE', 'CREATE']) as p(priv) where has_schema_privilege(g.oid, n.oid, p.priv)
    union all
    select g.rolname, 'table', n.nspname || '.' || c.relname, p.priv
    from g cross join n join pg_class c on c.relnamespace = n.oid and c.relkind in ('r', 'p', 'v', 'm', 'f') cross join unnest($1::text[]) as p(priv)
    where has_table_privilege(g.oid, c.oid, p.priv)
       or (p.priv in ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES') and has_any_column_privilege(g.oid, c.oid, p.priv))
    union all
    select g.rolname, 'function', n.nspname || '.' || f.proname || '(' || oidvectortypes(f.proargtypes) || ')', 'EXECUTE'
    from g cross join n join pg_proc f on f.pronamespace = n.oid where has_function_privilege(g.oid, f.oid, 'EXECUTE')
    order by 1, 2, 3, 4`, [tablePrivs, PRIVATE_SCHEMA]);
  return r.rows.map((x) => ({ grantee: x.grantee, kind: x.kind, object: x.object, privilege: x.privilege, source: "effective" }));
}

/** Compare what the database grants with the declared catalog: {undeclared, missing}, each sorted. */
export async function sweep(db, catalog) {
  const exact = new Set(catalog.map(key));
  const platform = catalog.filter((e) => e.platform);
  const covered = (h) =>
    exact.has(key(h)) || platform.some((p) => p.grantee === h.grantee && p.kind === h.kind && p.object === h.object && (p.privilege === "*" || p.privilege === h.privilege));
  const held = await heldPrivileges(db);
  const undeclared = held.filter((h) => !covered(h));
  // effective privileges of anon/authenticated must be covered by a catalog entry for that role or for PUBLIC
  for (const e of await effectivePrivileges(db))
    if (!covered(e) && !covered({ ...e, grantee: "PUBLIC" }) && !undeclared.some((u) => key(u) === key(e))) undeclared.push(e);
  const heldKeys = new Set(held.map(key));
  const missing = catalog.filter((e) => !e.platform && !heldKeys.has(key(e)));
  const order = (a, b) => key(a).localeCompare(key(b));
  return { undeclared: undeclared.sort(order), missing: [...missing].sort(order) };
}

/** One line per difference, as the test and the installer report them. */
export const sweepReport = (r) => [
  ...r.undeclared.map((u) => `UNDECLARED ${u.grantee} ${u.privilege} on ${u.kind} ${u.object} [${u.source}]`),
  ...r.missing.map((m) => `MISSING (declared, not held) ${m.grantee} ${m.privilege} on ${m.kind} ${m.object}`),
];
