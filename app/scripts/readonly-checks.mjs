// Read-only database checks (PLAN-RW-001 RW-SAFE-07; REC-AUDIT-002 F-09, inference G3/G10).
// Usage, from app/:  set -a && source .env.local && set +a && node scripts/readonly-checks.mjs STAGING_DATABASE_URL
//                                                           node scripts/readonly-checks.mjs PRODUCTION_DATABASE_URL
// The argument names the environment variable that holds the connection string; the string itself is never printed.
// Everything runs inside one READ ONLY transaction with a statement timeout: nothing can be written.
// Reports: migration level; public functions that anon or authenticated can EXECUTE (only what the privilege catalog,
// supabase/privilege-catalog.ts, declares for that role, read through scripts/privilege-catalog.mjs; the catalog names the
// functions, and this comment names none, so it cannot go out of date; trigger functions included — 0012, 0025); public tables
// and tables of the private schema (cyberos_private, installer/sweep.mjs PRIVATE_SCHEMA) without row-level security; each privilege
// of anon, authenticated and service_role in the private schema (privateSchemaAccess; none is permitted, 0252); default
// privileges that would grant EXECUTE on future functions; the forbidden service_role table privileges (0169,
// SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES) on a table and in the default privileges for new tables, with the roles of
// service_role that give one through a membership (PRG-3247); the condition of DEC-602, that the API gives no client a way to
// empty the tables of the storage (storage-exposure.mjs, which also names what this check cannot see); per-table row counts and project names (main must hold only
// labelled test rows — DEC-043, DEC-066). Exit 1 when a privilege or RLS expectation fails.
import { connectClient } from "./pg-connect.mjs";
import { PRIVATE_SCHEMA, privateSchemaAccess } from "../installer/sweep.mjs";
import { loadPrivilegeCatalog, EXECUTABLE_FUNCTIONS_SQL, undeclaredExecutors, PLATFORM_DEFAULT_OWNER, SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES,
  serviceRoleForbiddenTableGrants, serviceRoleForbiddenMemberHolds, serviceRoleForbiddenDefaults } from "./privilege-catalog.mjs";
import { configExposure, databaseExposure, NOT_SEEN } from "./storage-exposure.mjs";

