-- T-STATE02-04 (revision v0.26.8, R4 and R9; spec REQ-J01-05, REQ-J05-08, REQ-SRC-08, REQ-SRC-09; AC-95). It closes findings DB1-3 and
-- DB1-4 of REC-AUDIT-006.
-- 1. proof_contract_refusal: the contract test of generated_scope_proof, now one function. Gate 2 (generated_scope_proof), the proof
--    control of the delivery page and the proof queue (proof_offered, which delivery_view and resume_view call), and the list of
--    contracts for the acceptance (delivery_generated_scope) call it. Before this migration a proof was offered for a run whose
--    contract Gate 2 refuses. record_proof does not call it: a proof by direct request is stored (AC-61), and Gate 2 does not count it.
-- 2. delivery_view gives the reason for each named run (contract_refusal), so the page says why a run has no proof control.
-- 3. generated_scope_units: the approver takes a unit out also after another person did. A unit leaves generated scope with the first
--    version after its latest generated one that the approver of that time recorded. Before, only the first version of all counted, so
--    the approver had no version to record that took such a unit out. A version of any other person still takes nothing out.
--    A version that record_proof wrote takes nothing out, also when the approver recorded the proof: a proof copies the classification,
--    and the approver did not choose it. This version names its proof and is not later than it. A version that names a proof that is not
--    stored (a GOD act deleted it) takes nothing out either, because nothing shows who chose its classification.
--    record_coverage_unit keeps the link to a proof only while the proof is stored, so the approver can record a new version.
--    record_coverage_unit stores the time after its wait for the coverage lock. So the approver of that time is the person whom the
--    function checked, also when a new approver is appointed during the wait.
-- 4. coverage_inventory marks each unit that Gate 2 counts as generated scope (generated_scope).
-- No table changes and no stored row changes. Each redefined body is a copy of the body in the schema snapshot of migration 0239, with
-- only these changes.

-- why Gate 2 does not accept a generation contract for the revision that a delivered version implements, or null when it accepts it:
-- not_frozen (no frozen contract of the version's project), other_revision (the contract names no revision, or another one),
-- not_approved (the approver of that time did not bind it, REQ-SRC-09; 0104). source.ts PROOF_CONTRACT_REFUSALS, tested equal
create function proof_contract_refusal(p_contract uuid, p_submission uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when k.id is null then 'not_frozen'
              when k.revision_id is distinct from s.revision_id then 'other_revision'
              when k.created_by is distinct from approver_at(s.project_id, k.created_at) then 'not_approved' end
    from submissions s left join generation_contracts k on k.id = p_contract and k.project_id = s.project_id and k.frozen_at is not null
   where s.id = p_submission
$$;
revoke execute on function proof_contract_refusal(uuid, uuid) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.generated_scope_proof(p_submission uuid, p_units text[], p_contract uuid, p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; k generation_contracts; r run_manifests; p proofs; u text; v_out jsonb := '[]'::jsonb; v_units text := array_to_string(p_units, ', ');
        v_contract text;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if p_contract is null then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array(format('generated scope (AC-42): the delivery changes generated unit(s) %s and no generation manifest is attached', v_units)));
  end if;
  v_contract := proof_contract_refusal(p_contract, p_submission);
  if v_contract = 'not_frozen' then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array('generated scope (AC-42): the attached generation manifest is not a frozen generation contract of this project'));
  end if;
  select * into k from generation_contracts where id = p_contract;
  if v_contract = 'other_revision' then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s does not match the approved generation contract — it does not belong to the approved revision this delivery implements', k.name, k.version));
  elsif v_contract = 'not_approved' then   -- REQ-SRC-09 (0104)
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s was not bound to the approved revision by the approver of that time (REQ-SRC-09)', k.name, k.version));
  end if;
  if p_run is null then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb(format('generated scope (AC-42): no regeneration/check evidence attached for the exact delivered output %s', s.output_ref)));
  end if;
  select * into r from run_manifests where id = p_run and project_id = s.project_id;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb('generated scope (AC-42): the attached regeneration run is not a run manifest of this project'::text));
  end if;
  if r.contract_id <> k.id or r.contract_sha256 <> k.contract_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another configuration — %s used another generation contract than the attached manifest %s v%s', run_name(r.id, s.id), k.name, k.version));
  end if;
  if coalesce(r.source_hashes->>'package', '') <> s.revision_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration ran from another source — package digest %s is not the approved revision %s', coalesce(r.source_hashes->>'package', 'none'), s.revision_sha256));
  end if;
  if coalesce(norm_commit(r.output_commit), '') <> norm_commit(s.output_ref) then   -- DEC-135 (0081: any whitespace)
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another output (%s), not the delivered output %s', coalesce(r.output_commit, 'none'), s.output_ref));
  else
    foreach u in array p_units loop
      if not exists (select 1 from jsonb_object_keys(r.output_hashes) o where units_overlap(o, u)) then
        v_out := v_out || to_jsonb(format('generated scope (AC-42): code-only patch — generated unit %s changed but the regeneration did not produce it', u));
      end if;
    end loop;
  end if;
  if exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass') then
    v_out := v_out || to_jsonb('generated scope (AC-42): not every approved deciding check of the regeneration passed'::text);
  end if;
  select * into p from proofs x where x.run_manifest_id = r.id and generation_proof_assessor_ok(x.id, p_submission) order by x.seq desc limit 1;
  if not found then
    v_out := v_out || to_jsonb('generated scope (AC-42): the regeneration checks lack an independent assessment (by the project''s evidence reviewer, who is neither a declared contributor nor the submitter)'::text);
  elsif p.verdict <> 'pass' then
    v_out := v_out || to_jsonb('generated scope (AC-42): the independent assessment of the regeneration failed'::text);
  end if;
  return jsonb_build_object('proof_id', case when jsonb_array_length(v_out) = 0 then p.id end, 'blockers', v_out);
