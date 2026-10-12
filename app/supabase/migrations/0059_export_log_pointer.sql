-- CyberOS SDD — schema v0, part 59: request_log no longer holds whole export responses (REC-AUDIT-004 F-033, the residual after
-- 0036; C-33 bug path; AC-02, C-07, REQ-SEC-03).
-- export_task_bundle logged its manifest and every file body (the revision content, the tasks, the authorization, the trace) and
-- export_project_archive its manifest and the project history, so request_log kept a second, unscoped copy of each export.
-- Now each logs {status, export_id, manifest_sha256} only, and builds its response, first time and on a retry, from the
-- identified export row:
-- - export_bundle_response(export, actor): the stored manifest; records/package_revision.json is the revision's content
--   (immutable, 0039); records/tasks.json its tasks in the export's scope, checked against the manifest's digest;
--   records/authorization.json the authorization recorded in the manifest; trace.json is recomputed by trace_revision, which
--   refuses an actor who is no longer a member.
-- - export_archive_response(export, actor): the stored manifest and the history as it stood at the export (request_log rows of
--   the project's draft versions and decisions created up to the export); the actor must still be the current approver (U-04).
-- A retry by the same actor therefore returns the same body (trace.json reflects the trace at the retry), and an actor who lost
-- the right to export is refused instead of being answered from the log. Each export function is redefined from its current
-- definition with only the anchored text changed (the block fails the migration unless each anchor occurs exactly once).
-- Existing log rows of the two operations are trimmed the same way, with the request_log immutability trigger (0056) disabled
-- for that one statement. tests/audit4_export_log.test.ts.

create or replace function export_bundle_response(p_export uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e exports; v_rev uuid; v_ids jsonb; v_content jsonb; v_tasks jsonb; v_auth jsonb; v_tasks_sha text;
begin
  select * into e from exports where id = p_export and kind = 'task-bundle';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(e.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  v_rev := (e.scope ->> 'revision_id')::uuid; v_ids := e.scope -> 'task_ids';
  select content into v_content from package_revisions where id = v_rev;
  select coalesce(jsonb_agg(t), '[]'::jsonb) into v_tasks from jsonb_array_elements(coalesce(v_content -> 'tasks', '[]'::jsonb)) t
    where v_ids is null or jsonb_array_length(v_ids) = 0 or v_ids ? (t ->> 'id');
  select r -> 'version' into v_auth from jsonb_array_elements(e.manifest -> 'records') r where r ->> 'type' = 'authorization';
  select r ->> 'sha256' into v_tasks_sha from jsonb_array_elements(e.manifest -> 'records') r where r ->> 'type' = 'tasks';
  if v_tasks_sha is distinct from canonical_sha256(v_tasks) then
    raise exception 'ERR_CONFLICT: export % no longer matches its manifest', p_export using errcode = 'P0001';
  end if;
  return jsonb_build_object('status', 'exported', 'export_id', e.id, 'manifest', e.manifest, 'manifest_sha256', e.manifest_sha256,
    'files', jsonb_build_object('records/package_revision.json', v_content, 'records/tasks.json', v_tasks,
                                'records/authorization.json', v_auth, 'trace.json', trace_revision(v_rev, p_actor)));
end $$;

create or replace function export_archive_response(p_export uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e exports; v_history jsonb;
begin
  select * into e from exports where id = p_export and kind = 'project-archive';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_approver(e.project_id, p_actor) then
    raise exception 'ERR_FORBIDDEN: complete archive is exported only by the current approver (U-04)' using errcode = 'P0001';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'operation', operation, 'actor_id', actor_id, 'request_id', request_id) order by created_at), '[]'::jsonb)
    into v_history from request_log
   where (request_id in (select request_id from draft_versions where project_id = e.project_id)
       or request_id in (select request_id from decisions where project_id = e.project_id))
     and created_at <= e.created_at;
  return jsonb_build_object('status', 'exported', 'export_id', e.id, 'manifest', e.manifest, 'manifest_sha256', e.manifest_sha256, 'history', v_history);
end $$;

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'export_task_bundle(uuid, jsonb, uuid, uuid)'::regprocedure,
        $a$v_resp := replay(p_request_id, 'export_task_bundle', p_actor); if v_resp is not null then return v_resp; end if;$a$,
        $a$v_resp := replay(p_request_id, 'export_task_bundle', p_actor); if v_resp is not null then return export_bundle_response((v_resp ->> 'export_id')::uuid, p_actor); end if;$a$),
    (2, 'export_task_bundle(uuid, jsonb, uuid, uuid)'::regprocedure,
        $a$return log_and_return(p_request_id, 'export_task_bundle', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest', v_manifest, 'manifest_sha256', canonical_sha256(v_manifest),
    'files', jsonb_build_object('records/package_revision.json', v_content, 'records/tasks.json', v_tasks, 'records/authorization.json', to_jsonb(current_authorization(v_package)), 'trace.json', trace_revision(p_revision, p_actor))));$a$,
        $a$perform log_and_return(p_request_id, 'export_task_bundle', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', canonical_sha256(v_manifest)));
  return export_bundle_response(v_id, p_actor);                                     -- built from the export row, as a retry is (F-033)$a$),
    (3, 'export_project_archive(uuid, uuid, uuid)'::regprocedure,
        $a$v_resp := replay(p_request_id, 'export_project_archive', p_actor); if v_resp is not null then return v_resp; end if;$a$,
        $a$v_resp := replay(p_request_id, 'export_project_archive', p_actor); if v_resp is not null then return export_archive_response((v_resp ->> 'export_id')::uuid, p_actor); end if;$a$),
    (4, 'export_project_archive(uuid, uuid, uuid)'::regprocedure,
        $a$return log_and_return(p_request_id, 'export_project_archive', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest', v_manifest, 'manifest_sha256', canonical_sha256(v_manifest), 'history', v_history));$a$,
        $a$perform log_and_return(p_request_id, 'export_project_archive', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', canonical_sha256(v_manifest)));
  return export_archive_response(v_id, p_actor);                                    -- built from the export row, as a retry is (F-033)$a$)) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0059: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Existing log rows of the two operations keep only what a retry needs.
alter table request_log disable trigger request_log_immutable;
update request_log set response = jsonb_build_object('status', response -> 'status', 'export_id', response -> 'export_id', 'manifest_sha256', response -> 'manifest_sha256')
 where operation in ('export_task_bundle', 'export_project_archive') and (response ? 'manifest' or response ? 'files' or response ? 'history');
alter table request_log enable trigger request_log_immutable;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function export_bundle_response(uuid, uuid), export_archive_response(uuid, uuid), export_task_bundle(uuid, jsonb, uuid, uuid),
  export_project_archive(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function export_bundle_response(uuid, uuid), export_archive_response(uuid, uuid), export_task_bundle(uuid, jsonb, uuid, uuid),
  export_project_archive(uuid, uuid, uuid) to service_role;
