-- CyberOS SDD - schema v0, part 224: the database names a run as the screens do, never by its identifier (REQ-UI-05 (4), AC-70;
-- item n2-run-names of batch N2). The number is provisional: the merge gives it the next free number.
--
-- run_name(run, submission)  "<place>. <kind> run recorded by <address>", as the delivery page names a run (placedRun in
--                            app/src/ui/outcomes.ts). placedRun comes with batch N2, so batch D2 merges after N2. The place is
--                            the run's place in the runs of that version in delivery_generated_scope, counted from 1. A run
--                            that is not in that list has no place. Owner only. A run of another project has no name
--                            (null), as an unknown id has none. So a caller id never shows the kind or the recorder of a
--                            run of another project (review 2 H-1 of batch D2).
-- delivery_generated_scope   as before, but its runs are in order of created_at, then id. So two runs recorded at the same
--                            time keep one order, and the place of run_name is the place on the page.
-- scope_blockers             as before, but each text names the run by run_name, not by its id.
-- generated_scope_proof      as before, but the "another configuration" text names the run by run_name.
-- resume_view                as before (0216), but the evidence reviewer's item "Run awaiting a proof" uses run_name. Its
--                            label and its detail name the run so. They no longer use the first 8 characters of the id.
-- Privileges: as before. No signature changes.

