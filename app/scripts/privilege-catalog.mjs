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
/** The only methods the catalog calls. Each call has one arrow function as its argument, and the object of the call is a list
 *  that the catalog declares (listSource). */
const ALLOWED_METHODS = new Set(["map", "flatMap"]);
/** The names that the catalog may not give to a property or to a constant: the runtime calls a method with such a name without
 *  a call in the source (`then` on a module, `toJSON` in JSON.stringify, `toString` in a template), or the name changes the
 *  prototype of an object. */
const DENIED_KEYS = new Set(["__proto__", "constructor", "prototype", "then", "toJSON", "toString", "valueOf", "toLocaleString",
  "get", "set"]);

/** The expression without parentheses and without `as`. */
const bare = (e) => (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) ? bare(e.expression) : e);
/** The text of a property name, or null when the name is not a plain identifier or string. */
const keyText = (name) => (ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null);

/** Why `source` is not data only, or null when it is. The TypeScript parser reads the file, so a comment or a string that holds
 *  a word such as "from" is not an import (mod01-catalog-loader-lows; review of 1ff41a9e6, M2; review round 2 of the catalog,
 *  M-1). The rules:
 *  - ts.preProcessFile finds no import. It finds static, re-exported and dynamic imports, require and import type.
 *  - Each node of the syntax tree is of a kind in ALLOWED_KINDS.
 *  - Each statement is a type or a `const`.
 *  - Each name of a value is a top-level constant, or a parameter of an arrow function that holds it. No global is in scope.
 *  - Each property access is `.map` or `.flatMap` on a list that the catalog declares, and each call is such an access.
 *  - Each call has one argument, an arrow function, and an arrow function occurs only in that place.
 *  - Each property access is the function of a call. A parameter has no default value and no name of a top-level constant.
 *  - No property name and no constant name is in DENIED_KEYS. */
export function catalogStandaloneProblem(source) {
  const imported = ts.preProcessFile(source, true, true).importedFiles;
  if (imported.length > 0) return `it imports ${imported.map((f) => f.fileName).join(", ")}`;
  const file = ts.createSourceFile("privilege-catalog.ts", source, ts.ScriptTarget.ES2022, true);
  const consts = new Map();   // the top-level constants and their values
  for (const st of file.statements) {
    if (ts.isTypeAliasDeclaration(st)) continue;
    if (!ts.isVariableStatement(st) || !(st.declarationList.flags & ts.NodeFlags.Const)) return "it has a statement that is not a type or a const";
    for (const d of st.declarationList.declarations) {
      if (!ts.isIdentifier(d.name) || !d.initializer) return "it declares a constant without a plain name and a value";
      if (DENIED_KEYS.has(d.name.text)) return `it declares the constant ${d.name.text}`;
      consts.set(d.name.text, d.initializer);
    }
  }
  /** True when `e` is a list that the catalog declares: an array literal, a constant whose value is such a list, or a call of
   *  .map or .flatMap on such a list. */
  const listSource = (e, seen = new Set()) => {
    e = bare(e);
    if (ts.isArrayLiteralExpression(e)) return true;
    if (ts.isIdentifier(e)) return !seen.has(e.text) && consts.has(e.text) && listSource(consts.get(e.text), new Set([...seen, e.text]));
    return ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && ALLOWED_METHODS.has(e.expression.name.text)
      && listSource(e.expression.expression, seen);
  };
  /** The names that the parameters of `fn` bind. */
  const bound = (fn) => {
    const out = new Set();
    const add = (n) => { if (ts.isIdentifier(n)) out.add(n.text); else n.elements.forEach((el) => { if (ts.isBindingElement(el)) add(el.name); }); };
    fn.parameters.forEach((p) => add(p.name));
    return out;
  };
  /** True when the identifier `node` is not a value: a type, or the name of a declaration, property or property access. */
  const notAValue = (node) => {
    const p = node.parent;
    return ts.isTypeReferenceNode(p) || ts.isTypeAliasDeclaration(p) || ts.isNamedTupleMember(p) || ts.isPropertySignature(p)
      || (ts.isPropertyAssignment(p) && p.name === node) || (ts.isPropertyAccessExpression(p) && p.name === node)
      || (ts.isVariableDeclaration(p) && p.name === node) || (ts.isParameter(p) && p.name === node)
      || (ts.isBindingElement(p) && p.name === node);
  };
  let problem = null;
  const visit = (node, scope) => {
    if (problem) return;
    if (!ALLOWED_KINDS.has(node.kind)) problem = `it uses the syntax ${ts.SyntaxKind[node.kind]}`;
    else if (ts.isPropertyAccessExpression(node) && !(ALLOWED_METHODS.has(node.name.text) && listSource(node.expression)))
      problem = `it reads the property ${node.name.text} of something that is not a list it declares`;
    else if (ts.isPropertyAccessExpression(node) && !(ts.isCallExpression(node.parent) && node.parent.expression === node))
      problem = `it uses .${node.name.text} as a value, not as a call`;   // review round 3 of the catalog, M-1
    else if ((ts.isParameter(node) || ts.isBindingElement(node)) && node.initializer) problem = "it gives a parameter a default value";
    else if ((ts.isParameter(node) || ts.isBindingElement(node)) && ts.isIdentifier(node.name) && consts.has(node.name.text))
      problem = `it has a parameter with the name of the constant ${node.name.text}`;
    else if (ts.isCallExpression(node) && !(ts.isPropertyAccessExpression(node.expression) && node.arguments.length === 1
             && ts.isArrowFunction(node.arguments[0]))) problem = "it calls a function that is not .map or .flatMap with one arrow function";
    else if (ts.isArrowFunction(node) && !(ts.isCallExpression(node.parent) && node.parent.arguments[0] === node))
      problem = "it has an arrow function that is not the argument of .map or .flatMap";
    else if ((ts.isPropertyAssignment(node) || ts.isPropertySignature(node)) && DENIED_KEYS.has(keyText(node.name) ?? ""))
      problem = `it uses the property name ${keyText(node.name)}`;
    else if ((ts.isPropertyAssignment(node) || ts.isPropertySignature(node)) && keyText(node.name) === null)
      problem = "it uses a property name that is not a plain name or string";
    else if (ts.isShorthandPropertyAssignment(node) && DENIED_KEYS.has(node.name.text)) problem = `it uses the property name ${node.name.text}`;
    else if (ts.isIdentifier(node) && !notAValue(node) && !consts.has(node.text) && !scope.has(node.text))
      problem = `it uses ${node.text}, which it does not declare`;
    if (problem) return;
    const inner = ts.isArrowFunction(node) ? new Set([...scope, ...bound(node)]) : scope;
    ts.forEachChild(node, (c) => visit(c, inner));
  };
  visit(file, new Set());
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
  // a second check, on the result: each entry is a plain object, and each value is a string or true (review round 3, M-1)
  for (const [i, e] of entries.entries()) {
    if (e === null || typeof e !== "object" || Object.getPrototypeOf(e) !== Object.prototype)
      throw new Error(`PRIVILEGE_CATALOG entry ${i} is not a plain object`);
    for (const [k, v] of Object.entries(e))
      if (typeof v !== "string" && v !== true) throw new Error(`PRIVILEGE_CATALOG entry ${i} has the field ${k}, which is not a string or true`);
  }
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
