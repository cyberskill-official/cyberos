// Read-only count for SDD-STATE-01 (plan §14), run before migrations 0103 to 0108 reach a database:
// rows that stop counting at Gate 2 once REQ-SRC-08 and REQ-SRC-09 are in force. Such rows are immutable.
//  - coverage-unit versions that take a unit out of 'generated' (the version right after a 'generated' one, by seq),
//    and how many of them were written by someone who was not the project's approver at that time;
//  - generation contracts bound to a revision, and how many were created by someone who was not the approver then.
// One READ ONLY transaction with a statement timeout. Counts only: no row content, id or name is printed.
// Usage, through the session guard only (it sets the variable and the pinned CA): node state01-count.mjs PILOT_DATABASE_URL
import { connectClient } from "../../../../../app/scripts/pg-connect.mjs";

const varName = process.argv[2];
if (!varName || !process.env[varName]) {
  console.error("usage: node state01-count.mjs <ENV_VAR_WITH_DATABASE_URL>  (the variable must be set)");
  process.exit(2);
}
const url = process.env[varName];
const ref = (url.match(/postgres\.([a-z0-9]{20})/) || [])[1] ?? "unknown";
const client = connectClient(url);
const one = async (sql) => (await client.query(sql)).rows[0];
// the approver of the project at the time the row was written (approver_assignments effective times), as 0103's approver_at reads it
const approverThen = (row) => `(select a.user_id from public.approver_assignments a
   where a.project_id = ${row}.project_id and a.effective_from <= ${row}.created_at and (a.effective_to is null or a.effective_to > ${row}.created_at)
   order by a.effective_from desc limit 1)`;

await client.connect();
try {
  await client.query("begin read only");
  await client.query("set local statement_timeout = '15s'");
  console.log(`database: project ref ${ref} (from ${varName})`);
  const mig = await one(`select count(*)::int n, max(version) latest from supabase_migrations.schema_migrations`);
  console.log(`migrations applied: ${mig.n}, latest ${mig.latest}`);

  const cu = await one(`
    with v as (select c.*, lag(c.classification) over (partition by c.project_id, c.unit order by c.seq) as before from public.coverage_units c)
    select (select count(*)::int from public.coverage_units) total,
           count(*)::int taken_out,
           count(*) filter (where v.created_by is distinct from ${approverThen("v")})::int taken_out_not_by_approver
    from v where v.before = 'generated' and v.classification <> 'generated'`);
  console.log(`coverage-unit versions: ${cu.total}; versions taking a unit out of generated scope: ${cu.taken_out}`);
  console.log(`of them not written by the approver of that time: ${cu.taken_out_not_by_approver}`);

  const gc = await one(`
    select count(*)::int total,
           count(*) filter (where k.revision_id is not null)::int bound,
           count(*) filter (where k.revision_id is not null and k.created_by is distinct from ${approverThen("k")})::int bound_not_by_approver
    from public.generation_contracts k`);
  console.log(`generation contracts: ${gc.total}; bound to a revision: ${gc.bound}`);
  console.log(`of them not created by the approver of that time: ${gc.bound_not_by_approver}`);

  // rows the new table constraints would refuse, which would stop the push part-way (0105 inference_jobs_refusal_reason_check, 0106 proposals_discard_check)
  const ij = await one(`
    select count(*)::int total,
           count(*) filter (where j.refusal_reason is not null and j.refusal_reason not in ('cap', 'paused', 'profile_unavailable'))::int bad_reason
    from public.inference_jobs j`);
  console.log(`inference requests: ${ij.total}; with a refusal reason outside cap, paused, profile_unavailable: ${ij.bad_reason}`);
  const pr = await one(`select count(*)::int total, count(*) filter (where status = 'discarded')::int discarded from public.proposals`);
  console.log(`proposals: ${pr.total}; already in status discarded (no actor or time stored): ${pr.discarded}`);
  console.log(ij.bad_reason + pr.discarded === 0
    ? "CONSTRAINTS: no stored row violates the constraints 0105 and 0106 add"
    : `CONSTRAINTS: ${ij.bad_reason + pr.discarded} stored row(s) violate a constraint the migrations add; the push would fail`);

  const n = cu.taken_out_not_by_approver + gc.bound_not_by_approver;
  console.log(n === 0
    ? "RESULT: no stored row stops counting at Gate 2 under REQ-SRC-08 or REQ-SRC-09"
    : `RESULT: ${n} stored row(s) stop counting at Gate 2 (units: ${cu.taken_out_not_by_approver}, contracts: ${gc.bound_not_by_approver}); they are immutable and stay as history`);
} finally {
  await client.query("rollback").catch(() => {});
  await client.end();
}
