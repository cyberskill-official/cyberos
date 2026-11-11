// Read-only counts for REC-AUDIT-005 mediums batch B, run before migration 0109 reaches a database:
//  - people who hold more than one current organization admin row (org_admins, effective_to is null): 0109 stops with a
//    count-only error if there is one, before it builds the unique index org_admins_current_uq;
//  - Gate 2 decisions whose verdict is not 'accept': 0109 adds decisions_gate2_is_acceptance NOT VALID, so such rows are not
//    scanned and stay as they are; the count says whether any exists.
// One READ ONLY transaction with a statement timeout. Counts only: no row content, id or name is printed.
// Usage, through the session guard only (it sets the variable and the pinned CA): node mediums-count.mjs STAGING_DATABASE_URL
import { connectClient } from "../../../../../app/scripts/pg-connect.mjs";

const varName = process.argv[2];
if (!varName || !process.env[varName]) {
  console.error("usage: node mediums-count.mjs <ENV_VAR_WITH_DATABASE_URL>  (the variable must be set)");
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
  const mig = await one(`select count(*)::int n, max(version) latest from supabase_migrations.schema_migrations`);
  console.log(`migrations applied: ${mig.n}, latest ${mig.latest}`);

  const oa = await one(`
    select (select count(*)::int from public.org_admins where effective_to is null) current_rows,
           (select count(*)::int from (select user_id from public.org_admins where effective_to is null group by user_id having count(*) > 1) d) people_with_duplicates`);
  console.log(`current organization admin rows: ${oa.current_rows}; people holding more than one: ${oa.people_with_duplicates}`);

  const g2 = await one(`select count(*)::int total, count(*) filter (where verdict <> 'accept')::int not_accept from public.decisions where gate = 2`);
  console.log(`Gate 2 decisions: ${g2.total}; with a verdict other than accept: ${g2.not_accept}`);

  console.log(oa.people_with_duplicates === 0
    ? "RESULT: no duplicate current organization admin row; 0109 can build its unique index"
    : `RESULT: ${oa.people_with_duplicates} person(s) hold more than one current organization admin row; 0109 would stop before its index`);
  console.log(g2.not_accept === 0
    ? "CONSTRAINT: every Gate 2 decision is an acceptance, as the constraint 0109 adds (not valid) will require of new rows"
    : `CONSTRAINT: ${g2.not_accept} Gate 2 decision(s) are not acceptances; the constraint is added not valid, so they stay, but they need a look`);
} finally {
  await client.query("rollback").catch(() => {});
  await client.end();
}
