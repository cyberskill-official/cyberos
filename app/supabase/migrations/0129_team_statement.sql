-- CyberOS SDD — schema v0, part 129: small teams said on screen (T-TEAM01-07; spec v0.15 §23 REQ-TEAM-09, AC-DAY-10; ADR-013
-- point 10; plan §21 and §6 row DAY-10). The signature and grants of the patched function are unchanged; it only gains a key.
--
-- team_higher_packages    internal: the project's packages whose case (team_case) is higher than the case its current members make
--                         (project_team_case), each with its identifier, title, case and the reason — how many former members and
--                         how many declared non-members still count for it. A former member is a counted person, not a current
--                         member, with a membership of the project that ended after the package was created; a declared non-member
--                         is any other counted person who is not a current member (counted by a declaration on a revision or a
--                         delivery version). No EXECUTE beyond the owner.
-- project_team_statement  members only (not found otherwise): the case the current members make (counted, case, the setting), the
--                         current approver's and evidence reviewer's emails (who each gate needs) and the higher-case packages with
--                         their titles (team_higher_packages). service_role only.
-- org_admin_view          each project gains `team`: the same statement, each higher-case package by its identifier and reason,
--                         never its title (administration exposes no content, §3).

create or replace function team_higher_packages(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_cur uuid[]; v_rank int;
begin
  select coalesce(array_agg(m.user_id), '{}') into v_cur from memberships m where m.project_id = p_project and m.effective_to is null;
  v_rank := array_position(array['one', 'two', 'full'], project_team_case(p_project)->>'case');
  return coalesce((
    select jsonb_agg(jsonb_build_object('package_id', x.id, 'title', x.title, 'case', x.tc->>'case',
             'former_members', x.former, 'declared_non_members', x.others - x.former) order by x.created_at, x.id)
    from (select p.id, p.title, p.created_at, t.tc,
            (select count(*) from jsonb_array_elements_text(t.tc->'counted') c(u)
              where c.u::uuid <> all(v_cur)
                and exists (select 1 from memberships m where m.project_id = p_project and m.user_id = c.u::uuid and m.effective_to > p.created_at))::int as former,
            (select count(*) from jsonb_array_elements_text(t.tc->'counted') c(u) where c.u::uuid <> all(v_cur))::int as others
          from packages p cross join lateral (select team_case(p.id) as tc) t
          where p.project_id = p_project) x
    where array_position(array['one', 'two', 'full'], x.tc->>'case') > v_rank), '[]'::jsonb);
end $$;
revoke execute on function team_higher_packages(uuid) from public, anon, authenticated;

create or replace function project_team_statement(p_project uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_case jsonb;
begin
  if p_actor is null or not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_case := project_team_case(p_project);
  return jsonb_build_object(
    'counted', jsonb_array_length(v_case->'counted'),
    'case', v_case->>'case',
    'full_separation_required', v_case->'full_separation_required',
    'approver', (select u.email from approver_assignments a join users u on u.id = a.user_id where a.project_id = p_project and a.effective_to is null limit 1),
    'evidence_reviewer', current_evidence_reviewer(p_project)->>'email',
    'packages', team_higher_packages(p_project));
end $$;
revoke execute on function project_team_statement(uuid, uuid) from public, anon, authenticated;
grant execute on function project_team_statement(uuid, uuid) to service_role;

create or replace function public.org_admin_view(p_actor uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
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
                                     from memberships m join users u on u.id = m.user_id where m.project_id = p.id and m.effective_to is null), '[]'::jsonb),
                         -- 0129 (REQ-TEAM-09): the current members' case and each higher-case package by identifier and reason, never its title
                         'team', (select jsonb_build_object('counted', jsonb_array_length(c->'counted'), 'case', c->>'case',
                                    'full_separation_required', c->'full_separation_required',
                                    'packages', coalesce((select jsonb_agg(e.h - 'title' order by e.n) from jsonb_array_elements(team_higher_packages(p.id)) with ordinality e(h, n)), '[]'::jsonb))
                                  from project_team_case(p.id) c))
                         order by p.created_at, p.id) from projects p), '[]'::jsonb));
end $function$;
