-- CyberOS SDD — schema v0, part 125: Gate 1 by team size and the label (T-TEAM01-03; spec v0.15 §23 REQ-TEAM-02, REQ-TEAM-03,
-- REQ-TEAM-06, AC-TEAM-01, AC-TEAM-02, AC-TEAM-04 and AC-TEAM-06 (Gate 1 parts), AC-80 (journal); ADR-013 points 1, 2 and 6; plan
-- §21 and §6 rows TEAM-01, TEAM-02, TEAM-04, TEAM-06 and 80; DEC-314 Q6).
--
-- decisions.team_label  the label a gate verdict records, in the verdict's own insert: {case, counted, full_separation_required,
--                       independent_review_id, assessed_by, reviewed_by}. The check is `team_label is null or (shape)`: exactly those
--                       six keys, case one of the three, counted, assessed_by and reviewed_by arrays of ids, full_separation_required
--                       a boolean, independent_review_id an id or null. Added NOT VALID (every existing row is null). A check cannot
--                       read overrides, so "a one-person verdict names its independent review or a C-11 override" is the gate's: it
--                       writes the label in the verdict's insert and never null. Earlier verdicts and bootstrap_load's rows (its
--                       inserts name their columns) keep null. decisions_immutable is a row trigger with no column list, unchanged.
-- gate1_approve         the snapshot's definition (signature, grants, every check, its order and wording), plus: after its existing
--                       locks, the advisory transaction lock `team:separation` in shared mode (set_full_separation takes it
--                       exclusive, 0122) and team_case(package). Case one: in place of the own-contribution review check,
--                       independent_review_ok('revision', revision, digest) or a cited C-11 override, else
--                       [team:independent_review_missing]. Case two: the present check, and when the review is required, none is
--                       recorded and the counted person who is not the approver is not a current member,
--                       [team:other_person_not_member], naming the approver adding them, and S first when their admission was
--                       ended (users.admitted_at null, end_admission, 0116). Case full: unchanged. The label: the case, counted
--                       and the setting from team_case; independent_review_id the review counted in case one (null when a C-11
--                       override stood in: the decision's override_id names it); assessed_by [] at Gate 1; reviewed_by the
--                       reviewers of the exact digest the gate counted in case two (the approver contributed), else [].
-- Gate 2 (gate2_accept) is T-TEAM01-04 and still writes a null label until then.

alter table decisions add column team_label jsonb;
alter table decisions add constraint decisions_team_label_shape check (team_label is null or (
  jsonb_typeof(team_label) = 'object'
  and team_label ?& array['case', 'counted', 'full_separation_required', 'independent_review_id', 'assessed_by', 'reviewed_by']
  and team_label - array['case', 'counted', 'full_separation_required', 'independent_review_id', 'assessed_by', 'reviewed_by'] = '{}'::jsonb
  and team_label->>'case' in ('one', 'two', 'full')
  and jsonb_typeof(team_label->'full_separation_required') = 'boolean'
  and jsonb_typeof(team_label->'counted') = 'array'
  and jsonb_typeof(team_label->'assessed_by') = 'array'
  and jsonb_typeof(team_label->'reviewed_by') = 'array'
  and (jsonb_typeof(team_label->'independent_review_id') = 'null'
       or (jsonb_typeof(team_label->'independent_review_id') = 'string'
           and team_label->>'independent_review_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
  and not jsonb_path_exists(team_label, '$.counted[*] ? (@.type() != "string" || !(@ like_regex "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"))')
  and not jsonb_path_exists(team_label, '$.assessed_by[*] ? (@.type() != "string" || !(@ like_regex "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"))')
  and not jsonb_path_exists(team_label, '$.reviewed_by[*] ? (@.type() != "string" || !(@ like_regex "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"))')
)) not valid;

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
  if v_case->>'case' = 'one' then
    v_ir := independent_review_ok('revision', p_revision, v_sha);
    if v_ir is null and v_rule is distinct from 'C-11' then
      raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001';
    end if;
  elsif exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor)
     and not exists (select 1 from reviews rv where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor)
     and v_rule is distinct from 'C-11' then
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it.
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(v_project, v_other) then
        if not is_admitted(v_other) then
          raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member: the organization owner (S) admits them again, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
        end if;
        raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member: the approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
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
