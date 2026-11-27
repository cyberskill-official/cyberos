-- CyberOS SDD — schema v0, part 123: removal by team size (T-TEAM01-05; spec v0.15 §23 REQ-TEAM-08, AC-82, AC-TEAM-05's removal
-- part and AC-03; ADR-013 point 9; plan §21 and §6 rows TEAM-05 and 82; DEC-248).
--
-- remove_member           the approver's removal, as in the snapshot (signature, grants, every check and its wording), plus one
--                         check under the project lock and after the others: [team:removal_lowers_case] (ERR_UNPROCESSABLE) when the
--                         number of the project's current members (project_team_case's counted set) would go from three or more to
--                         two, or from two to one, whatever the setting. A user who is not a current member changes nothing, so is
--                         not refused by it (the answer stays unchanged, as before).
-- remove_member_by_owner  S's removal on the project identifier, without membership: the maintenance guard and replay;
--                         [team:not_owner] (ERR_FORBIDDEN) for anyone but S (the test of set_full_separation, 0121); not found for an
--                         unknown project; the project lock remove_member takes (`for update`, ordered with the gates, ADR-013
--                         point 1); the current approver refused with remove_member's wording; the membership and any
--                         evidence-reviewer designation of that person ended exactly as remove_member ends them; a request_log
--                         row. A user who is not a current member answers unchanged, as remove_member does. service_role only.
--
-- Neither function changes a package's counted people: team_case counts every membership whose end is later than the package's
-- creation (0121), so ending one never shrinks an existing package's set.

create or replace function remove_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_n integer; v_current jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes with appoint_approver and add_member (F-088)
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- under the lock (review4)
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  v_current := project_team_case(p_project)->'counted';                         -- the current members, under the lock (REQ-TEAM-08)
  if v_current ? p_user::text and jsonb_array_length(v_current) in (2, 3) then
    raise exception 'ERR_UNPROCESSABLE: [team:removal_lowers_case] This removal would lower the case the project''s current members make; only the organization owner (S) makes it, from the Organization screen.' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now() where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_member', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_n integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member_by_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner (S) removes a member on the Organization screen.' using errcode = 'P0001';
  end if;
  perform 1 from projects where id = p_project for update;                       -- the lock remove_member takes (ADR-013 point 1)
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now() where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  return log_and_return(p_request_id, 'remove_member_by_owner', p_actor,
    jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user));
end $$;
revoke execute on function remove_member_by_owner(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function remove_member_by_owner(uuid, uuid, uuid, uuid) to service_role;