create or replace function run_name(p_run uuid, p_submission uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(pl.place || '. ', '') || rm.kind || ' run recorded by ' || coalesce((select email from users where id = rm.created_by), 'a removed account')
    from run_manifests rm
    left join lateral (select x.place from (select r.id, row_number() over (order by r.created_at, r.id) as place
                                              from submissions s join run_manifests r on r.project_id = s.project_id and same_commit(r.output_commit, s.output_ref)
                                             where s.id = p_submission) x where x.id = rm.id) pl on true
   where rm.id = p_run and rm.project_id = (select project_id from submissions where id = p_submission)   -- review 2 H-1
$$;
revoke execute on function run_name(uuid, uuid) from public, anon, authenticated, service_role;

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
                  from generation_contracts k where k.project_id = s.project_id and k.revision_id = s.revision_id and k.frozen_at is not null and k.created_by = approver_at(s.project_id, k.created_at)), '[]'::jsonb),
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
grant execute on function delivery_generated_scope(uuid, uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.scope_blockers(p_submission uuid, p_cited_run uuid DEFAULT NULL::uuid, p_counted uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_out jsonb := '[]'::jsonb; v_counted uuid[]; o record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_counted := coalesce(p_counted, counted_scope_runs(p_submission, p_cited_run));   -- once, or as the caller computed it (0082)
  for o in select r.id, r.created_at, task_scope_ok(r.task_scope) as readable from run_manifests r where r.id = any(v_counted) order by r.created_at, r.id loop
    if not o.readable then
      v_out := v_out || to_jsonb(format('%s records a task scope that is not a list of task ids, so its scope cannot be checked: unreadable scope cannot satisfy acceptance (AC-29)', run_name(o.id, p_submission)));
    else
      v_out := v_out || coalesce((select jsonb_agg(to_jsonb(format('%s worked on task %s, outside the approved revision''s tasks: out-of-scope work cannot satisfy acceptance (AC-29)', run_name(o.id, p_submission), t)) order by t)
                                    from jsonb_array_elements_text(run_out_of_scope_tasks(o.id, s.revision_id)) t), '[]'::jsonb);
    end if;
  end loop;
  return v_out;
end $function$;
grant execute on function scope_blockers(uuid, uuid, uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.generated_scope_proof(p_submission uuid, p_units text[], p_contract uuid, p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; k generation_contracts; r run_manifests; p proofs; u text; v_out jsonb := '[]'::jsonb; v_units text := array_to_string(p_units, ', ');
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if p_contract is null then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array(format('generated scope (AC-42): the delivery changes generated unit(s) %s and no generation manifest is attached', v_units)));
  end if;
  select * into k from generation_contracts where id = p_contract and project_id = s.project_id and frozen_at is not null;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array('generated scope (AC-42): the attached generation manifest is not a frozen generation contract of this project'));
  end if;
  if k.revision_id is distinct from s.revision_id then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s does not match the approved generation contract — it does not belong to the approved revision this delivery implements', k.name, k.version));
  elsif k.created_by is distinct from approver_at(s.project_id, k.created_at) then   -- REQ-SRC-09 (0104)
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
grant execute on function generated_scope_proof(uuid, text[], uuid, uuid) to service_role;

CREATE OR REPLACE FUNCTION public.resume_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_projects jsonb; v_admission jsonb; v_god jsonb := '[]'::jsonb;
begin
  -- the person's projects are SDD's records: read only while SDD is on (0144, review round 2, L3); the admission part is the core's
  if module_state('sdd') = 'on' then
  select coalesce(jsonb_agg(item order by name), '[]'::jsonb) into v_projects from (
    select p.name, jsonb_build_object(
      'project_id', p.id,
      'name', p.name,
      'is_approver', is_current_approver(p.id, p_actor),
      -- 0136 (REQ-DAY-01, T-DAY01-01): the person's roles, who holds the other roles (by name), and the case of the current members
      'is_evidence_reviewer', is_current_evidence_reviewer(p.id, p_actor),
      'approver', (select coalesce(nullif(u.display_name, ''), u.email) from approver_assignments aa join users u on u.id = aa.user_id
                    where aa.project_id = p.id and aa.effective_to is null and is_current_member(p.id, aa.user_id) order by aa.user_id limit 1),
      'evidence_reviewer', (select coalesce(nullif(u.display_name, ''), u.email) from evidence_reviewer_designations e join users u on u.id = e.user_id
                    where e.project_id = p.id and e.effective_to is null and is_current_evidence_reviewer(p.id, e.user_id) order by e.user_id limit 1),
      'project_team_case', project_team_case(p.id)->>'case',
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
                        'team_case', team_case(pk.id)->>'case') end as w   -- 0127 (REQ-TEAM-06): the case Gate 1 will apply
          from package_revisions r join packages pk on pk.id = r.package_id
          -- offset 0: one call for each revision. Without it, the planner puts the call in each of the five uses of ub.n.
          cross join lateral (select unresolved_blocking_findings(r.id, r.content_sha256) as n offset 0) ub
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
           and not exists (select 1 from reviews rv join users ru on ru.id = rv.reviewer_id and ru.kind = 'person' where rv.revision_id = r.id)
        union all
        -- approver: latest submissions ready for a Gate 2 decision (current revision, no acceptance blocker, review present if required)
        select jsonb_build_object('kind', 'accept', 'label', 'Ready for your Gate 2 decision: ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', null,
               'team_case', tc.c)   -- 0127 (REQ-TEAM-06): the case Gate 2 will apply
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select team_case(s.package_id)->>'case' as c) tc
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           -- 0127 (REQ-TEAM-03): one person, the independent review of the exact version in place of the own-work review (0109)
           -- 0216: the one function for the gates and the screens (0132), not a copy of its condition (team01-audit2-lows, L-1)
           and review_condition_met('delivery', s.id, p_actor, tc.c)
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
         -- 0126 (REQ-J01-05, REQ-TEAM-04): on a one-person package the approver records them; assessment_refusal applies the case
         where s.project_id = p.id and (is_current_evidence_reviewer(p.id, p_actor) or team_case(s.package_id)->>'case' = 'one')
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and assessment_refusal(s.id, p_actor) is null and ua.n > 0
        union all
        -- evidence reviewer: runs the latest version of a delivery names while that version has no Gate 2 decision and no proof that
        -- counts (0141), offered as proof_offered says; the item opens that delivery page (0107, REQ-J05-08, AC-61)
        select jsonb_build_object('kind', 'proof', 'label', 'Run awaiting a proof: ' || run_name(rm.id, nd.submission_id)
               || coalesce(' for ' || rm.output_commit, '') || ' — ' || nd.title || ' — version ' || nd.version,
               'href', '/projects/' || p.id || '/packages/' || nd.package_id || '/deliveries/' || nd.delivery_id, 'at', rm.created_at,
               'subject', nd.title || ' — version ' || nd.version, 'package', (select x.title from packages x where x.id = nd.package_id),
               'detail', run_name(rm.id, nd.submission_id) || coalesce(' for ' || rm.output_commit, ''))
          from run_manifests rm
          cross join lateral (select s.id as submission_id, s.package_id, s.delivery_id, s.version, dl.title
                                from submission_runs sr join submissions s on s.id = sr.submission_id join deliveries dl on dl.id = s.delivery_id
                               where sr.run_manifest_id = rm.id
                                 and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                                 and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                 -- review round 4 H-1: the newest such version for which proof_offered offers the proof, so a run named
                                 -- by two deliveries still yields the item of the one that awaits it
                                 and proof_offered(rm.id, s.id, p_actor)
                               order by s.created_at desc limit 1) nd
         -- 0126 (REQ-J01-05, REQ-TEAM-04), 0130 (state audit M-1): who may prove is record_proof's rule (proof_write_rule), which
         -- proof_offered asks; the proof awaited, in every case, is the one counted_proof counts (0141)
         where rm.project_id = p.id
           -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while that version has no proof that counts, by proof_offered (in nd), the
           -- function delivery_view's can_prove calls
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
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
               -- 0136 (REQ-DAY-03, T-DAY01-01): the latest handoff export and progress report of the package, or null
               'handoff', (select jsonb_build_object('at', h.created_at, 'by', (select email from users where id = h.created_by))
                             from handoffs h where h.package_id = pk.id order by h.created_at desc, h.id desc limit 1),
               'progress', (select jsonb_build_object('status', pr.status, 'at', pr.created_at, 'by', (select email from users where id = pr.created_by))
                             from progress_reports pr where pr.package_id = pk.id order by pr.created_at desc, pr.id desc limit 1)) order by pk.title)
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
  -- revision v0.26.8 (REQ-GOD-09, REQ-J01-06): each GOD act that waits for this person's approval, an SDD item: a directed act only
  -- while its token is valid, and a person holder's own proposed act. The item names the operation and the subject, not a project,
  -- and links to the statement
  select coalesce(jsonb_agg(jsonb_build_object('kind', 'god_act', 'label', 'Approve or cancel the override act: ' || x.subject,
                  'href', '/god/acts/' || x.id, 'at', x.created_at, 'subject', x.subject, 'package', null, 'detail', null)
                  order by x.created_at, x.id), '[]'::jsonb)
    into v_god
    from (select a.id, a.created_at,
                 replace(a.operation, '_', ' ') || ' on ' || coalesce(god_kind_names() ->> a.subject_kind,
                   case when a.subject_kind = 'job_route' then 'a scheduled job' else a.subject_kind end)
                 -- the subject itself: a project by its name, a person by their address, any other record by its id
                 || ' ' || coalesce(case a.subject_kind when 'projects' then (select p.name from projects p where p.id::text = a.subject_id)
                                                        when 'users' then (select u.email from users u where u.id::text = a.subject_id) end,
                                    a.subject_id) as subject
            from god_acts a
           where a.state = 'proposed' and god_act_awaits(a, p_actor)) x;   -- the function that can_approve uses (audit M-2)
  else
    v_projects := '[]'::jsonb;
  end if;

  -- S (organization admin): signed-in users not yet admitted. Administration data only — no project content (§3).
  if is_org_admin(p_actor) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at,
                    'subject', email, 'package', null, 'detail', null)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where kind = 'person' and admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission, 'god_acts', v_god);
end $function$;
revoke execute on function resume_view(uuid) from public, anon, authenticated;
grant execute on function resume_view(uuid) to service_role;

