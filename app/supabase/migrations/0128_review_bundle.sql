-- CyberOS SDD — schema v0, part 128: the review bundle for the independent reviewer (T-TEAM01-10; DEC-314, Q7; spec v0.15 §23
-- REQ-TEAM-05 (last part), REQ-EXP-03, AC-84; ADR-013 point 7; plan §21 and §6 row 84). No existing function is patched.
--
-- exports_kind_check      the kinds of 0001 plus `review-bundle`.
-- review_bundle_file      new: the one file of a review bundle, built from the subject's immutable rows only: a revision's content
--                         (its canonical SHA-256 is the revision's digest), or a delivery version with its declarations, its declared
--                         evidence (attachments by SHA-256), the runs it names and its digest. No identifier of another revision
--                         (but the one a version delivers), delivery version, decision, review or draft. service_role only.
-- export_review_bundle    new: the current approver of a one-person package exports the exact subject (`revision` in any status, or
--                         `delivery`, a delivery version): ERR_NOT_FOUND for an unknown subject or a non-member, ERR_FORBIDDEN for a
--                         member who is not the approver, `[team:not_one_person_case]` otherwise, in record_independent_review's
--                         order. The manifest names only the identifiers ADR-013 point 7 allows (the project, the export and its
--                         actor, the package, the subject, for a version its delivery, its revision and its runs, and the users the
--                         subject names) and carries `team_size_verdicts` of the subject's package (0127's rule); every attachment is
--                         listed with present false. An `exports` row of kind `review-bundle`; the log keeps the id and digest only.
-- export_review_bundle_response
--                         new: the answer at the first call and on a replay, from the export row (kind `review-bundle`), the stored
--                         manifest unchanged, the file rebuilt and checked against the manifest's digest. Current approver only.

alter table exports drop constraint exports_kind_check;
alter table exports add constraint exports_kind_check check (kind = any (array['task-bundle'::text, 'project-archive'::text, 'handoff'::text, 'review-bundle'::text]));

create or replace function review_bundle_file(p_kind text, p_subject uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case p_kind
    when 'revision' then (select content from package_revisions where id = p_subject)
    when 'delivery' then (select jsonb_build_object('id', s.id, 'delivery_id', s.delivery_id, 'version', s.version, 'package_id', s.package_id,
        'revision_id', s.revision_id, 'revision_sha256', s.revision_sha256, 'output_ref', s.output_ref, 'output_sha256', s.output_sha256,
        'tool_label', s.tool_label, 'note', s.note, 'submitter_id', s.submitter_id, 'content_sha256', s.content_sha256, 'created_at', s.created_at,
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('human_id', d.human_id, 'role', d.role, 'agent_label', d.agent_label)
                                   order by d.human_id, d.role) from submission_declarations d where d.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('criterion_id', e.criterion_id, 'result', e.result, 'summary', e.summary,
                                   'check_ref', e.check_ref, 'object_sha256', e.object_sha256, 'performer', e.performer, 'observed_at', e.observed_at)
                                   order by e.criterion_id, e.id) from evidence_items e where e.submission_id = s.id), '[]'::jsonb),
        'runs', coalesce((select jsonb_agg(r.run_manifest_id order by r.run_manifest_id) from submission_runs r where r.submission_id = s.id), '[]'::jsonb))
      from submissions s where s.id = p_subject)
  end;
$$;
revoke all on function review_bundle_file(text, uuid) from public, anon, authenticated;
grant execute on function review_bundle_file(text, uuid) to service_role;

