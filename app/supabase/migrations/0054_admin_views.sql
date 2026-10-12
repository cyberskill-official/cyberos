-- CyberOS SDD — schema v0, part 54: read views for the organization administration screens (REC-AUDIT-004 F-053; J-01,
-- REQ-J01-02, REQ-J01-04, AC-03, AC-36; DEC-073; Gate 1 DEC-061). Every write stays in the existing transition functions
-- (admit_user, create_project, appoint_approver, designate_evidence_reviewer, add_member, remove_member, grant_god,
-- revoke_god, set_ai_pause); these functions only read what the screens need, with the same role checks.
-- org_admin_view: S only — users awaiting admission, admitted users (with GOD and S status), and per project its name, approver,
-- evidence reviewer and current members (administration data, no project content).
-- project_admin_view: the project's current approver only — current members, admitted users who could be added, AI pause state.

create or replace function org_admin_view(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)
                         from users u where u.admitted_at is null), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'admitted_at', u.admitted_at,
                         'is_god', is_current_god(u.id), 'is_org_admin', is_org_admin(u.id)) order by u.email)
                       from users u where u.admitted_at is not null), '[]'::jsonb),
    'projects', coalesce((select jsonb_agg(jsonb_build_object('project_id', p.id, 'name', p.name,
                         'approver', (select jsonb_build_object('user_id', a.user_id, 'email', u.email) from approver_assignments a join users u on u.id = a.user_id
                                       where a.project_id = p.id and a.effective_to is null limit 1),
                         'evidence_reviewer', current_evidence_reviewer(p.id),
                         'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email)
                                     from memberships m join users u on u.id = m.user_id where m.project_id = p.id and m.effective_to is null), '[]'::jsonb))
                         order by p.created_at, p.id) from projects p), '[]'::jsonb));
end $$;

create or replace function project_admin_view(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'is_approver', is_current_approver(p_project, m.user_id)) order by u.email)
                 from memberships m join users u on u.id = m.user_id where m.project_id = p_project and m.effective_to is null), '[]'::jsonb),
    'candidates', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email) order by u.email) from users u
                 where u.admitted_at is not null and not is_current_member(p_project, u.id)), '[]'::jsonb),
    'ai', coalesce((select jsonb_build_object('paused', s.ai_paused, 'reason', s.paused_reason, 'updated_at', s.updated_at,
                 'updated_by', (select email from users where id = s.updated_by)) from project_settings s where s.project_id = p_project),
                 jsonb_build_object('paused', false, 'reason', null, 'updated_at', null, 'updated_by', null)));
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function org_admin_view(uuid), project_admin_view(uuid, uuid) from public, anon, authenticated;
grant execute on function org_admin_view(uuid), project_admin_view(uuid, uuid) to service_role;
