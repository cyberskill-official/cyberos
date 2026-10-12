-- CyberOS SDD — schema v0, part 60: "Recovery in progress" (spec section 13) is an organization-level maintenance flag in the
-- database, set and ended by S through a transition function; while it is set every write function refuses (DEC-126;
-- REC-AUDIT-004 F-024, its tenth state; C-33 bug path; sdd/plan/ops/runbook.md section 1 step 3 "freeze writes").
--
-- maintenance_windows   one row per window: reason, who started it and when; ended once (who, when, an optional note). At most
--                       one window is open. History is not rewritable: DELETE refused, UPDATE only of the end columns, from null
--                       to a value, once (range_end_guard of 0056), whatever the role.
-- set_maintenance       S only (is_org_admin); replay scoped by (request id, 'set_maintenance', actor) as 0036; logged in
--                       request_log like set_ai_pause. It takes the table in EXCLUSIVE mode, so it waits for the writes already
--                       running (each holds ROW SHARE from its guard) and every later write sees the window.
-- maintenance_guard     raises ERR_MAINTENANCE (the route layer answers 503) while a window is open; called as the first statement
--                       of every write function.
-- maintenance_view      the state for the banner (any known user); the history for S.
--
-- Write function (the definition tests/audit4_maintenance.test.ts shares): a function in schema public, not a trigger, that
-- service_role may execute and whose body contains a data-changing statement (INSERT INTO, UPDATE ... SET, DELETE FROM).
-- Exempt by name: set_maintenance (the switch; ending a window must work while it is open) and authorize_object_access (it
-- records a read in object_access_log; reads keep working). A function that writes only by calling a write function is refused
-- by its callee's guard. The block below inserts the call after each write function's first `begin` (an exact-text rewrite of
-- its current definition that stops unless the body occurs once and the first `begin` follows at most a declare section), then
-- fails the migration if any write function is left without the guard as its first statement. A write function added later
-- must call maintenance_guard() itself; the test fails otherwise.

create table if not exists maintenance_windows (
  id          uuid primary key default gen_random_uuid(),
  reason      text not null check (length(btrim(reason)) > 0),
  started_at  timestamptz not null default now(),
  started_by  uuid not null references users(id),
  ended_at    timestamptz,
  ended_by    uuid references users(id),
  end_reason  text,
  check ((ended_at is null) = (ended_by is null)),
  check (end_reason is null or ended_at is not null)
);
create unique index if not exists maintenance_windows_one_open on maintenance_windows ((true)) where (ended_at is null);
alter table maintenance_windows enable row level security;   -- no policy, no grant: read through maintenance_view only
revoke all on maintenance_windows from public, anon, authenticated;
drop trigger if exists maintenance_windows_guard on maintenance_windows;
create trigger maintenance_windows_guard before update or delete on maintenance_windows
  for each row execute function range_end_guard('ended_at', 'ended_by', 'end_reason');

