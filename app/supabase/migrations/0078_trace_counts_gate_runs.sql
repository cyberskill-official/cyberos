-- CyberOS SDD — schema v0, part 78: the trace counts the runs Gate 2 counts, and a cited run of another project is refused
-- (C-37 review round 3 of the release-readiness branch, medium 1 and low 1; amends 0050 and 0077).
-- 0077 made Gate 2 count only the runs a delivery's declared humans recorded (plus the cited run), but trace_submission (0050)
-- still read every run of the project with the version's output commit, so a member's run could make an accepted version's
-- trace say in_scope:false. One function now names the counted runs for both:
-- - counted_scope_runs(submission, cited run): runs with the version's output commit recorded by a human the delivery declares,
--   plus the cited run (or, after the decision, the run the decision cites), in the version's project;
-- - scope_blockers reads it; trace_submission marks each run it lists as counted or not, with who recorded it, and computes
--   in_scope from the counted runs only, so the trace and the gate agree and an uncounted run is still shown.
-- gate2_accept also refuses, whatever override is cited, a cited run that is not a run manifest of the version's project
-- (generated_scope_proof flags it, but a C-12 override cleared that, and the scope check then skipped the run).

create or replace function counted_scope_runs(p_submission uuid, p_cited_run uuid default null) returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_cited uuid; v_out uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_cited := p_cited_run;
  if v_cited is null then
    select try_uuid(d.generated_scope->>'run_manifest_id') into v_cited from decisions d where d.submission_id = s.id and d.gate = 2;
  end if;
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_out from run_manifests r
   where r.project_id = s.project_id
     and (r.id = v_cited
          or (r.output_commit = s.output_ref
              and exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = r.created_by)));
  return v_out;
end $$;

