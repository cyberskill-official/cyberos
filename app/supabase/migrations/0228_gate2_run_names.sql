-- CyberOS SDD - schema v0, part 228: the two refusals of gate2_accept about acknowledged runs name each run as the screens do
-- (review 1b L-6 of batch D2; REQ-UI-05 (4), AC-70; item n2-run-names of batch N2). The number is provisional: the merge gives it
-- the next free number. Security-sensitive (the Gate 2 decision): review it at high effort.
--
-- gate2_accept  as before, with one change in two refusals. sdd:runs_out_of_scope and sdd:acknowledgement_not_needed name each
--               run by run_name (0224): "<place>. <kind> run recorded by <address>". Before, they named each run by its id. An
--               acknowledged id comes from the caller. run_name gives no name for a run of another project or for an unknown
--               id (0224, review 2 H-1). The refusal then gives the id that the caller sent, the same answer in both
--               cases. The runs are separated by "; ". The first sentence of each refusal does not change. So god_rule_texts
--               and REFUSAL_SENTENCES in app/src/domain/god.ts do not change.
-- Privileges: as before. The signature does not change.

CREATE OR REPLACE FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_generated_scope jsonb DEFAULT NULL::jsonb, p_rationale text DEFAULT NULL::text, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_holder uuid; v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
        v_changed text[]; v_version text; v_units text[]; v_applies boolean; v_contract uuid; v_run uuid; v_proof jsonb := '{}'::jsonb; v_gs_block jsonb := '[]'::jsonb; v_gs jsonb;
        v_ack_need uuid[]; v_ack uuid[]; v_missing text;
        v_case jsonb; v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb; v_assessed jsonb := '[]'::jsonb;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate2_accept', p_actor); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  perform owner_act_runner_guard(p_actor);   -- ADR-019 point 4, D-083 (0185)
  -- a current GOD holder records S's acceptance where S is the approver: the checks below run for S, and the decision names both (D-083).
  -- The own-part check runs for the holder too (0190)
  -- An agent holder does it only by a GOD act that sets aside the session-only rule (REQ-CH-06)
  v_holder := p_actor;
  if exists (select 1 from users where id = p_actor and kind = 'person')
     or god_set_aside('channel:approval_needs_session', 'submissions', p_submission) then
    p_actor := coalesce(approver_owner_for(s.project_id, p_actor, p_channel), p_actor);
  end if;
  if p_actor is not distinct from v_holder then v_holder := null; end if;
  if not is_current_member(s.project_id, p_actor) then if not god_set_aside('C-06-membership', 'submissions', p_submission) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = s.project_id for no key update;           -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0122)
  v_case := team_case(s.package_id);                                             -- the case, read under the locks (REQ-TEAM-02, 0126)
  select current_approved_revision into v_current from packages where id = s.package_id;

  select * into v_existing from decisions where submission_id = p_submission and gate = 2;
  if found then                                                                    -- the decision stands; a retry returns it (409 at the API)
    return log_and_return(p_request_id, 'gate2_accept', coalesce(v_holder, p_actor), jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id,
      'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'package_id', s.package_id, 'override_id', v_existing.override_id,
      'generated_scope', v_existing.generated_scope));
  end if;
  if not is_current_approver(s.project_id, p_actor) then if not god_set_aside('sdd:not_approver', 'submissions', p_submission) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: not the current designated approver' using errcode = 'P0001'; end if; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then if not god_set_aside('sdd:subject_changed', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: submission digest does not match' using errcode = 'P0001'; end if; end if;
  if v_current is distinct from s.revision_id then
    if not god_set_aside('sdd:revision_superseded', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:revision_superseded] This is refused because a newer approved revision exists. Work from the current approved revision. Detail: the package''s approved revision has changed; this submission implements a superseded revision (AC-14)' using errcode = 'P0001'; end if;
  end if;
  select max(version) into v_latest from submissions where delivery_id = s.delivery_id;
  if v_latest <> s.version then
    if not god_set_aside('sdd:version_superseded', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:version_superseded] This is refused because a later version of this delivery exists. Use the latest version. Detail: version % of this delivery exists; only the latest version can be accepted (AC-17)', v_latest using errcode = 'P0001'; end if;
  end if;
  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-32): actor, digest, superseded scope (C-14 ordering), latest version (AC-17), attribution (C-09),
  -- and work outside the approved revision's tasks (AC-29; scope is no process rule C-32 lets an override bypass; 0076).
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    if not god_set_aside('sdd:attribution_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:attribution_missing] This is refused because no accountable contributor is declared. Declare the contribution first. Detail: no accountable contributor declared (U-06, C-09); the override control does not set attribution aside' using errcode = 'P0001'; end if;
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from run_manifests r where r.id = try_uuid(p_generated_scope->>'run_manifest_id') and r.project_id = s.project_id) then
    -- a run of another project is a fact, as a missing run is: one answer, and no act sets it aside, so an act never binds a run
    -- of another tenant (security review of the fix round, existence across projects)
    raise exception 'ERR_UNPROCESSABLE: [sdd:run_not_of_project] The run named is not a run manifest of this project. Detail: the cited run is not a run manifest of this project; a run of another project is never cited (0078)' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from submission_runs sr where sr.submission_id = p_submission and sr.run_manifest_id = try_uuid(p_generated_scope->>'run_manifest_id')) then
    if not god_set_aside('sdd:run_not_named', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:run_not_named] This is refused because the run cited is not one this delivered version names. Cite a run the version names. Detail: the cited run is not one this version names; a delivery names the runs that produced it when it is submitted, and an acceptance cites one of them (DEC-133)' using errcode = 'P0001'; end if;
  end if;
  v_block := scope_blockers(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));   -- the run this acceptance cites, too (0077)
  if jsonb_array_length(v_block) > 0 then
    if not god_set_aside('C-12', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-12] Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review. Detail: not acceptable: %; the override control does not set scope aside', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001'; end if;
  end if;
  -- DEC-136: a run of the delivered commit Gate 2 does not count, recorded by the submission, that worked out of scope never blocks,
  -- but the approver acknowledges each one; acknowledging is not an override (no override stands in for it) and does not count it
  v_ack_need := runs_to_acknowledge(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));
  if jsonb_typeof(p_generated_scope) = 'object' and p_generated_scope ? 'acknowledged_runs'
     and (jsonb_typeof(p_generated_scope->'acknowledged_runs') <> 'array'
          or exists (select 1 from jsonb_array_elements(p_generated_scope->'acknowledged_runs') x where jsonb_typeof(x) <> 'string' or try_uuid(x #>> '{}') is null)) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: acknowledged_runs is a list of run manifest ids (DEC-136)' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                                      then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x group by try_uuid(x) having count(*) > 1) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a run is acknowledged once (DEC-136)' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct try_uuid(x)), '{}') into v_ack
    from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                        then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x;
  select string_agg(coalesce(run_name(x, p_submission), x::text), '; ' order by x::text) into v_missing from unnest(v_ack_need) x where not x = any(v_ack);
  if v_missing is not null then
    if not god_set_aside('sdd:runs_out_of_scope', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:runs_out_of_scope] This is refused because runs of the delivered output worked on tasks outside the approved revision and are not acknowledged. Acknowledge each such run. Detail: these runs of the delivered output worked on tasks outside the approved revision and are not counted (neither named nor recorded by the submitter or a declared human); the approver acknowledges each to accept (DEC-136): %', v_missing using errcode = 'P0001'; end if;
  end if;
  select string_agg(coalesce(run_name(x, p_submission), x::text), '; ' order by x::text) into v_missing from unnest(v_ack) x where not x = any(v_ack_need);
  if v_missing is not null then
    if not god_set_aside('sdd:acknowledgement_not_needed', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:acknowledgement_not_needed] This is refused because the runs named need no acknowledgement: only uncounted out-of-scope runs of the delivered output are acknowledged. Leave them out. Detail: these runs need no acknowledgement; only uncounted out-of-scope runs of the delivered output are acknowledged (DEC-136): %', v_missing using errcode = 'P0001'; end if;
  end if;
  -- The cited override, if any, must sit on this exact delivered version and name a rule Gate 2 checks (C-11 review, C-12 evidence).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'delivery', p_submission, s.content_sha256, array['C-11', 'C-12']); end if;
  -- The own-contribution review (C-11), by the package's case (REQ-TEAM-03, ADR-013 point 4; 0126). One person: the independent
  -- review of the exact version, or a cited C-11 override, in place of approver_contributed_to/own_review_present.
  -- 0132 (review H-1): the condition is review_condition_met, the function delivery_view shows.
  if v_case->>'case' = 'one' then v_ir := independent_review_ok('delivery', p_submission, s.content_sha256); end if;
  if v_rule is distinct from 'C-11' and not review_condition_met('delivery', p_submission, p_actor, v_case->>'case') then   -- 0109: the acting approver is the current approver here
    if v_case->>'case' = 'one' then
      if not god_set_aside('team:independent_review_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001'; end if;
    end if;
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it (as at Gate 1).
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(s.project_id, v_other) then
        if not is_admitted(v_other) then
          if not god_set_aside('team:other_person_not_member', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
        end if;
        if not god_set_aside('team:other_person_not_member', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
      end if;
    end if;
    if not god_set_aside('C-11', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-11] When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first. Detail: review required — the approver contributed to this delivery (C-11, U-06 A)' using errcode = 'P0001'; end if;
  end if;
  -- 0190 (C-11; the security review of 0185): a holder who has a part in the delivery version records S's acceptance only after a
  -- person other than the holder reviewed its exact digest
  if v_rule is distinct from 'C-11' and not holder_review_condition_met('delivery', p_submission, v_holder) then
    if not god_set_aside('C-11', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-11] When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first. Detail: the GOD holder who records the acceptance for the organization owner has a part in this delivery. No other person reviewed its exact digest' using errcode = 'P0001'; end if;
  end if;
  -- AC-42: the decision states generated scope. Silence, a missing coverage-inventory version, a stale version (the inventory was
  -- reclassified since it was checked) and a statement that contradicts the inventory are refused whatever override is cited.
  if p_generated_scope is null or jsonb_typeof(p_generated_scope) <> 'object' then
    if not god_set_aside('sdd:generated_scope_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_missing] This is refused because a Gate 2 decision states its generated scope. State the changed units and the coverage-inventory version checked. Detail: a Gate 2 decision states generated scope (AC-42) — the units the delivery changes and the coverage-inventory version checked; a decision silent on generated scope cannot be recorded' using errcode = 'P0001'; end if;
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'changed_units'), '') <> 'array' or jsonb_array_length(p_generated_scope->'changed_units') = 0
     or exists (select 1 from jsonb_array_elements(p_generated_scope->'changed_units') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope names the units the delivery changes (a non-empty list of paths or components)' using errcode = 'P0001';
  end if;
  -- W4 (DEC-202; 0101): a machine path would put the approver's file system into a permanent record and match no inventory unit;
  -- the same pattern as parseGeneratedScope (MACHINE_PATH), so the service role cannot record what the API refuses
  select x into v_missing from jsonb_array_elements_text(p_generated_scope->'changed_units') x
   where x ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)' limit 1;
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope names repository-relative paths (no leading /) or component names, not "%"%', left(v_missing, 80),
      case when v_missing ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*~' then ' (a leading ~/ or ~user/ reads as a home directory, so a ~/ import alias is refused too: name the repository path it stands for)' else '' end
      using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'applies'), '') <> 'boolean' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope states whether it applies (applies: true or false)' using errcode = 'P0001';
  end if;
  if coalesce(p_generated_scope->>'coverage_version', '') !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the generated-scope record names the coverage-inventory version it was checked against' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || s.project_id, 0));   -- serializes with recording/reclassifying a unit
  v_version := coverage_inventory_version(s.project_id);
  if p_generated_scope->>'coverage_version' <> v_version then
    if not god_set_aside('sdd:coverage_changed', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:coverage_changed] This is refused because the coverage inventory changed after the version that was checked. Check the generated scope against the current version. Detail: the coverage inventory changed since version % was checked (a unit was recorded or reclassified); check generated scope against version %',
      p_generated_scope->>'coverage_version', v_version using errcode = 'P0001'; end if;
  end if;
  select array_agg(distinct btrim(x)) into v_changed from jsonb_array_elements_text(p_generated_scope->'changed_units') x;
  v_units := generated_units_changed(s.project_id, v_changed);
  v_applies := cardinality(v_units) > 0;
  if (p_generated_scope->>'applies')::boolean and not v_applies then
    if not god_set_aside('sdd:generated_scope_mismatch', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_mismatch] This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows. Detail: generated scope does not apply — none of the changed units is generated scope in coverage inventory %; record it as not applicable', v_version using errcode = 'P0001'; end if;
  elsif not (p_generated_scope->>'applies')::boolean and v_applies then
    if not god_set_aside('sdd:generated_scope_mismatch', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_mismatch] This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows. Detail: generated scope applies — the delivery changes generated unit(s) % of coverage inventory %; non-applicability cannot be recorded',
      array_to_string(v_units, ', '), v_version using errcode = 'P0001'; end if;
  end if;
  v_contract := try_uuid(p_generated_scope->>'contract_id'); v_run := try_uuid(p_generated_scope->>'run_manifest_id');
  if v_applies then
    v_proof := generated_scope_proof(p_submission, generated_changes(s.project_id, v_changed), v_contract, v_run); v_gs_block := v_proof->'blockers';
  end if;

  -- Evidence sufficiency (AC-16) and the generated-scope proof (AC-42) are what a GOD override of C-12 on this exact version stands in for.
  v_block := acceptance_blockers(p_submission) || v_gs_block;
  if jsonb_array_length(v_block) > 0 and v_rule is distinct from 'C-12' then
    if not god_set_aside('C-12', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-12] Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review. Detail: not acceptable: %', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001'; end if;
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
      v_reviewed := to_jsonb(array(select distinct r.reviewer_id from submission_reviews r join users ru on ru.id = r.reviewer_id and ru.kind = 'person'
        where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and not is_current_approver(s.project_id, r.reviewer_id) order by 1));
    end if;
  end if;
  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale, team_label, holder_id)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', v_assessed, 'reviewed_by', v_reviewed), v_holder) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', coalesce(v_holder, p_actor), jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end, 'generated_scope', v_gs, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;
