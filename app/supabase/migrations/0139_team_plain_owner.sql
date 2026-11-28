-- CyberOS SDD — schema v0, part 139: the role letter "S" and the word "digest" are no longer shown in SDD-TEAM-01's sentences (review EV1-02 of the
-- SDD-TEAM-01 delivery at ec2f1fea5; AC-70, AC-83, the plain-words clause of AC-DAY-10 and REQ-TEAM-09). Each sentence now says
-- "the organization owner", the glossary's words (app/src/ui/terms.ts replaces "S"). The functions are replaced in place from their
-- current definitions (schema.snapshot.sql), with their signatures, so their grants stay as they were; nothing else changes.
-- app/src/domain/team.ts carries the same sentences, held equal by tests/team_declaration.test.ts.
--
-- acceptance_blockers_unscoped   no_evidence_reviewer's blocker: "The organization owner designates a current member …"
-- assessment_refusal             "… nobody can record assessments (the organization owner designates one)."
-- gate1_approve, gate2_accept    other_person_not_member's not-admitted variant: "The organization owner admits them again first, …"
-- record_independent_review      independent_review_subject: "… does not name this subject's current fingerprint." ("digest" is a
--                                word the glossary replaces with "fingerprint")
-- remove_member                  removal_lowers_case: "Only the organization owner makes it, from the Organization screen."
-- remove_member_by_owner, separation_view, set_full_separation   not_owner: "Only the organization owner may do this: …"
--
-- trace_label_names   new (review EV1-01, AC-TEAM-04, REQ-TEAM-06): the names of the people the labels in a revision's trace list,
--                     user id to email, from the same source as team_label_view (0127). The trace itself (trace_revision) keeps
--                     ids, as the exported trace.json does; the screens pass these names to the label. trace_revision's own check
--                     (a current member of the revision's project) applies, since the names are read through it.

CREATE OR REPLACE FUNCTION public.acceptance_blockers_unscoped(p_submission uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_out jsonb; c text; v_verdict text; v_assessor uuid; v_undecided boolean; f record; a record;
        v_case text; v_at timestamptz; v_open boolean := false;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_out := submission_blockers(p_submission);
  -- 0102: asked only while the version is undecided, so an accepted version reads the same after a later change of roles
  v_undecided := not exists (select 1 from decisions d where d.submission_id = p_submission and d.gate = 2);
  v_case := team_case(s.package_id)->>'case';   -- 0126 (REQ-TEAM-02): the case now, the gate's
  foreach c in array revision_criteria(s.revision_id) loop
    select verdict, assessor_id, created_at into v_verdict, v_assessor, v_at from assessments where submission_id = p_submission and criterion_id = c order by version desc limit 1;
    if v_verdict is null then v_out := v_out || to_jsonb(format('criterion %s not yet assessed', c)); v_open := true;
    elsif v_verdict <> 'satisfied' then v_out := v_out || to_jsonb(format('criterion %s assessed as not satisfied', c));
    -- 0126 (REQ-TEAM-02, REQ-TEAM-04, ADR-013 point 3): the re-check by the case at the gate, while undecided, the designation read at
    -- the record's time. One person: the approver of that time. Two people: the evidence reviewer of that time, not the current approver.
    elsif v_case = 'one' then
      if v_undecided and v_assessor is distinct from approver_at(s.project_id, v_at) then
        v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c)); v_open := true;
      end if;
    elsif v_case = 'two' then
      if v_undecided and (v_assessor is distinct from evidence_reviewer_at(s.project_id, v_at) or is_current_approver(s.project_id, v_assessor)) then
        v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c)); v_open := true;
      end if;
    -- 0102 (REC-AUDIT-005 H8, REQ-ACC-07): record_assessment refuses the approver when an assessment is written; the approver may
    -- have been appointed since, so the same independence is asked again here, where the assessment is used
    elsif v_undecided and is_current_approver(s.project_id, v_assessor) then
      v_out := v_out || to_jsonb(format('criterion %s was assessed by the current approver; the evidence reviewer reassesses it (REQ-ACC-07)', c));
    -- 0126 (ADR-013 point 3): full separation's one fixed check, which no assessment record_assessment stores under it can fail
    elsif v_undecided and (v_assessor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = v_assessor)) then
      v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c));
    end if;
  end loop;
  -- 0126 (REQ-ACC-07, REQ-TEAM-04): two people with no designation, while an assessment is still to be recorded, the gate names S
  if v_case = 'two' and v_undecided and v_open and evidence_reviewer_at(s.project_id, now()) is null then
    v_out := v_out || to_jsonb('[team:no_evidence_reviewer] No evidence reviewer is designated for this project. The organization owner designates a current member other than the approver as the evidence reviewer.'::text);
  end if;
  for f in select fi.seq, fi.text from findings fi where fi.submission_id = p_submission and fi.severity = 'blocking' and finding_status(fi.id) = 'open' order by fi.seq loop
    v_out := v_out || to_jsonb(format('blocking finding F-%s open: %s', f.seq, left(f.text, 120)));
  end loop;
  for a in select ei.criterion_id, ei.object_sha256 from evidence_items ei
            where ei.submission_id = p_submission and ei.object_sha256 is not null
              and not exists (select 1 from object_bindings b where b.sha256 = ei.object_sha256 and b.project_id = s.project_id and b.tombstoned_at is null)
            order by ei.criterion_id, ei.object_sha256 loop
    v_out := v_out || to_jsonb(format('criterion %s evidence attachment %s is no longer bound to this project (tombstoned or missing)', a.criterion_id, left(a.object_sha256, 12)));
  end loop;
  return v_out;
end $function$;
GRANT EXECUTE ON FUNCTION public.acceptance_blockers_unscoped(p_submission uuid) TO service_role;

-- accepted_submissions
CREATE OR REPLACE FUNCTION public.accepted_submissions(p_project uuid)
 RETURNS TABLE(submission_id uuid, package_id uuid, revision_id uuid, decision_id uuid, decided_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select s.id, s.package_id, s.revision_id, d.id, d.decided_at
    from submissions s join decisions d on d.submission_id = s.id and d.gate = 2 and d.verdict = 'accept'
   where s.project_id = p_project;
$function$;

CREATE OR REPLACE FUNCTION public.assessment_refusal(p_submission uuid, p_actor uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    -- 0126 (REQ-TEAM-04): one and two people, the code's sentence; full separation, as written
    when tc.c <> 'full' then case team_actor_allowed(s.id, p_actor, 'assess', null)
      when 'no_evidence_reviewer' then 'No evidence reviewer is designated for this project.'
      when 'assessor_not_allowed' then 'The case of this package does not allow this person to record its assessments.' end
    when evidence_reviewer_at(s.project_id, now()) is null then 'No evidence reviewer is designated for this project; nobody can record assessments (the organization owner designates one).'
    when not is_current_evidence_reviewer(s.project_id, p_actor) then 'Only the project''s evidence reviewer records criterion assessments.'
    when is_current_approver(s.project_id, p_actor) then 'The approver does not assess the evidence it accepts.'
    when p_actor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p_actor)
      then 'You are a declared contributor or the submitter of this delivery; the evidence reviewer assesses it.'
    end
  from submissions s cross join lateral (select team_case(s.package_id)->>'case' as c) tc where s.id = p_submission;
$function$;

CREATE OR REPLACE FUNCTION public.gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_rationale text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_package uuid; v_status text; v_sha text; v_pred uuid; v_current uuid; v_dec uuid; v_existing record; v_rule text;
  v_case jsonb; v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate1_approve', p_actor); if v_resp is not null then return v_resp; end if;
  select r.project_id, r.package_id, r.status, r.content_sha256, r.predecessor_id into v_project, v_package, v_status, v_sha, v_pred from package_revisions r where r.id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = v_project for no key update;              -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = v_package for update;                       -- serializes concurrent decisions on this package
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0122)
  v_case := team_case(v_package);                                                -- the case, read under the locks (REQ-TEAM-02, 0125)
  select current_approved_revision into v_current from packages where id = v_package;
  select status into v_status from package_revisions where id = p_revision;      -- re-read under lock

  select * into v_existing from decisions where revision_id = p_revision and gate = 1;
  if found then                                                                   -- idempotent replay returns the existing decision (409 at the API)
    return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id, 'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'override_id', v_existing.override_id));
  end if;
  -- Never overridable (REQ-J05-04, C-32): actor identity, subject digest, ordering, immutability of decided revisions.
  if not is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN: not the current designated approver' using errcode = 'P0001'; end if;
  if p_subject_sha256 <> v_sha then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  if v_status in ('approved', 'superseded') then raise exception 'ERR_UNPROCESSABLE: revision is not ready (status %)', v_status using errcode = 'P0001'; end if;
  -- The cited override, if any, must sit on this exact subject and name a rule Gate 1 checks (C-10 readiness, C-11 review).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'revision', p_revision, v_sha, array['C-10', 'C-11']); end if;
  -- Overridable process condition 1 (C-32): readiness (C-10, AC-09). Same check order as 0006 when nothing is cited.
  if v_status <> 'ready' and v_rule is distinct from 'C-10' then
    raise exception 'ERR_UNPROCESSABLE: revision is not ready (status %)', v_status using errcode = 'P0001';
  end if;
  -- Never overridable (C-09, C-32): an accountable human is declared on the revision; a C-10 override above covers readiness
  -- only, never this (F-043). A ready revision always has one (readiness_blockers), so only a cited C-10 reaches it on a draft.
  if not exists (select 1 from contributions where revision_id = p_revision) then
    raise exception 'ERR_UNPROCESSABLE: no contribution declared (U-06, C-09); attribution is never overridden' using errcode = 'P0001';
  end if;
  if revision_out_of_date(p_revision) then   -- the label's own function, read under the package lock (0109)
    raise exception 'ERR_STALE: a newer approved revision exists; this revision does not build on it' using errcode = 'P0001';
  end if;
  -- Overridable process condition 2: the own-contribution review (C-11, AC-10), by the package's case (REQ-TEAM-03, 0125).
  -- One person: the only counted person is the approver, so the only contributor; the independent review of the exact digest
  -- takes the other member's review's place, or a cited C-11 override stands in.
  -- 0132 (review H-1, M-1): the condition is review_condition_met, the function revision_view shows.
  if v_case->>'case' = 'one' then v_ir := independent_review_ok('revision', p_revision, v_sha); end if;
  if v_rule is distinct from 'C-11' and not review_condition_met('revision', p_revision, p_actor, v_case->>'case') then
    if v_case->>'case' = 'one' then
      raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001';
    end if;
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it.
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(v_project, v_other) then
        if not is_admitted(v_other) then
          raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
        end if;
        raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
      end if;
    end if;
    raise exception 'ERR_UNPROCESSABLE: review required — the approver contributed to this subject (C-11)' using errcode = 'P0001';
  end if;
  -- 0083 (REQ-J03-06): only an unresolved blocking finding blocks; a resolved one no longer does
  if unresolved_blocking_findings(p_revision, v_sha) > 0 then
    raise exception 'ERR_UNPROCESSABLE: unresolved blocking findings recorded on this subject (%); the raiser or the approver resolves each', unresolved_blocking_findings(p_revision, v_sha) using errcode = 'P0001';   -- not stood in for at Gate 1
  end if;

  -- The label (REQ-TEAM-06): who reviewed, in the two-person case, are the reviewers of the exact digest the gate counted.
  if v_case->>'case' = 'two' and exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor) then
    v_reviewed := to_jsonb(array(select distinct rv.reviewer_id from reviews rv where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor order by 1));
  end if;
  insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, rationale, team_label)
    values (v_project, v_package, p_revision, 1, 'approve', v_sha, p_actor, p_request_id, p_override, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', '[]'::jsonb, 'reviewed_by', v_reviewed)) returning id into v_dec;
  if v_current is not null then update package_revisions set status = 'superseded' where id = v_current; end if;
  update package_revisions set status = 'approved' where id = p_revision;
  update packages set current_approved_revision = p_revision where id = v_package;
  return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'approved', 'decision_id', v_dec, 'revision_id', p_revision, 'subject_sha256', v_sha, 'superseded_revision_id', v_current, 'override_id', p_override, 'override_rule', v_rule, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;
GRANT EXECUTE ON FUNCTION public.gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_rationale text) TO service_role;

