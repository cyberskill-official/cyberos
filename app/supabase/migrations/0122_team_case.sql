-- CyberOS SDD — schema v0, part 122: review rules by team size, the case and the setting (T-TEAM01-01; spec v0.15 §23 REQ-TEAM-01,
-- REQ-TEAM-02, REQ-TEAM-07, REQ-TEAM-10; ADR-013 points 1 and 8; plan §21 and §6 rows TEAM-05, TEAM-06 and 80; DEC-248).
--
-- separation_settings   "Require full separation", append-only and immutable (forbid_change, forbid_truncate): one row per change
--                       with the value, its effective time, S and the request id. No row means off. Row-level security on with no
--                       policy and no client privilege; written only by set_full_separation.
-- team_case_of          the one derivation of the case from a counted set and the setting in effect: full while it is required,
--                       else one, two or full for one, two, three or more. Internal: no EXECUTE beyond the owner.
-- team_case             a package's case {case, counted, full_separation_required}: counted is the sorted distinct user ids of every
--                       membership of its project whose end is unset or later than the package's creation, every human declared on
--                       a revision of it (contributions) and every human declared on a delivery version of it
--                       (submission_declarations). Agents are never users, so never counted.
-- project_team_case     the same shape for the project's current members (REQ-TEAM-08, REQ-TEAM-09).
-- set_full_separation   S only (`[team:not_owner]`, ERR_FORBIDDEN); under the advisory transaction lock `team:separation` in
--                       exclusive mode (the gates take it shared); an unchanged value answers unchanged and writes nothing.
-- separation_view       S's read of the setting and its history, for the Organization screen.
--
-- Ordering (ADR-013 point 1), checked against the snapshot: add_member, appoint_approver and remove_member already lock the project
-- row `for update`, which waits for the gates' `for no key update`; declare_contribution already locks the package `for share`
-- (F-089). No writer is patched here.

create table separation_settings (
  id             uuid primary key default gen_random_uuid(),
  required       boolean not null,
  effective_from timestamptz not null default clock_timestamp(),
  set_by         uuid not null references users(id),
  request_id     uuid not null unique
);
alter table separation_settings enable row level security;
revoke all on separation_settings from public, anon, authenticated;
revoke insert, update, delete, truncate on separation_settings from service_role;
create trigger separation_settings_immutable before update or delete on separation_settings for each row execute function forbid_change();
create trigger separation_settings_no_truncate before truncate on separation_settings for each statement execute function forbid_truncate();

create or replace function team_case_of(p_counted uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select coalesce((select required from separation_settings order by effective_from desc limit 1), false) as required)
  select jsonb_build_object(
    'case', case when s.required or coalesce(cardinality(p_counted), 0) >= 3 then 'full'
                 when cardinality(p_counted) = 2 then 'two' else 'one' end,
    'counted', to_jsonb(coalesce(p_counted, '{}'::uuid[])),
    'full_separation_required', s.required)
  from s;
$$;
revoke execute on function team_case_of(uuid[]) from public, anon, authenticated;

create or replace function team_case(p_package uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_project uuid; v_created timestamptz; v_counted uuid[];
begin
  select project_id, created_at into v_project, v_created from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  select array_agg(distinct u order by u) into v_counted from (
    select m.user_id as u from memberships m where m.project_id = v_project and (m.effective_to is null or m.effective_to > v_created)
    union select c.human_id from contributions c join package_revisions r on r.id = c.revision_id where r.package_id = p_package
    union select d.human_id from submission_declarations d join submissions s on s.id = d.submission_id where s.package_id = p_package) x;
  return team_case_of(v_counted);
end $$;
revoke execute on function team_case(uuid) from public, anon, authenticated;
grant execute on function team_case(uuid) to service_role;

create or replace function project_team_case(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return team_case_of((select array_agg(distinct m.user_id order by m.user_id) from memberships m where m.project_id = p_project and m.effective_to is null));
end $$;
revoke execute on function project_team_case(uuid) from public, anon, authenticated;
grant execute on function project_team_case(uuid) to service_role;

create or replace function set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_current boolean; s separation_settings;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_full_separation', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner (S) turns "Require full separation" on or off.' using errcode = 'P0001';
  end if;
  if p_required is null then raise exception 'ERR_UNPROCESSABLE: required must be true or false' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('team:separation', 0));   -- exclusive; the gates take it shared (ADR-013 point 1)
  v_current := coalesce((select required from separation_settings order by effective_from desc limit 1), false);
  if v_current = p_required then
    return jsonb_build_object('status', 'unchanged', 'required', p_required);   -- writes nothing (ADR-013 point 8)
  end if;
  insert into separation_settings (required, set_by, request_id) values (p_required, p_actor, p_request_id) returning * into s;
  return log_and_return(p_request_id, 'set_full_separation', p_actor,
    jsonb_build_object('status', 'set', 'required', s.required, 'effective_from', s.effective_from));
end $$;
revoke execute on function set_full_separation(boolean, uuid, uuid) from public, anon, authenticated;
grant execute on function set_full_separation(boolean, uuid, uuid) to service_role;

create or replace function separation_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_actor is null or not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'required', coalesce((select required from separation_settings order by effective_from desc limit 1), false),
    'history', coalesce((select jsonb_agg(jsonb_build_object('required', h.required, 'effective_from', h.effective_from, 'set_by', u.email) order by h.effective_from desc)
                         from separation_settings h join users u on u.id = h.set_by), '[]'::jsonb));
end $$;
revoke execute on function separation_view(uuid) from public, anon, authenticated;
grant execute on function separation_view(uuid) to service_role;
