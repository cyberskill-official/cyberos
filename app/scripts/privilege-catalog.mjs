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
