-- CyberOS SDD — schema v0, part 24: agent handoff checkpoints (T-AIPORT01-01; spec v0.3 §8 REQ-HND-01/02/03, AC-26; baseline v0.2 §8
-- "External-agent handoffs"; architecture §5 handoff manifest fields; Gate 1 DEC-063). A handoff is an identified export of authorized
-- work for one approved revision and a bounded set of its tasks: approved source and base reference, bounded scope, required checks,
-- the authorization at the time, attempts so far (earlier handoffs, delivered versions, progress reports), open findings, the patch or
-- worktree reference and the fields the next agent must return. The server renders ordinary files from it (HANDOFF.md, handoff.json,
-- a copyable checkpoint, optional Cursor and Claude Code wrappers that only point at the same package) and stores them here in one
-- immutable row. A handoff grants nothing: the next agent's result returns through the normal result form against the same stable
-- ids, and the current authorization is verified again before work continues (REQ-HND-02). Agent names are labels, never identity.

create table if not exists handoffs (
  id               uuid primary key default gen_random_uuid(),
  export_id        uuid not null unique references exports(id),
  project_id       uuid not null references projects(id),
  package_id       uuid not null references packages(id),
  revision_id      uuid not null references package_revisions(id),
  revision_sha256  text not null,
  task_ids         text[] not null check (cardinality(task_ids) >= 1),
  base_ref         text not null check (length(btrim(base_ref)) > 0),     -- the code base the work starts from (commit, branch@commit)
  patch_ref        text,                                                 -- patch / worktree / branch holding work so far
  from_agent       text,                                                 -- labels only: the agent/harness that worked so far …
  to_agent         text,                                                 -- … and the one expected next (never authority, never identity)
  previous_id      uuid references handoffs(id),                         -- continues an earlier handoff of the same package
  checkpoint       jsonb not null,                                       -- the structured checkpoint (handoff.json body)
  files            jsonb not null,                                       -- [{path, sha256, bytes, content}]
  manifest_sha256  text not null,
  created_by       uuid not null references users(id),
  request_id       uuid not null unique,
  created_at       timestamptz not null default now()
);
create index if not exists handoffs_package on handoffs (package_id, created_at desc);
drop trigger if exists handoffs_immutable on handoffs;
create trigger handoffs_immutable before update or delete on handoffs for each row execute function forbid_change();
alter table handoffs enable row level security;
drop policy if exists handoffs_member_read on handoffs;
create policy handoffs_member_read on handoffs for select to authenticated using (is_current_member(project_id, auth.uid()));

-- Everything the server needs to render a handoff of one approved revision: the revision, its Gate 1 decision, the authorization
-- now, earlier handoffs of the package, delivered versions with their open findings, and progress reports. Members only.
create or replace function handoff_source(p_revision uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r package_revisions; p packages;
begin
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  select * into p from packages where id = r.package_id;
  return jsonb_build_object(
    'revision', jsonb_build_object('id', r.id, 'rev', r.rev, 'status', r.status, 'content', r.content, 'content_sha256', r.content_sha256, 'created_at', r.created_at),
    'is_current', p.current_approved_revision = r.id,
    'package', jsonb_build_object('id', p.id, 'title', p.title, 'project_id', p.project_id),
    'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = r.project_id),
    'authorization', coalesce(current_authorization(p.id), 'active'),
    'gate1', (select jsonb_build_object('decision_id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                'subject_sha256', d.subject_sha256, 'override', decision_override(d.id)) from decisions d where d.revision_id = r.id and d.gate = 1),
    'handoffs', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'revision_id', h.revision_id, 'task_ids', to_jsonb(h.task_ids), 'base_ref', h.base_ref, 'patch_ref', h.patch_ref,
                'from_agent', h.from_agent, 'to_agent', h.to_agent, 'by', (select email from users where id = h.created_by), 'at', h.created_at) order by h.created_at)
                from handoffs h where h.package_id = p.id), '[]'::jsonb),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object('submission_id', s.id, 'delivery_id', s.delivery_id, 'delivery_title', dl.title, 'version', s.version,
                'revision_id', s.revision_id, 'output_ref', s.output_ref, 'tool_label', s.tool_label, 'content_sha256', s.content_sha256, 'at', s.created_at,
                'accepted', exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2 and d.verdict = 'accept')) order by s.created_at)
                from submissions s join deliveries dl on dl.id = s.delivery_id where s.package_id = p.id), '[]'::jsonb),
    'open_findings', coalesce((select jsonb_agg(jsonb_build_object('finding_id', f.id, 'code', 'F-' || f.seq, 'severity', f.severity, 'criterion_id', f.criterion_id, 'text', f.text,
                'submission_id', f.submission_id, 'version', s.version, 'delivery_title', dl.title) order by f.created_at)
                from findings f join submissions s on s.id = f.submission_id join deliveries dl on dl.id = s.delivery_id
                where s.package_id = p.id and finding_status(f.id) = 'open'), '[]'::jsonb),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', pr.task_ref, 'status', pr.status, 'note', pr.note, 'by', (select email from users where id = pr.created_by), 'at', pr.created_at) order by pr.created_at)
                from progress_reports pr where pr.package_id = p.id), '[]'::jsonb));
