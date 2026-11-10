// Read-only count for REC-AUDIT-005 H2 (open item h2-loaded-rows-check), run before migration 0102 reaches a database:
// Gate 2 decisions whose subject digest is not the digest of the submission they accept. Before 0102 the seed loader
// (bootstrap_load) wrote the revision's digest there, and such a row cannot be corrected (decisions are immutable).
// One READ ONLY transaction with a statement timeout. Counts only: no row content, id or name is printed.
// Usage, through the session guard only (it sets the variable and the pinned CA): node h2-count.mjs STAGING_DATABASE_URL
import { connectClient } from "../../../../../app/scripts/pg-connect.mjs";

const varName = process.argv[2];
if (!varName || !process.env[varName]) {
  console.error("usage: node h2-count.mjs <ENV_VAR_WITH_DATABASE_URL>  (the variable must be set)");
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
  const loads = await one(`select count(*)::int n from public.bootstrap_loads`);
  console.log(`seed loads recorded (bootstrap_loads): ${loads.n}`);
  const loaded = `exists (select 1 from public.bootstrap_provenance p where p.row_table = 'decisions' and p.row_id = d.id)`;
  const g2 = await one(`
    select count(*)::int total,
           count(*) filter (where ${loaded})::int loaded,
           count(*) filter (where d.subject_sha256 <> s.content_sha256)::int mismatched,
           count(*) filter (where d.subject_sha256 <> s.content_sha256 and ${loaded})::int loaded_mismatched
    from public.decisions d join public.submissions s on s.id = d.submission_id
    where d.gate = 2`);
  console.log(`Gate 2 decisions: ${g2.total}; of them written by a seed load: ${g2.loaded}`);
  console.log(`subject digest differs from the submission's: ${g2.mismatched}; of them written by a seed load: ${g2.loaded_mismatched}`);
  console.log(g2.mismatched === 0
    ? "RESULT: no Gate 2 decision carries a digest other than its submission's"
    : `RESULT: ${g2.mismatched} Gate 2 decision(s) carry another digest; they are immutable, so how they are treated needs a decision`);
} finally {
  await client.query("rollback").catch(() => {});
  await client.end();
}