-- gate2_accept
CREATE OR REPLACE FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_generated_scope jsonb DEFAULT NULL::jsonb, p_rationale text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
        v_changed text[]; v_version text; v_units text[]; v_applies boolean; v_contract uuid; v_run uuid; v_proof jsonb := '{}'::jsonb; v_gs_block jsonb := '[]'::jsonb; v_gs jsonb;
        v_ack_need uuid[]; v_ack uuid[]; v_missing text;
        v_case jsonb; v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb; v_assessed jsonb := '[]'::jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate2_accept', p_actor); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(s.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = s.project_id for no key update;           -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0122)
  v_case := team_case(s.package_id);                                             -- the case, read under the locks (REQ-TEAM-02, 0126)
  select current_approved_revision into v_current from packages where id = s.package_id;

  select * into v_existing from decisions where submission_id = p_submission and gate = 2;
  if found then                                                                    -- the decision stands; a retry returns it (409 at the API)
    return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id,
      'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'package_id', s.package_id, 'override_id', v_existing.override_id,
      'generated_scope', v_existing.generated_scope));
  end if;
  if not is_current_approver(s.project_id, p_actor) then raise exception 'ERR_FORBIDDEN: not the current designated approver' using errcode = 'P0001'; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then raise exception 'ERR_STALE: submission digest does not match' using errcode = 'P0001'; end if;
  if v_current is distinct from s.revision_id then
    raise exception 'ERR_STALE: the package''s approved revision has changed; this submission implements a superseded revision (AC-14)' using errcode = 'P0001';
  end if;
  select max(version) into v_latest from submissions where delivery_id = s.delivery_id;
  if v_latest <> s.version then
    raise exception 'ERR_STALE: version % of this delivery exists; only the latest version can be accepted (AC-17)', v_latest using errcode = 'P0001';
  end if;
  -- Never overridable (REQ-J05-04, C-32): actor, digest, superseded scope (C-14 ordering), latest version (AC-17), attribution (C-09),
  -- and work outside the approved revision's tasks (AC-29; scope is no process rule C-32 lets an override bypass; 0076).
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    raise exception 'ERR_UNPROCESSABLE: no accountable contributor declared (U-06, C-09); attribution is never overridden' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from run_manifests r where r.id = try_uuid(p_generated_scope->>'run_manifest_id') and r.project_id = s.project_id) then
    raise exception 'ERR_UNPROCESSABLE: the cited run is not a run manifest of this project; a run of another project is never cited (0078)' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from submission_runs sr where sr.submission_id = p_submission and sr.run_manifest_id = try_uuid(p_generated_scope->>'run_manifest_id')) then
    raise exception 'ERR_UNPROCESSABLE: the cited run is not one this version names; a delivery names the runs that produced it when it is submitted, and an acceptance cites one of them (DEC-133)' using errcode = 'P0001';
  end if;
  v_block := scope_blockers(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));   -- the run this acceptance cites, too (0077)
  if jsonb_array_length(v_block) > 0 then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %; scope is never overridden', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;
  -- DEC-136: a run of the delivered commit Gate 2 does not count, recorded by the submission, that worked out of scope never blocks,
  -- but the approver acknowledges each one; acknowledging is not an override (no override stands in for it) and does not count it
  v_ack_need := runs_to_acknowledge(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));
  if jsonb_typeof(p_generated_scope) = 'object' and p_generated_scope ? 'acknowledged_runs'
     and (jsonb_typeof(p_generated_scope->'acknowledged_runs') <> 'array'
          or exists (select 1 from jsonb_array_elements(p_generated_scope->'acknowledged_runs') x where jsonb_typeof(x) <> 'string' or try_uuid(x #>> '{}') is null)) then
    raise exception 'ERR_UNPROCESSABLE: acknowledged_runs is a list of run manifest ids (DEC-136)' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                                      then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x group by try_uuid(x) having count(*) > 1) then
    raise exception 'ERR_UNPROCESSABLE: a run is acknowledged once (DEC-136)' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct try_uuid(x)), '{}') into v_ack
    from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                        then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack_need) x where not x = any(v_ack);
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: run(s) % of the delivered output worked on tasks outside the approved revision and are not counted (neither named nor recorded by the submitter or a declared human); the approver acknowledges each to accept (DEC-136)', v_missing using errcode = 'P0001';
  end if;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack) x where not x = any(v_ack_need);
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: run(s) % need no acknowledgement; only uncounted out-of-scope runs of the delivered output are acknowledged (DEC-136)', v_missing using errcode = 'P0001';
  end if;
  -- The cited override, if any, must sit on this exact delivered version and name a rule Gate 2 checks (C-11 review, C-12 evidence).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'delivery', p_submission, s.content_sha256, array['C-11', 'C-12']); end if;
  -- The own-contribution review (C-11), by the package's case (REQ-TEAM-03, ADR-013 point 4; 0126). One person: the independent
  -- review of the exact version, or a cited C-11 override, in place of approver_contributed_to/own_review_present.
  -- 0132 (review H-1): the condition is review_condition_met, the function delivery_view shows.
  if v_case->>'case' = 'one' then v_ir := independent_review_ok('delivery', p_submission, s.content_sha256); end if;
  if v_rule is distinct from 'C-11' and not review_condition_met('delivery', p_submission, p_actor, v_case->>'case') then   -- 0109: the acting approver is the current approver here
    if v_case->>'case' = 'one' then
      raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001';
    end if;
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it (as at Gate 1).
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(s.project_id, v_other) then
        if not is_admitted(v_other) then
          raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
        end if;
        raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
      end if;
    end if;
    raise exception 'ERR_UNPROCESSABLE: review required — the approver contributed to this delivery (C-11, U-06 A)' using errcode = 'P0001';
  end if;
  -- AC-42: the decision states generated scope. Silence, a missing coverage-inventory version, a stale version (the inventory was
  -- reclassified since it was checked) and a statement that contradicts the inventory are refused whatever override is cited.
  if p_generated_scope is null or jsonb_typeof(p_generated_scope) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: a Gate 2 decision states generated scope (AC-42) — the units the delivery changes and the coverage-inventory version checked; a decision silent on generated scope cannot be recorded' using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'changed_units'), '') <> 'array' or jsonb_array_length(p_generated_scope->'changed_units') = 0
     or exists (select 1 from jsonb_array_elements(p_generated_scope->'changed_units') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '') then
    raise exception 'ERR_UNPROCESSABLE: generated scope names the units the delivery changes (a non-empty list of paths or components)' using errcode = 'P0001';
  end if;
  -- W4 (DEC-202; 0101): a machine path would put the approver's file system into a permanent record and match no inventory unit;
  -- the same pattern as parseGeneratedScope (MACHINE_PATH), so the service role cannot record what the API refuses
  select x into v_missing from jsonb_array_elements_text(p_generated_scope->'changed_units') x
   where x ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)' limit 1;
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: generated scope names repository-relative paths (no leading /) or component names, not "%"%', left(v_missing, 80),
      case when v_missing ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*~' then ' (a leading ~/ or ~user/ reads as a home directory, so a ~/ import alias is refused too: name the repository path it stands for)' else '' end
      using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'applies'), '') <> 'boolean' then
    raise exception 'ERR_UNPROCESSABLE: generated scope states whether it applies (applies: true or false)' using errcode = 'P0001';
  end if;
  if coalesce(p_generated_scope->>'coverage_version', '') !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the generated-scope record names the coverage-inventory version it was checked against' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || s.project_id, 0));   -- serializes with recording/reclassifying a unit
  v_version := coverage_inventory_version(s.project_id);
  if p_generated_scope->>'coverage_version' <> v_version then
    raise exception 'ERR_STALE: the coverage inventory changed since version % was checked (a unit was recorded or reclassified); check generated scope against version %',
      p_generated_scope->>'coverage_version', v_version using errcode = 'P0001';
  end if;
  select array_agg(distinct btrim(x)) into v_changed from jsonb_array_elements_text(p_generated_scope->'changed_units') x;
  v_units := generated_units_changed(s.project_id, v_changed);
  v_applies := cardinality(v_units) > 0;
  if (p_generated_scope->>'applies')::boolean and not v_applies then
    raise exception 'ERR_UNPROCESSABLE: generated scope does not apply — none of the changed units is generated scope in coverage inventory %; record it as not applicable', v_version using errcode = 'P0001';
  elsif not (p_generated_scope->>'applies')::boolean and v_applies then
    raise exception 'ERR_UNPROCESSABLE: generated scope applies — the delivery changes generated unit(s) % of coverage inventory %; non-applicability cannot be recorded',
      array_to_string(v_units, ', '), v_version using errcode = 'P0001';
  end if;
  v_contract := try_uuid(p_generated_scope->>'contract_id'); v_run := try_uuid(p_generated_scope->>'run_manifest_id');
  if v_applies then
    v_proof := generated_scope_proof(p_submission, generated_changes(s.project_id, v_changed), v_contract, v_run); v_gs_block := v_proof->'blockers';
  end if;

  -- Evidence sufficiency (AC-16) and the generated-scope proof (AC-42) are what a GOD override of C-12 on this exact version stands in for.
  v_block := acceptance_blockers(p_submission) || v_gs_block;
  if jsonb_array_length(v_block) > 0 and v_rule is distinct from 'C-12' then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;
  v_gs := jsonb_build_object('applies', v_applies,
    'condition', case when not v_applies then 'not_applicable' when jsonb_array_length(v_gs_block) = 0 then 'proof' else 'overridden' end,
    'coverage_version', v_version, 'changed_units', to_jsonb(v_changed), 'generated_units', to_jsonb(v_units), 'generated_changes', to_jsonb(generated_changes(s.project_id, v_changed)),
    'contract_id', case when v_applies then v_contract end, 'run_manifest_id', v_run, 'proof_id', v_proof->'proof_id',
    'override_id', case when jsonb_array_length(v_gs_block) > 0 then p_override end, 'overridden_conditions', v_gs_block,
    'acknowledged_runs', to_jsonb(v_ack_need));   -- DEC-136

  -- The label (REQ-TEAM-06, 0126): two people, who assessed (the latest assessment of each criterion) and, when the approver
  -- contributed, who reviewed the exact version (the reviews the gate counted); one person, the independent review counted.
  if v_case->>'case' = 'two' then
    v_assessed := to_jsonb(array(select distinct a.assessor_id from assessments a
      where a.submission_id = p_submission and a.criterion_id = any (revision_criteria(s.revision_id))
        and a.version = (select max(m.version) from assessments m where m.submission_id = p_submission and m.criterion_id = a.criterion_id) order by 1));
    if approver_contributed_to(p_submission) then
      v_reviewed := to_jsonb(array(select distinct r.reviewer_id from submission_reviews r
        where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and not is_current_approver(s.project_id, r.reviewer_id) order by 1));
    end if;
  end if;
  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale, team_label)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', v_assessed, 'reviewed_by', v_reviewed)) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end, 'generated_scope', v_gs, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;
GRANT EXECUTE ON FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_generated_scope jsonb, p_rationale text) TO service_role;

-- gate_override_rule
CREATE OR REPLACE FUNCTION public.gate_override_rule(p_override uuid, p_kind text, p_subject uuid, p_sha text, p_allowed text[])
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o record;
begin
  select * into o from overrides where id = p_override;
  if not found then raise exception 'ERR_NOT_FOUND: override not found' using errcode = 'P0002'; end if;
  if o.subject_kind <> p_kind or o.subject_id <> p_subject then
    raise exception 'ERR_UNPROCESSABLE: override % was recorded on a different subject', p_override using errcode = 'P0001';
  end if;
  if o.subject_sha256 <> p_sha then raise exception 'ERR_STALE: override digest does not match the subject' using errcode = 'P0001'; end if;
  if not (o.rule_id = any (p_allowed)) then
    raise exception 'ERR_UNPROCESSABLE: override of % does not apply to this gate (accepted: %)', o.rule_id, array_to_string(p_allowed, ', ') using errcode = 'P0001';
  end if;
  return o.rule_id;
end $function$;
GRANT EXECUTE ON FUNCTION public.gate_override_rule(p_override uuid, p_kind text, p_subject uuid, p_sha text, p_allowed text[]) TO service_role;

-- generated_changes
CREATE OR REPLACE FUNCTION public.generated_changes(p_project uuid, p_changed text[])
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(array_agg(distinct x order by x), '{}') from unnest(p_changed) x
   where exists (select 1 from generated_scope_units(p_project) u where units_overlap(x, u));
$function$;

