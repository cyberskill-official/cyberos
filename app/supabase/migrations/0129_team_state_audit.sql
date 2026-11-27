-- CyberOS SDD — schema v0, part 129: the state audit's fixes for SDD-TEAM-01 (T-TEAM01-08; audit of 992e423ba: M-1, M-2, M-3,
-- L-2; spec v0.15 §23 REQ-TEAM-03, REQ-TEAM-04, REQ-TEAM-09, REQ-TEAM-10; ADR-013 points 3 and 5; DEC-248 clauses 1 to 4; DEC-314
-- Q6). Signatures and grants of the patched functions are unchanged; on full separation every check, order and wording stays.
--
-- proof_write_rule          new: who may record a proof of a run now (ADR-013 point 3's write-time case: that of the packages whose
--                           latest undecided delivery version names the run, else the current members'; team_actor_allowed under it
--                           in one and two people; in full separation only the run's creator refused, as record_proof did). One rule
--                           for record_proof, delivery_view (can_prove) and resume_view (the proof item) (M-1).
-- record_proof              asks proof_write_rule in place of its own derivation; refusals and their order unchanged (M-1).
-- delivery_view, resume_view offer the proof control by proof_write_rule; in full separation, as before, only to the current evidence
--                           reviewer; the proof shown and the proof awaited follow the version's case as before (M-1).
-- gate1_approve, gate2_accept  other_person_not_member: the declared sentence, then the declared clearing variant, S first when the
--                           other person's admission was ended (M-2, M-3).
-- remove_member             removal_lowers_case: the declared sentence first (M-2).
-- remove_member_by_owner, set_full_separation  not_owner: the declared sentence (M-2).
-- record_independent_review takes the project lock (no key update) the gates take before its approver check (L-2).

create or replace function proof_write_rule(p_run uuid, p_actor uuid) returns jsonb
 language plpgsql stable security definer set search_path = public as $$
declare v_project uuid; v_creator uuid; v_cases text[]; v_case text; v_sub uuid;
begin
  select project_id, created_by into v_project, v_creator from run_manifests where id = p_run;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  select array_agg(distinct team_case(s.package_id)->>'case'), (array_agg(s.id order by s.created_at desc, s.id))[1] into v_cases, v_sub
    from submission_runs sr join submissions s on s.id = sr.submission_id
   where sr.run_manifest_id = p_run
     and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
     and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2);
  if cardinality(v_cases) = 1 then v_case := v_cases[1];
  else v_case := project_team_case(v_project)->>'case'; v_sub := null;   -- none, or in different cases: the current members' case
  end if;
  return jsonb_build_object('case', v_case, 'submission', v_sub, 'refusal',
    case when v_case <> 'full' then team_actor_allowed(v_sub, p_actor, 'prove', p_run)   -- one and two people: the run's creator allowed
         when p_actor = v_creator then 'creator' end);                                     -- full separation as written
end $$;
revoke execute on function proof_write_rule(uuid, uuid) from public, anon, authenticated;
grant execute on function proof_write_rule(uuid, uuid) to service_role;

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
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0121)
  v_case := team_case(v_package);                                                -- the case, read under the locks (REQ-TEAM-02, 0124)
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
  -- Overridable process condition 2: the own-contribution review (C-11, AC-10), by the package's case (REQ-TEAM-03, 0124).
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
          raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner (S) admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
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
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0121)
  v_case := team_case(s.package_id);                                             -- the case, read under the locks (REQ-TEAM-02, 0125)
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
  -- The own-contribution review (C-11), by the package's case (REQ-TEAM-03, ADR-013 point 4; 0125). One person: the independent
  -- review of the exact version, or a cited C-11 override, in place of approver_contributed_to/own_review_present.
  if v_case->>'case' = 'one' then
    v_ir := independent_review_ok('delivery', p_submission, s.content_sha256);
    if v_ir is null and v_rule is distinct from 'C-11' then
      raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001';
    end if;
  elsif v_rule is distinct from 'C-11' and approver_contributed_to(p_submission)
     and not own_review_present(p_submission) then   -- 0109: the acting approver is the current approver here
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it (as at Gate 1).
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(s.project_id, v_other) then
        if not is_admitted(v_other) then
          raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner (S) admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001';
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

  -- The label (REQ-TEAM-06, 0125): two people, who assessed (the latest assessment of each criterion) and, when the approver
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
    raise exception 'ERR_UNPROCESSABLE: [team:removal_lowers_case] This removal would lower the case the project''s current members make. Only the organization owner (S) makes it, from the Organization screen.' using errcode = 'P0001';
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
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner (S) may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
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
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner (S) may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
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
  -- 0129 (state audit M-1; REQ-TEAM-04, ADR-013 point 3): who may prove this run now, the one rule delivery_view (can_prove) and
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

