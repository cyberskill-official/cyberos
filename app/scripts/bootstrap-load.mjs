// Loads this product's seed once (T-SETUP01-02; AC-19; 0098 bootstrap_load; DEC-208, DEC-219: CyberOS-only, not in the release).
// Usage, from app/, by S:  set -a && source <env file> && set +a && node scripts/bootstrap-load.mjs <ENV_VAR_WITH_DATABASE_URL> <bundle.json> <S email> --yes
// Without --yes it only names the project, the target database ref and the S email, and loads nothing (no connection).
// The argument names the environment variable that holds the connection string; the string itself is never printed. The load is one
// transaction in the database: a refusal writes nothing; the same bundle again prints the recorded result (safe retry).
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { connectClient } from "./pg-connect.mjs";

const [varName, bundlePath, email, confirm] = process.argv.slice(2);
if (!varName || !process.env[varName] || !bundlePath || !email) {
  console.error("usage: node scripts/bootstrap-load.mjs <ENV_VAR_WITH_DATABASE_URL> <bundle.json> <S email>  (the variable must be set)");
  process.exit(2);
}
const bundle = JSON.parse(readFileSync(bundlePath, "utf8"));
const ref = (process.env[varName].match(/postgres\.([a-z0-9]{20})/) || process.env[varName].match(/db\.([a-z0-9]{20})\.supabase/) || [])[1] ?? "local or unknown";
if (confirm !== "--yes") {
  console.log(`would load the seed of project "${bundle?.project?.name}" into database ${ref} as ${email}; add --yes to load`);
  process.exit(0);
}
const client = connectClient(process.env[varName]);
await client.connect();
try {
  const s = (await client.query("select id from users where lower(email) = lower($1)", [email])).rows[0];
  if (!s) throw new Error(`no user ${email}`);
  const r = (await client.query("select bootstrap_load($1::jsonb, $2, $3) as r", [JSON.stringify(bundle), s.id, randomUUID()])).rows[0].r;
  console.log(JSON.stringify(r, null, 2));
} catch (e) {
  console.error(String(e.message ?? e)); process.exitCode = 1;
} finally { await client.end(); }
