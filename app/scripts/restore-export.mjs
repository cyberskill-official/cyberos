// The restore of a logical export lives in installer/restore-export.mjs, so that a release's installer carries it (the
// upgrade's backup and restore, T-DIST01-06); this path keeps the runbook's command line and the imports that use it.
import { fileURLToPath } from "node:url";
import { main } from "../installer/restore-export.mjs";

export * from "../installer/restore-export.mjs";

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
