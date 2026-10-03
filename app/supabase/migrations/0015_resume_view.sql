-- CyberOS SDD — schema v0, part 15: resume view (T-GUI01-05; spec v0.3 REQ-J01-04, AC-36; tasks v0.3; Gate 1 DEC-061).
-- After sign-in each user sees what is waiting on them and their own recent actions, derived only from records they may
-- currently read (C-07). The view is STABLE: it grants nothing, decides nothing and changes no state.
-- request_log gains project_id (tasks v0.3 T-GUI01-05) so "your last actions" is membership-scoped. Existing transitions
-- are not rewritten: a trigger derives project_id from the ids already present in each logged response, and never fails
-- the transition it belongs to (an unresolvable response simply keeps project_id null and is not shown).

alter table request_log add column if not exists project_id uuid references projects(id);
create index if not exists request_log_actor_project_at on request_log (actor_id, project_id, created_at desc);

create or replace function try_uuid(p text) returns uuid language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

-- Resolve the project a logged response belongs to from the identifiers transitions already return.
create or replace function request_log_project(r jsonb) returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select id         from projects            where id = try_uuid(r->>'project_id')),
    (select project_id from drafts              where id = try_uuid(r->>'draft_id')),
    (select project_id from conversations       where id = try_uuid(r->>'conversation_id')),
    (select project_id from questions           where id = try_uuid(r->>'question_id')),
    (select project_id from proposals           where id = try_uuid(r->>'proposal_id')),
    (select project_id from assumptions         where id = try_uuid(r->>'assumption_id')),
    (select project_id from context_selections  where id = try_uuid(r->>'selection_id')),
    (select project_id from inference_jobs      where id = try_uuid(r->>'job_id')),
    (select project_id from package_revisions   where id = try_uuid(r->>'revision_id')),
    (select project_id from packages            where id = try_uuid(r->>'package_id')),
    (select project_id from decisions           where id = try_uuid(r->>'decision_id'))
  );
$$;

create or replace function request_log_set_project() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.project_id is null then
    begin
      new.project_id := coalesce(request_log_project(new.response),
        -- save_draft's response carries no ids; its draft_versions row (same transaction) has the request id
        (select project_id from draft_versions where request_id = new.request_id limit 1));
    exception when others then
      new.project_id := null;   -- never fail the transition being logged
    end;
  end if;
  return new;
end $$;

drop trigger if exists request_log_project on request_log;
create trigger request_log_project before insert on request_log for each row execute function request_log_set_project();

update request_log l set project_id = coalesce(request_log_project(l.response),
  (select dv.project_id from draft_versions dv where dv.request_id = l.request_id limit 1)) where l.project_id is null;

-- The resume view. Every project-level item comes from a project where p_actor is a current member at call time.
create or replace function resume_view(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_projects jsonb; v_admission jsonb;
begin
  select coalesce(jsonb_agg(item order by name), '[]'::jsonb) into v_projects from (
    select p.name, jsonb_build_object(
      'project_id', p.id,
      'name', p.name,
      'is_approver', is_current_approver(p.id, p_actor),
      'waiting', coalesce((select jsonb_agg(w order by w->>'at' desc nulls last) from (
        -- approver: ready revisions without a Gate 1 decision
        select jsonb_build_object('kind', 'decide', 'label', 'Ready for your Gate 1 decision: ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at) as w
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: reviews recorded on those revisions
        select jsonb_build_object('kind', 'review_recorded', 'label', 'Review recorded by ' || u.email || ' on ' || pk.title || ' — revision #' || r.rev
               || ' (blocking findings: ' || rv.blocking_count || ')',
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', rv.created_at)
          from reviews rv join package_revisions r on r.id = rv.revision_id join packages pk on pk.id = r.package_id join users u on u.id = rv.reviewer_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: paused packages
        select jsonb_build_object('kind', 'paused', 'label', 'Paused: ' || pk.title, 'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(a.created_at) from authorizations a where a.package_id = pk.id))
          from packages pk
         where pk.project_id = p.id and is_current_approver(p.id, p_actor) and current_authorization(pk.id) = 'paused'
        union all
        -- reviewer: ready revisions the current approver contributed to, with no review yet (C-11)
        select jsonb_build_object('kind', 'review_needed', 'label', 'Review needed (approver contributed): ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor)
           and exists (select 1 from contributions c join approver_assignments aa on aa.user_id = c.human_id and aa.project_id = p.id and aa.effective_to is null
                        where c.revision_id = r.id)
           and not exists (select 1 from reviews rv where rv.revision_id = r.id)
        union all
        -- member: the current open question of each open conversation they started
        select jsonb_build_object('kind', 'question', 'label', 'Open question: ' || left(q.text, 120),
               'href', '/projects/' || p.id || '/discovery/' || cv.id, 'at', q.created_at)
          from conversations cv
          join lateral (select * from questions q where q.conversation_id = cv.id and q.status = 'open' order by q.seq limit 1) q on true
         where cv.project_id = p.id and cv.status = 'open' and cv.created_by = p_actor
        union all
        -- member: conflict versions they authored that no later save of theirs on that draft has reconciled
        select jsonb_build_object('kind', 'conflict', 'label', 'Save conflict to reconcile: ' || d.title,
               'href', '/projects/' || p.id || '/drafts/' || d.id, 'at', dv.created_at)
          from draft_versions dv join drafts d on d.id = dv.draft_id
         where dv.project_id = p.id and dv.kind = 'conflict' and dv.created_by = p_actor
           and not exists (select 1 from draft_versions a where a.draft_id = dv.draft_id and a.kind = 'accepted'
                            and a.created_by = p_actor and a.created_at > dv.created_at)
        union all
        -- member: proposals not yet applied (theirs, or in conversations they started)
        select jsonb_build_object('kind', 'proposal', 'label', 'Proposal not applied (' || pr.status || ')',
               'href', '/projects/' || p.id || '/discovery/' || pr.conversation_id, 'at', pr.created_at)
          from proposals pr join conversations cv on cv.id = pr.conversation_id
         where pr.project_id = p.id and pr.status in ('proposed', 'conflicted')
           and (pr.created_by = p_actor or cv.created_by = p_actor)
        union all
        -- member: readiness blockers on draft revisions they created or contributed to
        select jsonb_build_object('kind', 'blockers', 'label', 'Readiness blockers (' || jsonb_array_length(readiness_blockers(r.content, r.id)) || '): '
               || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.created_at)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'draft'
           and (r.created_by = p_actor or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = p_actor))
           and jsonb_array_length(readiness_blockers(r.content, r.id)) > 0
      ) items), '[]'::jsonb),
      'recent', coalesce((select jsonb_agg(jsonb_build_object('operation', l.operation, 'at', l.created_at) order by l.created_at desc)
                 from (select operation, created_at from request_log
                        where actor_id = p_actor and project_id = p.id order by created_at desc limit 5) l), '[]'::jsonb)
    ) as item
    from projects p
    where is_current_member(p.id, p_actor)
  ) s;

  -- S (organization admin): signed-in users not yet admitted. Administration data only — no project content (§3).
  if is_org_admin(p_actor) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission);
end $$;

-- Privileges: service_role only (0012 default privileges; stated for the probes, as in 0013).
revoke execute on function try_uuid(text), request_log_project(jsonb), request_log_set_project(), resume_view(uuid) from public, anon, authenticated;
grant execute on function try_uuid(text), request_log_project(jsonb), resume_view(uuid) to service_role;
