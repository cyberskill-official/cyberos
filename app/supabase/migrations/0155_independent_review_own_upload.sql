-- CyberOS SDD - schema v0, part 155: an independent review takes only the approver's own report upload (REQ-TEAM-05, AC-81;
-- ADR-013 point 5; DEC-248 clause 3; REC-AUDIT-006 round 4 L-a). Provisional number: the merge slot gives the final one
-- (docs/guide/agent.md, rule 5).
--
-- Before: record_independent_review took any bound upload of the project as the report, whoever made it. The form reads back
-- only the actor's own upload (boundUpload in app/src/domain/attachments.ts filters created_by). So a direct request could
-- record a report that the form refuses. The write check and the read-back did not agree (DEC-248 clause 3).
--
-- record_independent_review: the select of the report upload also requires created_by = p_actor. Another member's upload, or
-- an upload of a former member, now gets [team:independent_review_incomplete]. This is the same refusal as for an upload that
-- is not bound. Every other line of the 0139 definition stays the same, except the sentence below. The grants stay.
--
-- The sentence of team:independent_review_incomplete now names the new cause: "with a report you uploaded and verified for
-- this project" (app batch review L-1). The raise text in record_independent_review and the row in god_rule_texts change
-- together with TEAM_CODES in app/src/domain/team.ts (tests/team_declaration.test.ts and tests/god_acts.test.ts keep them
-- equal). god_rule_texts: the 0151 definition, with only that row changed. The grants stay.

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
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_incomplete] Every field of an independent review must be filled, with a report you uploaded and verified for this project.' using errcode = 'P0001';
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

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the rule codes: the 0151 list, with the new sentence of team:independent_review_incomplete

create or replace function god_rule_texts() returns table (code text, sentence text, undo text)
language sql immutable set search_path = public as $$
  values
    ('C-10', 'Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-11', 'When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-12', 'Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-26', 'A consequential action needs an authorization for that action.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-06-membership', 'This needs an admitted member of the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_missing', 'No independent review of this exact subject is recorded.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_subject', 'The independent review does not name this subject''s current fingerprint.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_incomplete', 'Every field of an independent review must be filled, with a report you uploaded and verified for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_names_actor', 'The independent reviewer''s identity names you; an independent review is by someone else.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:not_one_person_case', 'This is only for a package whose case is one person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:other_person_not_member', 'The other counted person must review this subject, and they are not a current member.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:no_evidence_reviewer', 'No evidence reviewer is designated for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:assessor_not_allowed', 'The case of this package does not allow this person to record its assessments.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:proof_not_allowed', 'The case of this package does not allow this person to record the regeneration proof.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:removal_lowers_case', 'This removal would lower the case the project''s current members make.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:not_owner', 'Only the organization owner may do this: turn "Require full separation" on or off, or remove a member on the organization screen.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:module_off', 'This module is off on this installation.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:not_owner', 'Only the organization owner switches a module on or off.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:stream_not_permitted', 'The module declaration permits this reader to read no module''s events.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_owner', 'Only the organization owner does this.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_admitted', 'Only an admitted person does this.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:maintenance', 'A write is refused while a maintenance window is open: a restore may be in progress, and a write made during the window can be lost or overwritten by it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:record_immutable', 'This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:range_ended_once', 'This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:evaluation_missing', 'This is refused because a profile is added and enabled only with its evaluation record: the report path, its SHA-256 and the evaluation date. Add the catalog entry with its evaluation; a profile already in the catalog without one is added again under a new name.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:conditions_not_confirmed', 'This is refused because a profile is enabled only once the provider conditions are confirmed as currently shown. Reload the page and confirm them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:statement_not_confirmed', 'This is refused because members'' own keys are allowed only once the statement about their provider accounts is confirmed as currently shown. Reload the page and confirm it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:answerable_not_admitted', 'This is refused because the person who answers for an agent or service identity must be an admitted person. Name an admitted person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:identity_retired', 'This is refused because this agent or service identity is retired, and a retired identity is never used again. Register a new identity instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_project_reader', 'This is refused because only a current member of the project or a GOD holder reads the project''s entries in the GOD record. Ask the organization owner to add you to the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:catalog_entry_incomplete', 'This is refused because a catalog entry is added only with a name and a model id. Give both.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:workstation_runtime', 'This is refused because a workstation profile runs on lmstudio or ollama. Choose one of them, or name a cloud adapter and its endpoint.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:workstation_route_local', 'This is refused because a workstation profile''s route class is local. Choose the local route class.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:estimate_not_cloud', 'This is refused because only a cloud profile takes an estimated cost per request. Leave the estimate empty for a workstation profile.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:tier_not_allowed', 'This is refused because a profile''s tier is T1 or T2: T2 for protected content, T1 for synthetic fixtures. Choose T1 or T2.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:member_keys_cloud_only', 'This is refused because members'' own keys are allowed only for a cloud profile. Choose a cloud profile.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:removal_cause_member_only', 'This is refused because the cause removed_by_s is only for a member''s key; the organization''s key is removed by its owner. Remove it with the cause removed_by_owner.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:run_starter_not_identity', 'This is refused because a run is recorded as started by the scheduler or by an agent or service identity, never by a person. Leave started_by out, or name the agent or service identity that started the run.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('connector:pair_person_only', 'Only a person pairs a workstation; an agent or service identity is its own connector.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('job:scheduler_only', 'Only the scheduler runs a scheduled job.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('inference:identity_unattested', 'A job that needs an attested workstation never runs on an agent or service identity.', 'What the act lets through stays recorded; this act does not undo it.')
$$;