create or replace function maintenance_guard() returns void
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  -- ROW SHARE until the caller's transaction ends: set_maintenance's EXCLUSIVE lock waits for this write to finish.
  lock table maintenance_windows in row share mode;
  select reason, started_at into w from maintenance_windows where ended_at is null;
  if found then
    raise exception 'ERR_MAINTENANCE: Recovery in progress since %: %. The system is read-only until S ends it.',
      to_char(w.started_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"'), w.reason using errcode = 'P0001';
  end if;
end $$;

create or replace function set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; w maintenance_windows; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  v_resp := replay(p_request_id, 'set_maintenance', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if;
  if p_active is null then raise exception 'ERR_UNPROCESSABLE: active must be true or false' using errcode = 'P0001'; end if;
  if p_active and v_reason is null then
    raise exception 'ERR_UNPROCESSABLE: a reason is required; it is shown to every user' using errcode = 'P0001';
  end if;
  lock table maintenance_windows in exclusive mode;
  select * into w from maintenance_windows where ended_at is null;
  if p_active then
    if found then
      v_resp := jsonb_build_object('status', 'unchanged', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at);
    else
      insert into maintenance_windows (reason, started_by) values (v_reason, p_actor) returning * into w;
      v_resp := jsonb_build_object('status', 'set', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at, 'started_by', w.started_by);
    end if;
  elsif not found then
    v_resp := jsonb_build_object('status', 'unchanged', 'active', false);
  else
    update maintenance_windows set ended_at = now(), ended_by = p_actor, end_reason = v_reason where id = w.id returning * into w;
    v_resp := jsonb_build_object('status', 'cleared', 'active', false, 'window_id', w.id, 'ended_at', w.ended_at, 'ended_by', w.ended_by);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_maintenance', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function maintenance_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not exists (select 1 from users where id = p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  select jsonb_build_object('active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at, 'started_by', u.email)
    into v from maintenance_windows w join users u on u.id = w.started_by where w.ended_at is null;
  v := coalesce(v, jsonb_build_object('active', false));
  if is_org_admin(p_actor) then
    v := v || jsonb_build_object('history', coalesce((
      select jsonb_agg(jsonb_build_object('window_id', h.id, 'reason', h.reason, 'started_at', h.started_at, 'started_by', su.email,
                                          'ended_at', h.ended_at, 'ended_by', eu.email, 'end_reason', h.end_reason) order by h.started_at desc)
      from (select * from maintenance_windows order by started_at desc limit 20) h
      join users su on su.id = h.started_by left join users eu on eu.id = h.ended_by), '[]'::jsonb));
  end if;
  return v;
end $$;

-- Every write function calls the guard first.
do $$
declare f record; v_def text; v_src text; v_pos integer; v_n integer; v_left text[];
begin
  for f in
    select p.oid, p.proname, p.prosrc, l.lanname from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
    where n.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('service_role', p.oid, 'EXECUTE')
      and p.prosrc ~* '(insert\s+into|update\s+[a-z_.]+\s+set|delete\s+from)'
      and p.proname not in ('set_maintenance', 'authorize_object_access')
    order by p.proname, p.oid
  loop
    if f.lanname <> 'plpgsql' then raise exception '0060: % is %, not plpgsql; it cannot take the guard', f.oid::regprocedure, f.lanname; end if;
    if f.prosrc ~ 'perform maintenance_guard\(\);' then raise exception '0060: % already calls the guard', f.oid::regprocedure; end if;
    v_pos := regexp_instr(f.prosrc, '\mbegin\M', 1, 1, 0, 'i');
    if v_pos = 0 or left(f.prosrc, v_pos - 1) !~* '^\s*($|declare\M)' then
      raise exception '0060: the first begin of % does not open its body', f.oid::regprocedure;
    end if;
    v_src := left(f.prosrc, v_pos + 4) || E'\n  perform maintenance_guard();' || substr(f.prosrc, v_pos + 5);
    v_def := pg_get_functiondef(f.oid);
    v_n := (length(v_def) - length(replace(v_def, f.prosrc, ''))) / length(f.prosrc);
    if v_n <> 1 then raise exception '0060: the body of % occurs % times in its definition, expected once', f.oid::regprocedure, v_n; end if;
    execute replace(v_def, f.prosrc, v_src);   -- create or replace keeps the function's owner and privileges
  end loop;

  select array_agg(p.oid::regprocedure::text order by 1) into v_left
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('service_role', p.oid, 'EXECUTE')
      and p.prosrc ~* '(insert\s+into|update\s+[a-z_.]+\s+set|delete\s+from)'
      and p.proname not in ('set_maintenance', 'authorize_object_access')
      and not (substr(p.prosrc, regexp_instr(p.prosrc, '\mbegin\M', 1, 1, 0, 'i')) ~* '^begin\s+perform maintenance_guard\(\);');
  if v_left is not null then raise exception '0060: write functions without the guard first: %', v_left; end if;
end $$;

-- Privileges: service_role only (0012 default privileges; stated for the probes, as since 0013).
revoke execute on function maintenance_guard(), set_maintenance(boolean, text, uuid, uuid), maintenance_view(uuid) from public, anon, authenticated;
grant execute on function maintenance_guard(), set_maintenance(boolean, text, uuid, uuid), maintenance_view(uuid) to service_role;
