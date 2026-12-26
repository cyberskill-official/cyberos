-- T-ENT01-06, revision v0.46 item E (REQ-ENT-05, AC-ENT-01; constitution v0.19 C-06 and C-07; DEC-593). Provisional number.
-- While the module of the export log is not entitled, the organization owner exports the complete archive of each project, also of a
-- project that the owner is not a member of. It is the one exception to the membership rule, and it is for the archive only: the task
-- bundle, the review bundle, the trace and each read of a project keep their own checks.
-- 1. owner_export_after_end      the one decision of the exception.
-- 2. projects_for_final_export   the list of the Modules tab: the projects, only while the exception is open.
-- 3. export_project_archive and export_archive_response ask 1 before they ask for the membership and the approver role.
-- No table changes. Each export has its row in the export log and its entry in the request log, as before.
-- The two functions change by anchor, so a change of the same function by another migration before this one stays.

-- the same person as exports_entitled_export (0175) lets through: the admitted, current organization owner. No GOD act and no holding
-- of the override right opens it
create function owner_export_after_end(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_user is not null and is_admitted(p_user) and is_org_admin(p_user)
     and exists (select 1 from module_record_kinds k where k.record_kind = 'exports' and not is_entitled(k.module)), false);
$$;
revoke all on function owner_export_after_end(uuid) from public, anon, authenticated;
grant execute on function owner_export_after_end(uuid) to service_role;

create function projects_for_final_export(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  -- only the owner, as entitlement_view
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  if not owner_export_after_end(p_actor) then return jsonb_build_object('open', false, 'projects', '[]'::jsonb); end if;
  return jsonb_build_object('open', true, 'projects', (
    select coalesce(jsonb_agg(jsonb_build_object('project_id', p.id, 'name', p.name,
             'last_exported_at', (select max(e.created_at) from exports e where e.project_id = p.id and e.kind = 'project-archive' and e.created_by = p_actor))
             order by lower(p.name), p.id), '[]'::jsonb) from projects p));
end $$;
revoke all on function projects_for_final_export(uuid) from public, anon, authenticated;
grant execute on function projects_for_final_export(uuid) to service_role;

do $$
declare a record; v_def text;
begin
  for a in select * from (values
    ('public.export_project_archive(uuid, uuid, uuid)', 'not is_current_member(p_project, p_actor)', 'not is_current_member(p_project, p_actor) and not owner_export_after_end(p_actor)'),
    ('public.export_project_archive(uuid, uuid, uuid)', 'not is_current_approver(p_project, p_actor)', 'not is_current_approver(p_project, p_actor) and not owner_export_after_end(p_actor)'),
    ('public.export_archive_response(uuid, uuid)', 'not is_current_approver(e.project_id, p_actor)', 'not is_current_approver(e.project_id, p_actor) and not owner_export_after_end(p_actor)')
  ) t(fn, old, new) loop
    v_def := pg_get_functiondef(a.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, a.old, ''))) / length(a.old) <> 1 then
      raise exception 'export_after_end: the anchor "%" of % is not there exactly one time', a.old, a.fn;
    end if;
    execute replace(v_def, a.old, a.new);
  end loop;
end $$;