end $function$;

CREATE OR REPLACE FUNCTION public.proof_offered(p_run uuid, p_submission uuid, p_actor uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_rule jsonb; v_project uuid; v_creator uuid;
begin
  -- 0220 (review 1b M-2): a decided version awaits no proof, in every case
  if exists (select 1 from decisions d where d.submission_id = p_submission and d.gate = 2) then return false; end if;
  if counted_proof(p_run, p_submission) is not null then return false; end if;   -- not awaited: this version has a proof that counts
  -- 0254 (REQ-J05-08, AC-95): Gate 2 does not count a proof of a run whose contract is not approved for the delivered revision
  if proof_contract_refusal((select contract_id from run_manifests where id = p_run), p_submission) is not null then return false; end if;
  v_rule := proof_write_rule(p_run, p_actor);
  if v_rule->>'refusal' is not null then return false; end if;                    -- record_proof would refuse it
  -- one and two people: whoever the case lets prove, unless the version's own package is in full separation (0142: the write-time
  -- case can be the project's current-members case, lower than the package's)
  if v_rule->>'case' <> 'full'
     and (select team_case(s.package_id)->>'case' from submissions s where s.id = p_submission) <> 'full' then return true; end if;
  select project_id, created_by into v_project, v_creator from run_manifests where id = p_run;
  return p_actor is distinct from v_creator                                       -- never the run's creator (row 61)
     and coalesce(is_current_evidence_reviewer(v_project, p_actor), false)
     -- the given version is the latest of its own delivery and has no Gate 2 decision: a superseded or decided version's row offers
     -- none (review rounds 3 and 4), while another delivery naming the run does not hide this one's (round 4 H-1)
     and exists (select 1 from submissions s where s.id = p_submission
                   and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                   and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2))
     and not exists (select 1 from proofs pf where pf.run_manifest_id = p_run and pf.assessed_by = p_actor
                      and pf.assessed_by = evidence_reviewer_at(pf.project_id, pf.created_at));
end $function$;

