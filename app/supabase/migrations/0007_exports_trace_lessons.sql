-- CyberOS SDD — schema v0, part 7: identified exports (manifest v1), trace, lessons as proposals.
-- Source: architecture §5 (manifest v1: schemaVersion, kind, project, export, records, attachments, history, trace,
-- completeness, extensions); spec REQ-J04-01/02, REQ-EXP-01..05, AC-12, AC-22, AC-23, AC-29; U-04 (complete archive
-- only by the current approver within organization limits; membership still required). Exports are immutable rows;
-- nothing imports them in this wave (trusted recovery = T-PORT01-03, out of wave per F-01).

create table if not exists exports (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  kind            text not null check (kind in ('task-bundle', 'project-archive', 'handoff')),
  scope           jsonb not null,
  manifest        jsonb not null,
  manifest_sha256 text not null,
  request_id      uuid not null unique,
  created_at      timestamptz not null default now(),
  created_by      uuid not null references users(id)
);
alter table exports enable row level security;
create policy exports_member_read on exports for select using (is_current_member(project_id, auth.uid()));

-- Lessons are proposals for a future revision, never edits of approved content (T-PORT01-01, C-13).
create table if not exists lessons (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id),
  package_id  uuid references packages(id),
  revision_id uuid references package_revisions(id),
  text        text not null,
  status      text not null default 'proposed' check (status in ('proposed', 'adopted-in-revision', 'declined')),
  adopted_in  uuid references package_revisions(id),
  created_at  timestamptz not null default now(),
  created_by  uuid not null references users(id)
);
alter table lessons enable row level security;
create policy lessons_member_read on lessons for select using (is_current_member(project_id, auth.uid()));

create or replace function record_lesson(p_project uuid, p_package uuid, p_revision uuid, p_text text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into lessons (project_id, package_id, revision_id, text, created_by) values (p_project, p_package, p_revision, p_text, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_lesson', p_actor, jsonb_build_object('status', 'proposed', 'lesson_id', v_id));
end $$;

-- ---------- trace (AC-29): policy/ADR → criteria → tasks → checks → progress/decisions for one revision ----------
create or replace function trace_revision(p_revision uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_project uuid; v_content jsonb; v_sha text; v_status text; v_package uuid;
begin
  select project_id, content, content_sha256, status, package_id into v_project, v_content, v_sha, v_status, v_package from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'revision', jsonb_build_object('id', p_revision, 'status', v_status, 'content_sha256', v_sha),
    'policy_version', v_content->>'policy_version',
    'adr_refs', coalesce(v_content->'adr_refs', '[]'::jsonb),
    'criteria', coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'check', c->>'check', 'covered', coalesce(c->>'check', '') <> '')) from jsonb_array_elements(coalesce(v_content->'criteria', '[]'::jsonb)) c), '[]'::jsonb),
    'tasks', coalesce(v_content->'tasks', '[]'::jsonb),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('human_id', human_id, 'kind', kind, 'agent_label', agent_label)) from contributions where revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reviewer_id', reviewer_id, 'blocking_count', blocking_count, 'subject_sha256', subject_sha256)) from reviews where revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256)) from decisions where revision_id = p_revision), '[]'::jsonb),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', task_ref, 'status', status, 'by', created_by, 'at', created_at) order by created_at) from progress_reports where revision_id = p_revision), '[]'::jsonb),
    'authorization', current_authorization(v_package),
    'deliveries', '[]'::jsonb);   -- GUI-04 (later wave)
end $$;

-- Attachments referenced by a revision's content (content.attachments = [sha256...]) with explicit presence.
create or replace function revision_attachments(p_revision uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('sha256', s, 'path', 'objects/' || s, 'size', o.size_bytes, 'present', (o.sha256 is not null and b.id is not null))), '[]'::jsonb)
  from package_revisions r
  cross join lateral jsonb_array_elements_text(coalesce(r.content->'attachments', '[]'::jsonb)) as s
  left join objects o on o.sha256 = s
  left join object_bindings b on b.sha256 = s and b.project_id = r.project_id and b.tombstoned_at is null
  where r.id = p_revision;
$$;