create or replace function scope_blockers(p_submission uuid, p_cited_run uuid default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb := '[]'::jsonb; o record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  for o in select r.id, t.task from run_manifests r
             cross join lateral jsonb_array_elements_text(case when jsonb_typeof(r.task_scope->'tasks') = 'array' then r.task_scope->'tasks' else '[]'::jsonb end) t(task)
            where r.id = any(counted_scope_runs(p_submission, p_cited_run))
              and not exists (select 1 from package_revisions pr cross join lateral jsonb_array_elements(coalesce(pr.content->'tasks', '[]'::jsonb)) rt
                               where pr.id = s.revision_id and rt->>'id' = t.task)
            order by r.created_at, r.id, t.task loop
    v_out := v_out || to_jsonb(format('run %s worked on task %s, outside the approved revision''s tasks: out-of-scope work cannot satisfy acceptance (AC-29)', o.id, o.task));
  end loop;
  return v_out;
end $$;

CREATE OR REPLACE FUNCTION public.trace_submission(p_submission uuid, p_revision_sha256 text, p_tasks jsonb, p_task_ids jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_dec decisions; v_runs jsonb; v_criteria jsonb; v_run_ids uuid[]; v_counted uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then return null; end if;
  select * into v_dec from decisions d where d.submission_id = s.id and d.gate = 2;
  -- the runs that produced this exact delivered output: same output commit in the project, or the run the decision cites
  v_counted := counted_scope_runs(s.id, null);   -- the runs Gate 2 counts (0078): in_scope agrees with the gate
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_run_ids from run_manifests r
   where r.project_id = s.project_id
     and (r.output_commit = s.output_ref or r.id = try_uuid(v_dec.generated_scope->>'run_manifest_id'));
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'contract_id', r.contract_id, 'output_commit', r.output_commit,
           'task_scope', r.task_scope, 'results', r.results, 'created_at', r.created_at,
           'all_checks_passed', not exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass'),
           'counted', r.id = any(v_counted), 'recorded_by', r.created_by,
           'out_of_scope_tasks', coalesce((select jsonb_agg(t order by t) from jsonb_array_elements_text(
               case when jsonb_typeof(r.task_scope->'tasks') = 'array' then r.task_scope->'tasks' else '[]'::jsonb end) t
             where not p_task_ids ? t), '[]'::jsonb)) order by r.created_at, r.id), '[]'::jsonb)
    into v_runs from run_manifests r where r.id = any(v_run_ids);
  select coalesce(jsonb_agg(jsonb_build_object(
           'criterion_id', c->>'id', 'check', c->>'check',
           'tasks', coalesce((select jsonb_agg(t->>'id' order by t->>'id') from jsonb_array_elements(p_tasks) t
                               where jsonb_typeof(t->'criteria') = 'array' and t->'criteria' ? (c->>'id')), '[]'::jsonb),
           'evidence', coalesce((select jsonb_agg(jsonb_build_object('result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                                   'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.id)
                                 from evidence_items ei where ei.submission_id = s.id and ei.criterion_id = c->>'id'), '[]'::jsonb),
           'assessment', (select jsonb_build_object('verdict', a.verdict, 'version', a.version, 'assessor_id', a.assessor_id, 'at', a.created_at)
                            from assessments a where a.submission_id = s.id and a.criterion_id = c->>'id' order by a.version desc limit 1),
           'run_results', coalesce((select jsonb_agg(jsonb_build_object('run_manifest_id', r.id, 'check', x->>'check', 'outcome', x->>'outcome', 'evidence', x->>'evidence')
                                      order by r.created_at, r.id, x->>'check')
                                    from run_manifests r cross join lateral jsonb_array_elements(r.results) x
                                    where r.id = any(v_run_ids) and x->>'criterion' = c->>'id'), '[]'::jsonb)) order by c->>'id'), '[]'::jsonb)
    into v_criteria from package_revisions pr cross join lateral jsonb_array_elements(coalesce(pr.content->'criteria', '[]'::jsonb)) c where pr.id = s.revision_id;
  return jsonb_build_object(
    'id', s.id, 'version', s.version, 'created_at', s.created_at,
    'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
    'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'content_sha256', s.content_sha256,
    'revision_sha256', s.revision_sha256, 'stale', s.revision_sha256 is distinct from p_revision_sha256,
    'criteria', v_criteria,
    'runs', v_runs,
    'in_scope', not exists (select 1 from jsonb_array_elements(v_runs) r where (r->>'counted')::boolean and jsonb_array_length(r->'out_of_scope_tasks') > 0),
    'decision', case when v_dec.id is null then null else jsonb_build_object('id', v_dec.id, 'gate', v_dec.gate, 'verdict', v_dec.verdict,
                  'actor_id', v_dec.actor_id, 'decided_at', v_dec.decided_at, 'subject_sha256', v_dec.subject_sha256, 'override_id', v_dec.override_id,
                  'generated_scope', v_dec.generated_scope) end,
    'accepted', v_dec.id is not null and v_dec.verdict = 'accept' and v_dec.subject_sha256 = s.content_sha256,
    'acceptance_blockers', acceptance_blockers(s.id));
end $function$;

CREATE OR REPLACE FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_generated_scope jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
        v_changed text[]; v_version text; v_units text[]; v_applies boolean; v_contract uuid; v_run uuid; v_proof jsonb := '{}'::jsonb; v_gs_block jsonb := '[]'::jsonb; v_gs jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate2_accept', p_actor); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(s.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = s.project_id for no key update;           -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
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
  v_block := scope_blockers(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));   -- the run this acceptance cites, too (0077)
  if jsonb_array_length(v_block) > 0 then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %; scope is never overridden', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;
  -- The cited override, if any, must sit on this exact delivered version and name a rule Gate 2 checks (C-11 review, C-12 evidence).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'delivery', p_submission, s.content_sha256, array['C-11', 'C-12']); end if;
  if v_rule is distinct from 'C-11' and approver_contributed_to(p_submission)
     and not exists (select 1 from submission_reviews r where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and r.reviewer_id <> p_actor) then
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
    'contract_id', case when v_applies then v_contract end, 'run_manifest_id', case when v_applies then v_run end, 'proof_id', v_proof->'proof_id',
    'override_id', case when jsonb_array_length(v_gs_block) > 0 then p_override end, 'overridden_conditions', v_gs_block);

  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end, 'generated_scope', v_gs));
end $function$;

revoke execute on function counted_scope_runs(uuid, uuid), scope_blockers(uuid, uuid) from public, anon, authenticated;
grant execute on function counted_scope_runs(uuid, uuid), scope_blockers(uuid, uuid) to service_role;
revoke execute on function trace_submission(uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function trace_submission(uuid, text, jsonb, jsonb) to service_role;
revoke execute on function gate2_accept(uuid, text, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function gate2_accept(uuid, text, uuid, uuid, uuid, jsonb) to service_role;
