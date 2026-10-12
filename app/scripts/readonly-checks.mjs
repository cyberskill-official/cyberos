// Read-only database checks (PLAN-RW-001 RW-SAFE-07; REC-AUDIT-002 F-09, inference G3/G10).
// Usage, from app/:  set -a && source .env.local && set +a && node scripts/readonly-checks.mjs STAGING_DATABASE_URL
//                                                           node scripts/readonly-checks.mjs PRODUCTION_DATABASE_URL
// The argument names the environment variable that holds the connection string; the string itself is never printed.
// Everything runs inside one READ ONLY transaction with a statement timeout: nothing can be written.
// Reports: migration level; public functions that anon or authenticated can EXECUTE (only is_member_here may be
// executable by authenticated, nothing by anon, trigger functions included — 0012, 0025, 0047); public tables without row-level security; default
// privileges that would grant EXECUTE on future functions; per-table row counts and project names (main must hold only
// labelled test rows — DEC-043, DEC-066). Exit 1 when a privilege or RLS expectation fails.
import { connectClient } from "./pg-connect.mjs";

const varName = process.argv[2];
if (!varName || !process.env[varName]) {
  console.error("usage: node scripts/readonly-checks.mjs <ENV_VAR_WITH_DATABASE_URL>  (the variable must be set)");
  process.exit(2);
}
const url = process.env[varName];
const ref = (url.match(/postgres\.([a-z0-9]{20})/) || url.match(/db\.([a-z0-9]{20})\.supabase/) || [])[1] ?? "unknown";
// TLS verified against the pinned Supabase CA through the one connection helper (T-SEC01-03, AC-40); localhost exempt.
const client = connectClient(url);
const problems = [];
const q = async (sql) => (await client.query(sql)).rows;
// An optional query may fail (e.g. the CLI's migration table is missing); a savepoint keeps the transaction usable.
const optional = async (sql, fallback) => {
  await client.query("savepoint opt");
  try { const r = await q(sql); await client.query("release savepoint opt"); return r; }
  catch { await client.query("rollback to savepoint opt"); return fallback; }
};

await client.connect();
try {
  await client.query("begin read only");
  await client.query("set local statement_timeout = '15s'");
  console.log(`database: project ref ${ref} (from ${varName})`);

  const mig = await optional(`select count(*)::int n, max(version) latest from supabase_migrations.schema_migrations`, [{ n: "?", latest: "table not readable" }]);
  console.log(`migrations applied: ${mig[0].n}, latest ${mig[0].latest}`);

  const fns = await q(`
    select p.proname as name, pg_get_function_identity_arguments(p.oid) as args,
           has_function_privilege('anon', p.oid, 'execute') as anon,
           has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
           p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
    order by 1`);
  const allowed = new Set(["is_member_here"]);   // 0047 (REC-AUDIT-004 F-037); is_current_member until 0046
  console.log(`\npublic functions executable by anon or authenticated: ${fns.length}`);
  for (const f of fns) {
    const ok = !f.anon && f.authenticated && allowed.has(f.name);
    const note = f.is_trigger ? " (trigger function)" : "";
    console.log(`  ${ok ? "ok  " : "FAIL"} ${f.name}(${f.args}) anon=${f.anon} authenticated=${f.authenticated}${note}`);
    // since 0025 (T-SEC01-05) trigger functions count too: nothing beyond the catalog (app/tests/privilege-catalog.ts)
    if (!ok) problems.push(`function ${f.name} executable by ${f.anon ? "anon" : "authenticated"}${note}`);
  }

  const noRls = await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                         where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity order by 1`);
  console.log(`\npublic tables without row-level security: ${noRls.length}${noRls.length ? " — " + noRls.map((r) => r.relname).join(", ") : ""}`);
  for (const r of noRls) problems.push(`table ${r.relname} without RLS`);

  const defacl = await q(`
    select pg_get_userbyid(d.defaclrole) as owner, d.defaclobjtype as kind, d.defaclacl::text as acl
    from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace
    where n.nspname = 'public' and d.defaclobjtype = 'f'`);
  console.log(`\ndefault privileges for future functions in public:`);
  for (const d of defacl) {
    const grantsOpen = /(^|[{,])(anon|authenticated)=X/.test(d.acl) || /(^|[{,])=X/.test(d.acl);
    // supabase_admin's open defaults are the platform default the privilege catalog declares (app/tests/privilege-catalog.ts,
    // PLATFORM_DEFAULTS; PRG-208, PRG-343): they apply only to objects supabase_admin creates, our migrations run as postgres,
    // and the migration role cannot alter them. Any other owner with open defaults is still a WARN.
    const platform = grantsOpen && d.owner === "supabase_admin";
    console.log(`  ${platform ? "plat" : grantsOpen ? "WARN" : "ok  "} owner ${d.owner}: ${d.acl}`);
    if (platform) console.log("       Supabase platform default (privilege catalog): only objects supabase_admin creates; not alterable by the migration role");
  }
  if (!defacl.length) console.log("  none set");

  const tables = await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                          where n.nspname = 'public' and c.relkind = 'r' order by 1`);
  console.log(`\nrow counts (public, ${tables.length} tables, non-empty only):`);
  let total = 0;
  for (const { relname } of tables) {
    const [{ n }] = await q(`select count(*)::int n from public."${relname.replace(/"/g, '""')}"`);
    total += n;
    if (n) console.log(`  ${relname}: ${n}`);
  }
  console.log(`  total rows: ${total}`);
  const projects = await optional(`select name from public.projects order by created_at`, []);
  console.log(`project names: ${projects.length ? projects.map((p) => JSON.stringify(p.name)).join(", ") : "none"}`);
} finally {
  await client.query("rollback").catch(() => {});
  await client.end();
}

console.log(problems.length ? `\nRESULT: ${problems.length} problem(s)\n  ${problems.join("\n  ")}` : "\nRESULT: privileges and RLS as expected");
process.exit(problems.length ? 1 : 0);