-- ---------- T-GUI03-05 / T-PORT01-02: least-necessary task bundle (members) ----------
create or replace function export_task_bundle(p_revision uuid, p_task_ids jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_pname text; v_status text; v_sha text; v_content jsonb; v_package uuid; v_id uuid; v_manifest jsonb; v_att jsonb; v_missing jsonb; v_tasks jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select r.project_id, p.name, r.status, r.content_sha256, r.content, r.package_id into v_project, v_pname, v_status, v_sha, v_content, v_package
    from package_revisions r join projects p on p.id = r.project_id where r.id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if v_status <> 'approved' then raise exception 'ERR_UNPROCESSABLE: only an approved revision is exported as a task bundle' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(t), '[]'::jsonb) into v_tasks from jsonb_array_elements(coalesce(v_content->'tasks', '[]'::jsonb)) t
    where p_task_ids is null or jsonb_array_length(p_task_ids) = 0 or p_task_ids ? (t->>'id');
  v_att := revision_attachments(p_revision);
  select coalesce(jsonb_agg(a->>'sha256'), '[]'::jsonb) into v_missing from jsonb_array_elements(v_att) a where not (a->>'present')::boolean;
  v_id := gen_random_uuid();
  v_manifest := jsonb_build_object(
    'schemaVersion', '1.0.0', 'kind', 'task-bundle',
    'project', jsonb_build_object('id', v_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('revision_id', p_revision, 'task_ids', coalesce(p_task_ids, '[]'::jsonb))),
    'records', jsonb_build_array(
      jsonb_build_object('type', 'package_revision', 'id', p_revision, 'version', v_sha, 'path', 'records/package_revision.json', 'sha256', v_sha),
      jsonb_build_object('type', 'tasks', 'id', p_revision, 'version', v_sha, 'path', 'records/tasks.json', 'sha256', canonical_sha256(v_tasks)),
      jsonb_build_object('type', 'authorization', 'id', v_package, 'version', current_authorization(v_package), 'path', 'records/authorization.json', 'sha256', canonical_sha256(to_jsonb(current_authorization(v_package))))),
    'attachments', v_att, 'history', 'history.ndjson', 'trace', 'trace.json',
    'completeness', jsonb_build_object('complete', jsonb_array_length(v_missing) = 0, 'missing', v_missing, 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb);
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, v_project, 'task-bundle', v_manifest->'export'->'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor);
  return log_and_return(p_request_id, 'export_task_bundle', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest', v_manifest, 'manifest_sha256', canonical_sha256(v_manifest),
    'files', jsonb_build_object('records/package_revision.json', v_content, 'records/tasks.json', v_tasks, 'records/authorization.json', to_jsonb(current_authorization(v_package)), 'trace.json', trace_revision(p_revision, p_actor))));
end $$;

-- ---------- T-PORT01-02 / T-PORT01-04: complete project archive (current approver only; membership still required) ----------
create or replace function export_project_archive(p_project uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_pname text; v_id uuid; v_manifest jsonb; v_records jsonb; v_att jsonb; v_missing jsonb; v_history jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select name into v_pname from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: complete archive is exported only by the current approver (U-04)' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_records from (
    select jsonb_build_object('type', 'package_revision', 'id', id, 'version', content_sha256, 'path', 'records/package_revisions/' || id || '.json', 'sha256', content_sha256) x from package_revisions where project_id = p_project
    union all select jsonb_build_object('type', 'decision', 'id', id, 'version', subject_sha256, 'path', 'records/decisions/' || id || '.json', 'sha256', canonical_sha256(to_jsonb(d))) from decisions d where project_id = p_project
    union all select jsonb_build_object('type', 'review', 'id', id, 'version', subject_sha256, 'path', 'records/reviews/' || id || '.json', 'sha256', canonical_sha256(to_jsonb(rv))) from reviews rv where project_id = p_project
    union all select jsonb_build_object('type', 'draft_version', 'id', id, 'version', coalesce(version::text, 'conflict'), 'path', 'records/draft_versions/' || id || '.json', 'sha256', content_sha256) from draft_versions where project_id = p_project
  ) s;
  select coalesce(jsonb_agg(jsonb_build_object('sha256', b.sha256, 'path', 'objects/' || b.sha256, 'size', o.size_bytes, 'present', o.sha256 is not null)), '[]'::jsonb)
    into v_att from object_bindings b left join objects o on o.sha256 = b.sha256 where b.project_id = p_project and b.tombstoned_at is null;
  select coalesce(jsonb_agg(a->>'sha256'), '[]'::jsonb) into v_missing from jsonb_array_elements(v_att) a where not (a->>'present')::boolean;
  select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'operation', operation, 'actor_id', actor_id, 'request_id', request_id) order by created_at), '[]'::jsonb)
    into v_history from request_log where request_id in (select request_id from draft_versions where project_id = p_project) or request_id in (select request_id from decisions where project_id = p_project);
  v_id := gen_random_uuid();
  v_manifest := jsonb_build_object(
    'schemaVersion', '1.0.0', 'kind', 'project-archive',
    'project', jsonb_build_object('id', p_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('project_id', p_project, 'complete', true)),
    'records', v_records, 'attachments', v_att, 'history', 'history.ndjson', 'trace', 'trace.json',
    'completeness', jsonb_build_object('complete', jsonb_array_length(v_missing) = 0, 'missing', v_missing, 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb, 'note', 'External copies cannot be recalled. Imported assertions remain claims and grant no permissions (REQ-EXP-04).');
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, p_project, 'project-archive', v_manifest->'export'->'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor);
  return log_and_return(p_request_id, 'export_project_archive', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest', v_manifest, 'manifest_sha256', canonical_sha256(v_manifest), 'history', v_history));
end $$;

revoke all on function record_lesson(uuid, uuid, uuid, text, uuid, uuid) from public;
revoke all on function trace_revision(uuid, uuid) from public;
revoke all on function export_task_bundle(uuid, jsonb, uuid, uuid) from public;
revoke all on function export_project_archive(uuid, uuid, uuid) from public;