CREATE OR REPLACE FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_generated_scope jsonb DEFAULT NULL::jsonb, p_rationale text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
        v_changed text[]; v_version text; v_units text[]; v_applies boolean; v_contract uuid; v_run uuid; v_proof jsonb := '{}'::jsonb; v_gs_block jsonb := '[]'::jsonb; v_gs jsonb;
        v_ack_need uuid[]; v_ack uuid[]; v_missing text;
        v_case jsonb; v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb; v_assessed jsonb := '[]'::jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate2_accept', p_actor); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(s.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = s.project_id for no key update;           -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0122)
  v_case := team_case(s.package_id);                                             -- the case, read under the locks (REQ-TEAM-02, 0126)
  select current_approved_revision into v_current from packages where id = s.package_id;

  select * into v_existing from decisions where submission_id = p_submission and gate = 2;
  if found then                                                                    -- the decision stands; a retry returns it (409 at the API)
    return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id,
      'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'package_id', s.package_id, 'override_id', v_existing.override_id,
      'generated_scope', v_existing.generated_scope));
  end if;
  if not is_current_approver(s.project_id, p_actor) then raise exception 'ERR_FORBIDDEN: not the current designated approver' using errcode = 'P0001'; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then raise exception 'ERR_STALE: submission digest does not match' using errcode = 'P0001'; end if;
  if v_current is distinct from s.revision_id then
    raise exception 'ERR_STALE: the package''s approved revision has changed; this submission implements a superseded revision (AC-14)' using errcode = 'P0001';
  end if;
  select max(version) into v_latest from submissions where delivery_id = s.delivery_id;
  if v_latest <> s.version then
    raise exception 'ERR_STALE: version % of this delivery exists; only the latest version can be accepted (AC-17)', v_latest using errcode = 'P0001';
  end if;
  -- Never overridable (REQ-J05-04, C-32): actor, digest, superseded scope (C-14 ordering), latest version (AC-17), attribution (C-09),
  -- and work outside the approved revision's tasks (AC-29; scope is no process rule C-32 lets an override bypass; 0076).
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    raise exception 'ERR_UNPROCESSABLE: no accountable contributor declared (U-06, C-09); attribution is never overridden' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from run_manifests r where r.id = try_uuid(p_generated_scope->>'run_manifest_id') and r.project_id = s.project_id) then
    raise exception 'ERR_UNPROCESSABLE: the cited run is not a run manifest of this project; a run of another project is never cited (0078)' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from submission_runs sr where sr.submission_id = p_submission and sr.run_manifest_id = try_uuid(p_generated_scope->>'run_manifest_id')) then
    raise exception 'ERR_UNPROCESSABLE: the cited run is not one this version names; a delivery names the runs that produced it when it is submitted, and an acceptance cites one of them (DEC-133)' using errcode = 'P0001';
  end if;
  v_block := scope_blockers(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));   -- the run this acceptance cites, too (0077)
  if jsonb_array_length(v_block) > 0 then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %; scope is never overridden', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;
  -- DEC-136: a run of the delivered commit Gate 2 does not count, recorded by the submission, that worked out of scope never blocks,
  -- but the approver acknowledges each one; acknowledging is not an override (no override stands in for it) and does not count it
  v_ack_need := runs_to_acknowledge(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));
  if jsonb_typeof(p_generated_scope) = 'object' and p_generated_scope ? 'acknowledged_runs'
     and (jsonb_typeof(p_generated_scope->'acknowledged_runs') <> 'array'
          or exists (select 1 from jsonb_array_elements(p_generated_scope->'acknowledged_runs') x where jsonb_typeof(x) <> 'string' or try_uuid(x #>> '{}') is null)) then
    raise exception 'ERR_UNPROCESSABLE: acknowledged_runs is a list of run manifest ids (DEC-136)' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                                      then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x group by try_uuid(x) having count(*) > 1) then
    raise exception 'ERR_UNPROCESSABLE: a run is acknowledged once (DEC-136)' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct try_uuid(x)), '{}') into v_ack
    from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                        then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack_need) x where not x = any(v_ack);
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: run(s) % of the delivered output worked on tasks outside the approved revision and are not counted (neither named nor recorded by the submitter or a declared human); the approver acknowledges each to accept (DEC-136)', v_missing using errcode = 'P0001';
  end if;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack) x where not x = any(v_ack_need);
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: run(s) % need no acknowledgement; only uncounted out-of-scope runs of the delivered output are acknowledged (DEC-136)', v_missing using errcode = 'P0001';
  end if;
  -- The cited override, if any, must sit on this exact delivered version and name a rule Gate 2 checks (C-11 review, C-12 evidence).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'delivery', p_submission, s.content_sha256, array['C-11', 'C-12']); end if;
  -- The own-contribution review (C-11), by the package's case (REQ-TEAM-03, ADR-013 point 4; 0126). One person: the independent
  -- review of the exact version, or a cited C-11 override, in place of approver_contributed_to/own_review_present.
  -- 0132 (review H-1): the condition is review_condition_met, the function delivery_view shows.
  if v_case->>'case' = 'one' then v_ir := independent_review_ok('delivery', p_submission, s.content_sha256); end if;
  if v_rule is distinct from 'C-11' and not review_condition_met('delivery', p_submission, p_actor, v_case->>'case') then   -- 0109: the acting approver is the current approver here
    if v_case->>'case' = 'one' then
      raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001';
    end if;
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it (as at Gate 1).
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(s.project_id, v_other) then
        if not is_admitted(v_other) then
          raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
        end if;
        raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
      end if;
    end if;
    raise exception 'ERR_UNPROCESSABLE: review required — the approver contributed to this delivery (C-11, U-06 A)' using errcode = 'P0001';
  end if;
  -- AC-42: the decision states generated scope. Silence, a missing coverage-inventory version, a stale version (the inventory was
  -- reclassified since it was checked) and a statement that contradicts the inventory are refused whatever override is cited.
  if p_generated_scope is null or jsonb_typeof(p_generated_scope) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: a Gate 2 decision states generated scope (AC-42) — the units the delivery changes and the coverage-inventory version checked; a decision silent on generated scope cannot be recorded' using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'changed_units'), '') <> 'array' or jsonb_array_length(p_generated_scope->'changed_units') = 0
     or exists (select 1 from jsonb_array_elements(p_generated_scope->'changed_units') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '') then
    raise exception 'ERR_UNPROCESSABLE: generated scope names the units the delivery changes (a non-empty list of paths or components)' using errcode = 'P0001';
  end if;
  -- W4 (DEC-202; 0101): a machine path would put the approver's file system into a permanent record and match no inventory unit;
  -- the same pattern as parseGeneratedScope (MACHINE_PATH), so the service role cannot record what the API refuses
  select x into v_missing from jsonb_array_elements_text(p_generated_scope->'changed_units') x
   where x ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)' limit 1;
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: generated scope names repository-relative paths (no leading /) or component names, not "%"%', left(v_missing, 80),
      case when v_missing ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*~' then ' (a leading ~/ or ~user/ reads as a home directory, so a ~/ import alias is refused too: name the repository path it stands for)' else '' end
      using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'applies'), '') <> 'boolean' then
    raise exception 'ERR_UNPROCESSABLE: generated scope states whether it applies (applies: true or false)' using errcode = 'P0001';
  end if;
  if coalesce(p_generated_scope->>'coverage_version', '') !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the generated-scope record names the coverage-inventory version it was checked against' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || s.project_id, 0));   -- serializes with recording/reclassifying a unit
  v_version := coverage_inventory_version(s.project_id);
  if p_generated_scope->>'coverage_version' <> v_version then
    raise exception 'ERR_STALE: the coverage inventory changed since version % was checked (a unit was recorded or reclassified); check generated scope against version %',
      p_generated_scope->>'coverage_version', v_version using errcode = 'P0001';
  end if;
  select array_agg(distinct btrim(x)) into v_changed from jsonb_array_elements_text(p_generated_scope->'changed_units') x;
  v_units := generated_units_changed(s.project_id, v_changed);
  v_applies := cardinality(v_units) > 0;
  if (p_generated_scope->>'applies')::boolean and not v_applies then
    raise exception 'ERR_UNPROCESSABLE: generated scope does not apply — none of the changed units is generated scope in coverage inventory %; record it as not applicable', v_version using errcode = 'P0001';
  elsif not (p_generated_scope->>'applies')::boolean and v_applies then
    raise exception 'ERR_UNPROCESSABLE: generated scope applies — the delivery changes generated unit(s) % of coverage inventory %; non-applicability cannot be recorded',
      array_to_string(v_units, ', '), v_version using errcode = 'P0001';
  end if;
  v_contract := try_uuid(p_generated_scope->>'contract_id'); v_run := try_uuid(p_generated_scope->>'run_manifest_id');
  if v_applies then
    v_proof := generated_scope_proof(p_submission, generated_changes(s.project_id, v_changed), v_contract, v_run); v_gs_block := v_proof->'blockers';
  end if;

  -- Evidence sufficiency (AC-16) and the generated-scope proof (AC-42) are what a GOD override of C-12 on this exact version stands in for.
  v_block := acceptance_blockers(p_submission) || v_gs_block;
  if jsonb_array_length(v_block) > 0 and v_rule is distinct from 'C-12' then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;
  v_gs := jsonb_build_object('applies', v_applies,
    'condition', case when not v_applies then 'not_applicable' when jsonb_array_length(v_gs_block) = 0 then 'proof' else 'overridden' end,
    'coverage_version', v_version, 'changed_units', to_jsonb(v_changed), 'generated_units', to_jsonb(v_units), 'generated_changes', to_jsonb(generated_changes(s.project_id, v_changed)),
    'contract_id', case when v_applies then v_contract end, 'run_manifest_id', v_run, 'proof_id', v_proof->'proof_id',
    'override_id', case when jsonb_array_length(v_gs_block) > 0 then p_override end, 'overridden_conditions', v_gs_block,
    'acknowledged_runs', to_jsonb(v_ack_need));   -- DEC-136

  -- The label (REQ-TEAM-06, 0126): two people, who assessed (the latest assessment of each criterion) and, when the approver
  -- contributed, who reviewed the exact version (the reviews the gate counted); one person, the independent review counted.
  if v_case->>'case' = 'two' then
    v_assessed := to_jsonb(array(select distinct a.assessor_id from assessments a
      where a.submission_id = p_submission and a.criterion_id = any (revision_criteria(s.revision_id))
        and a.version = (select max(m.version) from assessments m where m.submission_id = p_submission and m.criterion_id = a.criterion_id) order by 1));
    if approver_contributed_to(p_submission) then
      v_reviewed := to_jsonb(array(select distinct r.reviewer_id from submission_reviews r
        where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and not is_current_approver(s.project_id, r.reviewer_id) order by 1));
    end if;
  end if;
  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale, team_label)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', v_assessed, 'reviewed_by', v_reviewed)) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end, 'generated_scope', v_gs, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;
GRANT EXECUTE ON FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_generated_scope jsonb, p_rationale text) TO service_role;

-- gate_override_rule
CREATE OR REPLACE FUNCTION public.gate_override_rule(p_override uuid, p_kind text, p_subject uuid, p_sha text, p_allowed text[])
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o record;
begin
  select * into o from overrides where id = p_override;
  if not found then raise exception 'ERR_NOT_FOUND: override not found' using errcode = 'P0002'; end if;
  if o.subject_kind <> p_kind or o.subject_id <> p_subject then
    raise exception 'ERR_UNPROCESSABLE: override % was recorded on a different subject', p_override using errcode = 'P0001';
  end if;
  if o.subject_sha256 <> p_sha then raise exception 'ERR_STALE: override digest does not match the subject' using errcode = 'P0001'; end if;
  if not (o.rule_id = any (p_allowed)) then
    raise exception 'ERR_UNPROCESSABLE: override of % does not apply to this gate (accepted: %)', o.rule_id, array_to_string(p_allowed, ', ') using errcode = 'P0001';
  end if;
  return o.rule_id;
end $function$;
GRANT EXECUTE ON FUNCTION public.gate_override_rule(p_override uuid, p_kind text, p_subject uuid, p_sha text, p_allowed text[]) TO service_role;

-- generated_changes
CREATE OR REPLACE FUNCTION public.generated_changes(p_project uuid, p_changed text[])
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(array_agg(distinct x order by x), '{}') from unnest(p_changed) x
   where exists (select 1 from generated_scope_units(p_project) u where units_overlap(x, u));
$function$;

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
  select * into u from object_uploads where id = p_upload and project_id = v_project and status = 'bound';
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
GRANT EXECUTE ON FUNCTION public.record_independent_review(p_kind text, p_subject uuid, p_subject_sha256 text, p_reviewer_kind text, p_identity text, p_examined text, p_upload uuid, p_actor uuid, p_request_id uuid) TO service_role;

-- record_lesson
CREATE OR REPLACE FUNCTION public.record_lesson(p_project uuid, p_package uuid, p_revision uuid, p_text text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_lesson', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  insert into lessons (project_id, package_id, revision_id, text, created_by) values (p_project, p_package, p_revision, p_text, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_lesson', p_actor, jsonb_build_object('status', 'proposed', 'lesson_id', v_id));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_lesson(p_project uuid, p_package uuid, p_revision uuid, p_text text, p_actor uuid, p_request_id uuid) TO service_role;

-- record_mail_state
CREATE OR REPLACE FUNCTION public.record_mail_state(p_state text, p_now timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform maintenance_guard();
  if p_state is null or p_state not in ('verified', 'changed_since_verification') then
    raise exception 'ERR_UNPROCESSABLE: state must be verified or changed_since_verification' using errcode = 'P0001';
  end if;
  update installation_settings set mail_state = p_state, mail_state_at = coalesce(p_now, now()) where id = 1 and mail_verified_at is not null;
end $function$;
GRANT EXECUTE ON FUNCTION public.record_mail_state(p_state text, p_now timestamp with time zone) TO service_role;

-- record_mail_verification
CREATE OR REPLACE FUNCTION public.record_mail_verification(p_host text, p_port integer, p_user text, p_sender text, p_digest text, p_salt text, p_params jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_at timestamptz := now();
begin
  perform maintenance_guard();
  if p_params is null or jsonb_typeof(p_params) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: the digest parameters must be an object' using errcode = 'P0001';
  end if;
  insert into installation_settings (id, mail_host, mail_port, mail_user, mail_sender, mail_digest, mail_salt, mail_digest_params, mail_verified_at, mail_state, mail_state_at, updated_at)
    values (1, p_host, p_port, p_user, p_sender, p_digest, p_salt, p_params, v_at, null, null, v_at)
    on conflict (id) do update set mail_host = excluded.mail_host, mail_port = excluded.mail_port, mail_user = excluded.mail_user,
      mail_sender = excluded.mail_sender, mail_digest = excluded.mail_digest, mail_salt = excluded.mail_salt,
      mail_digest_params = excluded.mail_digest_params, mail_verified_at = excluded.mail_verified_at, mail_state = null, mail_state_at = null,
      updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'verified', 'verified_at', v_at);
end $function$;
GRANT EXECUTE ON FUNCTION public.record_mail_verification(p_host text, p_port integer, p_user text, p_sender text, p_digest text, p_salt text, p_params jsonb) TO service_role;

-- record_migration_dry_run
CREATE OR REPLACE FUNCTION public.record_migration_dry_run(p_project uuid, p_adapter text, p_from text, p_to text, p_report jsonb, p_ok boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_cfg jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_migration_dry_run', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: only the designated approver migrates project adapters' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_cfg := adapter_config(p_project, p_adapter);
  if (v_cfg->>'generation')::integer = 0 then raise exception 'ERR_UNPROCESSABLE: % has never been configured for this project; nothing to migrate', p_adapter using errcode = 'P0001'; end if;
  if p_from is distinct from v_cfg->>'adapter_version' then raise exception 'ERR_STALE: the project is pinned to %, not %', v_cfg->>'adapter_version', p_from using errcode = 'P0001'; end if;
  if p_to is null or p_to = p_from then raise exception 'ERR_UNPROCESSABLE: the target version must differ from the pinned version' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_report) is distinct from 'object' or p_ok is null then raise exception 'ERR_UNPROCESSABLE: report and ok are required' using errcode = 'P0001'; end if;
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, case when p_ok then 'dry_run' else 'failed' end, p_from, p_to, (v_cfg->>'generation')::integer, p_report, canonical_sha256(p_report), p_actor, p_request_id)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_migration_dry_run', p_actor, jsonb_build_object('status', case when p_ok then 'dry_run' else 'failed' end,
    'migration_id', v_id, 'report_sha256', canonical_sha256(p_report), 'from_version', p_from, 'to_version', p_to, 'config_generation', (v_cfg->>'generation')::integer));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_migration_dry_run(p_project uuid, p_adapter text, p_from text, p_to text, p_report jsonb, p_ok boolean, p_actor uuid, p_request_id uuid) TO service_role;

