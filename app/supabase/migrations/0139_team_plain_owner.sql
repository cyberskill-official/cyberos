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

create function trace_label_names(p_revision uuid, p_actor uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path = public
as $$
  -- the two places the trace carries a label, exactly: never a team_label an author wrote into the revision's content (review L-2)
  with t as (select trace_revision(p_revision, p_actor) as j),
       labels as (select l from t, jsonb_path_query(t.j, 'lax $.decisions[*].team_label ? (@.type() == "object")') l
                  union all select l from t, jsonb_path_query(t.j, 'lax $.deliveries[*].submissions[*].decision.team_label ? (@.type() == "object")') l),
       ids as (select jsonb_array_elements_text(l->'assessed_by') id from labels where jsonb_typeof(l->'assessed_by') = 'array'
               union select jsonb_array_elements_text(l->'reviewed_by') from labels where jsonb_typeof(l->'reviewed_by') = 'array')
  select coalesce(jsonb_object_agg(u.id, u.email), '{}'::jsonb) from users u where u.id::text in (select id from ids);
$$;
revoke all on function trace_label_names(uuid, uuid) from public, anon, authenticated;
grant execute on function trace_label_names(uuid, uuid) to service_role;
