// Read-only counts for SDD-OWNER-01, run before migrations 0110 and 0111 reach a database:
//  - current organization owner rows (org_admins, effective_to is null): 0110 stops with a count-only error if there is more
//    than one, before it builds the unique index org_admins_one_current;
//  - whether an earlier version of 0111 was ever applied: the two-argument cancel_owner_recovery(uuid, uuid) must not exist
//    (review round 2, low 1), and neither 0110 nor 0111 may be in the migration history.
// One READ ONLY transaction with a statement timeout. Counts and yes/no only: no row content, id, name or email is printed.
// Usage, through the session guard only (it sets the variable and the pinned CA): node owner-count.mjs STAGING_DATABASE_URL
import { connectClient } from "../../../../../app/scripts/pg-connect.mjs";

const varName = process.argv[2];
if (!varName || !process.env[varName]) {
  console.error("usage: node owner-count.mjs <ENV_VAR_WITH_DATABASE_URL>  (the variable must be set)");
  process.exit(2);
}
const url = process.env[varName];
const ref = (url.match(/postgres\.([a-z0-9]{20})/) || [])[1] ?? "unknown";
const client = connectClient(url);
const one = async (sql) => (await client.query(sql)).rows[0];

await client.connect();
try {
  await client.query("begin read only");
  await client.query("set local statement_timeout = '15s'");
  console.log(`database: project ref ${ref} (from ${varName})`);
  const mig = await one(`select count(*)::int n, max(version) latest,
    count(*) filter (where version in ('0110', '0111'))::int owner_migrations from supabase_migrations.schema_migrations`);
  console.log(`migrations applied: ${mig.n}, latest ${mig.latest}; 0110 or 0111 already in the history: ${mig.owner_migrations}`);

  const oa = await one(`select count(*)::int current_rows, count(distinct user_id)::int people from public.org_admins where effective_to is null`);
  console.log(`current organization owner rows: ${oa.current_rows}; distinct people: ${oa.people}`);

  const fn = await one(`select (to_regprocedure('public.cancel_owner_recovery(uuid,uuid)') is not null) old_cancel,
    (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
       and p.proname in ('move_org_admin', 'hand_over_org_admin', 'start_owner_recovery', 'cancel_owner_recovery', 'recover_owner')) owner_functions`);
  console.log(`functions of 0110 or 0111 already present: ${fn.owner_functions}; two-argument cancel_owner_recovery present: ${fn.old_cancel}`);

  console.log(oa.current_rows <= 1
    ? "RESULT: at most one current organization owner row; 0110 can build its one-owner index"
    : `RESULT: ${oa.current_rows} current organization owner rows; 0110 would stop before its index`);
  console.log(mig.owner_migrations === 0 && fn.owner_functions === 0 && !fn.old_cancel
    ? "EARLIER 0111: none applied; no function of 0110 or 0111 exists"
    : "EARLIER 0111: something of 0110 or 0111 is already on this database; stop and look before any push");
} finally {
  await client.query("rollback").catch(() => {});
  await client.end();
}
