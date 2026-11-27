-- CyberOS SDD — schema v0, part 132: the agent review's round 1 fixes for SDD-TEAM-01 (review of 2bf54f909: H-1, M-1, M-2, L-2;
-- spec v0.15 §23 REQ-TEAM-03, REQ-TEAM-04, REQ-TEAM-05; ADR-013 points 3 and 4; DEC-248 clause 2). Signatures and grants of the
-- patched functions are unchanged; on full separation every check, order, wording and gate outcome stays.
--
-- review_condition_met   new: whether the own-contribution review condition (C-11) holds on a subject's current digest, by the
--                        package's case: one person, independent_review_ok on the exact digest; otherwise today's rule (Gate 1: the
--                        actor contributed and no review by another member on the digest; Gate 2: approver_contributed_to and not
--                        own_review_present). An override is not part of it. One function for the gates and the screens (H-1, M-1).
-- gate1_approve, gate2_accept  ask review_condition_met in place of their own derivation; refusals, wording and order unchanged.
-- delivery_view, revision_view  return review_condition_met (per version; per revision), so the screens follow the gate's case.
-- delivery_view          the proof shown is the proof Gate 2 counts, counted_proof, in every case (M-2); the proof control is offered
--                        as before (full separation: while run_reviewer_proof has none, AC-61; otherwise while counted_proof has none).
-- separation_view        S's test as set_full_separation asks it (admission included), refused [team:not_owner] (L-2).

create or replace function review_condition_met(p_kind text, p_subject uuid, p_actor uuid, p_case text) returns boolean
 language plpgsql stable security definer set search_path = public as $$
declare v_sha text;
begin
  if p_kind = 'revision' then
    select content_sha256 into v_sha from package_revisions where id = p_subject;
    if not found then return false; end if;
    if p_case = 'one' then return independent_review_ok('revision', p_subject, v_sha) is not null; end if;
    return not (exists (select 1 from contributions where revision_id = p_subject and human_id = p_actor)
                and not exists (select 1 from reviews rv where rv.revision_id = p_subject and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor));
  elsif p_kind = 'delivery' then
    select content_sha256 into v_sha from submissions where id = p_subject;
    if not found then return false; end if;
    if p_case = 'one' then return independent_review_ok('delivery', p_subject, v_sha) is not null; end if;
    return not (approver_contributed_to(p_subject) and not own_review_present(p_subject));   -- 0109: the current approver's
  end if;
  return false;
end $$;
revoke execute on function review_condition_met(text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function review_condition_met(text, uuid, uuid, text) to service_role;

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
GRANT EXECUTE ON FUNCTION public.gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_rationale text) TO service_role;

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
  v_case := team_case(v.package_id)->>'case';   -- 0126: the proof shown and the proof control follow the package's case
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor),
    'team_case', team_case(v.package_id)->>'case',   -- 0123 (REQ-TEAM-05): the package's case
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
        'review_condition_met', review_condition_met('delivery', s.id, p_actor, v_case),   -- 0132 (H-1): the gate's condition, by its case
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0123 (AC-81)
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
                          -- 0130 (state audit M-1): offered as record_proof allows, by proof_write_rule; full separation as written (the current
                          -- evidence reviewer, not the run's creator)
                          'can_prove', rp.awaited is null and pw.r->>'refusal' is null
                                       and (pw.r->>'case' <> 'full' or is_current_evidence_reviewer(v.project_id, p_actor))) order by rm.created_at, rm.id)
                          -- 0126 (REQ-TEAM-04): full separation, run_reviewer_proof (the creator's proof skipped); one and two people, counted_proof
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id
                          -- 0132 (review M-2): the proof shown is the one Gate 2 counts, in every case; the proof awaited as before
                          cross join lateral (select cp.id as proof_id, case when v_case = 'full' then run_reviewer_proof(rm.id) else cp.id end as awaited
                                                from (select counted_proof(rm.id, s.id) as id) cp) rp
                          cross join lateral (select proof_write_rule(rm.id, p_actor) as r) pw
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.revision_view(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_package uuid; v_content jsonb;
begin
  select project_id, package_id, content into v_project, v_package, v_content from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'revision', (select jsonb_build_object('id', id, 'package_id', package_id, 'project_id', project_id, 'rev', rev, 'status', status, 'predecessor_id', predecessor_id, 'content_sha256', content_sha256, 'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by, 'out_of_date', revision_out_of_date(id)) from package_revisions where id = p_revision),
    'content', v_content,
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'actor_contributed', exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor),
    'review_condition_met', review_condition_met('revision', p_revision, p_actor, team_case(v_package)->>'case'),   -- 0132 (M-1): the gate's condition
    'readiness_blockers', readiness_blockers(v_content, p_revision),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', rv.id, 'reviewer_id', rv.reviewer_id, 'examined', rv.examined, 'findings', rv.findings, 'blocking_count', rv.blocking_count, 'subject_sha256', rv.subject_sha256, 'at', rv.created_at,
        -- 0083 (REQ-J03-06): the review's findings, each with its resolution and whether this viewer may resolve it
        'items', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'severity', f.severity, 'text', f.body,
                   'can_resolve', is_current_approver(v_project, p_actor) or rv.reviewer_id = p_actor,
                   'resolution', (select jsonb_build_object('text', x.resolution, 'by', (select email from users where id = x.actor_id), 'at', x.created_at)
                                    from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)) order by f.seq)
                   from review_findings_of(rv.id) f), '[]'::jsonb)) order by rv.created_at) from reviews rv where rv.revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id), 'rationale', rationale,
                    'team_label', team_label_view(id))) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    -- 0123 (REQ-TEAM-05, AC-81): the package's case and this revision's independent reviews
    'team_case', team_case(v_package)->>'case',
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.revision_view(p_revision uuid, p_actor uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.separation_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- 0132 (review L-2): S's test as set_full_separation asks it, admission included
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner (S) may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'required', coalesce((select required from separation_settings order by effective_from desc limit 1), false),
    'history', coalesce((select jsonb_agg(jsonb_build_object('required', h.required, 'effective_from', h.effective_from, 'set_by', u.email) order by h.effective_from desc)
                         from separation_settings h join users u on u.id = h.set_by), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.separation_view(p_actor uuid) TO service_role;