CREATE OR REPLACE FUNCTION public.delivery_generated_scope(p_submission uuid, p_counted uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_ack uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_ack := runs_to_acknowledge(s.id, null, p_counted);   -- DEC-136
  return jsonb_build_object(
    'coverage_version', coverage_inventory_version(s.project_id),
    'generated_units', coalesce((select jsonb_agg(u order by u) from generated_scope_units(s.project_id) u), '[]'::jsonb),
    'contracts', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'version', k.version, 'contract_sha256', k.contract_sha256) order by k.name, k.version)
                  from generation_contracts k where k.project_id = s.project_id and k.revision_id = s.revision_id and proof_contract_refusal(k.id, s.id) is null), '[]'::jsonb),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'contract_id', r.contract_id, 'kind', r.kind, 'output_commit', r.output_commit, 'contract_sha256', r.contract_sha256,
                  'source_matches', coalesce(r.source_hashes->>'package', '') = s.revision_sha256,
                  'named', exists (select 1 from submission_runs sr where sr.submission_id = s.id and sr.run_manifest_id = r.id),
                  'to_acknowledge', r.id = any(v_ack),
                  'recorded_by', (select email from users where id = r.created_by),
                  'out_of_scope_tasks', run_out_of_scope_tasks(r.id, s.revision_id),
                  'outputs', (select coalesce(jsonb_agg(o order by o), '[]'::jsonb) from jsonb_object_keys(r.output_hashes) o),
                  'all_checks_passed', not exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass'),
                  'assessment', (select jsonb_build_object('verdict', p.verdict, 'assessor', (select email from users where id = p.assessed_by), 'at', p.created_at)
                                 from proofs p where p.run_manifest_id = r.id and generation_proof_assessor_ok(p.id, s.id) order by p.seq desc limit 1)) order by r.created_at, r.id)
                  from run_manifests r where r.project_id = s.project_id and same_commit(r.output_commit, s.output_ref)), '[]'::jsonb));   -- DEC-135
end $function$;

