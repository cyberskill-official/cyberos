-- CyberOS SDD — schema v0, part 26: Gate 2 generated-scope condition (T-EVID01-01; spec v0.4 §6 "Gate 2 accept" row, AC-42;
-- REQ-SRC-02, REQ-SRC-03, REQ-SRC-05; REQ-J05-04; constitution C-12, C-32; ADR-007; REC-AUDIT-002 F-08; Gate 1 DEC-075).
-- Builds the "generated-scope proof when applicable" condition named in T-GUI04-03 (0018/0019 did not check it).
-- Every Gate 2 decision now states generated scope: the units the delivery changes and the coverage-inventory version they were
-- checked against. When a changed unit is classified as generated scope in that inventory version, Gate 2 is refused unless a
-- generation manifest (the frozen generation contract of the approved revision) and regeneration/check evidence for the exact
-- delivered output (a run manifest from the approved source, for that contract, whose output is the delivered output and which
-- produced every changed generated unit, with all deciding checks passing) are attached, and the run's checks were assessed by
-- someone who is neither a declared contributor nor the submitter (the evidence reviewer once 0027 is applied). When no changed
-- unit is generated scope, the decision records the condition as not applicable with the inventory version. A decision silent on
-- generated scope cannot be recorded (function and table check). The one exception is a GOD override of C-12 (evidence
-- sufficiency) on the same delivered version; it never stands in for the statement itself, the inventory version or its freshness.
-- Recording or reclassifying a unit and the Gate 2 check take the same per-project lock, so a reclassification is ordered
-- before or after a decision, never interleaved; a decision citing an older inventory version is refused as stale.

-- ---------- the decision record ----------
alter table decisions add column if not exists generated_scope jsonb;
alter table decisions drop constraint if exists decisions_gate2_states_generated_scope;
-- NOT VALID: binds every new Gate 2 decision; a pre-0026 decision (none is recorded in the main project) is left as it was.
alter table decisions add constraint decisions_gate2_states_generated_scope check (
  gate <> 2 or (
    generated_scope is not null
    and coalesce(jsonb_typeof(generated_scope->'applies'), '') = 'boolean'
    and coalesce(generated_scope->>'coverage_version', '') ~ '^[0-9a-f]{64}$'
    and coalesce(generated_scope->>'condition', '') in ('proof', 'not_applicable', 'overridden')
    and ((generated_scope->>'condition') = 'not_applicable') = not ((generated_scope->>'applies')::boolean)
    and ((generated_scope->>'condition') <> 'overridden' or override_id is not null))) not valid;

-- ---------- coverage inventory: current units, version, generated units a change touches ----------
create or replace function current_coverage_units(p_project uuid) returns setof coverage_units language sql stable security definer set search_path = public as $$
  select distinct on (c.unit) c.* from coverage_units c where c.project_id = p_project order by c.unit, c.created_at desc, c.id desc;
$$;

-- The inventory version a Gate 2 decision cites: a digest over the current version of every unit. Any recorded unit version
-- (classification, eligibility, a new proof) yields a new inventory version.
create or replace function coverage_inventory_version(p_project uuid) returns text language sql stable security definer set search_path = public as $$
  select canonical_sha256(coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'unit', c.unit, 'classification', c.classification, 'eligibility', c.eligibility) order by c.unit)
    from current_coverage_units(p_project) c), '[]'::jsonb));
$$;

-- A changed unit touches an inventory unit when they are the same path or one contains the other ("app/src/gen" ⊃ "app/src/gen/a.ts").
create or replace function units_overlap(a text, b text) returns boolean language sql immutable set search_path = public as $$
  select x = y or starts_with(x, y || '/') or starts_with(y, x || '/') from (select rtrim(btrim(a), '/') as x, rtrim(btrim(b), '/') as y) t;
$$;

create or replace function generated_units_changed(p_project uuid, p_changed text[]) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct c.unit order by c.unit), '{}') from current_coverage_units(p_project) c
   where c.classification = 'generated' and exists (select 1 from unnest(p_changed) x where units_overlap(x, c.unit));
$$;

-- The changed units that fall in generated scope (each must be produced by the regeneration; anything else is a hand patch).
create or replace function generated_changes(p_project uuid, p_changed text[]) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct x order by x), '{}') from unnest(p_changed) x
   where exists (select 1 from current_coverage_units(p_project) c where c.classification = 'generated' and units_overlap(x, c.unit));
$$;

