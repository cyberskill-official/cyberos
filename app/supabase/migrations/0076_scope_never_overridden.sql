-- CyberOS SDD — schema v0, part 76: out-of-scope work is refused at Gate 2 whatever override is cited (C-37 review of the
-- release-readiness branch, medium 1; amends 0075).
-- 0075 listed out-of-scope work among acceptance_blockers, which gate2_accept lets a GOD override of C-12 clear. C-32 lets an
-- override bypass process rules only (C-10, C-11, C-12 evidence sufficiency, C-26, C-06 prerequisites); scope is not one of them,
-- and gate2_accept already refuses a superseded revision whatever override is cited. So:
-- - scope_blockers(submission) names each run of the delivered version (its output commit, or the run its Gate 2 decision cites,
--   as trace_submission reads them, 0050) that worked on a task outside the approved revision's tasks;
-- - acceptance_blockers lists them as before (the trace and the review inbox show them);
-- - gate2_accept refuses them in its never-overridable block, before any cited override is considered.
-- An index serves the run lookup by project and output commit.
create index if not exists run_manifests_project_output on run_manifests (project_id, output_commit);

create or replace function scope_blockers(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb := '[]'::jsonb; v_cited uuid; o record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  select try_uuid(d.generated_scope->>'run_manifest_id') into v_cited from decisions d where d.submission_id = s.id and d.gate = 2;
  for o in select r.id, t.task from run_manifests r
             cross join lateral jsonb_array_elements_text(case when jsonb_typeof(r.task_scope->'tasks') = 'array' then r.task_scope->'tasks' else '[]'::jsonb end) t(task)
            where r.project_id = s.project_id and (r.output_commit = s.output_ref or r.id = v_cited)
              and not exists (select 1 from package_revisions pr cross join lateral jsonb_array_elements(coalesce(pr.content->'tasks', '[]'::jsonb)) rt
                               where pr.id = s.revision_id and rt->>'id' = t.task)
            order by r.created_at, r.id, t.task loop
    v_out := v_out || to_jsonb(format('run %s worked on task %s, outside the approved revision''s tasks: out-of-scope work cannot satisfy acceptance (AC-29)', o.id, o.task));
  end loop;
  return v_out;
end $$;

create or replace function acceptance_blockers(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb; c text; v_verdict text; f record; a record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_out := submission_blockers(p_submission);
  foreach c in array revision_criteria(s.revision_id) loop
    select verdict into v_verdict from assessments where submission_id = p_submission and criterion_id = c order by version desc limit 1;
    if v_verdict is null then v_out := v_out || to_jsonb(format('criterion %s not yet assessed', c));
    elsif v_verdict <> 'satisfied' then v_out := v_out || to_jsonb(format('criterion %s assessed as not satisfied', c));
    end if;
  end loop;
  for f in select fi.seq, fi.text from findings fi where fi.submission_id = p_submission and fi.severity = 'blocking' and finding_status(fi.id) = 'open' order by fi.seq loop
    v_out := v_out || to_jsonb(format('blocking finding F-%s open: %s', f.seq, left(f.text, 120)));
  end loop;
  for a in select ei.criterion_id, ei.object_sha256 from evidence_items ei
            where ei.submission_id = p_submission and ei.object_sha256 is not null
              and not exists (select 1 from object_bindings b where b.sha256 = ei.object_sha256 and b.project_id = s.project_id and b.tombstoned_at is null)
            order by ei.criterion_id, ei.object_sha256 loop
    v_out := v_out || to_jsonb(format('criterion %s evidence attachment %s is no longer bound to this project (tombstoned or missing)', a.criterion_id, left(a.object_sha256, 12)));
  end loop;
  return v_out || scope_blockers(p_submission);
end $$;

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
  v_block := scope_blockers(p_submission);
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
GRANT EXECUTE ON FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid, p_generated_scope jsonb) TO service_role;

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
   where exists (select 1 from current_coverage_units(p_project) c where c.classification = 'generated' and units_overlap(x, c.unit));
$function$;

revoke execute on function scope_blockers(uuid), acceptance_blockers(uuid) from public, anon, authenticated;
grant execute on function scope_blockers(uuid), acceptance_blockers(uuid) to service_role;
revoke execute on function gate2_accept(uuid, text, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function gate2_accept(uuid, text, uuid, uuid, uuid, jsonb) to service_role;