CREATE OR REPLACE FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_owner uuid; v record; v_case text;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- S, when the reader is a current GOD holder and S is the approver: the holder records S's acceptance here (D-083; 0185)
  v_owner := approver_owner_for(v.project_id, p_actor, p_channel);
  if not is_current_member(v.project_id, p_actor) and v_owner is null then if not god_set_aside_record('C-06-membership', 'deliveries', v.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_case := team_case(v.package_id)->>'case';   -- 0126: the proof shown and the proof control follow the package's case
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor), 'for_owner', v_owner is not null,
    'reader_member', is_current_member(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'team_case', team_case(v.package_id)->>'case',   -- 0123 (REQ-TEAM-05): the package's case
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('id', dd.id, 'email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', ei.id, 'criterion_id', ei.criterion_id, 'result', ei.result, 'result_schema', ei.result_schema, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'can_resolve', fr.can_resolve,   -- the one rule (finding_resolver_refusals), once for each different raiser
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi
                          join (select d.raised_by, cardinality(finding_resolver_refusals(s.project_id, d.raised_by, p_actor)) = 0 as can_resolve
                                  from (select distinct x.raised_by from findings x where x.submission_id = s.id) d offset 0) fr
                            on fr.raised_by is not distinct from fi.raised_by
                         where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)
        'review_condition_met', review_condition_met('delivery', s.id, coalesce(v_owner, p_actor), v_case)
          and holder_review_condition_met('delivery', s.id, case when v_owner is not null and v_owner <> p_actor then p_actor end),   -- 0132 (H-1): the gate's condition, by its case
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', sr.id, 'reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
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
        -- 0107 (REQ-J05-08, AC-61): each run this version names, the proof that counts for it, and whether this actor is offered the
        -- proof control (0141: proof_offered, while the version has no proof that counts)
        'named_runs', coalesce((select jsonb_agg(jsonb_build_object('id', rm.id, 'kind', rm.kind, 'output_commit', rm.output_commit,
                          'recorded_by', (select email from users where id = rm.created_by),
                          'proof', (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at)
                                    from proofs pf where pf.id = rp.proof_id),
                          -- 0130 (state audit M-1): who may record is record_proof's rule (proof_write_rule), which proof_offered asks
                          -- 0133 (review R2-M-1): full separation, the evidence reviewer's newest proof when it is recorded but does not
                          -- count at Gate 2, with the reason generation_proof_assessor_ok refuses it where one of its checks names it
                          'uncounted_proof', case when rp.proof_id is null and rp.uncounted is not null then
                                       (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at,
                                          'reason', case when pf.assessed_by = s.submitter_id then 'submitter'
                                                         when exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = pf.assessed_by) then 'declared'
                                                         when not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                                              and is_current_approver(s.project_id, pf.assessed_by) then 'approver' end)
                                          from proofs pf where pf.id = rp.uncounted) end,
                          -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while this version has no proof that counts, by proof_offered
                          -- 0254 (REQ-J05-08): why no proof of this run counts at Gate 2, or null
                          'contract_refusal', proof_contract_refusal(rm.contract_id, s.id),
                          'can_prove', proof_offered(rm.id, s.id, p_actor)) order by rm.created_at, rm.id)
                          -- 0126 (REQ-TEAM-04): full separation, run_reviewer_proof (the creator's proof skipped); one and two people, counted_proof
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id
                          -- 0132 (review M-2): the proof shown is the one Gate 2 counts, in every case. 0141: run_reviewer_proof only names the
                          -- uncounted proof shown (full separation); it no longer decides the awaited proof or can_prove
                          cross join lateral (select counted_proof(rm.id, s.id) as proof_id,
                                                     case when v_case = 'full' then run_reviewer_proof(rm.id) end as uncounted) rp
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.generated_scope_units(p_project uuid)
 RETURNS SETOF text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select c.unit from current_coverage_units(p_project) c
   where c.classification = 'generated'
      -- it was generated, and the approver of that time recorded no later version with a classification of the approver's choice
      -- (0254). A version that record_proof wrote is not such a version: it is not later than its proof. One transaction writes
      -- the two. The version has the time of the proof. It has an earlier time when the proof takes the time of the clock.
      -- A version of record_coverage_unit keeps the link to an earlier proof, and has a later time. A version
      -- that names a proof that is not stored does not show who chose, so it takes nothing out
      or (exists (select 1 from coverage_units g where g.project_id = p_project and g.unit = c.unit and g.classification = 'generated')
          and not exists (select 1 from coverage_units o
                           where o.project_id = p_project and o.unit = c.unit and o.created_by = approver_at(p_project, o.created_at)
                             and (o.last_proof_id is null or exists (select 1 from proofs pf where pf.id = o.last_proof_id and pf.created_at < o.created_at))
                             and o.seq > (select max(g.seq) from coverage_units g where g.project_id = p_project and g.unit = c.unit and g.classification = 'generated')));
$function$;

CREATE OR REPLACE FUNCTION public.record_coverage_unit(p_project uuid, p_unit text, p_classification text, p_rationale text, p_provenance jsonb, p_eligibility text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_coverage_unit', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || p_project, 0));   -- serializes with Gate 2's generated-scope check (AC-42)
  if p_classification is distinct from 'generated' and not is_current_approver(p_project, p_actor)
     and (select classification from coverage_units where project_id = p_project and unit = p_unit order by seq desc limit 1) = 'generated' then
    if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the approver takes a unit out of generated scope (REQ-SRC-08)' using errcode = 'P0001'; end if;
  end if;
  insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, last_proof_id, created_by, created_at)
    values (p_project, p_unit, p_classification, p_rationale, coalesce(p_provenance, '{}'::jsonb), coalesce(p_eligibility, 'eligible'),
            -- 0109 (REQ-SRC-03): the unit keeps its last proof link; read after the coverage lock, from its current version.
            -- 0254: only while that proof is stored
            (select pf.id from proofs pf where pf.id = (select last_proof_id from coverage_units where project_id = p_project and unit = p_unit order by seq desc limit 1)), p_actor,
            -- 0254: the time after the wait for the coverage lock, not the start of the transaction. The approver of that time decides
            -- if this version takes the unit out (generated_scope_units), and the check above reads the approver at this time too
            clock_timestamp()) returning id into v_id;
  return log_and_return(p_request_id, 'record_coverage_unit', p_actor, jsonb_build_object('status', 'recorded', 'coverage_unit_id', v_id));
end $function$;

CREATE OR REPLACE FUNCTION public.coverage_inventory(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('unit', c.unit, 'generated_scope', gs.unit is not null,   -- 0254: Gate 2 counts it (REQ-SRC-08)
       'classification', c.classification, 'rationale', c.rationale, 'provenance', c.provenance, 'eligibility', c.eligibility,
      'last_proof', (select jsonb_build_object('id', p.id, 'kind', p.kind, 'verdict', p.verdict, 'run_manifest_id', p.run_manifest_id, 'at', p.created_at) from proofs p where p.id = c.last_proof_id),
      'versions', (select count(*) from coverage_units x where x.project_id = c.project_id and x.unit = c.unit)) order by c.unit)
    from current_coverage_units(p_project) c left join generated_scope_units(p_project) gs(unit) on gs.unit = c.unit), '[]'::jsonb);
end $function$;