create or replace function export_review_bundle_response(p_export uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e exports; v_rec jsonb; v_file jsonb;
begin
  select * into e from exports where id = p_export and kind = 'review-bundle';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(e.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_approver(e.project_id, p_actor) then
    raise exception 'ERR_FORBIDDEN: only the project approver exports a review bundle' using errcode = 'P0001';
  end if;
  v_rec := e.manifest -> 'records' -> 0;
  v_file := review_bundle_file(e.scope ->> 'subject_kind', (e.scope ->> 'subject_id')::uuid);
  if v_file is null or canonical_sha256(v_file) is distinct from v_rec ->> 'sha256' then
    raise exception 'ERR_CONFLICT: export % no longer matches its manifest', p_export using errcode = 'P0001';
  end if;
  return jsonb_build_object('status', 'exported', 'export_id', e.id, 'manifest', e.manifest, 'manifest_sha256', e.manifest_sha256,
                            'files', jsonb_build_object(v_rec ->> 'path', v_file));
end $$;
revoke all on function export_review_bundle_response(uuid, uuid) from public, anon, authenticated;
grant execute on function export_review_bundle_response(uuid, uuid) to service_role;

create or replace function export_review_bundle(p_kind text, p_subject uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_pname text; v_package uuid; v_sha text; v_id uuid; v_subject jsonb; v_file jsonb; v_att jsonb;
        v_type text; v_path text; v_manifest jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'export_review_bundle', p_actor); if v_resp is not null then return export_review_bundle_response((v_resp ->> 'export_id')::uuid, p_actor); end if;
  if p_kind = 'revision' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_subject;
  elsif p_kind = 'delivery' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from submissions where id = p_subject;
  end if;
  if v_project is null or not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_approver(v_project, p_actor) then
    raise exception 'ERR_FORBIDDEN: only the project approver exports a review bundle' using errcode = 'P0001';
  end if;
  if team_case(v_package)->>'case' <> 'one' then
    raise exception 'ERR_UNPROCESSABLE: [team:not_one_person_case] This is only for a package whose case is one person.' using errcode = 'P0001';
  end if;
  select name into v_pname from projects where id = v_project;
  v_file := review_bundle_file(p_kind, p_subject);
  if p_kind = 'revision' then
    v_type := 'package_revision'; v_path := 'records/package_revision.json'; v_att := revision_attachments(p_subject);
    -- the users a revision names: its contributors (status, rev and contributors may change later, so they are kept in the manifest)
    select jsonb_build_object('kind', 'revision', 'id', r.id, 'package_id', r.package_id, 'rev', r.rev, 'status', r.status, 'content_sha256', r.content_sha256,
             'contributors', coalesce((select jsonb_agg(jsonb_build_object('human_id', c.human_id, 'kind', c.kind, 'agent_label', c.agent_label) order by c.human_id, c.kind)
                                         from contributions c where c.revision_id = r.id), '[]'::jsonb))
      into v_subject from package_revisions r where r.id = p_subject;
  else
    v_type := 'delivery_version'; v_path := 'records/delivery_version.json';
    select coalesce(jsonb_agg(jsonb_build_object('sha256', x.sha, 'path', 'objects/' || x.sha, 'size', o.size_bytes, 'present', false) order by x.sha), '[]'::jsonb)
      into v_att from (select distinct e.object_sha256 as sha from evidence_items e where e.submission_id = p_subject and e.object_sha256 is not null) x
      left join objects o on o.sha256 = x.sha;
    v_subject := jsonb_build_object('kind', 'delivery', 'id', p_subject, 'package_id', v_package, 'delivery_id', v_file ->> 'delivery_id',
                                    'revision_id', v_file ->> 'revision_id', 'content_sha256', v_sha);
  end if;
  v_id := gen_random_uuid();
  v_manifest := jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where package_id = v_package and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where package_id = v_package and team_label->>'case' = 'two')),   -- 0127's rule
    'schemaVersion', '1.0.0', 'kind', 'review-bundle',
    'project', jsonb_build_object('id', v_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('subject_kind', p_kind, 'subject_id', p_subject)),
    'subject', v_subject,
    'records', jsonb_build_array(jsonb_build_object('type', v_type, 'id', p_subject, 'version', v_sha, 'path', v_path, 'sha256', canonical_sha256(v_file))),
    'attachments', v_att,
    'completeness', jsonb_build_object('complete', jsonb_array_length(v_att) = 0, 'missing', (select coalesce(jsonb_agg(a->'sha256'), '[]'::jsonb) from jsonb_array_elements(v_att) a), 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb);
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, v_project, 'review-bundle', v_manifest->'export'->'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor);
  perform log_and_return(p_request_id, 'export_review_bundle', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', canonical_sha256(v_manifest)));
  return export_review_bundle_response(v_id, p_actor);                               -- built from the export row, as a retry is (F-033)
end $$;
revoke all on function export_review_bundle(text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function export_review_bundle(text, uuid, uuid, uuid) to service_role;
