-- T-ENT01-07, revision v0.47 item H (C-06, REQ-EXP-02 to REQ-EXP-05, AC-23; DEC-612). Provisional number.
-- The complete project archive holds the complete records of the project, manifest version 1.1.0.
-- 1. project_archive_rows       each record that the archive writes. One place: the export, the persons and the import read it.
-- 2. project_archive_content    the records, the history, the persons and the attachments, read in one statement, so all parts are of
--                               one moment.
-- 3. export_project_archive     stores the manifest and the files. The files are kept in export_files, so a repeat gives the same.
-- 4. export_archive_page        gives the stored archive in parts, so that no answer of the application carries all of it.
-- 5. authorize_object_access    also lets the owner read a file that is in the owner's own export after the end (REQ-ENT-05), and the
--                               person who exported read the report of an independent review. exports_entitled_export also guards the log of these reads.
-- 6. import_project_archive     accepts 1.0.0 and 1.1.0, and says what it does not restore.
-- project_archive_requests is the one list of the requests of a project, and export_archive_reader the one check of who reads an archive.
-- No table changes. An archive that was made before this migration stays as it is and can be read and imported.
-- No secret goes in: no function here reads the table of the AI keys, and the two columns of an AI request that name a member's key are left out.

-- the types that are new in 1.1.0: the name of a type is the name of its table, and its files are records/<type>/<id>.json
create function project_archive_new_types() returns text[]
language sql immutable security definer set search_path = public as $$
  select array['adapter_configs', 'adapter_migrations', 'answers', 'approval_requests', 'approver_assignments', 'assessments', 'assumptions', 'authorizations', 'bootstrap_loads', 'bootstrap_provenance', 'capability_reconciliations', 'context_selections', 'contributions', 'conversations', 'coverage_units', 'deliveries', 'drafts', 'evidence_items', 'evidence_reviewer_designations', 'exports', 'finding_resolutions', 'findings', 'generation_contracts', 'handoffs', 'inference_jobs', 'lessons', 'memberships', 'object_bindings', 'object_uploads', 'overrides', 'packages', 'progress_reports', 'project_profiles', 'project_settings', 'projections', 'proofs', 'proposals', 'questions', 'recovery_claims', 'recovery_imports', 'release_items', 'releases', 'review_finding_resolutions', 'run_manifests', 'submission_declarations', 'submission_reviews', 'submission_runs', 'submissions', 'work_items', 'projects', 'request_grants']
$$;
revoke all on function project_archive_new_types() from public, anon, authenticated, service_role;