-- ---------- the proof for generated scope ----------
-- Independent assessment of a regeneration's checks: the assessor is neither a declared contributor (or operator) nor the submitter
-- of this delivery (record_proof already refuses the run's creator). 0027 adds: the project's evidence reviewer at the time.
create or replace function generation_proof_assessor_ok(p_proof uuid, p_submission uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from proofs p join submissions s on s.id = p_submission
    where p.id = p_proof and p.project_id = s.project_id and p.assessed_by <> s.submitter_id
      and not exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p.assessed_by));
$$;

-- What keeps the attached manifest and run from proving the changed generated units (p_units: the changed paths in generated
-- scope) of this exact delivery: {blockers, proof_id}.
create or replace function generated_scope_proof(p_submission uuid, p_units text[], p_contract uuid, p_run uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s submissions; k generation_contracts; r run_manifests; p proofs; u text; v_out jsonb := '[]'::jsonb; v_units text := array_to_string(p_units, ', ');
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_contract is null then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array(format('generated scope (AC-42): the delivery changes generated unit(s) %s and no generation manifest is attached', v_units)));
  end if;
  select * into k from generation_contracts where id = p_contract and project_id = s.project_id and frozen_at is not null;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array('generated scope (AC-42): the attached generation manifest is not a frozen generation contract of this project'));
  end if;
  if k.revision_id is distinct from s.revision_id then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s does not match the approved generation contract — it does not belong to the approved revision this delivery implements', k.name, k.version));
  end if;
  if p_run is null then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb(format('generated scope (AC-42): no regeneration/check evidence attached for the exact delivered output %s', s.output_ref)));
  end if;
  select * into r from run_manifests where id = p_run and project_id = s.project_id;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb('generated scope (AC-42): the attached regeneration run is not a run manifest of this project'::text));
  end if;
  if r.contract_id <> k.id or r.contract_sha256 <> k.contract_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another configuration — run %s used another generation contract than the attached manifest %s v%s', r.id, k.name, k.version));
  end if;
  if coalesce(r.source_hashes->>'package', '') <> s.revision_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration ran from another source — package digest %s is not the approved revision %s', coalesce(r.source_hashes->>'package', 'none'), s.revision_sha256));
  end if;
  if r.output_commit is distinct from s.output_ref then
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
  select * into p from proofs x where x.run_manifest_id = r.id and generation_proof_assessor_ok(x.id, p_submission) order by x.created_at desc, x.id desc limit 1;
  if not found then
    v_out := v_out || to_jsonb('generated scope (AC-42): the regeneration checks lack an independent assessment (by someone who is neither a declared contributor nor the submitter)'::text);
  elsif p.verdict <> 'pass' then
    v_out := v_out || to_jsonb('generated scope (AC-42): the independent assessment of the regeneration failed'::text);
  end if;
  return jsonb_build_object('proof_id', case when jsonb_array_length(v_out) = 0 then p.id end, 'blockers', v_out);
end $$;

-- What the delivery view shows for one version: the inventory version and its generated units (what the decision is checked
-- against), the frozen contracts of the revision it implements and the regeneration runs recorded for its exact output.
create or replace function delivery_generated_scope(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'coverage_version', coverage_inventory_version(s.project_id),
    'generated_units', coalesce((select jsonb_agg(c.unit order by c.unit) from current_coverage_units(s.project_id) c where c.classification = 'generated'), '[]'::jsonb),
    'contracts', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'version', k.version, 'contract_sha256', k.contract_sha256) order by k.name, k.version)
                  from generation_contracts k where k.project_id = s.project_id and k.revision_id = s.revision_id and k.frozen_at is not null), '[]'::jsonb),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'contract_id', r.contract_id, 'kind', r.kind, 'output_commit', r.output_commit,
                  'outputs', (select coalesce(jsonb_agg(o order by o), '[]'::jsonb) from jsonb_object_keys(r.output_hashes) o),
                  'all_checks_passed', not exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass'),
                  'assessment', (select jsonb_build_object('verdict', p.verdict, 'assessor', (select email from users where id = p.assessed_by), 'at', p.created_at)
                                 from proofs p where p.run_manifest_id = r.id and generation_proof_assessor_ok(p.id, s.id) order by p.created_at desc, p.id desc limit 1)) order by r.created_at)
                  from run_manifests r where r.project_id = s.project_id and r.output_commit = s.output_ref), '[]'::jsonb));
end $$;