const varName = process.argv[2];
if (!varName || !process.env[varName]) {
  console.error("usage: node scripts/readonly-checks.mjs <ENV_VAR_WITH_DATABASE_URL>  (the variable must be set)");
  process.exit(2);
}
const url = process.env[varName];
const ref = (url.match(/postgres\.([a-z0-9]{20})/) || url.match(/db\.([a-z0-9]{20})\.supabase/) || [])[1] ?? "unknown";
// TLS verified against the pinned Supabase CA through the one connection helper (T-SEC01-03, AC-40); localhost exempt.
const catalog = await loadPrivilegeCatalog();   // before connecting: a catalog that cannot be read stops the script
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

  const fns = await q(EXECUTABLE_FUNCTIONS_SQL);
  console.log(`\npublic functions executable by anon or authenticated: ${fns.length}`);
  for (const f of fns) {
    const extra = undeclaredExecutors(f, catalog);   // roles that can execute it without a catalog entry
    const note = f.is_trigger ? " (trigger function)" : "";
    console.log(`  ${extra.length ? "FAIL" : "ok  "} ${f.name}(${f.args}) anon=${f.anon} authenticated=${f.authenticated}${note}`);
    // since 0025 (T-SEC01-05) trigger functions count too: nothing beyond the catalog (app/supabase/privilege-catalog.ts)
    if (extra.length) problems.push(`function ${f.name} executable by ${extra.join(" and ")}${note}`);
  }

  const noRls = await q(`select case when n.nspname = 'public' then c.relname else n.nspname || '.' || c.relname end as relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                         where n.nspname in ('public', '${PRIVATE_SCHEMA}') and c.relkind = 'r' and not c.relrowsecurity order by 1`);
  console.log(`\ntables of public and ${PRIVATE_SCHEMA} without row-level security: ${noRls.length}${noRls.length ? " — " + noRls.map((r) => r.relname).join(", ") : ""}`);
  for (const r of noRls) problems.push(`table ${r.relname} without RLS`);

  const access = await privateSchemaAccess(client);
  console.log(`\nprivileges of anon, authenticated and service_role in ${PRIVATE_SCHEMA}: ${access.length}`);
  for (const a of access) {
    console.log(`  FAIL ${a.grantee} ${a.privilege} on ${a.kind} ${a.object}`);
    problems.push(`${a.grantee} holds ${a.privilege} on ${a.kind} ${a.object}`);
  }

  const defacl = await q(`
    select pg_get_userbyid(d.defaclrole) as owner, d.defaclobjtype as kind, d.defaclacl::text as acl
    from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace
    where n.nspname = 'public' and d.defaclobjtype = 'f'`);
  console.log(`\ndefault privileges for future functions in public:`);
  for (const d of defacl) {
    const grantsOpen = /(^|[{,])(anon|authenticated)=X/.test(d.acl) || /(^|[{,])=X/.test(d.acl);
    // supabase_admin's open defaults are the platform default the privilege catalog declares (app/supabase/privilege-catalog.ts,
    // PLATFORM_DEFAULTS; PRG-208, PRG-343): they apply only to objects supabase_admin creates, our migrations run as postgres,
    // and the migration role cannot alter them. Any other owner with open defaults is still a WARN.
    const platform = grantsOpen && d.owner === PLATFORM_DEFAULT_OWNER;
    console.log(`  ${platform ? "plat" : grantsOpen ? "WARN" : "ok  "} owner ${d.owner}: ${d.acl}`);
    if (platform) console.log("       Supabase platform default (privilege catalog): only objects supabase_admin creates; not alterable by the migration role");
  }
  if (!defacl.length) console.log("  none set");

  // 0169: service_role holds SELECT, INSERT, UPDATE and DELETE at most on a public table. Any of the four forbidden
  // privileges fails, on a table or as a default for new tables; the platform owner's default is shown, not failed.
  const srTables = await serviceRoleForbiddenTableGrants(client);
  console.log(`\nservice_role ${SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES.join(", ")} on public tables: ${srTables.length}`);
  for (const g of srTables) {
    console.log(`  FAIL ${g.object} ${g.privilege}`);
    problems.push(`service_role holds or can get ${g.privilege} on ${g.object}`);
  }
  // The roles that give service_role a privilege above through a membership, with or without INHERIT (PRG-3247). The rows
  // above already fail. These lines name the role. A role that owns a relation is shown once.
  const srMembers = new Set((await serviceRoleForbiddenMemberHolds(client))
    .map((h) => h.owner ? `member of ${h.role}, which owns ${h.object}` : `member of ${h.role}, which holds ${h.privilege} on ${h.object}`));
  for (const line of srMembers) console.log(`  FAIL service_role is a ${line}`);
  const srDefaults = await serviceRoleForbiddenDefaults(client);
  console.log(`service_role ${SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES.join(", ")} in default privileges for new tables: ${srDefaults.length}`);
  for (const d of srDefaults) {
    console.log(`  ${d.platform ? "plat" : "FAIL"} owner ${d.owner} schema ${d.scope}: ${d.privilege}`);
    if (!d.platform) problems.push(`default privileges of ${d.owner} (schema ${d.scope}) give service_role ${d.privilege} on new tables`);
  }

  // DEC-602: the platform's TRUNCATE on the storage tables is accepted while no request of a client can reach it
  const config = configExposure();
  const exposure = await databaseExposure(client, config.schemas, config.searchPath);
  console.log(`\nstorage and the API (DEC-602): served schemas ${exposure.schemas.join(", ") || "none"}; ${exposure.routines} routine(s) that a client request can start`);
  console.log(`  client roles with TRUNCATE on the storage (the platform's grant, accepted): ${exposure.holders.join(", ") || "none"}`);
  for (const s of exposure.settings) console.log(`  setting of PostgREST in the database: ${s}`);
  for (const p of [...config.problems, ...exposure.problems]) { console.log(`  FAIL ${p}`); problems.push(`storage and the API: ${p}`); }
  for (const n of NOT_SEEN) console.log(`  not checked: ${n}`);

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