-- `body` is the file. The first five types keep the names and the paths of 1.0.0. The files of a package revision and of a draft version
-- hold the content only, as before, so `row_fields` has the other columns for the manifest (no silent field loss, REQ-EXP-03).
create function project_archive_rows(p_project uuid)
returns table(record_type text, record_id text, version text, body jsonb, row_fields jsonb)
language sql stable security definer set search_path = public as $$
  select 'package_revision', t.id::text, t.content_sha256, t.content, to_jsonb(t) - 'content' from package_revisions t where t.project_id = p_project
  union all select 'decision', t.id::text, t.subject_sha256, to_jsonb(t), null from decisions t where t.project_id = p_project
  union all select 'review', t.id::text, t.subject_sha256, to_jsonb(t), null from reviews t where t.project_id = p_project
  union all select 'independent_review', t.id::text, t.subject_sha256, to_jsonb(t), null from independent_reviews t where t.project_id = p_project
  union all select 'draft_version', t.id::text, coalesce(t.version::text, 'conflict'), t.content, to_jsonb(t) - 'content' from draft_versions t where t.project_id = p_project
  union all select 'adapter_configs', t.id::text, null, to_jsonb(t), null from adapter_configs t where t.project_id = p_project
  union all select 'adapter_migrations', t.id::text, null, to_jsonb(t), null from adapter_migrations t where t.project_id = p_project
  union all select 'answers', t.id::text, null, to_jsonb(t), null from answers t where t.project_id = p_project
  union all select 'approval_requests', t.id::text, null, to_jsonb(t), null from approval_requests t where t.project_id = p_project
  union all select 'approver_assignments', t.id::text, null, to_jsonb(t), null from approver_assignments t where t.project_id = p_project
  union all select 'assessments', t.id::text, null, to_jsonb(t), null from assessments t where t.project_id = p_project
  union all select 'assumptions', t.id::text, null, to_jsonb(t), null from assumptions t where t.project_id = p_project
  union all select 'authorizations', t.id::text, null, to_jsonb(t), null from authorizations t where t.project_id = p_project
  union all select 'bootstrap_loads', t.id::text, null, to_jsonb(t), null from bootstrap_loads t where t.project_id = p_project
  union all select 'bootstrap_provenance', t.id::text, null, to_jsonb(t), null from bootstrap_provenance t where t.project_id = p_project
  union all select 'capability_reconciliations', t.id::text, null, to_jsonb(t), null from capability_reconciliations t where t.project_id = p_project
  union all select 'context_selections', t.id::text, null, to_jsonb(t), null from context_selections t where t.project_id = p_project
  union all select 'contributions', t.id::text, null, to_jsonb(t), null from contributions t where t.project_id = p_project
  union all select 'conversations', t.id::text, null, to_jsonb(t), null from conversations t where t.project_id = p_project
  union all select 'coverage_units', t.id::text, null, to_jsonb(t), null from coverage_units t where t.project_id = p_project
  union all select 'deliveries', t.id::text, null, to_jsonb(t), null from deliveries t where t.project_id = p_project
  union all select 'drafts', t.id::text, null, to_jsonb(t), null from drafts t where t.project_id = p_project
  union all select 'evidence_items', t.id::text, null, to_jsonb(t), null from evidence_items t where t.project_id = p_project
  union all select 'evidence_reviewer_designations', t.id::text, null, to_jsonb(t), null from evidence_reviewer_designations t where t.project_id = p_project
  union all select 'exports', t.id::text, null, case when t.kind = 'project-archive' then to_jsonb(t) - 'manifest' else to_jsonb(t) end, null from exports t where t.project_id = p_project
  union all select 'finding_resolutions', t.id::text, null, to_jsonb(t), null from finding_resolutions t where t.project_id = p_project
  union all select 'findings', t.id::text, null, to_jsonb(t), null from findings t where t.project_id = p_project
  union all select 'generation_contracts', t.id::text, null, to_jsonb(t), null from generation_contracts t where t.project_id = p_project
  union all select 'handoffs', t.id::text, null, to_jsonb(t), null from handoffs t where t.project_id = p_project
  union all select 'inference_jobs', t.id::text, null, to_jsonb(t) - 'key_id' - 'key_owner', null from inference_jobs t where t.project_id = p_project
  union all select 'lessons', t.id::text, null, to_jsonb(t), null from lessons t where t.project_id = p_project
  union all select 'memberships', t.id::text, null, to_jsonb(t), null from memberships t where t.project_id = p_project
  union all select 'object_bindings', t.id::text, null, to_jsonb(t), null from object_bindings t where t.project_id = p_project
  union all select 'object_uploads', t.id::text, null, to_jsonb(t), null from object_uploads t where t.project_id = p_project and t.status = 'bound'
  union all select 'overrides', t.id::text, null, to_jsonb(t), null from overrides t where t.project_id = p_project
  union all select 'packages', t.id::text, null, to_jsonb(t), null from packages t where t.project_id = p_project
  union all select 'progress_reports', t.id::text, null, to_jsonb(t), null from progress_reports t where t.project_id = p_project
  union all select 'project_profiles', t.profile_id::text, null, to_jsonb(t), null from project_profiles t where t.project_id = p_project
  union all select 'project_settings', t.project_id::text, null, to_jsonb(t), null from project_settings t where t.project_id = p_project
  union all select 'projections', t.id::text, null, to_jsonb(t), null from projections t where t.project_id = p_project
  union all select 'proofs', t.id::text, null, to_jsonb(t), null from proofs t where t.project_id = p_project
  union all select 'proposals', t.id::text, null, to_jsonb(t), null from proposals t where t.project_id = p_project
  union all select 'questions', t.id::text, null, to_jsonb(t), null from questions t where t.project_id = p_project
  union all select 'recovery_claims', t.id::text, null, to_jsonb(t), null from recovery_claims t where t.project_id = p_project
  union all select 'recovery_imports', t.id::text, null, to_jsonb(t), null from recovery_imports t where t.project_id = p_project
  union all select 'release_items', t.id::text, null, to_jsonb(t), null from release_items t where t.project_id = p_project
  union all select 'releases', t.id::text, null, to_jsonb(t), null from releases t where t.project_id = p_project
  union all select 'review_finding_resolutions', t.id::text, null, to_jsonb(t), null from review_finding_resolutions t where t.project_id = p_project
  union all select 'run_manifests', t.id::text, null, to_jsonb(t), null from run_manifests t where t.project_id = p_project
  union all select 'submission_declarations', t.id::text, null, to_jsonb(t), null from submission_declarations t where t.project_id = p_project
  union all select 'submission_reviews', t.id::text, null, to_jsonb(t), null from submission_reviews t where t.project_id = p_project
  union all select 'submission_runs', t.submission_id::text || '_' || t.run_manifest_id::text, null, to_jsonb(t), null from submission_runs t where t.project_id = p_project
  union all select 'submissions', t.id::text, null, to_jsonb(t), null from submissions t where t.project_id = p_project
  union all select 'work_items', t.id::text, null, to_jsonb(t), null from work_items t where t.project_id = p_project
  union all select 'projects', t.id::text, null, to_jsonb(t), null from projects t where t.id = p_project
  union all select 'request_grants', t.id::text, null, to_jsonb(t), null from request_grants t join approval_requests a on a.id = t.request_id where a.project_id = p_project
$$;
revoke all on function project_archive_rows(uuid) from public, anon, authenticated, service_role;