CREATE OR REPLACE FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v record; v_case text;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_case := team_case(v.package_id)->>'case';   -- 0125: the proof shown and the proof control follow the package's case
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor),
    'team_case', team_case(v.package_id)->>'case',   -- 0122 (REQ-TEAM-05): the package's case
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', ei.id, 'criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'can_resolve', is_current_approver(fi.project_id, p_actor) or fi.raised_by = p_actor,
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0122 (AC-81)
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope, 'rationale', d.rationale,
                          'team_label', team_label_view(d.id)) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'generated_scope', delivery_generated_scope(s.id, cr.counted),
        'assessment_refusal', assessment_refusal(s.id, p_actor),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers_unscoped(s.id) || sb.blockers,   -- 0081: scope_blockers once per version
        'scope_blockers', sb.blockers,
        'runs', coalesce((select jsonb_agg(sr.run_manifest_id order by sr.run_manifest_id) from submission_runs sr where sr.submission_id = s.id), '[]'::jsonb),
        -- 0107 (REQ-J05-08, AC-61): each run this version names, its proof by the evidence reviewer of that time, and whether this actor
        -- is offered the proof control (the current evidence reviewer, not the run's creator, while the run awaits a proof)
        'named_runs', coalesce((select jsonb_agg(jsonb_build_object('id', rm.id, 'kind', rm.kind, 'output_commit', rm.output_commit,
                          'recorded_by', (select email from users where id = rm.created_by),
                          'proof', (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at)
                                    from proofs pf where pf.id = rp.proof_id),
                          -- 0129 (state audit M-1): offered as record_proof allows, by proof_write_rule; full separation as written (the current
                          -- evidence reviewer, not the run's creator)
                          'can_prove', rp.proof_id is null and pw.r->>'refusal' is null
                                       and (pw.r->>'case' <> 'full' or is_current_evidence_reviewer(v.project_id, p_actor))) order by rm.created_at, rm.id)
                          -- 0125 (REQ-TEAM-04): full separation, run_reviewer_proof (the creator's proof skipped); one and two people, counted_proof
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id
                          cross join lateral (select case when v_case = 'full' then run_reviewer_proof(rm.id) else counted_proof(rm.id, s.id) end as proof_id) rp
                          cross join lateral (select proof_write_rule(rm.id, p_actor) as r) pw
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.resume_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_projects jsonb; v_admission jsonb;
begin
  select coalesce(jsonb_agg(item order by name), '[]'::jsonb) into v_projects from (
    select p.name, jsonb_build_object(
      'project_id', p.id,
      'name', p.name,
      'is_approver', is_current_approver(p.id, p_actor),
      'waiting', coalesce((select jsonb_agg(w order by w->>'at' desc nulls last) from (
        -- approver: ready revisions without a Gate 1 decision; one with an unresolved blocking finding is blocked, not ready (0084, AC-47)
        select case when ub.n > 0
                 then jsonb_build_object('kind', 'blocked', 'label', 'Blocked — ' || ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end
                        || ' (the raiser or you resolve each): ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
                        'detail', ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end || '; the raiser or you resolve each')
                 else jsonb_build_object('kind', 'decide', 'label', 'Ready for your Gate 1 decision: ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
                        'team_case', team_case(pk.id)->>'case') end as w   -- 0126 (REQ-TEAM-06): the case Gate 1 will apply
          from package_revisions r join packages pk on pk.id = r.package_id
          cross join lateral (select unresolved_blocking_findings(r.id, r.content_sha256) as n) ub
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: reviews recorded on those revisions
        select jsonb_build_object('kind', 'review_recorded', 'label', 'Review recorded by ' || u.email || ' on ' || pk.title || ' — revision #' || r.rev
               || ' (blocking findings: ' || rv.blocking_count || ')',
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', rv.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'by ' || u.email || ', blocking findings: ' || rv.blocking_count)
          from reviews rv join package_revisions r on r.id = rv.revision_id join packages pk on pk.id = r.package_id join users u on u.id = rv.reviewer_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: paused packages
        select jsonb_build_object('kind', 'paused', 'label', 'Paused: ' || pk.title, 'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(a.created_at) from authorizations a where a.package_id = pk.id), 'subject', pk.title, 'package', pk.title, 'detail', null)
          from packages pk
         where pk.project_id = p.id and is_current_approver(p.id, p_actor) and current_authorization(pk.id) = 'paused'
        union all
        -- reviewer: ready revisions the current approver contributed to, with no review yet (C-11)
        select jsonb_build_object('kind', 'review_needed', 'label', 'Review needed (approver contributed): ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)   -- 0109
           and exists (select 1 from contributions c join approver_assignments aa on aa.user_id = c.human_id and aa.project_id = p.id and aa.effective_to is null
                        where c.revision_id = r.id)
           and not exists (select 1 from reviews rv where rv.revision_id = r.id)
        union all
        -- approver: latest submissions ready for a Gate 2 decision (current revision, no acceptance blocker, review present if required)
        select jsonb_build_object('kind', 'accept', 'label', 'Ready for your Gate 2 decision: ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', null,
               'team_case', tc.c)   -- 0126 (REQ-TEAM-06): the case Gate 2 will apply
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select team_case(s.package_id)->>'case' as c) tc
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           -- 0126 (REQ-TEAM-03): one person, the independent review of the exact version in place of the own-work review (0109)
           and case when tc.c = 'one' then independent_review_ok('delivery', s.id, s.content_sha256) is not null
                    else (not approver_contributed_to(s.id) or own_review_present(s.id)) end
        union all
        -- reviewer: latest submissions the approver contributed to, with no review yet (C-11 at Gate 2)
        select jsonb_build_object('kind', 'delivery_review_needed', 'label', 'Delivery review needed (approver contributed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
         where s.project_id = p.id and not is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and approver_contributed_to(s.id)
           and not own_review_present(s.id)   -- 0109
        union all
        -- evidence reviewer: latest undecided submissions this actor may assess with a criterion not yet assessed (0084, AC-47)
        select jsonb_build_object('kind', 'assess', 'label', 'Awaiting your assessment (' || ua.n || ' of ' || cardinality(revision_criteria(s.revision_id))
               || ' criteria not assessed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', ua.n || ' of ' || cardinality(revision_criteria(s.revision_id)) || ' criteria not assessed')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select count(*)::integer as n from unnest(revision_criteria(s.revision_id)) c
                               where not exists (select 1 from assessments a where a.submission_id = s.id and a.criterion_id = c)) ua
         -- 0125 (REQ-J01-05, REQ-TEAM-04): on a one-person package the approver records them; assessment_refusal applies the case
         where s.project_id = p.id and (is_current_evidence_reviewer(p.id, p_actor) or team_case(s.package_id)->>'case' = 'one')
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and assessment_refusal(s.id, p_actor) is null and ua.n > 0
        union all
        -- evidence reviewer: runs the latest version of a delivery names while that version has no Gate 2 decision, with no proof by the
        -- evidence reviewer of that time, not created by this actor; the item opens that delivery page (0107, REQ-J05-08, AC-61)
        select jsonb_build_object('kind', 'proof', 'label', 'Run awaiting a proof: ' || rm.kind || ' run ' || left(rm.id::text, 8)
               || coalesce(' for ' || rm.output_commit, '') || ' — ' || nd.title || ' — version ' || nd.version,
               'href', '/projects/' || p.id || '/packages/' || nd.package_id || '/deliveries/' || nd.delivery_id, 'at', rm.created_at,
               'subject', nd.title || ' — version ' || nd.version, 'package', (select x.title from packages x where x.id = nd.package_id),
               'detail', rm.kind || ' run ' || left(rm.id::text, 8) || coalesce(' for ' || rm.output_commit, ''))
          from run_manifests rm
          cross join lateral (select s.id as submission_id, s.package_id, s.delivery_id, s.version, dl.title
                                from submission_runs sr join submissions s on s.id = sr.submission_id join deliveries dl on dl.id = s.delivery_id
                               where sr.run_manifest_id = rm.id
                                 and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                                 and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                               order by s.created_at desc limit 1) nd
          cross join lateral (select team_case(nd.package_id)->>'case' as c) tc
          cross join lateral (select proof_write_rule(rm.id, p_actor) as r) pw
         -- 0125 (REQ-J01-05, REQ-TEAM-04): full separation as written; one and two people, whoever the case lets prove, until the proof
         -- counted_proof counts exists. 0129 (state audit M-1): who may prove is record_proof's rule (proof_write_rule); full separation
         -- as written (the current evidence reviewer, not the run's creator); the proof awaited by the version's case, as before
         where rm.project_id = p.id
           and pw.r->>'refusal' is null and (pw.r->>'case' <> 'full' or is_current_evidence_reviewer(p.id, p_actor))
           and case when tc.c = 'full' then run_reviewer_proof(rm.id) is null else counted_proof(rm.id, nd.submission_id) is null end
        union all
        -- submitter: the latest assessment of each criterion on the latest undecided version of their deliveries (0084, AC-47)
        select jsonb_build_object('kind', 'assessment', 'label', 'Assessment on ' || dl.title || ' — version ' || s.version || ', ' || a.criterion_id || ': '
               || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', a.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', a.criterion_id || ': ' || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          join lateral (select distinct on (x.criterion_id) x.* from assessments x where x.submission_id = s.id order by x.criterion_id, x.version desc) a on true
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- submitter: findings on the latest undecided version of their deliveries, with their status (0084, AC-47)
        select jsonb_build_object('kind', 'finding', 'label', 'Finding F-' || f.seq || ' (' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ') on '
               || dl.title || ' — version ' || s.version || ': ' || left(f.text, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', f.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', 'F-' || f.seq || ', ' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ': ' || left(f.text, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id join findings f on f.submission_id = s.id
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- member: the current open question of each open conversation they started
        select jsonb_build_object('kind', 'question', 'label', 'Open question: ' || left(q.text, 120),
               'href', '/projects/' || p.id || '/discovery/' || cv.id, 'at', q.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', left(q.text, 120))
          from conversations cv
          join lateral (select * from questions q where q.conversation_id = cv.id and q.status = 'open' order by q.seq limit 1) q on true
         where cv.project_id = p.id and cv.status = 'open' and cv.created_by = p_actor
        union all
        -- member: conflict versions they authored that no later save of theirs on that draft has reconciled
        select jsonb_build_object('kind', 'conflict', 'label', 'Save conflict to reconcile: ' || d.title,
               'href', '/projects/' || p.id || '/drafts/' || d.id, 'at', dv.created_at, 'subject', d.title, 'package', null, 'detail', null)
          from draft_versions dv join drafts d on d.id = dv.draft_id
         where dv.project_id = p.id and dv.kind = 'conflict' and dv.created_by = p_actor
           and not exists (select 1 from draft_versions a where a.draft_id = dv.draft_id and a.kind = 'accepted'
                            and a.created_by = p_actor and a.created_at > dv.created_at)
        union all
        -- member: proposals not yet applied (theirs, or in conversations they started)
        select jsonb_build_object('kind', 'proposal', 'label', 'Proposal not applied (' || pr.status || ')',
               'href', '/projects/' || p.id || '/discovery/' || pr.conversation_id, 'at', pr.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', pr.status)
          from proposals pr join conversations cv on cv.id = pr.conversation_id
         where pr.project_id = p.id and pr.status in ('proposed', 'conflicted')
           and (pr.created_by = p_actor or cv.created_by = p_actor)
        union all
        -- member: readiness blockers on draft revisions they created or contributed to
        select jsonb_build_object('kind', 'blockers', 'label', 'Readiness blockers (' || jsonb_array_length(readiness_blockers(r.content, r.id)) || '): '
               || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
               'detail', jsonb_array_length(readiness_blockers(r.content, r.id)) || ' readiness blocker' || case when jsonb_array_length(readiness_blockers(r.content, r.id)) = 1 then '' else 's' end)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'draft' and not revision_out_of_date(r.id)   -- 0109
           and (r.created_by = p_actor or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = p_actor))
           and jsonb_array_length(readiness_blockers(r.content, r.id)) > 0
      ) items), '[]'::jsonb),
      -- member (REQ-J01-06, 0112): each package whose external work is allowed and whose current approved revision has no delivery yet,
      -- as work to hand off or deliver; a separate list, so the items above are as they were
      'in_progress', coalesce((select jsonb_agg(jsonb_build_object('kind', 'deliver', 'label', 'Approved, no delivery yet: ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(d.decided_at) from decisions d where d.revision_id = r.id and d.gate = 1),
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null) order by pk.title)
          from packages pk join package_revisions r on r.id = pk.current_approved_revision
         where pk.project_id = p.id and current_authorization(pk.id) = 'active'
           and not exists (select 1 from submissions s where s.package_id = pk.id and s.revision_id = pk.current_approved_revision)), '[]'::jsonb),
      -- each last action links to the record it acted on (0084, REQ-J01-05)
      'recent', coalesce((select jsonb_agg(jsonb_build_object('operation', l.operation, 'at', l.created_at, 'href', record_href(p.id, l.response)) order by l.created_at desc)
                 from (select operation, created_at, response from request_log
                        where actor_id = p_actor and project_id = p.id order by created_at desc limit 5) l), '[]'::jsonb)
    ) as item
    from projects p
    where is_current_member(p.id, p_actor)
  ) s;

  -- S (organization admin): signed-in users not yet admitted. Administration data only — no project content (§3).
  if is_org_admin(p_actor) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at,
                    'subject', email, 'package', null, 'detail', null)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission);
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
  -- 0129 (state audit L-2): the project lock the gates take (no key update), so the approver check is ordered against appoint_approver (F-089)
  perform 1 from projects where id = v_project for no key update;
  perform 1 from packages where id = v_package for share;   -- ordered with a gate deciding this package (ADR-013 point 5; F-089)
  if not is_current_approver(v_project, p_actor) then
    raise exception 'ERR_FORBIDDEN: only the project approver records an independent review' using errcode = 'P0001';
  end if;
  if team_case(v_package)->>'case' <> 'one' then
    raise exception 'ERR_UNPROCESSABLE: [team:not_one_person_case] This is only for a package whose case is one person.' using errcode = 'P0001';
  end if;
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_subject] The independent review does not name this subject''s current digest.' using errcode = 'P0001';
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
