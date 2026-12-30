#!/usr/bin/env node
// The one step that puts the entitlement issuer's public key into the release (spec REQ-ENT-01; ADR-018 points 1 and 2; DEC-571,
// DEC-572). Security-sensitive (key handling): reviewed at high effort.
//   node scripts/entitlement-signer.mjs --key "ssh-ed25519 AAAA..." --fingerprint HEX --release YEAR.MONTH.BUILD [--replace]
// The issuer gives the two lines that its tool prints. The step refuses a key that does not have this fingerprint. After all its checks
// it writes four places: installer/entitlement-signer.pub, ENTITLEMENT_SIGNER in src/security/entitlement.ts, the next free migration,
// which adds the fingerprint to entitlement_signers, and SCHEMA_MIGRATION in src/domain/export.ts, which names the newest migration.
// Then it reads them back. --replace changes a key that the release holds already (a lost or a stolen key). The comment of the given
// line is left out: this repository is public.
// After the step, in this order:
//   1. npm run schema:snapshot
//   2. In tests/test-entitlement.mjs, change TEST_SIGNER_FINGERPRINT to a value that it never had ("f".repeat(64) for the first real key).
//      Staging holds the earlier test key, the push of the new migration makes the real key the current one there, and a key in the
//      history never becomes current again (DEC-571: the harness changes one time for staging).
//   3. In scripts/start-schema.mjs, add this line to FRESH_EXPRESSIONS, if it is not there: "public.entitlement_signers.added_at": "default".
//      The new row gets the time of its run, and the start schema must know that column. Do not add the line before the key: then it fails.
//   4. npx vitest run tests/entitlement tests/installer tests/logical_export.test.ts tests/e2e_local_entitlement.test.ts tests/start_schema.test.ts
//   5. python3 ../sdd/tools/sdd_docs.py --write (README.md, AGENTS.md and app/README.md name the newest migration; the gate checks it)
//   6. Commit all of it in one pull request. Stephen compares the fingerprint with the issuer's.
// A test key never goes through this step (DEC-571): a migration reaches every installation.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { entitlementSigner, keyFingerprint } from "../installer/entitlement.mjs";

const APP = fileURLToPath(new URL("..", import.meta.url));
const VALUE = /^export const ENTITLEMENT_SIGNER: string \| null = (null|"[^"\n]*");$/gm;
const NEWEST = /^export const SCHEMA_MIGRATION = "\d{4}";$/gm;

/** The migration that makes this key the current one: one row, and nothing else (ADR-018 point 2). */
export function signerMigration(line, release) {
  if (!/^\d{4}\.\d{1,2}\.\d{1,6}$/.test(release)) throw new Error("the release is not of the form YEAR.MONTH.BUILD");
  return `-- The entitlement key of release ${release} (ADR-018 point 2; REQ-ENT-01, REQ-ENT-03; DEC-571, DEC-572). Security-sensitive.
-- The fingerprint is the SHA-256 of the key in app/installer/entitlement-signer.pub. Written by app/scripts/entitlement-signer.mjs.
-- Forward-only: entitlement_signers is append-only. A later release replaces the key with a row of its own.
insert into public.entitlement_signers (fingerprint, release) values ('${keyFingerprint(line)}', '${release}');
`;
}

/** Checks the key and writes the four places under `app`. Throws, with nothing written, when a check fails. */
export function setSigner({ key, fingerprint, release, replace = false }, app = APP) {
  if (String(key).includes("PRIVATE KEY")) throw new Error("this is a private key; give only the public line");
  if (String(key).trim().includes("\n")) throw new Error("the key is not one line");
  const print = keyFingerprint(key);   // refuses a line that is not one ssh-ed25519 key
  if (print !== String(fingerprint).trim()) throw new Error(`the key has the fingerprint ${print}, and the given fingerprint is another one`);
  const line = `ssh-ed25519 ${String(key).trim().split(/\s+/)[1]} cyberos-entitlement`;
  const [pub, ts, schema, dir] = ["installer/entitlement-signer.pub", "src/security/entitlement.ts", "src/domain/export.ts", "supabase/migrations"].map((p) => join(app, p));
  const held = entitlementSigner(pub);
  if (held !== null && !replace) throw new Error("the release holds an entitlement key already; use --replace only to replace a lost or a stolen key");
  if (held === null && replace) throw new Error("the release holds no entitlement key, so there is none to replace");
  const files = readdirSync(dir).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
  // the database keeps each fingerprint one time, so a key that a migration added already never becomes current again
  if (files.some((f) => readFileSync(join(dir, f), "utf8").includes(print))) throw new Error("a migration holds this key already; a replaced key never comes back");
  const source = readFileSync(ts, "utf8");
  if ((source.match(VALUE) ?? []).length !== 1) throw new Error("src/security/entitlement.ts does not hold ENTITLEMENT_SIGNER exactly one time");
  const newest = readFileSync(schema, "utf8");
  if ((newest.match(NEWEST) ?? []).length !== 1) throw new Error("src/domain/export.ts does not hold SCHEMA_MIGRATION exactly one time");
  const sql = signerMigration(line, release);
  const number = String(Number(files.at(-1)?.slice(0, 4) ?? 0) + 1).padStart(4, "0");
  const migration = `${number}_entitlement_signer_key.sql`;
  writeFileSync(join(dir, migration), sql, { flag: "wx" });
  writeFileSync(pub, `# The release's entitlement key (ADR-018 point 1; spec REQ-ENT-01): one ssh-ed25519 public key line, the key the entitlement
# issuer signs entitlement files with (ssh-keygen -Y sign -n cyberos-entitlement). Its private half is held offline by the issuer
# and never reaches an installation or this repository's CI (R-59). app/scripts/entitlement-signer.mjs writes this file, the same
# line in app/src/security/entitlement.ts, and the migration that adds the fingerprint to entitlement_signers.
# Fingerprint (SHA-256 of the key): ${print}
${line}
`);
  writeFileSync(ts, source.replace(VALUE, () => `export const ENTITLEMENT_SIGNER: string | null = ${JSON.stringify(line)};`));
  writeFileSync(schema, newest.replace(NEWEST, `export const SCHEMA_MIGRATION = "${number}";`));
  if (entitlementSigner(pub) !== line || !readFileSync(schema, "utf8").includes(`SCHEMA_MIGRATION = "${number}";`) || !readFileSync(ts, "utf8").includes(`= ${JSON.stringify(line)};`) || readFileSync(join(dir, migration), "utf8") !== sql)
    throw new Error("the read-back differs from what was written; undo the change with git");
  return { line, fingerprint: print, migration };
}

function main(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--replace") o.replace = true;
    else if (["--key", "--fingerprint", "--release"].includes(argv[i]) && argv[i + 1] !== undefined) o[argv[i].slice(2)] = argv[++i];
    else return usage();
  }
  if (!o.key || !o.fingerprint || !o.release) return usage();
  try {
    const r = setSigner(o);
    console.log(`fingerprint: ${r.fingerprint}\nwritten: installer/entitlement-signer.pub, src/security/entitlement.ts, src/domain/export.ts, supabase/migrations/${r.migration}\nnext: the steps in the header of this script, from npm run schema:snapshot`);
    return 0;
  } catch (e) { console.error(`refused: ${e.message}`); return 1; }
}
function usage() { console.error('usage: node scripts/entitlement-signer.mjs --key "ssh-ed25519 AAAA..." --fingerprint HEX --release YEAR.MONTH.BUILD [--replace]'); return 2; }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