-- record_mirror_parity
CREATE OR REPLACE FUNCTION public.record_mirror_parity(p_report jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid;
begin
  perform maintenance_guard();
  if p_report is null or jsonb_typeof(p_report) <> 'object' or p_report->>'schema' is distinct from 'mirror-parity/1'
     or jsonb_typeof(p_report->'parity') <> 'boolean' or jsonb_typeof(p_report->'unresolved') <> 'number'
     or p_report->>'started_at' is null or p_report->>'finished_at' is null then
    raise exception 'ERR_UNPROCESSABLE: a parity report is a mirror-parity/1 object with started_at, finished_at, parity and unresolved'
      using errcode = 'P0001';
  end if;
  insert into mirror_parity_runs (started_at, finished_at, parity, unresolved, hash_cursor, report)
    values ((p_report->>'started_at')::timestamptz, (p_report->>'finished_at')::timestamptz, (p_report->>'parity')::boolean,
            (p_report->>'unresolved')::integer, p_report->>'hash_cursor', p_report)
    returning id into v_id;
  return jsonb_build_object('id', v_id);
end $function$;
GRANT EXECUTE ON FUNCTION public.record_mirror_parity(p_report jsonb) TO service_role;

-- record_notice_reach
CREATE OR REPLACE FUNCTION public.record_notice_reach(p_user uuid, p_count integer, p_advance boolean, p_recipient text DEFAULT NULL::text, p_outcome text DEFAULT NULL::text, p_now timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_at timestamptz := coalesce(p_now, now());
begin
  perform maintenance_guard();
  if p_user is null or p_count is null or p_count < 0 or p_advance is null or (p_outcome is null) <> (p_recipient is null) then
    raise exception 'ERR_UNPROCESSABLE: a reached person, a count, whether it is kept, and an outcome with its recipient or neither' using errcode = 'P0001';
  end if;
  if p_outcome is not null then
    insert into sent_notices (recipient, count, outcome, sent_at) values (lower(btrim(p_recipient)), p_count, p_outcome, v_at);
  end if;
  insert into notice_observations (user_id, last_count, observed_at) values (p_user, case when p_advance then p_count else 0 end, v_at)
    on conflict (user_id) do update set observed_at = excluded.observed_at,
      last_count = case when p_advance then p_count else notice_observations.last_count end;
end $function$;
GRANT EXECUTE ON FUNCTION public.record_notice_reach(p_user uuid, p_count integer, p_advance boolean, p_recipient text, p_outcome text, p_now timestamp with time zone) TO service_role;

-- record_object_mirror
CREATE OR REPLACE FUNCTION public.record_object_mirror(p_sha text, p_status text, p_detail text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_old text; v_detail text := nullif(btrim(coalesce(p_detail, '')), '');
begin
  perform maintenance_guard();
  if p_status is null or p_status not in ('mirrored', 'failed') then
    raise exception 'ERR_UNPROCESSABLE: a mirror status is mirrored or failed' using errcode = 'P0001';
  end if;
  if v_detail is null then raise exception 'ERR_UNPROCESSABLE: a mirror status change needs its reason' using errcode = 'P0001'; end if;
  select mirror_status into v_old from objects where sha256 = p_sha for update;
  if not found then raise exception 'ERR_NOT_FOUND: no object %', p_sha using errcode = 'P0002'; end if;
  if v_old is distinct from p_status then
    update objects set mirror_status = p_status where sha256 = p_sha;
    insert into object_mirror_log (sha256, from_status, to_status, detail) values (p_sha, v_old, p_status, left(v_detail, 1000));
  end if;
  return jsonb_build_object('sha256', p_sha, 'mirror_status', p_status, 'previous', v_old, 'changed', v_old is distinct from p_status);
end $function$;
GRANT EXECUTE ON FUNCTION public.record_object_mirror(p_sha text, p_status text, p_detail text) TO service_role;

-- record_override
CREATE OR REPLACE FUNCTION public.record_override(p_project uuid, p_rule text, p_subject_kind text, p_subject_id uuid, p_subject_sha256 text, p_rationale text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_sha text; v_proj uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_override', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_god(p_actor) then raise exception 'ERR_FORBIDDEN: not a current GOD holder' using errcode = 'P0001'; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not (p_rule = any (override_rules())) then
    raise exception 'ERR_UNPROCESSABLE: rule % is not an overridable process rule (C-32); integrity rules can never be overridden', p_rule using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_rationale), '') = '' then raise exception 'ERR_UNPROCESSABLE: rationale is required' using errcode = 'P0001'; end if;
  if p_subject_kind = 'revision' then
    select content_sha256, project_id into v_sha, v_proj from package_revisions where id = p_subject_id;
    if not found or v_proj <> p_project then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
    if v_sha <> p_subject_sha256 then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  elsif p_subject_kind = 'delivery' then                                          -- one exact delivered version (a submission)
    select content_sha256, project_id into v_sha, v_proj from submissions where id = p_subject_id;
    if not found or v_proj <> p_project then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
    if v_sha <> p_subject_sha256 then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  else
    raise exception 'ERR_UNPROCESSABLE: subject_kind must be revision or delivery' using errcode = 'P0001';
  end if;
  insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
    values (p_project, p_rule, p_subject_kind, p_subject_id, p_subject_sha256, p_actor, btrim(p_rationale), p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_override', p_actor,
    jsonb_build_object('status', 'recorded', 'override_id', v_id, 'rule_id', p_rule, 'subject_kind', p_subject_kind, 'subject_id', p_subject_id, 'subject_sha256', p_subject_sha256, 'actor_id', p_actor));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_override(p_project uuid, p_rule text, p_subject_kind text, p_subject_id uuid, p_subject_sha256 text, p_rationale text, p_actor uuid, p_request_id uuid) TO service_role;

-- record_projection
CREATE OR REPLACE FUNCTION public.record_projection(p_revision uuid, p_revision_sha256 text, p_adapter text, p_adapter_version text, p_template_digest text, p_config_generation integer, p_namespace text, p_files jsonb, p_mapping jsonb, p_loss jsonb, p_diagnostics jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; r package_revisions; v_cfg jsonb; v_existing projections; f jsonb; v_paths text[] := '{}'; v_manifest jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_projection', p_actor); if v_resp is not null then return v_resp; end if;
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if r.status not in ('approved', 'superseded') then raise exception 'ERR_UNPROCESSABLE: only an approved revision is projected (status %)', r.status using errcode = 'P0001'; end if;
  if p_revision_sha256 is distinct from r.content_sha256 then raise exception 'ERR_STALE: revision digest does not match' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || r.project_id || ':' || p_adapter, 0));   -- serializes with configuration changes
  v_cfg := adapter_config(r.project_id, p_adapter);
  if not (v_cfg->>'enabled')::boolean then
    raise exception 'ERR_UNPROCESSABLE: adapter % is not enabled for this project; native work is unaffected (REQ-ADP-04)', p_adapter using errcode = 'P0001';
  end if;
  if (v_cfg->>'generation')::integer is distinct from p_config_generation then
    raise exception 'ERR_STALE: adapter configuration changed (generation % now %); a late projection is refused (REQ-ADP-04)', p_config_generation, v_cfg->>'generation' using errcode = 'P0001';
  end if;
  if v_cfg->'probe' is not null and v_cfg->'probe' <> 'null'::jsonb and not coalesce((v_cfg->'probe'->>'compatible')::boolean, false) then   -- 0022: incompatible = dependent action disabled
    raise exception 'ERR_UNPROCESSABLE: adapter % is incompatible with the declared tool configuration (%; supported %); native work is unaffected (REQ-ADP-04)',
      p_adapter, (select string_agg(x, '; ') from jsonb_array_elements_text(coalesce(v_cfg->'probe'->'reasons', '[]'::jsonb)) x), v_cfg->'probe'->>'supportedRange' using errcode = 'P0001';
  end if;
  if (v_cfg->>'adapter_version') is not null and (v_cfg->>'adapter_version') is distinct from p_adapter_version then   -- 0023: the pinned adapter version
    raise exception 'ERR_STALE: this project is pinned to % adapter version %, not %; versions change only through a migration (REQ-ADP-06)', p_adapter, v_cfg->>'adapter_version', p_adapter_version using errcode = 'P0001';
  end if;
  if v_cfg->'probe' is not null and v_cfg->'probe' <> 'null'::jsonb and (v_cfg->'probe'->>'adapterVersion') is distinct from p_adapter_version then
    raise exception 'ERR_STALE: the configuration was probed against adapter version %, not %; re-probe by saving the configuration again', v_cfg->'probe'->>'adapterVersion', p_adapter_version using errcode = 'P0001';
  end if;
  select * into v_existing from projections where revision_id = p_revision and adapter = p_adapter and adapter_version = p_adapter_version
    and template_digest = p_template_digest and config_generation = p_config_generation;
  if found then
    return log_and_return(p_request_id, 'record_projection', p_actor, jsonb_build_object('status', 'unchanged', 'projection_id', v_existing.id,
      'manifest_sha256', v_existing.manifest_sha256, 'files', jsonb_array_length(v_existing.files)));
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) = 0 then raise exception 'ERR_UNPROCESSABLE: files must be a non-empty array' using errcode = 'P0001'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f->>'path', '') !~ '^[A-Za-z0-9._-][A-Za-z0-9._/-]*$' or (f->>'path') ~ '(^|/)\.\.(/|$)' or (f->>'path') ~ '//' then
      raise exception 'ERR_UNPROCESSABLE: unsafe projected path %', f->>'path' using errcode = 'P0001';
    end if;
    if (f->>'path') = any (v_paths) then raise exception 'ERR_UNPROCESSABLE: duplicate projected path %', f->>'path' using errcode = 'P0001'; end if;
    if jsonb_typeof(f->'content') is distinct from 'string' or encode(sha256(convert_to(f->>'content', 'UTF8')), 'hex') is distinct from f->>'sha256'
       or octet_length(convert_to(f->>'content', 'UTF8')) is distinct from (f->>'bytes')::integer then
      raise exception 'ERR_UNPROCESSABLE: projected file % does not match its digest or size', f->>'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (f->>'path');
  end loop;
  if exists (select 1 from jsonb_array_elements(coalesce(p_diagnostics, '[]'::jsonb)) x where x->>'severity' = 'error') then
    raise exception 'ERR_UNPROCESSABLE: the projection failed validation; nothing was published' using errcode = 'P0001';
  end if;
  v_manifest := jsonb_build_object('schema', 'cyberos-projection/1', 'adapter', p_adapter, 'adapter_version', p_adapter_version, 'template_digest', p_template_digest,
    'config_generation', p_config_generation, 'namespace', p_namespace, 'source', jsonb_build_object('revision_id', p_revision, 'rev', r.rev, 'content_sha256', r.content_sha256),
    'files', (select jsonb_agg(jsonb_build_object('path', x->>'path', 'sha256', x->>'sha256', 'bytes', (x->>'bytes')::integer) order by x->>'path') from jsonb_array_elements(p_files) x),
    'losses', jsonb_array_length(coalesce(p_loss->'losses', '[]'::jsonb)), 'gaps', jsonb_array_length(coalesce(p_loss->'gaps', '[]'::jsonb)),
    'authority', 'none — export only; approvals, scope and acceptance are CyberOS records');
  insert into projections (project_id, package_id, revision_id, revision_sha256, adapter, adapter_version, template_digest, config_generation, namespace,
                           files, mapping, loss, diagnostics, manifest, manifest_sha256, request_id, created_by)
    values (r.project_id, r.package_id, p_revision, r.content_sha256, p_adapter, p_adapter_version, p_template_digest, p_config_generation, p_namespace,
            p_files, coalesce(p_mapping, '[]'::jsonb), coalesce(p_loss, '{}'::jsonb), coalesce(p_diagnostics, '[]'::jsonb), v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_projection', p_actor, jsonb_build_object('status', 'published', 'projection_id', v_id,
    'manifest_sha256', canonical_sha256(v_manifest), 'files', jsonb_array_length(p_files)));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_projection(p_revision uuid, p_revision_sha256 text, p_adapter text, p_adapter_version text, p_template_digest text, p_config_generation integer, p_namespace text, p_files jsonb, p_mapping jsonb, p_loss jsonb, p_diagnostics jsonb, p_actor uuid, p_request_id uuid) TO service_role;