end $$;

-- Record one handoff atomically: an identified export plus the rendered files. Only authorized work is handed off: the revision must
-- be the package's current approved revision and its authorization active (REQ-HND-02 "export authorized work").
create or replace function record_handoff(p_revision uuid, p_revision_sha256 text, p_task_jsonb jsonb, p_base_ref text, p_patch_ref text, p_from_agent text, p_to_agent text,
  p_previous uuid, p_checkpoint jsonb, p_files jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r package_revisions; v_current uuid; v_auth text; v_tasks text[]; t text; p_task_ids text[]; f jsonb; v_paths text[] := '{}'; v_manifest jsonb; v_export uuid; v_id uuid; v_prev handoffs;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if jsonb_typeof(p_task_jsonb) is distinct from 'array' or exists (select 1 from jsonb_array_elements(p_task_jsonb) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: task ids must be an array of strings' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(x order by o), '{}') into p_task_ids from jsonb_array_elements_text(p_task_jsonb) with ordinality as e(x, o);
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform 1 from packages where id = r.package_id for update;                        -- ordered with approvals, supersession and pause
  select current_approved_revision into v_current from packages where id = r.package_id;
  if v_current is distinct from r.id then
    raise exception 'ERR_STALE: only the current approved revision is handed off (this revision is %); hand off the current one', r.status using errcode = 'P0001';
  end if;
  if p_revision_sha256 is distinct from r.content_sha256 then raise exception 'ERR_STALE: revision digest does not match' using errcode = 'P0001'; end if;
  v_auth := coalesce(current_authorization(r.package_id), 'active');
  if v_auth <> 'active' then raise exception 'ERR_UNPROCESSABLE: implementation of this package is paused; no handoff of paused work (C-15)' using errcode = 'P0001'; end if;
  select coalesce(array_agg(x->>'id'), '{}') into v_tasks from jsonb_array_elements(case jsonb_typeof(r.content->'tasks') when 'array' then r.content->'tasks' else '[]'::jsonb end) x where x->>'id' is not null;
  if p_task_ids is null or cardinality(p_task_ids) = 0 then raise exception 'ERR_UNPROCESSABLE: name at least one task of the revision (bounded scope)' using errcode = 'P0001'; end if;
  foreach t in array p_task_ids loop
    if not (t = any (v_tasks)) then raise exception 'ERR_UNPROCESSABLE: task % is not in the approved revision', t using errcode = 'P0001'; end if;
  end loop;
  if coalesce(btrim(p_base_ref), '') = '' then raise exception 'ERR_UNPROCESSABLE: baseRef (the code base the work starts from) is required' using errcode = 'P0001'; end if;
  if p_previous is not null then
    select * into v_prev from handoffs where id = p_previous;
    if not found or v_prev.package_id <> r.package_id then raise exception 'ERR_UNPROCESSABLE: the previous handoff must belong to this package' using errcode = 'P0001'; end if;
  end if;
  if jsonb_typeof(p_checkpoint) is distinct from 'object' then raise exception 'ERR_UNPROCESSABLE: checkpoint must be an object' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) = 0 then raise exception 'ERR_UNPROCESSABLE: files must be a non-empty array' using errcode = 'P0001'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f->>'path', '') !~ '^[A-Za-z0-9._-][A-Za-z0-9._/-]*$' or (f->>'path') ~ '(^|/)\.\.(/|$)' or (f->>'path') ~ '//' then
      raise exception 'ERR_UNPROCESSABLE: unsafe handoff path %', f->>'path' using errcode = 'P0001';
    end if;
    if (f->>'path') = any (v_paths) then raise exception 'ERR_UNPROCESSABLE: duplicate handoff path %', f->>'path' using errcode = 'P0001'; end if;
    if jsonb_typeof(f->'content') is distinct from 'string' or encode(sha256(convert_to(f->>'content', 'UTF8')), 'hex') is distinct from f->>'sha256'
       or octet_length(convert_to(f->>'content', 'UTF8')) is distinct from (f->>'bytes')::integer then
      raise exception 'ERR_UNPROCESSABLE: handoff file % does not match its digest or size', f->>'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (f->>'path');
  end loop;
  if not ('HANDOFF.md' = any (v_paths) and 'handoff.json' = any (v_paths)) then raise exception 'ERR_UNPROCESSABLE: HANDOFF.md and handoff.json are required' using errcode = 'P0001'; end if;
  v_manifest := jsonb_build_object('schemaVersion', '1.0.0', 'kind', 'handoff', 'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = r.project_id),
    'approvedSource', jsonb_build_object('revision_id', r.id, 'rev', r.rev, 'content_sha256', r.content_sha256), 'baseRevision', btrim(p_base_ref),
    'boundedScope', to_jsonb(p_task_ids), 'authorization', v_auth, 'patchRef', nullif(btrim(coalesce(p_patch_ref, '')), ''), 'previous', p_previous,
    'records', (select jsonb_agg(jsonb_build_object('path', x->>'path', 'sha256', x->>'sha256', 'bytes', (x->>'bytes')::integer) order by x->>'path') from jsonb_array_elements(p_files) x),
    'completeness', jsonb_build_object('complete', true, 'missing', '[]'::jsonb, 'externalOnly', jsonb_build_array('code at baseRevision and patchRef — not cloned (REQ-HND-03)')));
  insert into exports (project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (r.project_id, 'handoff', jsonb_build_object('revision_id', r.id, 'task_ids', to_jsonb(p_task_ids)), v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning id into v_export;
  insert into handoffs (export_id, project_id, package_id, revision_id, revision_sha256, task_ids, base_ref, patch_ref, from_agent, to_agent, previous_id, checkpoint, files,
                        manifest_sha256, created_by, request_id)
    values (v_export, r.project_id, r.package_id, r.id, r.content_sha256, p_task_ids, btrim(p_base_ref), nullif(btrim(coalesce(p_patch_ref, '')), ''),
            nullif(btrim(coalesce(p_from_agent, '')), ''), nullif(btrim(coalesce(p_to_agent, '')), ''), p_previous, p_checkpoint, p_files, canonical_sha256(v_manifest), p_actor, p_request_id)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_handoff', p_actor, jsonb_build_object('status', 'exported', 'handoff_id', v_id, 'export_id', v_export,
    'manifest_sha256', canonical_sha256(v_manifest), 'files', jsonb_array_length(p_files)));
