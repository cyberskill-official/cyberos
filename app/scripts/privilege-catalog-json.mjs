// The privilege catalog as data for a release (T-DIST01-03; ADR-009 Decision 1, ADR-008 point 5): reads the ONE catalog,
// supabase/privilege-catalog.ts, that the catalog sweep imports, so the sweep and the installer's verify step read one source.
//   npm run -s privilege-catalog:json > privilege-catalog.json      (sdd/tools/sdd_release.py build runs it itself)
// The catalog is loaded by scripts/privilege-catalog.mjs (compiled in memory, nothing written; it may import nothing).
// Output: PRIVILEGE_CATALOG as a JSON list, sorted, one key order.
import { loadPrivilegeCatalog } from "./privilege-catalog.mjs";

let entries;
try { entries = await loadPrivilegeCatalog(); } catch (e) {
  console.error(`privilege-catalog-json: ${e.message}`);
  process.exit(1);
}
const key = (e) => [e.grantee, e.kind, e.object, e.privilege].join("\u0000");
const sorted = [...entries].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
const ordered = (e) => Object.fromEntries(Object.keys(e).sort().map((k) => [k, e[k]]));
process.stdout.write(JSON.stringify(sorted.map(ordered), null, 2) + "\n");
