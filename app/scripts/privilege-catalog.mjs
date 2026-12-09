// The privilege catalog for the scripts: reads the ONE catalog, tests/privilege-catalog.ts, that the catalog sweep imports,
// so privilege-catalog-json.mjs (the release's privilege-catalog.json) and readonly-checks.mjs read one source and keep no
// hand-written list of their own. The TypeScript file is compiled in memory with the project's own typescript (no build
// step, nothing written); it may import nothing, so the compiled module runs alone.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const CATALOG_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "tests", "privilege-catalog.ts");

/** PRIVILEGE_CATALOG of tests/privilege-catalog.ts. Throws when the file imports another module or the list is empty. */
export async function loadPrivilegeCatalog(file = CATALOG_FILE) {
  const source = readFileSync(file, "utf8");
  if (/^\s*import\s|^\s*export\s[^;]*\sfrom\s|\bimport\s*\(|\brequire\s*\(/m.test(source))   // a static, re-exported or dynamic import (review L6)
    throw new Error("tests/privilege-catalog.ts imports another module; the catalog must stand alone");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const mod = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
  const entries = mod.PRIVILEGE_CATALOG;
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("PRIVILEGE_CATALOG is missing or empty");
  return entries;
}

/** The functions (`public.<name>(<argument types>)`) the catalog lets `role` execute: its own EXECUTE entries and PUBLIC's,
 *  since a grant to PUBLIC reaches every role. */
export function executableBy(catalog, role) {
  return new Set(catalog.filter((e) => e.kind === "function" && e.privilege === "EXECUTE" && (e.grantee === role || e.grantee === "PUBLIC")).map((e) => e.object));
}

/** Every public function anon or authenticated can execute, named as the catalog names functions (installer/sweep.mjs). */
export const EXECUTABLE_FUNCTIONS_SQL = `
    select n.nspname || '.' || p.proname || '(' || oidvectortypes(p.proargtypes) || ')' as object,
           p.proname as name, pg_get_function_identity_arguments(p.oid) as args,
           has_function_privilege('anon', p.oid, 'execute') as anon,
           has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
           p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
    order by 1`;

/** The roles that can execute `row` (a row of EXECUTABLE_FUNCTIONS_SQL) without the catalog declaring it; empty when the
 *  catalog declares every role that can. */
export function undeclaredExecutors(row, catalog) {
  const out = [];
  for (const role of ["anon", "authenticated"]) if (row[role] && !executableBy(catalog, role).has(row.object)) out.push(role);
  return out;
}

// ---------- service_role: the four table privileges it never holds (0169; Stephen's answer of 2026-12-09 17:38 +07, batch 12 G1 A) ----------
// service_role is outside the catalog above: it holds SELECT, INSERT, UPDATE and DELETE at most on a public table (0011).
// This list is the one declaration of the privileges it never holds. Migration 0169 revokes them, readonly-checks.mjs fails
// on them and tests/service_role_grants.test.ts checks both against this list.

/** The table privileges service_role never holds on a public relation. MAINTAIN exists from PostgreSQL 17 only. */
export const SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES = Object.freeze(["MAINTAIN", "REFERENCES", "TRIGGER", "TRUNCATE"]);

/** The table privileges of PostgreSQL 17 (GRANT ... ON TABLE). */
export const TABLE_PRIVILEGES = Object.freeze(["DELETE", "INSERT", "MAINTAIN", "REFERENCES", "SELECT", "TRIGGER", "TRUNCATE", "UPDATE"]);

/** The table privileges a migration can give service_role: all table privileges except the forbidden ones (0011, 0169). */
export const SERVICE_ROLE_DECLARABLE_TABLE_PRIVILEGES = Object.freeze(
  TABLE_PRIVILEGES.filter((p) => !SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES.includes(p)));

/** The owner of the Supabase platform defaults. The migration role cannot alter them (readonly-checks.mjs, PRG-208). */
export const PLATFORM_DEFAULT_OWNER = "supabase_admin";

/** The forbidden privileges that the connected server knows: without MAINTAIN before PostgreSQL 17. */
export async function serviceRoleForbiddenKnown(db) {
  const v = Number((await db.query(`select current_setting('server_version_num')::int as n`)).rows[0].n);
  return SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES.filter((p) => p !== "MAINTAIN" || v >= 170000);
}

/** Each forbidden privilege service_role holds on a public table, view or materialized view: by a direct grant, through
 *  PUBLIC or through a role it is a member of. REFERENCES also counts when it is granted on one column only. Sorted rows
 *  { object, privilege }; empty when there is none. */
export async function serviceRoleForbiddenTableGrants(db) {
  const privs = await serviceRoleForbiddenKnown(db);
  const r = await db.query(`
    select n.nspname || '.' || c.relname as object, p.priv as privilege
    from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join unnest($1::text[]) as p(priv)
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and (has_table_privilege('service_role', c.oid, p.priv)
           or (p.priv = 'REFERENCES' and has_any_column_privilege('service_role', c.oid, 'REFERENCES')))
    order by 1, 2`, [privs]);
  return r.rows;
}

/** Each default privilege that gives service_role a forbidden privilege on a new table in schema public: the entries for
 *  schema public and the entries for all schemas. Sorted rows { owner, scope, privilege, platform }; platform is true for
 *  the Supabase platform owner, whose defaults the migration role cannot alter. */
export async function serviceRoleForbiddenDefaults(db) {
  const privs = await serviceRoleForbiddenKnown(db);
  const r = await db.query(`
    select pg_get_userbyid(d.defaclrole) as owner, case when d.defaclnamespace = 0 then '*' else 'public' end as scope,
           a.privilege_type as privilege
    from pg_default_acl d cross join lateral aclexplode(d.defaclacl) a
    where d.defaclobjtype = 'r' and (d.defaclnamespace = 0 or d.defaclnamespace = 'public'::regnamespace)
      and a.grantee = (select oid from pg_roles where rolname = 'service_role') and a.privilege_type = any($1::text[])
    order by 1, 2, 3`, [privs]);
  return r.rows.map((x) => ({ ...x, platform: x.owner === PLATFORM_DEFAULT_OWNER }));
}
