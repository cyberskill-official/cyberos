-- CyberOS SDD — schema v0, part 92: the 30-minute logical export records each verified run, so a stopped schedule is seen from
-- outside Vercel Cron (T-PLAN02-06; PR #357 review M-1; DEC-027, DEC-179; runbook sections 0 and 1).
--
-- export_runs        one row per verified export (its files read back and its manifest written): export id, manifest SHA-256,
--                    snapshot and finish times, counts. History: UPDATE and DELETE refused (forbid_change, 0016), TRUNCATE
--                    revoked and refused (0064); no client grant, no policy (service role only).
-- record_export_run  appends the run (maintenance_guard first, as every write function, 0060); a second delivery of the same
--                    export id records nothing.
-- ops_freshness      read: the newest export's finish time (one read of the newest row by the finished_at index) and the start of
--                    the open maintenance window, if any. GET /api/v1/health turns the first into an ok/fail `export` check (a
--                    stopped, refused or killed export schedule shows within EXPORT_MAX_AGE_MINUTES on the external uptime
--                    monitor); the scheduled health check alerts when the second is older than MAINTENANCE_ALERT_HOURS.
-- tests/api/export_freshness.test.ts, tests/logical_export.test.ts.

create table if not exists export_runs (
  id              uuid primary key default gen_random_uuid(),
  export_id       text not null unique check (export_id ~ '^\d{8}T\d{9}Z$'),
  manifest_sha256 text not null check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  snapshot_at     timestamptz not null,
  finished_at     timestamptz not null,
  tables          integer not null check (tables >= 0),
  rows            bigint not null check (rows >= 0),
  bytes           bigint not null check (bytes >= 0),
  created_at      timestamptz not null default now()
);
create index if not exists export_runs_newest on export_runs (finished_at desc);

alter table export_runs enable row level security;   -- no policy, no grant: service role only
revoke all on export_runs from public, anon, authenticated;
drop trigger if exists export_runs_immutable on export_runs;
create trigger export_runs_immutable before update or delete on export_runs for each row execute function forbid_change();
revoke truncate on export_runs from public, anon, authenticated, service_role;
drop trigger if exists export_runs_no_truncate on export_runs;
create trigger export_runs_no_truncate before truncate on export_runs for each statement execute function forbid_truncate();

create or replace function record_export_run(p_run jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform maintenance_guard();
  if p_run is null or jsonb_typeof(p_run) <> 'object' or coalesce(p_run->>'export_id', '') !~ '^\d{8}T\d{9}Z$'
     or coalesce(p_run->>'manifest_sha256', '') !~ '^[0-9a-f]{64}$' or p_run->>'snapshot_at' is null or p_run->>'finished_at' is null
     or jsonb_typeof(p_run->'tables') <> 'number' or jsonb_typeof(p_run->'rows') <> 'number' or jsonb_typeof(p_run->'bytes') <> 'number' then
    raise exception 'ERR_UNPROCESSABLE: an export run has export_id, manifest_sha256, snapshot_at, finished_at, tables, rows and bytes'
      using errcode = 'P0001';
  end if;
  insert into export_runs (export_id, manifest_sha256, snapshot_at, finished_at, tables, rows, bytes)
    values (p_run->>'export_id', p_run->>'manifest_sha256', (p_run->>'snapshot_at')::timestamptz, (p_run->>'finished_at')::timestamptz,
            (p_run->>'tables')::integer, (p_run->>'rows')::bigint, (p_run->>'bytes')::bigint)
    on conflict (export_id) do nothing
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'recorded', v_id is not null);
end $$;

create or replace function ops_freshness() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'export_finished_at', (select finished_at from export_runs order by finished_at desc limit 1),
    'maintenance_open_since', (select started_at from maintenance_windows where ended_at is null))
$$;

revoke execute on function record_export_run(jsonb), ops_freshness() from public, anon, authenticated;
grant execute on function record_export_run(jsonb), ops_freshness() to service_role;
