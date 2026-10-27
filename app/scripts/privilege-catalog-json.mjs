// The privilege catalog as data for a release (T-DIST01-03; ADR-009 Decision 1, ADR-008 point 5): reads the ONE catalog,
// tests/privilege-catalog.ts, that the catalog sweep imports, so the sweep and the installer's verify step read one source.
//   npm run -s privilege-catalog:json > privilege-catalog.json      (sdd/tools/sdd_release.py build --catalog takes the file)
// The TypeScript file is compiled in memory with the project's own typescript (no build step, nothing written); it may
// import nothing, so the compiled module runs alone. Output: PRIVILEGE_CATALOG as a JSON list, sorted, one key order.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const file = join(dirname(fileURLToPath(import.meta.url)), "..", "tests", "privilege-catalog.ts");
const source = readFileSync(file, "utf8");
if (/^\s*import\s|^\s*export\s[^;]*\sfrom\s|\bimport\s*\(|\brequire\s*\(/m.test(source)) {   // a static, re-exported or dynamic import (review L6)
  console.error("privilege-catalog-json: tests/privilege-catalog.ts imports another module; the catalog must stand alone");
  process.exit(1);
}
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const mod = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const entries = mod.PRIVILEGE_CATALOG;
if (!Array.isArray(entries) || entries.length === 0) {
  console.error("privilege-catalog-json: PRIVILEGE_CATALOG is missing or empty");
  process.exit(1);
}
const key = (e) => [e.grantee, e.kind, e.object, e.privilege].join("\u0000");
const sorted = [...entries].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
const ordered = (e) => Object.fromEntries(Object.keys(e).sort().map((k) => [k, e[k]]));
process.stdout.write(JSON.stringify(sorted.map(ordered), null, 2) + "\n");