-- record_proof
CREATE OR REPLACE FUNCTION public.record_proof(p_run uuid, p_verdict text, p_notes text, p_units jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_creator uuid; v_kind text; v_id uuid; u text; v_cu record; v_code text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_proof', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, created_by, kind into v_project, v_creator, v_kind from run_manifests where id = p_run;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  -- 0130 (state audit M-1; REQ-TEAM-04, ADR-013 point 3): who may prove this run now, the one rule delivery_view (can_prove) and
  -- resume_view (the proof item) ask too; full separation as written: only the run's creator refused here
  v_code := proof_write_rule(p_run, p_actor)->>'refusal';
  if v_code = 'no_evidence_reviewer' then
    raise exception 'ERR_UNPROCESSABLE: [team:no_evidence_reviewer] No evidence reviewer is designated for this project.' using errcode = 'P0001';
  elsif v_code = 'creator' then raise exception 'ERR_FORBIDDEN: the proof must be assessed independently of the run creator' using errcode = 'P0001';
  elsif v_code is not null then
    raise exception 'ERR_UNPROCESSABLE: [team:proof_not_allowed] The case of this package does not allow this person to record the regeneration proof.' using errcode = 'P0001';
  end if;
  if p_verdict not in ('pass', 'fail') then raise exception 'ERR_UNPROCESSABLE: verdict must be pass or fail' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || v_project, 0));   -- new unit versions: serialized with Gate 2 (AC-42)
  insert into proofs (project_id, run_manifest_id, kind, verdict, notes, assessed_by) values (v_project, p_run, v_kind, p_verdict, p_notes, p_actor) returning id into v_id;
  for u in select jsonb_array_elements_text(coalesce(p_units, '[]'::jsonb)) loop
    select * into v_cu from coverage_units where project_id = v_project and unit = u order by seq desc limit 1;
    if found then   -- new version of the unit pointing at this proof; history retained
      insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, last_proof_id, created_by)
        values (v_project, u, v_cu.classification, v_cu.rationale, v_cu.provenance || jsonb_build_object('run_manifest_id', p_run), case when p_verdict = 'pass' or v_cu.eligibility in ('retired', 'unavailable') then v_cu.eligibility else 'ineligible' end /* 0109 */, v_id, p_actor);
    end if;
  end loop;
  return log_and_return(p_request_id, 'record_proof', p_actor, jsonb_build_object('status', p_verdict, 'proof_id', v_id));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_proof(p_run uuid, p_verdict text, p_notes text, p_units jsonb, p_actor uuid, p_request_id uuid) TO service_role;

