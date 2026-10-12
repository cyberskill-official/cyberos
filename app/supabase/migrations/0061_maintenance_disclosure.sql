-- CyberOS SDD — schema v0, part 61: the maintenance flag (0060, DEC-126) discloses S's reason only to admitted users
-- (security review of 0060; AC-02 denies unadmitted users protected records; REC-AUDIT-004 F-035 applied the same rule to
-- org_policy and profiles in 0046).
-- maintenance_view: any known user learns that recovery is in progress and since when (spec section 13 discloses the
--   read-only state); an admitted user also gets the reason; only S gets who started it and the history.
-- maintenance_guard: it runs before each write function's own authorization, so its refusal names the time only; the reason
--   is read from maintenance_view, which applies the rule above. tests/audit4_maintenance.test.ts.

create or replace function maintenance_guard() returns void
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  -- ROW SHARE until the caller's transaction ends: set_maintenance's EXCLUSIVE lock waits for this write to finish.
  lock table maintenance_windows in row share mode;
  select started_at into w from maintenance_windows where ended_at is null;
  if found then
    raise exception 'ERR_MAINTENANCE: Recovery in progress since %. The system is read-only until S ends it.',
      to_char(w.started_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') using errcode = 'P0001';
  end if;
end $$;

create or replace function maintenance_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_admitted boolean; v_admin boolean;
begin
  select admitted_at is not null into v_admitted from users where id = p_actor;
  if not found then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  v_admin := is_org_admin(p_actor);
  select jsonb_build_object('active', true, 'window_id', w.id, 'started_at', w.started_at)
         || case when v_admitted then jsonb_build_object('reason', w.reason) else '{}'::jsonb end
         || case when v_admin then jsonb_build_object('started_by', u.email) else '{}'::jsonb end
    into v from maintenance_windows w join users u on u.id = w.started_by where w.ended_at is null;
  v := coalesce(v, jsonb_build_object('active', false));
  if v_admin then
    v := v || jsonb_build_object('history', coalesce((
      select jsonb_agg(jsonb_build_object('window_id', h.id, 'reason', h.reason, 'started_at', h.started_at, 'started_by', su.email,
                                          'ended_at', h.ended_at, 'ended_by', eu.email, 'end_reason', h.end_reason) order by h.started_at desc)
      from (select * from maintenance_windows order by started_at desc limit 20) h
      join users su on su.id = h.started_by left join users eu on eu.id = h.ended_by), '[]'::jsonb));
  end if;
  return v;
end $$;

revoke execute on function maintenance_guard(), maintenance_view(uuid) from public, anon, authenticated;
grant execute on function maintenance_guard(), maintenance_view(uuid) to service_role;