-- the requests of a project: the log names the project of some, and the others are found by the records. The answer of a request that made a
-- record names its id, and many records keep the id of their request. The history of the archive and the check of the import use this one list
create function project_archive_requests(p_project uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with r as materialized (
    select x.record_type, x.record_id, coalesce(x.row_fields, x.body) ->> 'request_id' as request_id from project_archive_rows(p_project) x
     where x.record_type not in ('recovery_claims', 'project_profiles')   -- a claim is text of another copy; a profile belongs to the organization
  ), named as materialized (select record_id as id from r), asked as materialized (select request_id as id from r where request_id is not null)
  select l.request_id from request_log l where l.project_id = p_project
  union select l.request_id from request_log l where l.request_id in (select try_uuid(id) from asked)
  -- the condition of the index request_log_no_project: a runner logs a heartbeat and a claim each minute, so the rows that only repeat the state of a runner are never opened
  union select l.request_id from request_log l
   where l.project_id is null and l.operation not in ('heartbeat_runner', 'report_runner_spend') and (l.operation <> 'claim_work_item' or l.response ->> 'status' is distinct from 'none')
     and exists (select 1 from jsonb_path_query(l.response, 'strict $.**') v where jsonb_typeof(v) = 'string' and v #>> '{}' in (select id from named))
$$;
revoke all on function project_archive_requests(uuid) from public, anon, authenticated, service_role;
create index request_log_no_project on request_log (request_id)
  where project_id is null and operation not in ('heartbeat_runner', 'report_runner_spend') and (operation <> 'claim_work_item' or response ->> 'status' is distinct from 'none');
create index request_log_of_project on request_log (project_id, request_id) where project_id is not null;

-- a request to mark a revision ready that is refused or repeated is a request of the project too, so its answer names the revision
do $$
declare v_def text := pg_get_functiondef('public.mark_ready(uuid, text, uuid, uuid)'::regprocedure); a record;
begin
  for a in select * from (values ('''status'', ''unchanged'','), ('''status'', ''blocked'',')) t(old) loop
    if (length(v_def) - length(replace(v_def, a.old, ''))) / length(a.old) <> 1 then
      raise exception 'archive_complete: the anchor "%" of mark_ready is not there exactly one time', a.old;
    end if;
    v_def := replace(v_def, a.old, a.old || ' ''revision_id'', p_revision,');
  end loop;
  execute v_def;
end $$;

create function project_archive_path(p_type text, p_id text) returns text
language sql immutable security definer set search_path = public as $$
  select 'records/' || p_type || case when p_type in ('package_revision', 'decision', 'review', 'independent_review', 'draft_version') then 's' else '' end || '/' || p_id || '.json'
$$;
revoke all on function project_archive_path(text, text) from public, anon, authenticated, service_role;

-- `p_absent`: the SHA-256 of each file whose bytes the store does not have any more; the application asks the store before the export. Null:
-- nobody asked (the export of a GOD act), so no file is called present.
-- shortcut: one jsonb value holds all the files, so the records of one project are at most about 255 MB; upgrade when a project comes near that (a row for each file)
create function project_archive_content(p_project uuid, p_actor uuid, p_absent text[]) returns jsonb
language sql stable security definer set search_path = public set timezone = 'UTC' as $$
  with r as materialized (
    select x.*, project_archive_path(x.record_type, x.record_id) as path, canonical_sha256(x.body) as sha from project_archive_rows(p_project) x
  ), h as materialized (
    select l.created_at as at, 1 as ord, l.request_id::text as id,
           jsonb_build_object('kind', 'request', 'at', l.created_at, 'operation', l.operation, 'actor_id', l.actor_id, 'request_id', l.request_id) as line
      from request_log l
     where l.request_id in (select project_archive_requests(p_project))
    union all
    select a.created_at, 2, a.id::text, jsonb_build_object('kind', 'object_access', 'at', a.created_at) || (to_jsonb(a) - 'created_at' - 'project_id')
      from object_access_log a where a.project_id = p_project
    union all
    -- the entries that god_entries_for_project gives to a member. The names go to persons.json (DEC-612), so the entry keeps the ids
    select g.occurred_at, 3, lpad(g.seq::text, 20, '0'),
           jsonb_build_object('kind', 'god_entry', 'at', g.occurred_at) || (god_entry_view_json(g, c.root, c.subject_kind, c.subject_id) - array['approver', 'holder', 'granter'])
      from god_record g left join god_entry_chain() c on c.seq = g.seq
     where g.seq in (select x.seq from god_entry_groups() x where p_project = any(x.projects))
  ), who as (
    -- the columns that name a person: each column with a foreign key to an account, in the catalog of the database, so a new one counts too.
    -- A text that a person typed, or the content of a record, names nobody here
    select c.relname::text as t, k.attname::text as col from pg_constraint f join pg_class c on c.oid = f.conrelid join pg_attribute k on k.attrelid = f.conrelid and k.attnum = f.conkey[1]
     where f.contype = 'f' and c.relnamespace = 'public'::regnamespace and f.confrelid in ('public.users'::regclass, 'public.service_identities'::regclass)
  ), ids as (
    select try_uuid(coalesce(r.row_fields, r.body) ->> w.col) as id from r join who w on w.t = split_part(r.path, '/', 2)
    union select try_uuid(h.line #>> k.at) from h, (values ('{actor_id}'::text[]), ('{approver_id}'), ('{holder_id}'), ('{granter_id}'), ('{carried,row,actor_id}')) k(at)
    union select try_uuid(m.value) from r, jsonb_each_text(case when jsonb_typeof(r.body -> 'identity_map') = 'object' then r.body -> 'identity_map' end) m where r.record_type = 'recovery_imports'
    union select p_actor
  ), p as (
    -- the display name and the work email of each account that a record names (DEC-612), and of nobody else. An account with no display
    -- name has an empty name. The address of an account of an AI or a service is a placeholder, so it is left out
    select u.id, case when u.kind = 'service'
             then jsonb_build_object('id', u.id, 'name', coalesce((select s.name from service_identities s where s.user_id = u.id), u.display_name, ''), 'kind', u.kind)
             else jsonb_build_object('id', u.id, 'name', coalesce(u.display_name, ''), 'kind', u.kind, 'email', u.email) end as person
      from users u join ids on ids.id = u.id
  ), a as (
    select b.sha256, o.size_bytes, o.mime, p_absent is not null and o.sha256 is not null and not (b.sha256 = any(p_absent)) as present
      from (select b.sha256 from object_bindings b where b.project_id = p_project and b.tombstoned_at is null
            union select ir.report_sha256 from independent_reviews ir where ir.project_id = p_project) b
      left join objects o on o.sha256 = b.sha256
  )
  select jsonb_build_object(
    'records', (select coalesce(jsonb_agg(jsonb_build_object('type', record_type, 'id', record_id, 'version', coalesce(version, sha), 'path', path, 'sha256', sha)
                   || case when row_fields is null then '{}'::jsonb else jsonb_build_object('row', row_fields) end order by path), '[]'::jsonb) from r),
    'files', (select coalesce(jsonb_object_agg(path, body), '{}'::jsonb) from r),
    'history', (select coalesce(jsonb_agg(line order by at, ord, id), '[]'::jsonb) from h),
    'persons', (select coalesce(jsonb_agg(person order by id), '[]'::jsonb) from p),
    'attachments', (select coalesce(jsonb_agg(jsonb_build_object('sha256', sha256, 'path', 'objects/' || sha256, 'size', size_bytes, 'mime', mime, 'present', present) order by sha256), '[]'::jsonb) from a),
    'missing', (select coalesce(jsonb_agg(sha256 order by sha256), '[]'::jsonb) from a where not present),
    'one', (select count(*) from decisions where project_id = p_project and team_label ->> 'case' = 'one'),
    'two', (select count(*) from decisions where project_id = p_project and team_label ->> 'case' = 'two'),
    'unused_uploads', (select count(*) from object_uploads where project_id = p_project and status <> 'bound'))
$$;
revoke all on function project_archive_content(uuid, uuid, text[]) from public, anon, authenticated, service_role;

-- what the archive leaves out, each with its reason (REQ-EXP-03). A test compares the tables with the schema.
create function project_archive_excluded(p_unused_uploads bigint, p_store_asked boolean) returns jsonb
language sql immutable security definer set search_path = public as $$
  select jsonb_build_array(
    jsonb_build_object('what', 'object_uploads', 'part', 'uploads that no record uses', 'count', p_unused_uploads, 'reason', 'A file that no record uses is not evidence.'),
    jsonb_build_object('what', 'inference_jobs', 'part', 'key_id, key_owner', 'reason', 'They name the AI key of a member, which stays with the member.'),
    jsonb_build_object('what', 'request_log', 'part', 'response, args_sha256', 'reason', 'The stored answer of a request repeats the records and can name the AI key of a member.'),
    jsonb_build_object('what', 'request_log', 'part', 'requests that name no record of the project', 'reason', 'They are requests of the organization, or old requests whose answer names no record.'),
    jsonb_build_object('what', 'request_log', 'part', 'the heartbeats, the claims with no work and the spending reports of the runners', 'reason', 'They repeat the state of a runner. A heartbeat can also renew the lease of a work item, and the record of the work item has that lease.'),
    jsonb_build_object('what', 'export_files', 'reason', 'The kept files of earlier exports repeat the records of this archive.'),
    jsonb_build_object('what', 'exports', 'part', 'the manifest of an earlier archive', 'reason', 'It repeats the list of the records. Its SHA-256 is in the record of the export.'),
    jsonb_build_object('what', 'trace.json', 'reason', 'The application makes the trace from these records. The export of a task bundle has it.'),
    jsonb_build_object('what', 'god_acts', 'reason', 'The history has the entry of each GOD act that was done. An act that was not done changed no record.'),
    jsonb_build_object('what', 'journal', 'reason', 'It is one chain for the decisions of all projects. The decisions of this project are records.'),
    jsonb_build_object('what', 'allowance_reservations, runner_allowances, runner_spend, runner_spend_refused', 'reason', 'The spending limits and the spending of the runners belong to the organization.'),
    jsonb_build_object('what', 'AI keys and other secrets', 'reason', 'No export has a secret.'),
    jsonb_build_object('what', 'the entitlement and the settings of the organization', 'reason', 'They belong to no project.'),
    jsonb_build_object('what', 'improvement_notes', 'reason', 'An improvement note is not a record of the project.'))
    || case when p_store_asked then '[]'::jsonb
            else jsonb_build_array(jsonb_build_object('what', 'the content of the attached files', 'reason', 'The export of a GOD act does not read the file store.')) end
$$;
revoke all on function project_archive_excluded(bigint, boolean) from public, anon, authenticated, service_role;

-- T-V048-01 item J (DEC-618; REQ-ENT-05, REQ-CH-06). After the end of the entitlement the owner exports each project, also one that the owner is
-- not a member of. Such an export runs only in the signed-in browser. This is the one rule for its three routes: the export, the pages of the
-- archive and the attached files. A member's own access does not change. A channel that is not named is no browser session
create function final_export_needs_session(p_project uuid, p_actor uuid, p_channel text default 'session') returns boolean
language sql stable security definer set search_path = public as $$
  select p_channel is distinct from 'session' and owner_export_after_end(p_actor) and not is_current_member(p_project, p_actor);
$$;
revoke all on function final_export_needs_session(uuid, uuid, text) from public, anon, authenticated;
grant execute on function final_export_needs_session(uuid, uuid, text) to service_role;

-- the four-argument form gets the list of absent files, and `p_brief`: the answer then has the id and the digest only, and the reader takes the
-- pages. A GOD act gives these three arguments always in the same way (god_operation_extras): the answer is brief, so the answer of the
-- approval does not carry the archive, and the act claims no anchor and no check of the store. The old form is replaced, as one more
-- form beside it would be ambiguous
drop function export_project_archive(uuid, uuid, uuid, jsonb);
create function export_project_archive(p_project uuid, p_actor uuid, p_request_id uuid, p_god_anchor jsonb, p_absent text[] default null, p_brief boolean default false,
  p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform maintenance_guard();   -- the locks first (ADR-015 point 2): the rule reads who the owner is
  if final_export_needs_session(p_project, p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential. Detail: After the end of the entitlement, the export of a project that you are not a member of runs only in the browser.' using errcode = 'P0001';
  end if;
  perform set_config('cyberos.god_anchor', coalesce(p_god_anchor, '{"source": "none"}'::jsonb)::text, true);
  perform set_config('cyberos.archive_absent', coalesce(to_jsonb(p_absent)::text, ''), true);
  perform set_config('cyberos.archive_brief', case when p_brief then 'yes' else '' end, true);
  return export_project_archive(p_project, p_actor, p_request_id);
end $$;
revoke all on function export_project_archive(uuid, uuid, uuid, jsonb, text[], boolean, text) from public, anon, authenticated;
grant execute on function export_project_archive(uuid, uuid, uuid, jsonb, text[], boolean, text) to service_role;

do $$
declare v_def text := pg_get_functiondef('public.god_operation_extras()'::regprocedure); c_old constant text := '    (''export_review_bundle_delivery'',';
begin
  if (length(v_def) - length(replace(v_def, c_old, ''))) / length(c_old) <> 1 then
    raise exception 'archive_complete: the anchor of god_operation_extras is not there exactly one time';
  end if;
  execute replace(v_def, c_old, '    (''export_project_archive'', ''{}''::jsonb, ''{"p_god_anchor":null,"p_absent":null,"p_brief":true}''::jsonb),
' || c_old);
end $$;

-- the paths of the files of a project in the store, for the check of the bytes before the export. A person who cannot export the archive gets
-- an empty list
create function archive_object_paths(p_project uuid, p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('sha256', o.sha256, 'storage_path', o.storage_path) order by o.sha256), '[]'::jsonb)
    from objects o where (is_current_approver(p_project, p_actor) or owner_export_after_end(p_actor))
     and o.sha256 in (select b.sha256 from object_bindings b where b.project_id = p_project and b.tombstoned_at is null
                      union select ir.report_sha256 from independent_reviews ir where ir.project_id = p_project)
$$;
revoke all on function archive_object_paths(uuid, uuid) from public, anon, authenticated;
grant execute on function archive_object_paths(uuid, uuid) to service_role;

create or replace function export_project_archive(p_project uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public set timezone = 'UTC' as $$
declare v_resp jsonb; v_digest text; v_pname text; v_id uuid := gen_random_uuid(); v_manifest jsonb; c jsonb;
        v_brief boolean := coalesce(current_setting('cyberos.archive_brief', true), '') = 'yes'; v_absent jsonb := nullif(current_setting('cyberos.archive_absent', true), '')::jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'export_project_archive', p_actor);
  if v_resp is not null then return case when v_brief then v_resp else export_archive_response((v_resp ->> 'export_id')::uuid, p_actor) end; end if;
  select name into v_pname from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(p_project, p_actor) and not owner_export_after_end(p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- no existence probe (DEC-160)
  if not is_current_approver(p_project, p_actor) and not owner_export_after_end(p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: complete archive is exported only by the current approver (U-04)' using errcode = 'P0001'; end if; end if;
  c := project_archive_content(p_project, p_actor, case when v_absent is not null then array(select jsonb_array_elements_text(v_absent)) end);
  v_manifest := jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', c -> 'one', 'two', c -> 'two'),   -- 0127 (REQ-TEAM-06, REQ-EXP-03)
    'schemaVersion', '1.1.0', 'kind', 'project-archive',
    'project', jsonb_build_object('id', p_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('project_id', p_project, 'complete', true)),
    'records', c -> 'records', 'attachments', c -> 'attachments', 'history', 'history.ndjson', 'trace', 'trace.json',
    'persons', jsonb_build_object('path', 'persons.json', 'sha256', canonical_sha256(c -> 'persons'), 'count', jsonb_array_length(c -> 'persons')),
    'excluded', project_archive_excluded((c ->> 'unused_uploads')::bigint, v_absent is not null),
    'completeness', jsonb_build_object('complete', jsonb_array_length(c -> 'missing') = 0, 'missing', c -> 'missing', 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb, 'note', 'External copies cannot be recalled. Imported assertions remain claims and grant no permissions (REQ-EXP-04).');
  -- the trigger keep_archive_files stores nothing for 1.1.0: the files of the one read above are stored here, with the history and the persons
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, p_project, 'project-archive', v_manifest -> 'export' -> 'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning manifest_sha256 into v_digest;   -- 0149: the digest the trigger stored
  insert into export_files (export_id, files)
    values (v_id, (c -> 'files') || jsonb_build_object('history.ndjson', c -> 'history', 'persons.json', c -> 'persons'));
  v_resp := log_and_return(p_request_id, 'export_project_archive', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', v_digest));
  if v_brief then return v_resp; end if;
  return export_archive_response(v_id, p_actor);                                    -- built from the stored rows, as a retry is (F-033)
end $$;

-- who may read a stored archive: one place for the complete answer and for the pages
create function export_archive_reader(p_export uuid, p_actor uuid) returns void
language plpgsql stable security definer set search_path = public as $$
declare e exports;
begin
  select * into e from exports where id = p_export and kind = 'project-archive';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_approver(e.project_id, p_actor) and not owner_export_after_end(p_actor) then
    if not god_set_aside_record('sdd:not_approver', 'exports', e.id) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: complete archive is exported only by the current approver (U-04)' using errcode = 'P0001'; end if;
  end if;
end $$;
revoke all on function export_archive_reader(uuid, uuid) from public, anon, authenticated, service_role;

-- `history` is not in `files`, as before. An archive of 1.0.0 is answered as before (0093, 0127)
do $$
declare a record; v_def text;
begin
  for a in select * from (values
    ('public.keep_archive_files()', 'begin
  for r in', 'begin
  if new.manifest ->> ''schemaVersion'' = ''1.1.0'' then return null; end if;   -- the export stores its own files (0271)
  for r in'),
    ('public.export_archive_response(uuid, uuid)', '  if not found then raise exception ''ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.'' using errcode = ''P0002''; end if;
  if not is_current_approver(e.project_id, p_actor) and not owner_export_after_end(p_actor) then
    if not god_set_aside_record(''sdd:not_approver'', ''exports'', e.id) then raise exception ''ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: complete archive is exported only by the current approver (U-04)'' using errcode = ''P0001''; end if;
  end if;
', '  perform export_archive_reader(p_export, p_actor);
'),
    ('public.export_archive_response(uuid, uuid)', '  select coalesce(jsonb_agg(jsonb_build_object(''at'', created_at', '  if e.manifest ->> ''schemaVersion'' = ''1.1.0'' then
    select files into v_kept from export_files where export_id = e.id;
    select x into r from jsonb_array_elements(e.manifest -> ''records'' || jsonb_build_array(e.manifest -> ''persons'')) x
     where not coalesce(v_kept ? (x ->> ''path'') and canonical_sha256(v_kept -> (x ->> ''path'')) = x ->> ''sha256'', false) limit 1;
    if found or v_kept -> ''history.ndjson'' is null then
      raise exception ''ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: export % no longer matches its manifest'', p_export using errcode = ''P0001'';
    end if;
    return jsonb_build_object(''status'', ''exported'', ''export_id'', e.id, ''manifest'', e.manifest, ''manifest_sha256'', e.manifest_sha256,
                              ''files'', v_kept - ''history.ndjson'', ''history'', v_kept -> ''history.ndjson'');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(''at'', created_at')
  ) t(fn, old, new) loop
    v_def := pg_get_functiondef(a.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, a.old, ''))) / length(a.old) <> 1 then
      raise exception 'archive_complete: the anchor "%" of % is not there exactly one time', a.old, a.fn;
    end if;
    execute replace(v_def, a.old, a.new);
  end loop;
end $$;

-- One page of a stored archive: the text of its files in a fixed order, cut into parts of at most 500000 characters, and at most about
-- 3 MB for each page, which is below the limit of 4.5 MB of one answer. `next` is null on the last page. The caller joins the parts of each path.
-- A page reads and checks only its own files. Its number is the place of the file times 1000, plus the place of the part in the file.
create function export_archive_page(p_export uuid, p_actor uuid, p_from integer, p_channel text default 'session') returns jsonb
language plpgsql stable security definer set search_path = public set timezone = 'UTC' as $$
declare c_part constant integer := 500000; c_page constant integer := 3000000; e exports; r jsonb; v_files jsonb; v_shas jsonb; v_order text[];
        n integer; g integer; t text; v_part text; v_size integer; v_total integer := 0; v_paths text[] := '{}'; v_texts text[] := '{}'; v_next integer;
begin
  select * into e from exports where id = p_export;
  if final_export_needs_session(e.project_id, p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential. Detail: After the end of the entitlement, the export of a project that you are not a member of runs only in the browser.' using errcode = 'P0001';
  end if;
  -- after the end only the owner reads an archive (REQ-ENT-05)
  if not owner_export_after_end(p_actor) then perform entitlement_refuse(k.module) from module_record_kinds k where k.record_kind = 'exports'; end if;
  -- the holder of a GOD act that made this export reads it too, while that person or agent holds GOD
  if not (is_current_god(p_actor, p_channel) and exists (select 1 from god_acts a where a.operation = 'export_project_archive' and a.state = 'applied'
                                                 and a.holder = p_actor and a.run_request_id = e.request_id)) then
    perform export_archive_reader(p_export, p_actor);
  end if;
  if p_from is null or p_from < 0 then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a page starts at part 0 or later' using errcode = 'P0001';
  end if;
  if e.manifest ->> 'schemaVersion' = '1.1.0' then
    select files || '{}'::jsonb into v_files from export_files where export_id = e.id;
    select jsonb_object_agg(x ->> 'path', x ->> 'sha256') into v_shas from jsonb_array_elements(e.manifest -> 'records' || jsonb_build_array(e.manifest -> 'persons')) x;
  else   -- an archive of 1.0.0 is built and checked as before
    r := export_archive_response(p_export, p_actor); v_files := (r -> 'files') || jsonb_build_object('history.ndjson', r -> 'history'); v_shas := '{}';
  end if;
  v_order := array['manifest.json'] || array(select k from (select jsonb_object_keys(v_shas) as k union select jsonb_object_keys(v_files)) q
                                              where k <> 'history.ndjson' order by k collate "C") || array['history.ndjson'];
  n := p_from / 1000; g := p_from % 1000;
  while v_next is null and n < cardinality(v_order) loop
    if n = 0 then
      -- the count of one- and two-person verdicts is the first line of the manifest (REQ-TEAM-06), which a jsonb value does not keep
      t := case when e.manifest ? 'team_size_verdicts'
             then '{' || E'\n    "team_size_verdicts": ' || (e.manifest -> 'team_size_verdicts')::text || ',' || substr(jsonb_pretty(e.manifest - 'team_size_verdicts'), 2)
             else jsonb_pretty(e.manifest) end || E'\n';
    elsif not v_files ? v_order[n + 1] or (v_shas ? v_order[n + 1] and canonical_sha256(v_files -> v_order[n + 1]) is distinct from v_shas ->> v_order[n + 1]) then
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: export % no longer matches its manifest (%)', p_export, v_order[n + 1] using errcode = 'P0001';
    elsif n = cardinality(v_order) - 1 then
      select coalesce(string_agg(x::text, E'\n' order by o) || E'\n', '') into t from jsonb_array_elements(v_files -> 'history.ndjson') with ordinality h(x, o);
    else
      t := jsonb_pretty(v_files -> v_order[n + 1]) || E'\n';
    end if;
    exit when g > 0 and g * c_part >= length(t);   -- no such part
    loop
      v_part := substr(t, g * c_part + 1, c_part); v_size := octet_length(to_json(v_part)::text) + 200;
      if v_total > 0 and v_total + v_size > c_page then v_next := n * 1000 + g; exit; end if;
      v_paths := v_paths || v_order[n + 1]; v_texts := v_texts || v_part; v_total := v_total + v_size; g := g + 1;
      exit when g * c_part >= length(t);
    end loop;
    if v_next is null then n := n + 1; g := 0; end if;
  end loop;
  if v_total = 0 then
    raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('status', 'exported', 'export_id', p_export, 'manifest_sha256', e.manifest_sha256, 'next', v_next,
                            'parts', (select jsonb_agg(jsonb_build_object('path', x.p, 'text', x.t) order by x.o) from unnest(v_paths, v_texts) with ordinality x(p, t, o)));
end $$;
revoke all on function export_archive_page(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function export_archive_page(uuid, uuid, integer, text) to service_role;

-- the read of a file is logged, and the log is a record of the module. After the end of the entitlement only the rows of the export log
-- passed (0175, ADR-018 point 5a), so the owner's export got no file. The same declared row trigger now guards the log of the file reads
-- too: while the module is not entitled it keeps only the rows of the owner. While the module is entitled it changes nothing.
create or replace function exports_entitled_export() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_module text; v_by uuid := coalesce(to_jsonb(new) ->> 'created_by', to_jsonb(new) ->> 'actor_id')::uuid;
begin
  select module into v_module from module_record_kinds where record_kind = tg_table_name;   -- the module the declaration names
  if v_module is not null and not is_entitled(v_module) and not (v_by is not null and is_admitted(v_by) and is_org_admin(v_by)) then
    perform entitlement_refuse(v_module);
  end if;
  return new;
end $$;
revoke execute on function exports_entitled_export() from public, anon, authenticated, service_role;
create trigger exports_entitled_export before insert on object_access_log for each row execute function exports_entitled_export();

-- the form with the channel replaces the old one, as one more form beside it would be ambiguous
drop function authorize_object_access(text, uuid, uuid);
create function authorize_object_access(p_sha text, p_project uuid, p_actor uuid, p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_path text; v_mime text; v_size bigint; v_ended boolean; v_member boolean; v_named boolean; v_owner boolean;
begin
  perform owner_lock();   -- it now reads who the owner is, so the owner lock comes first (ADR-015 point 2); a read is not refused in maintenance
  if final_export_needs_session(p_project, p_actor, p_channel) then
    insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, false, 'the export after the end of the entitlement, not in the browser');
    return jsonb_build_object('allowed', false, 'reason', 'channel:approval_needs_session');
  end if;
  v_ended := owner_export_after_end(p_actor);
  v_member := is_current_member(p_project, p_actor) and not v_ended;
  -- the file is present in an archive of this project that this person exported
  v_named := exists (
    select 1 from exports e where e.project_id = p_project and e.kind = 'project-archive' and e.created_by = p_actor
       and e.manifest -> 'attachments' @> jsonb_build_array(jsonb_build_object('sha256', p_sha, 'present', true)));
  -- after the end of the entitlement the owner reads only such a file (REQ-ENT-05). An owner who is a member has no more than that
  v_owner := v_ended and v_named;
  if not v_member and not v_owner and not god_set_aside('C-06-membership', 'projects', p_project) then
    insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, false,
      case when v_ended then 'no export of the organization owner names the file' else 'not a current member' end);
    return jsonb_build_object('allowed', false, 'reason', 'C-06-membership');
  end if;
  -- an ended binding ends the access. The one exception: the report of an independent review, for the person whose own export has it
  select o.storage_path, o.mime, o.size_bytes into v_path, v_mime, v_size
    from objects o
    where o.sha256 = p_sha and (exists (select 1 from object_bindings b where b.sha256 = o.sha256 and b.project_id = p_project and b.tombstoned_at is null)
                                or v_named and exists (select 1 from independent_reviews ir where ir.report_sha256 = o.sha256 and ir.project_id = p_project));
  if not found then
    insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, false, 'no live binding in project');
    return jsonb_build_object('allowed', false, 'reason', 'sdd:record_missing');
  end if;
  insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, true,
    case when v_member then 'current member' when v_owner then 'the organization owner, for an export after the end of the entitlement' else 'C-06-membership set aside by a GOD act' end);
  return jsonb_build_object('allowed', true, 'storage_path', v_path, 'mime', v_mime, 'size_bytes', v_size, 'expires_in_seconds', 60);
end $$;
revoke all on function authorize_object_access(text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function authorize_object_access(text, uuid, uuid, text) to service_role;

-- the end of a download. An export is recorded when it starts, and only the browser knows that the file was saved. The browser says so with
-- this function, so the list of the Modules tab tells an export that only started from an export that gave its file
create function record_archive_saved(p_export uuid, p_actor uuid, p_request_id uuid, p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; e exports;
begin
  perform maintenance_guard();
  select * into e from exports where id = p_export and kind = 'project-archive' and created_by = p_actor;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if final_export_needs_session(e.project_id, p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential. Detail: After the end of the entitlement, the export of a project that you are not a member of runs only in the browser.' using errcode = 'P0001';
  end if;
  v_resp := replay(p_request_id, 'record_archive_saved', p_actor); if v_resp is not null then return v_resp; end if;
  return log_and_return(p_request_id, 'record_archive_saved', p_actor, jsonb_build_object('status', 'recorded', 'export_id', e.id, 'project_id', e.project_id));
end $$;
revoke all on function record_archive_saved(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function record_archive_saved(uuid, uuid, uuid, text) to service_role;

-- `last_saved_at`: the owner's newest export whose file was saved. `started_at`: the owner's newest export, when no saved file is recorded for it
create or replace function projects_for_final_export(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  -- only the owner, as entitlement_view
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  if not owner_export_after_end(p_actor) then return jsonb_build_object('open', false, 'projects', '[]'::jsonb); end if;
  return jsonb_build_object('open', true, 'projects', (
    with saved as (select response ->> 'export_id' as export_id, min(created_at) as at from request_log
                    where operation = 'record_archive_saved' and actor_id = p_actor group by 1),
         mine as (select e.project_id, max(s.at) as saved_at, (array_agg(case when s.at is null then e.created_at end order by e.created_at desc))[1] as started_at
                    from exports e left join saved s on s.export_id = e.id::text
                   where e.kind = 'project-archive' and e.created_by = p_actor group by e.project_id)
    select coalesce(jsonb_agg(jsonb_build_object('project_id', p.id, 'name', p.name, 'last_saved_at', m.saved_at, 'started_at', m.started_at)
             order by lower(p.name), p.id), '[]'::jsonb) from projects p left join mine m on m.project_id = p.id));
end $$;

-- the import: 1.1.0 beside 1.0.0. A new record type is compared with the row here on the fields that the file has, as a decision is.
-- The lines of the history that are no request, and the persons, are not restored, and the answer says so for each type (REQ-EXP-04)
do $$
declare a record; v_def text;
begin
  for a in select * from (values
    -- the application gives the files as their exact text: a JavaScript number does not keep 0.050000, so the digest would not match
    (0, '  -- the archive: a project archive, manifest v1, of this project
', '  if jsonb_typeof(p_archive -> ''texts'') = ''object'' then
    select (p_archive - ''texts'') || jsonb_build_object(''manifest'', coalesce(jsonb_object_agg(key, value::jsonb) -> ''manifest.json'', ''null''::jsonb),
           ''files'', coalesce(jsonb_object_agg(key, value::jsonb), ''{}''::jsonb) - ''manifest.json'') into p_archive from jsonb_each_text(p_archive -> ''texts'');
  end if;
  -- the archive: a project archive, manifest v1 (1.0.0 or 1.1.0), of this project
'),
    (1, '  v_log record; v_prior record;', '  v_new boolean; v_rows jsonb := ''{}''; v_lines jsonb := ''{}''; v_ours jsonb;   -- 1.1.0 (0271)
  v_log record; v_prior record;'),
    (2, '  if m ->> ''schemaVersion'' is distinct from ''1.0.0'' then', '  v_new := m ->> ''schemaVersion'' is not distinct from ''1.1.0'';
  if not v_new and m ->> ''schemaVersion'' is distinct from ''1.0.0'' then'),
    (11, '    select operation, actor_id, project_id into v_log from request_log where request_id = v_rid;
', '    if v_ours is null then select coalesce(jsonb_object_agg(q, 1), ''{}''::jsonb) into v_ours from project_archive_requests(p_project) q; end if;
    select operation, actor_id, project_id into v_log from request_log where request_id = v_rid;
'),
    (12, 'The export reads its history from the project''s draft versions and
    -- decisions, so these rows also prove the project.', 'A record that a request made also proves the project
    -- (project_archive_requests, the list of the export).'),
    (13, '    if found and v_log.project_id is distinct from p_project
       and not (exists (select 1 from draft_versions where request_id = v_rid and project_id = p_project)
                or exists (select 1 from decisions where request_id = v_rid and project_id = p_project)) then',
         '    if found and not v_ours ? v_rid::text then'),
    (3, 'is not supported here (1.0.0)', 'is not supported here (1.0.0 and 1.1.0)'),
    (4, '  -- records: each file against its manifest digest, or declared missing
', '  if v_new then
    select coalesce(jsonb_object_agg(project_archive_path(x.record_type, x.record_id), x.body), ''{}''::jsonb) into v_rows from project_archive_rows(p_project) x;
    -- the persons: a list that is checked and not restored; an account comes from a sign-in only
    if m #>> ''{persons,path}'' is distinct from ''persons.json'' or jsonb_typeof(v_files -> ''persons.json'') is distinct from ''array''
       or canonical_sha256(v_files -> ''persons.json'') is distinct from m #>> ''{persons,sha256}'' then
      raise exception ''ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the list of persons is missing or does not match its manifest digest'' using errcode = ''P0001'';
    end if;
    -- the history has three kinds of line; the requests are checked below as in 1.0.0
    if exists (select 1 from jsonb_array_elements(v_hist) x where coalesce(x ->> ''kind'', '''') not in (''request'', ''object_access'', ''god_entry'')) then
      raise exception ''ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a line of the history has no known kind'' using errcode = ''P0001'';
    end if;
    select coalesce(jsonb_object_agg(kind, n), ''{}''::jsonb) into v_lines from (select x ->> ''kind'' as kind, count(*) as n from jsonb_array_elements(v_hist) x where x ->> ''kind'' <> ''request'' group by 1) q;
    select coalesce(jsonb_agg(x order by o), ''[]''::jsonb) into v_hist from jsonb_array_elements(v_hist) with ordinality t(x, o) where x ->> ''kind'' = ''request'';
  end if;

  -- records: each file against its manifest digest, or declared missing
'),
    (5, '    if jsonb_typeof(r) <> ''object'' or coalesce(r ->> ''type'', '''') not in (', '    if v_new and jsonb_typeof(r) = ''object'' and r ->> ''type'' = any(project_archive_new_types()) and coalesce(r ->> ''sha256'', '''') ~ c_sha
       and coalesce(r ->> ''id'', '''') ~ ''^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(_[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?$''
       and r ->> ''path'' is not distinct from project_archive_path(r ->> ''type'', r ->> ''id'') then null;   -- a type of 1.1.0
    elsif jsonb_typeof(r) <> ''object'' or coalesce(r ->> ''type'', '''') not in ('),
    (6, '        when ''draft_version'' then (select content_sha256 from draft_versions where id = (r ->> ''id'')::uuid and project_id = p_project) end;',
        '        when ''draft_version'' then (select content_sha256 from draft_versions where id = (r ->> ''id'')::uuid and project_id = p_project)
        else (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(h.b) where v_body ? key)) from (select v_rows -> (r ->> ''path'') as b) h
               where h.b is not null and not exists (select 1 from jsonb_object_keys(v_body) f where not h.b ? f)) end;'),
    (7, '        else v_here is not null end;', '        else v_here is not null or v_rows ? (r ->> ''path'') end;'),
    (8, 'when ''independent_review'' then v_body ->> ''recorded_by'' end;', 'when ''independent_review'' then v_body ->> ''recorded_by''
        when ''package_revision'' then null when ''draft_version'' then null else coalesce(v_body ->> ''actor_id'', v_body ->> ''created_by'') end;'),
    (9, '    where f <> ''trace.json'' and f not in', '    where f <> ''trace.json'' and not (v_new and f = ''persons.json'') and f not in'),
    (10, '  insert into recovery_imports (id,', '  -- the loss report: what stays a claim or is not read into this installation, for each type (REQ-EXP-04)
  if v_new then
    v_resp := v_resp || jsonb_build_object(''not_restored'', (select coalesce(jsonb_agg(jsonb_build_object(''type'', t, ''count'', n) order by t), ''[]''::jsonb) from (
      select x ->> ''record_type'' as t, count(*) as n from unnest(v_claims) x where x ->> ''kind'' = ''record'' and x ->> ''status'' <> ''held'' group by 1
      union all select ''request'', count(*) from unnest(v_claims) x where x ->> ''kind'' = ''event'' and x ->> ''status'' <> ''present'' having count(*) > 0
      union all select ''attachment'', count(*) from unnest(v_claims) x where x ->> ''kind'' = ''attachment'' and x ->> ''status'' <> ''held'' having count(*) > 0
      union all select key, value::text::bigint from jsonb_each(v_lines)
      union all select ''persons'', jsonb_array_length(v_files -> ''persons.json'')) q));
  end if;
  insert into recovery_imports (id,')
  ) t(n, old, new) order by n loop
    v_def := pg_get_functiondef('public.import_project_archive(uuid, jsonb, jsonb, text, uuid, uuid, text)'::regprocedure);
    if (length(v_def) - length(replace(v_def, a.old, ''))) / length(a.old) <> 1 then
      raise exception 'archive_complete: the anchor % of import_project_archive is not there exactly one time', a.n;
    end if;
    execute replace(v_def, a.old, a.new);
  end loop;
end $$;