end $$;

-- Verify before continuing (REQ-HND-02): is the handed-off revision still current and authorized? Nothing here grants anything.
create or replace function verify_handoff(p_handoff uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare h handoffs; v_current uuid; v_auth text; v_reasons text[] := '{}';
begin
  select * into h from handoffs where id = p_handoff;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(h.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  select current_approved_revision into v_current from packages where id = h.package_id;
  v_auth := coalesce(current_authorization(h.package_id), 'active');
  if v_current is distinct from h.revision_id then v_reasons := v_reasons || 'the approved revision changed after this handoff; reconcile against the current revision before continuing'::text; end if;
  if v_auth <> 'active' then v_reasons := v_reasons || 'implementation of this package is paused'::text; end if;
  if exists (select 1 from handoffs n where n.previous_id = h.id) then v_reasons := v_reasons || 'a later handoff continues from this one; use the latest checkpoint'::text; end if;
  return jsonb_build_object('handoff_id', h.id, 'may_continue', cardinality(v_reasons) = 0, 'reasons', to_jsonb(v_reasons), 'revision_id', h.revision_id,
    'current_revision_id', v_current, 'authorization', v_auth, 'task_ids', to_jsonb(h.task_ids), 'checked_at', now());
end $$;

create or replace function handoff_files(p_handoff uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare h handoffs;
begin
  select * into h from handoffs where id = p_handoff;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(h.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('handoff_id', h.id, 'manifest', (select manifest from exports where id = h.export_id), 'manifest_sha256', h.manifest_sha256, 'files', h.files);
end $$;

create or replace function package_handoffs(p_package uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'revision_id', h.revision_id, 'task_ids', to_jsonb(h.task_ids), 'base_ref', h.base_ref, 'patch_ref', h.patch_ref,
      'from_agent', h.from_agent, 'to_agent', h.to_agent, 'previous_id', h.previous_id, 'manifest_sha256', h.manifest_sha256,
      'by', (select email from users where id = h.created_by), 'at', h.created_at, 'verify', verify_handoff(h.id, p_actor)) order by h.created_at desc)
    from handoffs h where h.package_id = p_package), '[]'::jsonb);
end $$;

revoke execute on function handoff_source(uuid, uuid), record_handoff(uuid, text, jsonb, text, text, text, text, uuid, jsonb, jsonb, uuid, uuid), verify_handoff(uuid, uuid),
  handoff_files(uuid, uuid), package_handoffs(uuid, uuid) from public, anon, authenticated;
grant execute on function handoff_source(uuid, uuid), record_handoff(uuid, text, jsonb, text, text, text, text, uuid, jsonb, jsonb, uuid, uuid), verify_handoff(uuid, uuid),
  handoff_files(uuid, uuid), package_handoffs(uuid, uuid) to service_role;
revoke all on handoffs from anon;
grant select on handoffs to authenticated;
grant all on handoffs to service_role;