-- record_release
CREATE OR REPLACE FUNCTION public.record_release(p_project uuid, p_version_label text, p_deployed_ref text, p_schema_version text, p_config_sha256 text, p_submissions jsonb, p_note text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_seq integer; v_id uuid; v_sub uuid; v_ids uuid[] := '{}'; v_sha text; x jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_release', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: not the release authority (S)' using errcode = 'P0001'; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if coalesce(btrim(p_version_label), '') = '' or coalesce(btrim(p_deployed_ref), '') = '' or coalesce(btrim(p_schema_version), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: versionLabel, deployedRef and schemaVersion are required' using errcode = 'P0001';
  end if;
  if coalesce(p_config_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: configSha256 must be a SHA-256 hex digest' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_submissions) is distinct from 'array' then raise exception 'ERR_UNPROCESSABLE: submissions must be an array of ids' using errcode = 'P0001'; end if;
  for x in select * from jsonb_array_elements(p_submissions) loop
    begin v_sub := (x #>> '{}')::uuid; exception when others then raise exception 'ERR_UNPROCESSABLE: submissions must be an array of ids' using errcode = 'P0001'; end;
    if v_sub = any (v_ids) then raise exception 'ERR_UNPROCESSABLE: submission % is listed twice', v_sub using errcode = 'P0001'; end if;
    if not exists (select 1 from submissions s where s.id = v_sub and s.project_id = p_project) then raise exception 'ERR_NOT_FOUND: submission % is not in this project', v_sub using errcode = 'P0002'; end if;
    if not exists (select 1 from accepted_submissions(p_project) a where a.submission_id = v_sub) then
      raise exception 'ERR_UNPROCESSABLE: submission % has not been accepted at Gate 2; deployment cannot manufacture acceptance (C-15, AC-30)', v_sub using errcode = 'P0001';
    end if;
    v_ids := v_ids || v_sub;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('release:' || p_project, 0));
  select coalesce(max(seq), 0) + 1 into v_seq from releases where project_id = p_project;
  v_sha := canonical_sha256(jsonb_build_object('project_id', p_project, 'seq', v_seq, 'version_label', btrim(p_version_label), 'deployed_ref', btrim(p_deployed_ref),
    'schema_version', btrim(p_schema_version), 'config_sha256', p_config_sha256, 'submissions', (select coalesce(jsonb_agg(i order by i), '[]'::jsonb) from unnest(v_ids) i), 'note', p_note));
  insert into releases (project_id, seq, version_label, deployed_ref, schema_version, config_sha256, note, actor_id, content_sha256, request_id)
    values (p_project, v_seq, btrim(p_version_label), btrim(p_deployed_ref), btrim(p_schema_version), p_config_sha256, nullif(btrim(coalesce(p_note, '')), ''), p_actor, v_sha, p_request_id)
    returning id into v_id;
  insert into release_items (release_id, project_id, submission_id) select v_id, p_project, i from unnest(v_ids) i;
  return log_and_return(p_request_id, 'record_release', p_actor, jsonb_build_object('status', 'recorded', 'release_id', v_id, 'project_id', p_project, 'seq', v_seq,
    'content_sha256', v_sha, 'submissions', to_jsonb(v_ids)));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_release(p_project uuid, p_version_label text, p_deployed_ref text, p_schema_version text, p_config_sha256 text, p_submissions jsonb, p_note text, p_actor uuid, p_request_id uuid) TO service_role;

-- record_review
CREATE OR REPLACE FUNCTION public.record_review(p_revision uuid, p_subject_sha256 text, p_examined text, p_findings jsonb, p_blocking integer, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid; v_package uuid; v_blocking integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_review', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- before any lock (review4)
  perform 1 from packages where id = v_package for share;                         -- ordered with a gate deciding this package (F-089)
  select status into v_status from package_revisions where id = p_revision;      -- read under the lock
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN: the approver cannot review their own subject (C-11)' using errcode = 'P0001'; end if;
  if p_subject_sha256 <> v_sha then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  if v_status <> 'ready' then raise exception 'ERR_UNPROCESSABLE: only a ready revision is reviewed' using errcode = 'P0001'; end if;
  if coalesce(p_examined, '') = '' then raise exception 'ERR_UNPROCESSABLE: state what was examined' using errcode = 'P0001'; end if;
  -- 0083: the count is at least the blocking findings listed, so each is a numbered finding that can be resolved
  select greatest(coalesce(p_blocking, 0), count(*)::integer) into v_blocking from jsonb_array_elements(case when jsonb_typeof(p_findings) = 'array' then p_findings else '[]'::jsonb end) e
   where jsonb_typeof(e) = 'object' and e->>'severity' = 'blocking';
  insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined)
    values (p_revision, v_project, p_actor, v_sha, coalesce(p_findings, '[]'::jsonb), v_blocking, p_examined) returning id into v_id;
  return log_and_return(p_request_id, 'record_review', p_actor, jsonb_build_object('status', 'reviewed', 'review_id', v_id, 'blocking_count', v_blocking));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_review(p_revision uuid, p_subject_sha256 text, p_examined text, p_findings jsonb, p_blocking integer, p_actor uuid, p_request_id uuid) TO service_role;

-- record_run_manifest
CREATE OR REPLACE FUNCTION public.record_run_manifest(p_contract uuid, p_contract_sha256 text, p_kind text, p_source_hashes jsonb, p_task_scope jsonb, p_actual_inputs jsonb, p_toolchain jsonb, p_recipe_command text, p_environment_ref text, p_agent_observed jsonb, p_output_commit text, p_output_hashes jsonb, p_results jsonb, p_unknown_metadata jsonb, p_isolation jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_sha text; v_allowed jsonb; v_checks jsonb; v_id uuid; v_bad jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_run_manifest', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, contract_sha256, allowed_inputs, deciding_checks into v_project, v_sha, v_allowed, v_checks from generation_contracts where id = p_contract and frozen_at is not null;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_contract_sha256 <> v_sha then raise exception 'ERR_UNPROCESSABLE: mismatched proof — contract digest differs' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(a->>'ref'), '[]'::jsonb) into v_bad from jsonb_array_elements(coalesce(p_actual_inputs, '[]'::jsonb)) a
    where not exists (select 1 from jsonb_array_elements(v_allowed) w where w->>'ref' = a->>'ref' and w->>'sha256' = a->>'sha256');
  if jsonb_array_length(v_bad) > 0 then raise exception 'ERR_UNPROCESSABLE: undeclared or changed inputs used: %', v_bad using errcode = 'P0001'; end if;
  if (select coalesce(jsonb_agg(c->>'check' order by c->>'check'), '[]'::jsonb) from jsonb_array_elements(v_checks) c)
     <> (select coalesce(jsonb_agg(r->>'check' order by r->>'check'), '[]'::jsonb) from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) r) then
    raise exception 'ERR_UNPROCESSABLE: results must report exactly the approved deciding checks (no candidate-driven replacement)' using errcode = 'P0001';
  end if;
  if p_output_hashes is null or jsonb_typeof(p_output_hashes) <> 'object' or p_output_hashes = '{}'::jsonb then raise exception 'ERR_UNPROCESSABLE: output hashes required' using errcode = 'P0001'; end if;
  insert into run_manifests (project_id, contract_id, contract_sha256, source_hashes, task_scope, actual_inputs, toolchain, recipe_command, environment_ref, agent_observed, output_commit, output_hashes, results, unknown_metadata, isolation_observations, kind, request_id, created_by)
    values (v_project, p_contract, p_contract_sha256, p_source_hashes, p_task_scope, coalesce(p_actual_inputs, '[]'::jsonb), p_toolchain, p_recipe_command, p_environment_ref, coalesce(p_agent_observed, '{}'::jsonb), p_output_commit, p_output_hashes, p_results, coalesce(p_unknown_metadata, '[]'::jsonb), coalesce(p_isolation, '[]'::jsonb), p_kind, p_request_id, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_run_manifest', p_actor, jsonb_build_object('status', 'recorded', 'run_manifest_id', v_id, 'all_checks_passed', not exists (select 1 from jsonb_array_elements(p_results) r where r->>'outcome' <> 'pass')));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_run_manifest(p_contract uuid, p_contract_sha256 text, p_kind text, p_source_hashes jsonb, p_task_scope jsonb, p_actual_inputs jsonb, p_toolchain jsonb, p_recipe_command text, p_environment_ref text, p_agent_observed jsonb, p_output_commit text, p_output_hashes jsonb, p_results jsonb, p_unknown_metadata jsonb, p_isolation jsonb, p_actor uuid, p_request_id uuid) TO service_role;

-- record_submission_review
CREATE OR REPLACE FUNCTION public.record_submission_review(p_submission uuid, p_submission_sha256 text, p_examined text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_submission_review', p_actor); if v_resp is not null then return v_resp; end if;
  s := submission_for_review(p_submission, p_submission_sha256, p_actor);
  if is_current_approver(s.project_id, p_actor) then
    raise exception 'ERR_UNPROCESSABLE: the approver cannot review for C-11; another project member reviews' using errcode = 'P0001';
  end if;
  if nullif(btrim(coalesce(p_examined, '')), '') is null then
    raise exception 'ERR_UNPROCESSABLE: a review states what was examined (DEC-036)' using errcode = 'P0001';
  end if;
  insert into submission_reviews (submission_id, project_id, reviewer_id, subject_sha256, examined, request_id)
    values (p_submission, s.project_id, p_actor, s.content_sha256, btrim(p_examined), p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_submission_review', p_actor, jsonb_build_object('status', 'reviewed', 'review_id', v_id,
    'submission_id', p_submission, 'package_id', s.package_id));
end $function$;
GRANT EXECUTE ON FUNCTION public.record_submission_review(p_submission uuid, p_submission_sha256 text, p_examined text, p_actor uuid, p_request_id uuid) TO service_role;

-- recover_owner
CREATE OR REPLACE FUNCTION public.recover_owner(p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_nothing constant jsonb := jsonb_build_object('status', 'nothing');
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock: a handover at the same time waits, or this waits for it
  v_resp := replay(p_request_id, 'recover_owner', p_actor); if v_resp is not null then return v_resp; end if;
  select email into v_email from owner_recovery_pending();
  -- one answer for every sign-in the pending owner recovery does not name: none pending, lapsed, another email, the identity
  -- checks failing, the users row missing, already the owner
  if v_email is null or owner_identity_refusal(p_actor, v_email) is not null or not exists (select 1 from users where id = p_actor)
     or is_org_admin(p_actor) then
    return v_nothing;
  end if;
  v_resp := move_org_admin(p_actor, 'owner-recovery-sign-in', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_nothing; end if;
  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = coalesce(admitted_by, p_actor) where id = p_actor;
  return log_and_return(p_request_id, 'recover_owner', p_actor, v_resp);
end $function$;
GRANT EXECUTE ON FUNCTION public.recover_owner(p_actor uuid, p_request_id uuid) TO service_role;

-- recovery_imports_view
CREATE OR REPLACE FUNCTION public.recovery_imports_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('imports', coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
    select jsonb_build_object('import_id', i.id, 'project_id', i.project_id, 'project', p.name, 'export_id', i.export_id, 'provenance', i.provenance,
             'origin', i.origin, 'complete', i.complete, 'records', i.summary -> 'records', 'events', i.summary -> 'events',
             'attachments', i.summary -> 'attachments', 'actors', i.summary -> 'actors', 'imported_by', u.email, 'created_at', i.created_at) x
      from recovery_imports i join projects p on p.id = i.project_id join users u on u.id = i.imported_by
     order by i.created_at desc limit 50) s), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.recovery_imports_view(p_actor uuid) TO service_role;

-- remove_member
CREATE OR REPLACE FUNCTION public.remove_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer; v_current jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes with appoint_approver and add_member (F-088)
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- under the lock (review4)
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  v_current := project_team_case(p_project)->'counted';                         -- the current members, under the lock (REQ-TEAM-08)
  if v_current ? p_user::text and jsonb_array_length(v_current) in (2, 3) then
    raise exception 'ERR_UNPROCESSABLE: [team:removal_lowers_case] This removal would lower the case the project''s current members make. Only the organization owner makes it, from the Organization screen.' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now() where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_member', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.remove_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid) TO service_role;

-- remove_member_by_owner
CREATE OR REPLACE FUNCTION public.remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member_by_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
  end if;
  perform 1 from projects where id = p_project for update;                       -- the lock remove_member takes (ADR-013 point 1)
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now() where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  return log_and_return(p_request_id, 'remove_member_by_owner', p_actor,
    jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user));
end $function$;
GRANT EXECUTE ON FUNCTION public.remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid) TO service_role;

-- remove_provider_key
CREATE OR REPLACE FUNCTION public.remove_provider_key(p_profile uuid, p_owner_kind text, p_owner_user uuid, p_cause text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_ok boolean; v_at timestamptz := now();
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_provider_key', p_actor); if v_resp is not null then return v_resp; end if;
  if p_owner_kind not in ('organization', 'member') or (p_owner_kind = 'organization') <> (p_owner_user is null)
     or p_cause not in ('removed_by_owner', 'removed_by_s') or (p_cause = 'removed_by_s' and p_owner_kind <> 'member') then
    raise exception 'ERR_UNPROCESSABLE: a removal names an organization slot with cause removed_by_owner, or a member slot with removed_by_owner or removed_by_s' using errcode = 'P0001';
  end if;
  v_ok := p_actor is not null and is_admitted(p_actor) and case
    when p_owner_kind = 'organization' then is_org_admin(p_actor)
    when p_cause = 'removed_by_owner' then p_owner_user = p_actor
    else is_org_admin(p_actor) end;
  if not v_ok then return jsonb_build_object('status', 'refused', 'reason', 'not_owner'); end if;
  perform provider_key_slot_lock(p_profile, p_owner_kind, p_owner_user);
  select id into v_id from provider_keys where profile_id = p_profile and owner_kind = p_owner_kind and owner_user is not distinct from p_owner_user;
  if v_id is null then
    v_resp := jsonb_build_object('status', 'none', 'state', 'none');
  else
    perform drop_provider_keys(array[v_id], p_cause, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', 'removed', 'state', 'removed', 'removed_at', v_at);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_provider_key', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.remove_provider_key(p_profile uuid, p_owner_kind text, p_owner_user uuid, p_cause text, p_actor uuid, p_request_id uuid) TO service_role;

-- replay
CREATE OR REPLACE FUNCTION public.replay(p_request_id uuid, p_op text, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_log record;
begin
  select operation, actor_id, response into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  if v_log.operation is distinct from p_op or v_log.actor_id is distinct from p_actor then
    raise exception 'ERR_CONFLICT: request id already used for another request' using errcode = 'P0001';
  end if;
  return v_log.response;
end $function$;
GRANT EXECUTE ON FUNCTION public.replay(p_request_id uuid, p_op text, p_actor uuid) TO service_role;

-- report_progress
CREATE OR REPLACE FUNCTION public.report_progress(p_package uuid, p_revision uuid, p_task_ref text, p_status text, p_note text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'report_progress', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_revision is not null and not exists (select 1 from package_revisions where id = p_revision and package_id = p_package) then
    raise exception 'ERR_NOT_FOUND: revision is not a revision of this package' using errcode = 'P0002';   -- 0109: never another package's trace
  end if;
  insert into progress_reports (package_id, revision_id, project_id, task_ref, status, note, created_by) values (p_package, p_revision, v_project, p_task_ref, p_status, p_note, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'report_progress', p_actor, jsonb_build_object('status', 'reported', 'report_id', v_id));
end $function$;
GRANT EXECUTE ON FUNCTION public.report_progress(p_package uuid, p_revision uuid, p_task_ref text, p_status text, p_note text, p_actor uuid, p_request_id uuid) TO service_role;

-- request_log_project
CREATE OR REPLACE FUNCTION public.request_log_project(r jsonb)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.remove_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer; v_current jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes with appoint_approver and add_member (F-088)
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- under the lock (review4)
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  v_current := project_team_case(p_project)->'counted';                         -- the current members, under the lock (REQ-TEAM-08)
  if v_current ? p_user::text and jsonb_array_length(v_current) in (2, 3) then
    raise exception 'ERR_UNPROCESSABLE: [team:removal_lowers_case] This removal would lower the case the project''s current members make. Only the organization owner makes it, from the Organization screen.' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now() where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_member', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.remove_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid) TO service_role;

-- remove_member_by_owner
CREATE OR REPLACE FUNCTION public.remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member_by_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
  end if;
  perform 1 from projects where id = p_project for update;                       -- the lock remove_member takes (ADR-013 point 1)
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now() where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  return log_and_return(p_request_id, 'remove_member_by_owner', p_actor,
    jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user));
end $function$;
GRANT EXECUTE ON FUNCTION public.remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid) TO service_role;

-- remove_provider_key
CREATE OR REPLACE FUNCTION public.remove_provider_key(p_profile uuid, p_owner_kind text, p_owner_user uuid, p_cause text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_ok boolean; v_at timestamptz := now();
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_provider_key', p_actor); if v_resp is not null then return v_resp; end if;
  if p_owner_kind not in ('organization', 'member') or (p_owner_kind = 'organization') <> (p_owner_user is null)
     or p_cause not in ('removed_by_owner', 'removed_by_s') or (p_cause = 'removed_by_s' and p_owner_kind <> 'member') then
    raise exception 'ERR_UNPROCESSABLE: a removal names an organization slot with cause removed_by_owner, or a member slot with removed_by_owner or removed_by_s' using errcode = 'P0001';
  end if;
  v_ok := p_actor is not null and is_admitted(p_actor) and case
    when p_owner_kind = 'organization' then is_org_admin(p_actor)
    when p_cause = 'removed_by_owner' then p_owner_user = p_actor
    else is_org_admin(p_actor) end;
  if not v_ok then return jsonb_build_object('status', 'refused', 'reason', 'not_owner'); end if;
  perform provider_key_slot_lock(p_profile, p_owner_kind, p_owner_user);
  select id into v_id from provider_keys where profile_id = p_profile and owner_kind = p_owner_kind and owner_user is not distinct from p_owner_user;
  if v_id is null then
    v_resp := jsonb_build_object('status', 'none', 'state', 'none');
  else
    perform drop_provider_keys(array[v_id], p_cause, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', 'removed', 'state', 'removed', 'removed_at', v_at);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_provider_key', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.remove_provider_key(p_profile uuid, p_owner_kind text, p_owner_user uuid, p_cause text, p_actor uuid, p_request_id uuid) TO service_role;

-- replay
CREATE OR REPLACE FUNCTION public.replay(p_request_id uuid, p_op text, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_log record;
begin
  select operation, actor_id, response into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  if v_log.operation is distinct from p_op or v_log.actor_id is distinct from p_actor then
    raise exception 'ERR_CONFLICT: request id already used for another request' using errcode = 'P0001';
  end if;
  return v_log.response;
end $function$;
GRANT EXECUTE ON FUNCTION public.replay(p_request_id uuid, p_op text, p_actor uuid) TO service_role;

-- report_progress
CREATE OR REPLACE FUNCTION public.report_progress(p_package uuid, p_revision uuid, p_task_ref text, p_status text, p_note text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'report_progress', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_revision is not null and not exists (select 1 from package_revisions where id = p_revision and package_id = p_package) then
    raise exception 'ERR_NOT_FOUND: revision is not a revision of this package' using errcode = 'P0002';   -- 0109: never another package's trace
  end if;
  insert into progress_reports (package_id, revision_id, project_id, task_ref, status, note, created_by) values (p_package, p_revision, v_project, p_task_ref, p_status, p_note, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'report_progress', p_actor, jsonb_build_object('status', 'reported', 'report_id', v_id));
end $function$;
GRANT EXECUTE ON FUNCTION public.report_progress(p_package uuid, p_revision uuid, p_task_ref text, p_status text, p_note text, p_actor uuid, p_request_id uuid) TO service_role;

-- request_log_project
CREATE OR REPLACE FUNCTION public.request_log_project(r jsonb)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member_by_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
  end if;
  perform 1 from projects where id = p_project for update;                       -- the lock remove_member takes (ADR-013 point 1)
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now() where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  return log_and_return(p_request_id, 'remove_member_by_owner', p_actor,
    jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user));
end $function$;
GRANT EXECUTE ON FUNCTION public.remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid) TO service_role;

-- remove_provider_key
CREATE OR REPLACE FUNCTION public.remove_provider_key(p_profile uuid, p_owner_kind text, p_owner_user uuid, p_cause text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_ok boolean; v_at timestamptz := now();
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_provider_key', p_actor); if v_resp is not null then return v_resp; end if;
  if p_owner_kind not in ('organization', 'member') or (p_owner_kind = 'organization') <> (p_owner_user is null)
     or p_cause not in ('removed_by_owner', 'removed_by_s') or (p_cause = 'removed_by_s' and p_owner_kind <> 'member') then
    raise exception 'ERR_UNPROCESSABLE: a removal names an organization slot with cause removed_by_owner, or a member slot with removed_by_owner or removed_by_s' using errcode = 'P0001';
  end if;
  v_ok := p_actor is not null and is_admitted(p_actor) and case
    when p_owner_kind = 'organization' then is_org_admin(p_actor)
    when p_cause = 'removed_by_owner' then p_owner_user = p_actor
    else is_org_admin(p_actor) end;
  if not v_ok then return jsonb_build_object('status', 'refused', 'reason', 'not_owner'); end if;
  perform provider_key_slot_lock(p_profile, p_owner_kind, p_owner_user);
  select id into v_id from provider_keys where profile_id = p_profile and owner_kind = p_owner_kind and owner_user is not distinct from p_owner_user;
  if v_id is null then
    v_resp := jsonb_build_object('status', 'none', 'state', 'none');
  else
    perform drop_provider_keys(array[v_id], p_cause, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', 'removed', 'state', 'removed', 'removed_at', v_at);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_provider_key', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.remove_provider_key(p_profile uuid, p_owner_kind text, p_owner_user uuid, p_cause text, p_actor uuid, p_request_id uuid) TO service_role;

-- replay
CREATE OR REPLACE FUNCTION public.replay(p_request_id uuid, p_op text, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_log record;
begin
  select operation, actor_id, response into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  if v_log.operation is distinct from p_op or v_log.actor_id is distinct from p_actor then
    raise exception 'ERR_CONFLICT: request id already used for another request' using errcode = 'P0001';
  end if;
  return v_log.response;
end $function$;
GRANT EXECUTE ON FUNCTION public.replay(p_request_id uuid, p_op text, p_actor uuid) TO service_role;

-- report_progress
CREATE OR REPLACE FUNCTION public.report_progress(p_package uuid, p_revision uuid, p_task_ref text, p_status text, p_note text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'report_progress', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_revision is not null and not exists (select 1 from package_revisions where id = p_revision and package_id = p_package) then
    raise exception 'ERR_NOT_FOUND: revision is not a revision of this package' using errcode = 'P0002';   -- 0109: never another package's trace
  end if;
  insert into progress_reports (package_id, revision_id, project_id, task_ref, status, note, created_by) values (p_package, p_revision, v_project, p_task_ref, p_status, p_note, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'report_progress', p_actor, jsonb_build_object('status', 'reported', 'report_id', v_id));
end $function$;
GRANT EXECUTE ON FUNCTION public.report_progress(p_package uuid, p_revision uuid, p_task_ref text, p_status text, p_note text, p_actor uuid, p_request_id uuid) TO service_role;

-- request_log_project
CREATE OR REPLACE FUNCTION public.request_log_project(r jsonb)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.separation_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- 0132 (review L-2): S's test as set_full_separation asks it, admission included
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'required', coalesce((select required from separation_settings order by effective_from desc limit 1), false),
    'history', coalesce((select jsonb_agg(jsonb_build_object('required', h.required, 'effective_from', h.effective_from, 'set_by', u.email) order by h.effective_from desc)
                         from separation_settings h join users u on u.id = h.set_by), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.separation_view(p_actor uuid) TO service_role;

-- set_adapter_config
CREATE OR REPLACE FUNCTION public.set_adapter_config(p_project uuid, p_adapter text, p_enabled boolean, p_declared jsonb, p_actor uuid, p_request_id uuid, p_probe jsonb DEFAULT NULL::jsonb, p_adapter_version text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_gen integer; v_pin text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_adapter_config', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: only the designated approver manages project adapters (U-04)' using errcode = 'P0001'; end if;
  if p_adapter is null or p_adapter not in ('speckit', 'openspec') then raise exception 'ERR_UNPROCESSABLE: adapter must be speckit or openspec (catalog)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: enabled is required' using errcode = 'P0001'; end if;
  if p_declared is not null and jsonb_typeof(p_declared) <> 'object' then raise exception 'ERR_UNPROCESSABLE: declared must be an object' using errcode = 'P0001'; end if;
  if p_probe is not null and (jsonb_typeof(p_probe) <> 'object' or jsonb_typeof(p_probe->'compatible') <> 'boolean') then
    raise exception 'ERR_UNPROCESSABLE: probe must be an object with a boolean compatible' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_pin := adapter_config(p_project, p_adapter)->>'adapter_version';
  if v_pin is not null and p_adapter_version is not null and p_adapter_version <> v_pin then
    raise exception 'ERR_UNPROCESSABLE: % is pinned to adapter version %; changing it is a migration — dry-run first (REQ-ADP-06)', p_adapter, v_pin using errcode = 'P0001';
  end if;
  select coalesce(max(generation), 0) + 1 into v_gen from adapter_configs where project_id = p_project and adapter = p_adapter;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, p_enabled, coalesce(p_declared, '{}'::jsonb), p_probe, coalesce(v_pin, p_adapter_version), p_actor, p_request_id);
  return log_and_return(p_request_id, 'set_adapter_config', p_actor, jsonb_build_object('status', 'configured', 'project_id', p_project, 'adapter', p_adapter,
    'enabled', p_enabled, 'generation', v_gen, 'probe', p_probe, 'adapter_version', coalesce(v_pin, p_adapter_version)));
end $function$;
GRANT EXECUTE ON FUNCTION public.set_adapter_config(p_project uuid, p_adapter text, p_enabled boolean, p_declared jsonb, p_actor uuid, p_request_id uuid, p_probe jsonb, p_adapter_version text) TO service_role;

-- set_ai_pause
CREATE OR REPLACE FUNCTION public.set_ai_pause(p_project uuid, p_paused boolean, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_ai_pause', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into project_settings (project_id, ai_paused, paused_reason, updated_by) values (p_project, p_paused, p_reason, p_actor)
    on conflict (project_id) do update set ai_paused = excluded.ai_paused, paused_reason = excluded.paused_reason, updated_at = now(), updated_by = excluded.updated_by;
  if p_paused then perform expire_jobs(); end if;   -- REQ-AI-13: the project's queued requests end refused now (0105)
  v_resp := jsonb_build_object('status', case when p_paused then 'paused' else 'active' end, 'project_id', p_project);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_ai_pause', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_ai_pause(p_project uuid, p_paused boolean, p_reason text, p_actor uuid, p_request_id uuid) TO service_role;

-- set_assumption_status
CREATE OR REPLACE FUNCTION public.set_assumption_status(p_assumption uuid, p_status text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_assumption_status', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from assumptions where id = p_assumption;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status not in ('confirmed', 'retracted') then raise exception 'ERR_UNPROCESSABLE: status must be confirmed or retracted' using errcode = 'P0001'; end if;
  update assumptions set status = p_status,
    retracted_at = case when p_status = 'retracted' then coalesce(retracted_at, now()) end   -- 0085
    where id = p_assumption;
  v_resp := jsonb_build_object('status', p_status, 'assumption_id', p_assumption);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_assumption_status', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_assumption_status(p_assumption uuid, p_status text, p_actor uuid, p_request_id uuid) TO service_role;

-- set_authorization
CREATE OR REPLACE FUNCTION public.set_authorization(p_package uuid, p_state text, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_authorization', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160)
  if not is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_state not in ('active', 'paused') then raise exception 'ERR_UNPROCESSABLE: state must be active or paused' using errcode = 'P0001'; end if;
  insert into authorizations (package_id, project_id, state, reason, created_by) values (p_package, v_project, p_state, p_reason, p_actor);
  return log_and_return(p_request_id, 'set_authorization', p_actor, jsonb_build_object('status', p_state, 'package_id', p_package));
end $function$;
GRANT EXECUTE ON FUNCTION public.set_authorization(p_package uuid, p_state text, p_reason text, p_actor uuid, p_request_id uuid) TO service_role;

-- set_first_owner_email
CREATE OR REPLACE FUNCTION public.set_first_owner_email(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_prev text;
begin
  perform maintenance_guard();
  if length(v_email) > 320 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'ERR_UNPROCESSABLE: first owner email must be one address (name@domain)' using errcode = 'P0001';
  end if;
  lock table installation_settings in exclusive mode;   -- the same lock as first_owner: no change while a first sign-in decides
  select first_owner_email into v_prev from installation_settings where id = 1;
  if v_prev is not distinct from v_email then
    return jsonb_build_object('status', 'unchanged', 'first_owner_email', v_email);
  end if;
  -- closed for good once any S has ever existed (also one from before this migration, with no decision row: review low 4)
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then
    raise exception 'ERR_CONFLICT: the first-owner step is closed (an organization admin exists or existed, or was admitted by it)' using errcode = 'P0001';
  end if;
  insert into installation_settings (id, first_owner_email, updated_at) values (1, v_email, now())
    on conflict (id) do update set first_owner_email = excluded.first_owner_email, updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'set', 'first_owner_email', v_email);
end $function$;
GRANT EXECUTE ON FUNCTION public.set_first_owner_email(p_email text) TO service_role;

-- set_full_separation
CREATE OR REPLACE FUNCTION public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_current boolean; s separation_settings;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_full_separation', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
  end if;
  if p_required is null then raise exception 'ERR_UNPROCESSABLE: required must be true or false' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('team:separation', 0));   -- exclusive; the gates take it shared (ADR-013 point 1)
  v_current := coalesce((select required from separation_settings order by effective_from desc limit 1), false);
  if v_current = p_required then
    return jsonb_build_object('status', 'unchanged', 'required', p_required);   -- writes nothing (ADR-013 point 8)
  end if;
  insert into separation_settings (required, set_by, request_id) values (p_required, p_actor, p_request_id) returning * into s;
  return log_and_return(p_request_id, 'set_full_separation', p_actor,
    jsonb_build_object('status', 'set', 'required', s.required, 'effective_from', s.effective_from));
end $function$;
GRANT EXECUTE ON FUNCTION public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid) TO service_role;

-- set_maintenance
CREATE OR REPLACE FUNCTION public.set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; w maintenance_windows; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if;
  v_resp := replay(p_request_id, 'set_maintenance', p_actor); if v_resp is not null then return v_resp; end if;
  if p_active is null then raise exception 'ERR_UNPROCESSABLE: active must be true or false' using errcode = 'P0001'; end if;
  if p_active and v_reason is null then
    raise exception 'ERR_UNPROCESSABLE: a reason is required; it is shown to every user' using errcode = 'P0001';
  end if;
  lock table maintenance_windows in exclusive mode;
  select * into w from maintenance_windows where ended_at is null;
  if p_active then
    if found then
      v_resp := jsonb_build_object('status', 'unchanged', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at);
    else
      insert into maintenance_windows (reason, started_by) values (v_reason, p_actor) returning * into w;
      v_resp := jsonb_build_object('status', 'set', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at, 'started_by', w.started_by);
    end if;
  elsif not found then
    v_resp := jsonb_build_object('status', 'unchanged', 'active', false);
  else
    update maintenance_windows set ended_at = now(), ended_by = p_actor, end_reason = v_reason where id = w.id returning * into w;
    v_resp := jsonb_build_object('status', 'cleared', 'active', false, 'window_id', w.id, 'ended_at', w.ended_at, 'ended_by', w.ended_by);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_maintenance', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid) TO service_role;

-- set_member_keys
CREATE OR REPLACE FUNCTION public.set_member_keys(p_profile uuid, p_allowed boolean, p_statement_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_sha text := encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'); v_removed integer := 0; v_decision uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_member_keys', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    return jsonb_build_object('status', 'refused', 'reason', 'not_owner');   -- REQ-KEY-02: S only; nothing recorded
  end if;
  if p_allowed is null then raise exception 'ERR_UNPROCESSABLE: allowed must be true or false' using errcode = 'P0001'; end if;
  perform 1 from profiles where id = p_profile for update;   -- one decision at a time per profile
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if profile_key_provider(p_profile) is null then raise exception 'ERR_UNPROCESSABLE: member keys are for a cloud profile of the catalog (REQ-KEY-01)' using errcode = 'P0001'; end if;
  if p_allowed and p_statement_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: confirm the statement about members'' own provider accounts as currently shown; reload the page if it changed' using errcode = 'P0001';
  end if;
  if member_keys_allowed(p_profile) = p_allowed then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'allowed', p_allowed);
  else
    select email into v_email from users where id = p_actor;
    insert into installation_decisions (method, actor_id, email, request_id, profile_id, statement_sha256)
      values (case when p_allowed then 'member-keys-allowed' else 'member-keys-withdrawn' end, p_actor, v_email, p_request_id, p_profile,
              case when p_allowed then v_sha end) returning id into v_decision;
    if not p_allowed then   -- DEC-300: withdrawal removes every member key of the profile, in this transaction
      v_removed := drop_provider_keys(array(select id from provider_keys where profile_id = p_profile and owner_kind = 'member' order by id for update),
                                      'withdrawn', p_actor, p_request_id);
    end if;
    v_resp := jsonb_build_object('status', case when p_allowed then 'allowed' else 'withdrawn' end, 'profile_id', p_profile, 'allowed', p_allowed,
                                 'decision_id', v_decision, 'removed', v_removed, 'statement_sha256', case when p_allowed then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_member_keys', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_member_keys(p_profile uuid, p_allowed boolean, p_statement_sha256 text, p_actor uuid, p_request_id uuid) TO service_role;

-- set_notice_setting
CREATE OR REPLACE FUNCTION public.set_notice_setting(p_on boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_notice_setting', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'ERR_UNPROCESSABLE: on must be true or false' using errcode = 'P0001'; end if;
  select email_on into v_prev from person_notice_settings where user_id = p_actor for update;
  if coalesce(v_prev, true) = p_on then
    return log_and_return(p_request_id, 'set_notice_setting', p_actor, jsonb_build_object('status', 'unchanged', 'email_on', p_on));
  end if;
  insert into person_notice_settings (user_id, email_on, updated_at, request_id) values (p_actor, p_on, now(), p_request_id)
    on conflict (user_id) do update set email_on = excluded.email_on, updated_at = excluded.updated_at, request_id = excluded.request_id;
  return log_and_return(p_request_id, 'set_notice_setting', p_actor, jsonb_build_object('status', 'set', 'email_on', p_on));
end $function$;
GRANT EXECUTE ON FUNCTION public.set_notice_setting(p_on boolean, p_actor uuid, p_request_id uuid) TO service_role;

-- set_profile_enabled
CREATE OR REPLACE FUNCTION public.set_profile_enabled(p_profile uuid, p_enabled boolean, p_conditions_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev boolean; v_text text := profile_conditions(); v_sha text := encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex');
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_profile_enabled', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S enables or disables a profile (REQ-AI-01)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: enabled must be true or false' using errcode = 'P0001'; end if;
  select enabled into v_prev from profiles where id = p_profile for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if p_enabled and exists (select 1 from profiles where id = p_profile and evaluation_sha256 is null) then
    raise exception 'ERR_UNPROCESSABLE: this profile has no evaluation record; add it to the catalog with its evaluation (REQ-AI-03, AC-06)' using errcode = 'P0001';
  end if;
  if p_enabled and p_conditions_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: confirm the D-022 conditions as currently shown (no provider training, retention of 30 days or less) to enable a profile; reload the page if they changed' using errcode = 'P0001';
  end if;
  if v_prev = p_enabled then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'enabled', p_enabled);
  else
    perform set_config('sdd.profile_enable', 'on', true);   -- profile_enable_guard lets this update through
    update profiles set enabled = p_enabled where id = p_profile;
    perform set_config('sdd.profile_enable', '', true);
    if not p_enabled then perform expire_jobs(); end if;   -- REQ-AI-13: its queued requests end refused now (0105)
    insert into profile_enablements (profile_id, enabled, conditions, conditions_sha256, actor_id, request_id)
      values (p_profile, p_enabled, case when p_enabled then v_text end,
              case when p_enabled then v_sha end, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', case when p_enabled then 'enabled' else 'disabled' end, 'profile_id', p_profile, 'enabled', p_enabled,
                                 'conditions_sha256', case when p_enabled then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_profile_enabled', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_profile_enabled(p_profile uuid, p_enabled boolean, p_conditions_sha256 text, p_actor uuid, p_request_id uuid) TO service_role;

-- settle_job_reservation
CREATE OR REPLACE FUNCTION public.settle_job_reservation(p_job uuid, p_usage jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_paid boolean; v_cost numeric;
begin
  perform maintenance_guard();
  if not exists (select 1 from allowance_reservations where job_id = p_job and status = 'reserved') then return; end if;
  perform 1 from org_policy where id = 1 for update;                                -- serializes with reserve_allowance's count
  select coalesce(p.paid, false) into v_paid from inference_jobs j left join profiles p on p.id = j.profile_id where j.id = p_job;
  if jsonb_typeof(p_usage -> 'cost_usd') = 'number' and (p_usage ->> 'cost_usd')::numeric between -99999999 and 99999999 then
    v_cost := round((p_usage ->> 'cost_usd')::numeric, 4);
  end if;
  update allowance_reservations set status = case when v_paid then 'settled' else 'released' end,
         amount_usd = case when v_paid then amount_usd else 0 end,   -- bounded (review4 M4)
         reported_cost_usd = v_cost
   where job_id = p_job and status = 'reserved';
end $function$;
GRANT EXECUTE ON FUNCTION public.settle_job_reservation(p_job uuid, p_usage jsonb) TO service_role;

-- settle_reservation
CREATE OR REPLACE FUNCTION public.settle_reservation(p_reservation uuid, p_final_status text, p_actual_usd numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  select r into v_resp from replay(p_request_id, 'settle_reservation', p_actor) r where r is not null; if found then return v_resp; end if;
  if p_final_status not in ('settled', 'released') then raise exception 'ERR_UNPROCESSABLE: final status must be settled or released' using errcode = 'P0001'; end if;
  perform 1 from org_policy where id = 1 for update;
  update allowance_reservations set status = p_final_status, amount_usd = case when p_final_status = 'settled' then coalesce(p_actual_usd, amount_usd) else 0 end
    where id = p_reservation and status = 'reserved';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_resp := jsonb_build_object('status', p_final_status, 'reservation_id', p_reservation);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'settle_reservation', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.settle_reservation(p_reservation uuid, p_final_status text, p_actual_usd numeric, p_actor uuid, p_request_id uuid) TO service_role;

-- shell_handover_issue
CREATE OR REPLACE FUNCTION public.shell_handover_issue(p_user uuid, p_challenge text, p_code_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_expires timestamptz;
begin
  perform maintenance_guard();
  if not exists (select 1 from users where id = p_user) then return jsonb_build_object('status', 'refused', 'reason', 'no-user-row'); end if;
  delete from shell_handovers where expires_at < now() - interval '1 day';
  insert into shell_handovers (code_hash, challenge, user_id, expires_at)
    values (p_code_hash, p_challenge, p_user, now() + interval '60 seconds') returning expires_at into v_expires;
  return jsonb_build_object('status', 'issued', 'expires_at', v_expires);
end $function$;
GRANT EXECUTE ON FUNCTION public.shell_handover_issue(p_user uuid, p_challenge text, p_code_hash text) TO service_role;

-- shell_handover_state
CREATE OR REPLACE FUNCTION public.shell_handover_state(p_used_at timestamp with time zone, p_expires_at timestamp with time zone)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case when p_used_at is not null then 'used' when now() >= p_expires_at then 'lapsed' else 'open' end
$function$;

CREATE OR REPLACE FUNCTION public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_current boolean; s separation_settings;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_full_separation', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
  end if;
  if p_required is null then raise exception 'ERR_UNPROCESSABLE: required must be true or false' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('team:separation', 0));   -- exclusive; the gates take it shared (ADR-013 point 1)
  v_current := coalesce((select required from separation_settings order by effective_from desc limit 1), false);
  if v_current = p_required then
    return jsonb_build_object('status', 'unchanged', 'required', p_required);   -- writes nothing (ADR-013 point 8)
  end if;
  insert into separation_settings (required, set_by, request_id) values (p_required, p_actor, p_request_id) returning * into s;
  return log_and_return(p_request_id, 'set_full_separation', p_actor,
    jsonb_build_object('status', 'set', 'required', s.required, 'effective_from', s.effective_from));
end $function$;
GRANT EXECUTE ON FUNCTION public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid) TO service_role;

-- set_maintenance
CREATE OR REPLACE FUNCTION public.set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; w maintenance_windows; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if;
  v_resp := replay(p_request_id, 'set_maintenance', p_actor); if v_resp is not null then return v_resp; end if;
  if p_active is null then raise exception 'ERR_UNPROCESSABLE: active must be true or false' using errcode = 'P0001'; end if;
  if p_active and v_reason is null then
    raise exception 'ERR_UNPROCESSABLE: a reason is required; it is shown to every user' using errcode = 'P0001';
  end if;
  lock table maintenance_windows in exclusive mode;
  select * into w from maintenance_windows where ended_at is null;
  if p_active then
    if found then
      v_resp := jsonb_build_object('status', 'unchanged', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at);
    else
      insert into maintenance_windows (reason, started_by) values (v_reason, p_actor) returning * into w;
      v_resp := jsonb_build_object('status', 'set', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at, 'started_by', w.started_by);
    end if;
  elsif not found then
    v_resp := jsonb_build_object('status', 'unchanged', 'active', false);
  else
    update maintenance_windows set ended_at = now(), ended_by = p_actor, end_reason = v_reason where id = w.id returning * into w;
    v_resp := jsonb_build_object('status', 'cleared', 'active', false, 'window_id', w.id, 'ended_at', w.ended_at, 'ended_by', w.ended_by);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_maintenance', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid) TO service_role;

-- set_member_keys
CREATE OR REPLACE FUNCTION public.set_member_keys(p_profile uuid, p_allowed boolean, p_statement_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_sha text := encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'); v_removed integer := 0; v_decision uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_member_keys', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    return jsonb_build_object('status', 'refused', 'reason', 'not_owner');   -- REQ-KEY-02: S only; nothing recorded
  end if;
  if p_allowed is null then raise exception 'ERR_UNPROCESSABLE: allowed must be true or false' using errcode = 'P0001'; end if;
  perform 1 from profiles where id = p_profile for update;   -- one decision at a time per profile
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if profile_key_provider(p_profile) is null then raise exception 'ERR_UNPROCESSABLE: member keys are for a cloud profile of the catalog (REQ-KEY-01)' using errcode = 'P0001'; end if;
  if p_allowed and p_statement_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: confirm the statement about members'' own provider accounts as currently shown; reload the page if it changed' using errcode = 'P0001';
  end if;
  if member_keys_allowed(p_profile) = p_allowed then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'allowed', p_allowed);
  else
    select email into v_email from users where id = p_actor;
    insert into installation_decisions (method, actor_id, email, request_id, profile_id, statement_sha256)
      values (case when p_allowed then 'member-keys-allowed' else 'member-keys-withdrawn' end, p_actor, v_email, p_request_id, p_profile,
              case when p_allowed then v_sha end) returning id into v_decision;
    if not p_allowed then   -- DEC-300: withdrawal removes every member key of the profile, in this transaction
      v_removed := drop_provider_keys(array(select id from provider_keys where profile_id = p_profile and owner_kind = 'member' order by id for update),
                                      'withdrawn', p_actor, p_request_id);
    end if;
    v_resp := jsonb_build_object('status', case when p_allowed then 'allowed' else 'withdrawn' end, 'profile_id', p_profile, 'allowed', p_allowed,
                                 'decision_id', v_decision, 'removed', v_removed, 'statement_sha256', case when p_allowed then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_member_keys', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_member_keys(p_profile uuid, p_allowed boolean, p_statement_sha256 text, p_actor uuid, p_request_id uuid) TO service_role;

-- set_notice_setting
CREATE OR REPLACE FUNCTION public.set_notice_setting(p_on boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_notice_setting', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'ERR_UNPROCESSABLE: on must be true or false' using errcode = 'P0001'; end if;
  select email_on into v_prev from person_notice_settings where user_id = p_actor for update;
  if coalesce(v_prev, true) = p_on then
    return log_and_return(p_request_id, 'set_notice_setting', p_actor, jsonb_build_object('status', 'unchanged', 'email_on', p_on));
  end if;
  insert into person_notice_settings (user_id, email_on, updated_at, request_id) values (p_actor, p_on, now(), p_request_id)
    on conflict (user_id) do update set email_on = excluded.email_on, updated_at = excluded.updated_at, request_id = excluded.request_id;
  return log_and_return(p_request_id, 'set_notice_setting', p_actor, jsonb_build_object('status', 'set', 'email_on', p_on));
end $function$;
GRANT EXECUTE ON FUNCTION public.set_notice_setting(p_on boolean, p_actor uuid, p_request_id uuid) TO service_role;

-- set_profile_enabled
CREATE OR REPLACE FUNCTION public.set_profile_enabled(p_profile uuid, p_enabled boolean, p_conditions_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev boolean; v_text text := profile_conditions(); v_sha text := encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex');
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_profile_enabled', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S enables or disables a profile (REQ-AI-01)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: enabled must be true or false' using errcode = 'P0001'; end if;
  select enabled into v_prev from profiles where id = p_profile for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if p_enabled and exists (select 1 from profiles where id = p_profile and evaluation_sha256 is null) then
    raise exception 'ERR_UNPROCESSABLE: this profile has no evaluation record; add it to the catalog with its evaluation (REQ-AI-03, AC-06)' using errcode = 'P0001';
  end if;
  if p_enabled and p_conditions_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: confirm the D-022 conditions as currently shown (no provider training, retention of 30 days or less) to enable a profile; reload the page if they changed' using errcode = 'P0001';
  end if;
  if v_prev = p_enabled then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'enabled', p_enabled);
  else
    perform set_config('sdd.profile_enable', 'on', true);   -- profile_enable_guard lets this update through
    update profiles set enabled = p_enabled where id = p_profile;
    perform set_config('sdd.profile_enable', '', true);
    if not p_enabled then perform expire_jobs(); end if;   -- REQ-AI-13: its queued requests end refused now (0105)
    insert into profile_enablements (profile_id, enabled, conditions, conditions_sha256, actor_id, request_id)
      values (p_profile, p_enabled, case when p_enabled then v_text end,
              case when p_enabled then v_sha end, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', case when p_enabled then 'enabled' else 'disabled' end, 'profile_id', p_profile, 'enabled', p_enabled,
                                 'conditions_sha256', case when p_enabled then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_profile_enabled', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.set_profile_enabled(p_profile uuid, p_enabled boolean, p_conditions_sha256 text, p_actor uuid, p_request_id uuid) TO service_role;

-- settle_job_reservation
CREATE OR REPLACE FUNCTION public.settle_job_reservation(p_job uuid, p_usage jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_paid boolean; v_cost numeric;
begin
  perform maintenance_guard();
  if not exists (select 1 from allowance_reservations where job_id = p_job and status = 'reserved') then return; end if;
  perform 1 from org_policy where id = 1 for update;                                -- serializes with reserve_allowance's count
  select coalesce(p.paid, false) into v_paid from inference_jobs j left join profiles p on p.id = j.profile_id where j.id = p_job;
  if jsonb_typeof(p_usage -> 'cost_usd') = 'number' and (p_usage ->> 'cost_usd')::numeric between -99999999 and 99999999 then
    v_cost := round((p_usage ->> 'cost_usd')::numeric, 4);
  end if;
  update allowance_reservations set status = case when v_paid then 'settled' else 'released' end,
         amount_usd = case when v_paid then amount_usd else 0 end,   -- bounded (review4 M4)
         reported_cost_usd = v_cost
   where job_id = p_job and status = 'reserved';
end $function$;
GRANT EXECUTE ON FUNCTION public.settle_job_reservation(p_job uuid, p_usage jsonb) TO service_role;

-- settle_reservation
CREATE OR REPLACE FUNCTION public.settle_reservation(p_reservation uuid, p_final_status text, p_actual_usd numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  select r into v_resp from replay(p_request_id, 'settle_reservation', p_actor) r where r is not null; if found then return v_resp; end if;
  if p_final_status not in ('settled', 'released') then raise exception 'ERR_UNPROCESSABLE: final status must be settled or released' using errcode = 'P0001'; end if;
  perform 1 from org_policy where id = 1 for update;
  update allowance_reservations set status = p_final_status, amount_usd = case when p_final_status = 'settled' then coalesce(p_actual_usd, amount_usd) else 0 end
    where id = p_reservation and status = 'reserved';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_resp := jsonb_build_object('status', p_final_status, 'reservation_id', p_reservation);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'settle_reservation', p_actor, v_resp);
  return v_resp;
end $function$;
GRANT EXECUTE ON FUNCTION public.settle_reservation(p_reservation uuid, p_final_status text, p_actual_usd numeric, p_actor uuid, p_request_id uuid) TO service_role;

-- shell_handover_issue
CREATE OR REPLACE FUNCTION public.shell_handover_issue(p_user uuid, p_challenge text, p_code_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_expires timestamptz;
begin
  perform maintenance_guard();
  if not exists (select 1 from users where id = p_user) then return jsonb_build_object('status', 'refused', 'reason', 'no-user-row'); end if;
  delete from shell_handovers where expires_at < now() - interval '1 day';
  insert into shell_handovers (code_hash, challenge, user_id, expires_at)
    values (p_code_hash, p_challenge, p_user, now() + interval '60 seconds') returning expires_at into v_expires;
  return jsonb_build_object('status', 'issued', 'expires_at', v_expires);
end $function$;
GRANT EXECUTE ON FUNCTION public.shell_handover_issue(p_user uuid, p_challenge text, p_code_hash text) TO service_role;

-- shell_handover_state
CREATE OR REPLACE FUNCTION public.shell_handover_state(p_used_at timestamp with time zone, p_expires_at timestamp with time zone)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case when p_used_at is not null then 'used' when now() >= p_expires_at then 'lapsed' else 'open' end
$function$;

create function trace_label_names(p_revision uuid, p_actor uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path = public
as $$
  with labels as (select l from jsonb_path_query(trace_revision(p_revision, p_actor), 'lax $.**.team_label ? (@.type() == "object")') l),
       ids as (select jsonb_array_elements_text(l->'assessed_by') id from labels where jsonb_typeof(l->'assessed_by') = 'array'
               union select jsonb_array_elements_text(l->'reviewed_by') from labels where jsonb_typeof(l->'reviewed_by') = 'array')
  select coalesce(jsonb_object_agg(u.id, u.email), '{}'::jsonb) from users u where u.id::text in (select id from ids);
$$;
revoke all on function trace_label_names(uuid, uuid) from public, anon, authenticated;
grant execute on function trace_label_names(uuid, uuid) to service_role;
