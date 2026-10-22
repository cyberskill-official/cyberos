-- CyberOS SDD — schema v0, part 89: the copy-on-bind mirror job and the hourly parity sweeper record what they did (T-PLAN02-05;
-- architecture section 4 step 2 "copy-on-bind to Blob cyberos-blob at objects/<sha256>; hourly sweeper lists both sides and
-- repairs"; plan section 3 attachments; ADR-004; runbook sections 0 and 4). The jobs themselves run in the app
-- (src/domain/mirror.ts) under the service role; the database holds the list of objects to mirror, each object's mirror status
-- and the history of both.
--
-- mirror_objects         read: one page of objects in sha256 order (keyset after p_after), or the one object p_only; the
--                        authority of what must be in the mirror, tombstoned bindings included (the mirror is append-only).
-- record_object_mirror   moves objects.mirror_status (the one column 0056 lets change) to 'mirrored' or 'failed' and appends
--                        the move, with the job's reason, to object_mirror_log; an unchanged status records nothing.
-- record_mirror_parity   appends one sweep's parity report to mirror_parity_runs (counts, parity, the hash rotation cursor).
-- mirror_parity_last     read: the newest report, for the next sweep's rotation cursor and for the operator.
-- Both logs are history: every UPDATE and DELETE refused (forbid_change, 0016), TRUNCATE revoked and refused (0064); no client
-- grant, no policy (service role only, as maintenance_windows). The two write functions call maintenance_guard() first (0060):
-- the jobs stop while S has recovery in progress. tests/mirror.test.ts, tests/api/mirror_routes.test.ts.

create table if not exists object_mirror_log (
  id          uuid primary key default gen_random_uuid(),
  sha256      text not null references objects(sha256),
  from_status text not null check (from_status in ('pending', 'mirrored', 'failed')),
  to_status   text not null check (to_status in ('mirrored', 'failed')),
  detail      text not null check (length(btrim(detail)) > 0 and length(detail) <= 1000),
  created_at  timestamptz not null default now()
);
create index if not exists object_mirror_log_sha on object_mirror_log (sha256, created_at);

create table if not exists mirror_parity_runs (
  id          uuid primary key default gen_random_uuid(),
  started_at  timestamptz not null,
  finished_at timestamptz not null check (finished_at >= started_at),
  parity      boolean not null,                       -- true: both sides listed and every hashed object matched, before repair
  unresolved  integer not null check (unresolved >= 0),  -- mismatches left after the sweep's repairs, orphans included
  hash_cursor text check (hash_cursor ~ '^[0-9a-f]{64}$'),  -- the last mirrored object hashed in the rotation; null: start over
  report      jsonb not null check (jsonb_typeof(report) = 'object'),
  created_at  timestamptz not null default now()
);
create index if not exists mirror_parity_runs_newest on mirror_parity_runs (created_at desc);

alter table object_mirror_log enable row level security;    -- no policy, no grant: service role only
alter table mirror_parity_runs enable row level security;
revoke all on object_mirror_log, mirror_parity_runs from public, anon, authenticated;

drop trigger if exists object_mirror_log_immutable on object_mirror_log;
create trigger object_mirror_log_immutable before update or delete on object_mirror_log for each row execute function forbid_change();
drop trigger if exists mirror_parity_runs_immutable on mirror_parity_runs;
create trigger mirror_parity_runs_immutable before update or delete on mirror_parity_runs for each row execute function forbid_change();
revoke truncate on object_mirror_log, mirror_parity_runs from public, anon, authenticated, service_role;
drop trigger if exists object_mirror_log_no_truncate on object_mirror_log;
create trigger object_mirror_log_no_truncate before truncate on object_mirror_log for each statement execute function forbid_truncate();
drop trigger if exists mirror_parity_runs_no_truncate on mirror_parity_runs;
create trigger mirror_parity_runs_no_truncate before truncate on mirror_parity_runs for each statement execute function forbid_truncate();

create or replace function mirror_objects(p_after text, p_limit integer, p_only text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'ERR_UNPROCESSABLE: limit must be 1 to 1000' using errcode = 'P0001';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('sha256', o.sha256, 'size_bytes', o.size_bytes, 'mime', o.mime,
                                        'storage_path', o.storage_path, 'mirror_status', o.mirror_status) order by o.sha256)
      from (select * from objects
             where (p_only is null or sha256 = p_only) and (p_after is null or sha256 > p_after)
             order by sha256 limit p_limit) o), '[]'::jsonb);
end $$;

create or replace function record_object_mirror(p_sha text, p_status text, p_detail text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old text; v_detail text := nullif(btrim(coalesce(p_detail, '')), '');
begin
  perform maintenance_guard();
  if p_status is null or p_status not in ('mirrored', 'failed') then
    raise exception 'ERR_UNPROCESSABLE: a mirror status is mirrored or failed' using errcode = 'P0001';
  end if;
  if v_detail is null then raise exception 'ERR_UNPROCESSABLE: a mirror status change needs its reason' using errcode = 'P0001'; end if;
  select mirror_status into v_old from objects where sha256 = p_sha for update;
  if not found then raise exception 'ERR_NOT_FOUND: no object %', p_sha using errcode = 'P0002'; end if;
  if v_old is distinct from p_status then
    update objects set mirror_status = p_status where sha256 = p_sha;
    insert into object_mirror_log (sha256, from_status, to_status, detail) values (p_sha, v_old, p_status, left(v_detail, 1000));
  end if;
  return jsonb_build_object('sha256', p_sha, 'mirror_status', p_status, 'previous', v_old, 'changed', v_old is distinct from p_status);
end $$;

create or replace function record_mirror_parity(p_report jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform maintenance_guard();
  if p_report is null or jsonb_typeof(p_report) <> 'object' or p_report->>'schema' is distinct from 'mirror-parity/1'
     or jsonb_typeof(p_report->'parity') <> 'boolean' or jsonb_typeof(p_report->'unresolved') <> 'number'
     or p_report->>'started_at' is null or p_report->>'finished_at' is null then
    raise exception 'ERR_UNPROCESSABLE: a parity report is a mirror-parity/1 object with started_at, finished_at, parity and unresolved'
      using errcode = 'P0001';
  end if;
  insert into mirror_parity_runs (started_at, finished_at, parity, unresolved, hash_cursor, report)
    values ((p_report->>'started_at')::timestamptz, (p_report->>'finished_at')::timestamptz, (p_report->>'parity')::boolean,
            (p_report->>'unresolved')::integer, p_report->>'hash_cursor', p_report)
    returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function mirror_parity_last() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'created_at', created_at, 'parity', parity, 'unresolved', unresolved,
                            'hash_cursor', hash_cursor, 'report', report)
    from mirror_parity_runs order by created_at desc, id desc limit 1
$$;

revoke execute on function mirror_objects(text, integer, text), record_object_mirror(text, text, text), record_mirror_parity(jsonb),
  mirror_parity_last() from public, anon, authenticated;
grant execute on function mirror_objects(text, integer, text), record_object_mirror(text, text, text), record_mirror_parity(jsonb),
  mirror_parity_last() to service_role;
