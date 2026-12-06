-- CyberOS SDD - schema v0, part 155: an independent review takes only the approver's own report upload (REQ-TEAM-05, AC-81;
-- ADR-013 point 5; DEC-248 clause 3; REC-AUDIT-006 round 4 L-a). Provisional number: the merge slot gives the final one
-- (docs/guide/agent.md, rule 5).
--
-- Before: record_independent_review took any bound upload of the project as the report, whoever made it. The form reads back
-- only the actor's own upload (boundUpload in app/src/domain/attachments.ts filters created_by). So a direct request could
-- record a report that the form refuses. The write check and the read-back did not agree (DEC-248 clause 3).
--
-- record_independent_review: the select of the report upload also requires created_by = p_actor. Another member's upload, or
-- an upload of a former member, now gets [team:independent_review_incomplete]. This is the same refusal, with the same
-- message, as for an upload that is not bound. Every other line of the 0139 definition stays the same. The grants stay.

CREATE OR REPLACE FUNCTION public.record_independent_review(p_kind text, p_subject uuid, p_subject_sha256 text, p_reviewer_kind text, p_identity text, p_examined text, p_upload uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_package uuid; v_sha text; u object_uploads; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_independent_review', p_actor); if v_resp is not null then return v_resp; end if;
  if p_kind = 'revision' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_subject;
  elsif p_kind = 'delivery' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from submissions where id = p_subject;
  end if;
  if v_project is null or not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  -- 0130 (state audit L-2): the project lock the gates take (no key update), so the approver check is ordered against appoint_approver (F-089)
  perform 1 from projects where id = v_project for no key update;
  perform 1 from packages where id = v_package for share;   -- ordered with a gate deciding this package (ADR-013 point 5; F-089)
  if not is_current_approver(v_project, p_actor) then
    raise exception 'ERR_FORBIDDEN: only the project approver records an independent review' using errcode = 'P0001';
  end if;
  if team_case(v_package)->>'case' <> 'one' then
    raise exception 'ERR_UNPROCESSABLE: [team:not_one_person_case] This is only for a package whose case is one person.' using errcode = 'P0001';
  end if;
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_subject] The independent review does not name this subject''s current fingerprint.' using errcode = 'P0001';
  end if;
  select * into u from object_uploads where id = p_upload and project_id = v_project and status = 'bound' and created_by = p_actor;
  if coalesce(p_reviewer_kind, '') not in ('agent', 'person') or coalesce(p_identity, '') !~ '[^[:space:]]' or coalesce(p_examined, '') !~ '[^[:space:]]'
     or u.id is null or not exists (select 1 from objects o join object_bindings b on b.sha256 = o.sha256
                                     where o.sha256 = u.sha256 and b.project_id = v_project and b.tombstoned_at is null) then
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_incomplete] Every field of an independent review must be filled, with its report uploaded and verified for this project.' using errcode = 'P0001';
  end if;
  if char_length(p_identity) > 300 then raise exception 'ERR_UNPROCESSABLE: the identity is at most 300 characters' using errcode = 'P0001'; end if;
  if char_length(p_examined) > 4000 then raise exception 'ERR_UNPROCESSABLE: what was examined is at most 4000 characters' using errcode = 'P0001'; end if;
  if independent_review_names(p_identity, p_actor) then
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_names_actor] The independent reviewer''s identity names you; an independent review is by someone else.' using errcode = 'P0001';
  end if;
  insert into independent_reviews (project_id, package_id, subject_kind, subject_id, subject_sha256, reviewer_kind, identity, examined, report_upload_id, report_sha256, recorded_by, request_id)
    values (v_project, v_package, p_kind, p_subject, v_sha, p_reviewer_kind, p_identity, p_examined, u.id, u.sha256, p_actor, p_request_id) returning id, recorded_at into v_id, v_at;
  return log_and_return(p_request_id, 'record_independent_review', p_actor,
    jsonb_build_object('status', 'recorded', 'independent_review_id', v_id, 'report_sha256', u.sha256, 'recorded_at', v_at));
end $function$;
