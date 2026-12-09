// The privilege catalog for the scripts: reads the ONE catalog, supabase/privilege-catalog.ts, that the catalog sweep imports,
// so privilege-catalog-json.mjs (the release's privilege-catalog.json) and readonly-checks.mjs read one source and keep no
// hand-written list of their own. The TypeScript file is compiled in memory with the project's own typescript (no build
// step, nothing written); it may import nothing, so the compiled module runs alone.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const CATALOG_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "privilege-catalog.ts");

/** The syntax the catalog may use: declarations of data and types, literals, and `.map` or `.flatMap` with an arrow function. Any
 *  other syntax (an import, `import.meta`, an element access, `new`, a tagged template, a class) makes the catalog not data. */
const ALLOWED_KINDS = new Set([
  "SourceFile", "EndOfFileToken", "VariableStatement", "VariableDeclarationList", "VariableDeclaration", "ExportKeyword",
  "TypeAliasDeclaration", "UnionType", "LiteralType", "TypeLiteral", "PropertySignature", "TypeReference", "StringKeyword",
  "NumberKeyword", "BooleanKeyword", "QuestionToken", "TupleType", "NamedTupleMember", "ArrayType", "TypeOperator",
  "Identifier", "StringLiteral", "NumericLiteral", "TrueKeyword", "FalseKeyword", "NullKeyword", "NoSubstitutionTemplateLiteral",
  "TemplateExpression", "TemplateHead", "TemplateMiddle", "TemplateTail", "TemplateSpan",
  "ArrayLiteralExpression", "ObjectLiteralExpression", "PropertyAssignment", "ShorthandPropertyAssignment", "SpreadElement",
  "ParenthesizedExpression", "AsExpression", "ArrowFunction", "Parameter", "EqualsGreaterThanToken", "ArrayBindingPattern",
  "BindingElement", "CallExpression", "PropertyAccessExpression",
].map((k) => ts.SyntaxKind[k]));
/** The only methods the catalog calls, each on a list it declares. */
const ALLOWED_METHODS = new Set(["map", "flatMap"]);
/** The names through which code reaches the runtime without an import. The catalog is data, so it uses none of them. */
const RUNTIME_NAMES = new Set(["process", "require", "module", "exports", "globalThis", "global", "window", "self", "eval", "Function",
  "Deno", "Bun", "fetch", "constructor", "prototype", "__proto__"]);

/** Why `source` is not data only, or null when it is. The TypeScript parser reads the file, so a comment or a string that holds
 *  a word such as "from" is not an import (mod01-catalog-loader-lows; review of 1ff41a9e6, M2). ts.preProcessFile finds each
 *  import: static, re-exported, dynamic, require and import type. The syntax tree then has only ALLOWED_KINDS, a property
 *  access names only a method of ALLOWED_METHODS, a call calls only such a method, and no name is one of RUNTIME_NAMES. */
export function catalogStandaloneProblem(source) {
  const imported = ts.preProcessFile(source, true, true).importedFiles;
  if (imported.length > 0) return `it imports ${imported.map((f) => f.fileName).join(", ")}`;
  const file = ts.createSourceFile("privilege-catalog.ts", source, ts.ScriptTarget.ES2022, true);
  let problem = null;
  const visit = (node) => {
    if (problem) return;
    if (!ALLOWED_KINDS.has(node.kind)) problem = `it uses the syntax ${ts.SyntaxKind[node.kind]}`;
    else if (ts.isPropertyAccessExpression(node) && !ALLOWED_METHODS.has(node.name.text)) problem = `it reads the property ${node.name.text}`;
    else if (ts.isCallExpression(node) && !ts.isPropertyAccessExpression(node.expression)) problem = "it calls a function that is not a list method";
    else if (ts.isIdentifier(node) && RUNTIME_NAMES.has(node.text)) problem = `it uses ${node.text}`;
    ts.forEachChild(node, visit);
  };
  visit(file);
  return problem;
}

/** PRIVILEGE_CATALOG of supabase/privilege-catalog.ts. Throws when the file does not stand alone or the list is empty. */
export async function loadPrivilegeCatalog(file = CATALOG_FILE) {
  const source = readFileSync(file, "utf8");
  const problem = catalogStandaloneProblem(source);
  if (problem) throw new Error(`supabase/privilege-catalog.ts does not stand alone: ${problem}. The catalog is data only`);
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

/** Each role that service_role is a member of, directly or not, and each public relation that this role owns or holds a
 *  forbidden privilege on. pg_has_role MEMBER counts every membership on purpose. A membership without INHERIT can give
 *  the privileges of the role through SET ROLE (pg_maintain and MAINTAIN, for example). A membership without INHERIT and
 *  without SET gives no privilege, but the query counts it too: it fails closed. A role that owns a relation gives one row
 *  for each privilege. $1 is the list of forbidden privileges that the server knows. */
const MEMBER_HOLDS_SQL = `
    select r.rolname as role, n.nspname || '.' || c.relname as object, p.priv as privilege, c.relowner = r.oid as owner
    from pg_roles r cross join pg_class c join pg_namespace n on n.oid = c.relnamespace cross join unnest($1::text[]) as p(priv)
    where r.rolname <> 'service_role' and pg_has_role('service_role', r.oid, 'MEMBER')
      and n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and (c.relowner = r.oid or has_table_privilege(r.oid, c.oid, p.priv)
           or (p.priv = 'REFERENCES' and has_any_column_privilege(r.oid, c.oid, 'REFERENCES')))`;

/** The rows of MEMBER_HOLDS_SQL: the roles of service_role that own a public relation or hold a forbidden privilege on one.
 *  Sorted rows { role, object, privilege, owner }; empty when there is none. */
export async function serviceRoleForbiddenMemberHolds(db) {
  const privs = await serviceRoleForbiddenKnown(db);
  return (await db.query(`${MEMBER_HOLDS_SQL} order by 1, 2, 3`, [privs])).rows;
}

/** Each forbidden privilege service_role holds or can get on a public table, view or materialized view: by a direct grant,
 *  through PUBLIC, through a role it inherits, through a role it is a member of without INHERIT (SET ROLE gives that
 *  role's privileges; PRG-3247), or as the owner of the relation (an owner can grant a privilege to itself again; review
 *  of cda8970c2, M2). REFERENCES also counts when it is granted on one column only. Sorted rows
 *  { object, privilege }, each pair once; empty when there is none. serviceRoleForbiddenMemberHolds names the roles. */
export async function serviceRoleForbiddenTableGrants(db) {
  const privs = await serviceRoleForbiddenKnown(db);
  const r = await db.query(`
    select n.nspname || '.' || c.relname as object, p.priv as privilege
    from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join unnest($1::text[]) as p(priv)
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and (has_table_privilege('service_role', c.oid, p.priv)
           or (p.priv = 'REFERENCES' and has_any_column_privilege('service_role', c.oid, 'REFERENCES'))
           or c.relowner = (select oid from pg_roles where rolname = 'service_role'))
    union
    select m.object, m.privilege from (${MEMBER_HOLDS_SQL}) m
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