-- ---------- recording a unit or a proof takes the per-project coverage lock (0009 otherwise unchanged) ----------
create or replace function record_coverage_unit(p_project uuid, p_unit text, p_classification text, p_rationale text, p_provenance jsonb, p_eligibility text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || p_project, 0));   -- serializes with Gate 2's generated-scope check (AC-42)
  insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, created_by)
    values (p_project, p_unit, p_classification, p_rationale, coalesce(p_provenance, '{}'::jsonb), coalesce(p_eligibility, 'eligible'), p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_coverage_unit', p_actor, jsonb_build_object('status', 'recorded', 'coverage_unit_id', v_id));
end $$;

create or replace function record_proof(p_run uuid, p_verdict text, p_notes text, p_units jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_creator uuid; v_kind text; v_id uuid; u text; v_cu record;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id, created_by, kind into v_project, v_creator, v_kind from run_manifests where id = p_run;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_actor = v_creator then raise exception 'ERR_FORBIDDEN: the proof must be assessed independently of the run creator' using errcode = 'P0001'; end if;
  if p_verdict not in ('pass', 'fail') then raise exception 'ERR_UNPROCESSABLE: verdict must be pass or fail' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || v_project, 0));   -- new unit versions: serialized with Gate 2 (AC-42)
  insert into proofs (project_id, run_manifest_id, kind, verdict, notes, assessed_by) values (v_project, p_run, v_kind, p_verdict, p_notes, p_actor) returning id into v_id;
  for u in select jsonb_array_elements_text(coalesce(p_units, '[]'::jsonb)) loop
    select * into v_cu from coverage_units where project_id = v_project and unit = u order by created_at desc limit 1;
    if found then   -- new version of the unit pointing at this proof; history retained
      insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, last_proof_id, created_by)
        values (v_project, u, v_cu.classification, v_cu.rationale, v_cu.provenance || jsonb_build_object('run_manifest_id', p_run), case when p_verdict = 'pass' then v_cu.eligibility else 'ineligible' end, v_id, p_actor);
    end if;
  end loop;
  return log_and_return(p_request_id, 'record_proof', p_actor, jsonb_build_object('status', p_verdict, 'proof_id', v_id));
end $$;

-- ---------- Gate 2 (0019) with the generated-scope statement ----------
-- The 5-argument shape is replaced by one that also takes the statement:
-- {applies, changed_units[], coverage_version, contract_id?, run_manifest_id?}.
drop function if exists gate2_accept(uuid, text, uuid, uuid, uuid);
create or replace function gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid default null, p_generated_scope jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
        v_changed text[]; v_version text; v_units text[]; v_applies boolean; v_contract uuid; v_run uuid; v_proof jsonb := '{}'::jsonb; v_gs_block jsonb := '[]'::jsonb; v_gs jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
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
  -- Never overridable (REQ-J05-04, C-32): actor, digest, superseded scope (C-14 ordering), latest version (AC-17), attribution (C-09).
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    raise exception 'ERR_UNPROCESSABLE: no accountable contributor declared (U-06, C-09); attribution is never overridden' using errcode = 'P0001';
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
end $$;

-- delivery_view (0019) gains each version's generated-scope context and the decision's generated-scope record.
create or replace function delivery_view(p_delivery uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v record;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
    'is_god', is_current_god(p_actor),
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'generated_scope', delivery_generated_scope(s.id),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers(s.id)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id where s.delivery_id = v.id), '[]'::jsonb));
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function current_coverage_units(uuid), coverage_inventory_version(uuid), units_overlap(text, text), generated_units_changed(uuid, text[]), generated_changes(uuid, text[]),
  generation_proof_assessor_ok(uuid, uuid), generated_scope_proof(uuid, text[], uuid, uuid), delivery_generated_scope(uuid),
  record_coverage_unit(uuid, text, text, text, jsonb, text, uuid, uuid), record_proof(uuid, text, text, jsonb, uuid, uuid),
  gate2_accept(uuid, text, uuid, uuid, uuid, jsonb), delivery_view(uuid, uuid) from public, anon, authenticated;
grant execute on function current_coverage_units(uuid), coverage_inventory_version(uuid), units_overlap(text, text), generated_units_changed(uuid, text[]), generated_changes(uuid, text[]),
  generation_proof_assessor_ok(uuid, uuid), generated_scope_proof(uuid, text[], uuid, uuid), delivery_generated_scope(uuid),
  record_coverage_unit(uuid, text, text, text, jsonb, text, uuid, uuid), record_proof(uuid, text, text, jsonb, uuid, uuid),
  gate2_accept(uuid, text, uuid, uuid, uuid, jsonb), delivery_view(uuid, uuid) to service_role;
