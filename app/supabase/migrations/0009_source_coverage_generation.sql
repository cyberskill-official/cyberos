-- CyberOS SDD — schema v0, part 9: coverage inventory, generation contracts, run manifests, proofs.
-- Source: spec §11 REQ-SRC-01 (contract + run manifest), REQ-SRC-03 (coverage inventory with provenance, last proof,
-- eligibility; history retained), REQ-SRC-05 (deciding checks protected from candidate-driven replacement; independent
-- assessment), REQ-SRC-06 (manifest fields); AC-31, AC-32, AC-33; architecture §2 "portability & proof", §8.

-- Coverage inventory: append-only versions per unit; the latest row per (project, unit) is current.
create table if not exists coverage_units (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects(id),
  unit           text not null,                       -- path or component name
  classification text not null check (classification in ('governing-input', 'generated', 'transitional', 'excluded', 'external-dependency')),
  rationale      text not null,
  provenance     jsonb not null default '{}'::jsonb,  -- {source_sha256, contract_id, run_manifest_id, commit, ...}
  eligibility    text not null default 'eligible' check (eligibility in ('eligible', 'ineligible', 'retired', 'unavailable')),
  last_proof_id  uuid,
  created_at     timestamptz not null default now(),
  created_by     uuid not null references users(id)
);
create index if not exists coverage_units_unit_idx on coverage_units (project_id, unit, created_at desc);

-- Generation contract: immutable once frozen (sha256 over its governing fields). A new version = a new row.
create table if not exists generation_contracts (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects(id),
  revision_id      uuid references package_revisions(id),  -- the approved package it belongs to
  name             text not null,                          -- e.g. gen-draft-v1
  version          integer not null,
  recipe_sha256    text not null,                          -- hash of the recipe document bytes
  allowed_inputs   jsonb not null,                         -- [{ref, sha256}]
  dependency_pins  jsonb not null,                         -- {lockfile_sha256, toolchain:{node,...}}
  profile_bounds   jsonb not null,
  declared_network jsonb not null,
  deciding_checks  jsonb not null,                         -- approved before generation; protected from replacement
  contract_sha256  text not null,
  frozen_at        timestamptz,
  created_at       timestamptz not null default now(),
  created_by       uuid not null references users(id),
  unique (project_id, name, version)
);

create table if not exists run_manifests (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references projects(id),
  contract_id        uuid not null references generation_contracts(id),
  contract_sha256    text not null,                         -- must equal the frozen contract's digest (mismatch → rejected)
  source_hashes      jsonb not null,                        -- {package, policy, adr[...]}
  task_scope         jsonb not null,
  actual_inputs      jsonb not null,                        -- [{ref, sha256}] ⊆ allowed_inputs
  toolchain          jsonb not null,
  recipe_command     text not null,
  environment_ref    text not null,                         -- isolated workspace identifier
  agent_observed     jsonb not null default '{}'::jsonb,    -- {agent, model, digest, settings} when observable
  output_commit      text,
  output_hashes      jsonb not null,
  results            jsonb not null,                        -- [{check, criterion, outcome, evidence}]
  unknown_metadata   jsonb not null default '[]'::jsonb,    -- disclosed, never hidden
  isolation_observations jsonb not null default '[]'::jsonb,
  kind               text not null check (kind in ('clean-regeneration', 'repair', 'handoff', 'expansion')),
  request_id         uuid not null unique,
  created_at         timestamptz not null default now(),
  created_by         uuid not null references users(id)
);

create table if not exists proofs (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  run_manifest_id uuid not null references run_manifests(id),
  kind            text not null,
  verdict         text not null check (verdict in ('pass', 'fail')),
  notes           text,
  assessed_by     uuid not null references users(id),       -- independent: never the run's creator
  created_at      timestamptz not null default now()
);

alter table coverage_units       enable row level security;
alter table generation_contracts enable row level security;
alter table run_manifests        enable row level security;
alter table proofs               enable row level security;
create policy coverage_member_read  on coverage_units       for select using (is_current_member(project_id, auth.uid()));
create policy contracts_member_read on generation_contracts for select using (is_current_member(project_id, auth.uid()));
create policy runs_member_read      on run_manifests        for select using (is_current_member(project_id, auth.uid()));
create policy proofs_member_read    on proofs               for select using (is_current_member(project_id, auth.uid()));

-- ---------- T-SOURCE01-01 ----------
create or replace function record_coverage_unit(p_project uuid, p_unit text, p_classification text, p_rationale text, p_provenance jsonb, p_eligibility text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, created_by)
    values (p_project, p_unit, p_classification, p_rationale, coalesce(p_provenance, '{}'::jsonb), coalesce(p_eligibility, 'eligible'), p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_coverage_unit', p_actor, jsonb_build_object('status', 'recorded', 'coverage_unit_id', v_id));
end $$;

-- Current inventory = latest version per unit, with its last proof; history stays in the table (AC-33: limits exposed, nothing deleted).
create or replace function coverage_inventory(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('unit', c.unit, 'classification', c.classification, 'rationale', c.rationale, 'provenance', c.provenance, 'eligibility', c.eligibility,
      'last_proof', (select jsonb_build_object('id', p.id, 'kind', p.kind, 'verdict', p.verdict, 'run_manifest_id', p.run_manifest_id, 'at', p.created_at) from proofs p where p.id = c.last_proof_id),
      'versions', (select count(*) from coverage_units x where x.project_id = c.project_id and x.unit = c.unit)) order by c.unit)
    from coverage_units c where c.project_id = p_project
      and c.created_at = (select max(created_at) from coverage_units y where y.project_id = c.project_id and y.unit = c.unit)), '[]'::jsonb);
end $$;

-- ---------- T-SOURCE01-02 ----------
create or replace function create_generation_contract(p_project uuid, p_revision uuid, p_name text, p_recipe_sha256 text, p_allowed_inputs jsonb, p_dependency_pins jsonb, p_profile_bounds jsonb, p_declared_network jsonb, p_deciding_checks jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid; v_version integer; v_sha text; v_rev_status text;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_revision is not null then
    select status into v_rev_status from package_revisions where id = p_revision and project_id = p_project;
    if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
  if jsonb_typeof(p_deciding_checks) <> 'array' or jsonb_array_length(p_deciding_checks) = 0 then raise exception 'ERR_UNPROCESSABLE: deciding checks must be approved before generation' using errcode = 'P0001'; end if;
  select coalesce(max(version), 0) + 1 into v_version from generation_contracts where project_id = p_project and name = p_name;
  v_sha := canonical_sha256(jsonb_build_object('name', p_name, 'version', v_version, 'recipe_sha256', p_recipe_sha256, 'allowed_inputs', p_allowed_inputs, 'dependency_pins', p_dependency_pins, 'profile_bounds', p_profile_bounds, 'declared_network', p_declared_network, 'deciding_checks', p_deciding_checks));
  insert into generation_contracts (project_id, revision_id, name, version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_by)
    values (p_project, p_revision, p_name, v_version, p_recipe_sha256, p_allowed_inputs, p_dependency_pins, p_profile_bounds, p_declared_network, p_deciding_checks, v_sha, now(), p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'create_generation_contract', p_actor, jsonb_build_object('status', 'frozen', 'contract_id', v_id, 'version', v_version, 'contract_sha256', v_sha));
end $$;

-- A run manifest is accepted only against a frozen contract whose digest it cites; its actual inputs must be a subset of the
-- allowed inputs and its results must name exactly the contract's deciding checks (candidate-driven replacement rejected).
create or replace function record_run_manifest(p_contract uuid, p_contract_sha256 text, p_kind text, p_source_hashes jsonb, p_task_scope jsonb, p_actual_inputs jsonb, p_toolchain jsonb, p_recipe_command text, p_environment_ref text, p_agent_observed jsonb, p_output_commit text, p_output_hashes jsonb, p_results jsonb, p_unknown_metadata jsonb, p_isolation jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_sha text; v_allowed jsonb; v_checks jsonb; v_id uuid; v_bad jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id, contract_sha256, allowed_inputs, deciding_checks into v_project, v_sha, v_allowed, v_checks from generation_contracts where id = p_contract and frozen_at is not null;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_contract_sha256 <> v_sha then raise exception 'ERR_UNPROCESSABLE: mismatched proof — contract digest differs' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(a->>'ref'), '[]'::jsonb) into v_bad from jsonb_array_elements(coalesce(p_actual_inputs, '[]'::jsonb)) a
    where not exists (select 1 from jsonb_array_elements(v_allowed) w where w->>'ref' = a->>'ref' and w->>'sha256' = a->>'sha256');
  if jsonb_array_length(v_bad) > 0 then raise exception 'ERR_UNPROCESSABLE: undeclared or changed inputs used: %', v_bad using errcode = 'P0001'; end if;
  if (select coalesce(jsonb_agg(c->>'check' order by c->>'check'), '[]'::jsonb) from jsonb_array_elements(v_checks) c)
     <> (select coalesce(jsonb_agg(r->>'check' order by r->>'check'), '[]'::jsonb) from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) r) then
    raise exception 'ERR_UNPROCESSABLE: results must report exactly the approved deciding checks (no candidate-driven replacement)' using errcode = 'P0001';
  end if;
  if p_output_hashes is null or jsonb_typeof(p_output_hashes) <> 'object' or p_output_hashes = '{}'::jsonb then raise exception 'ERR_UNPROCESSABLE: output hashes required' using errcode = 'P0001'; end if;
  insert into run_manifests (project_id, contract_id, contract_sha256, source_hashes, task_scope, actual_inputs, toolchain, recipe_command, environment_ref, agent_observed, output_commit, output_hashes, results, unknown_metadata, isolation_observations, kind, request_id, created_by)
    values (v_project, p_contract, p_contract_sha256, p_source_hashes, p_task_scope, coalesce(p_actual_inputs, '[]'::jsonb), p_toolchain, p_recipe_command, p_environment_ref, coalesce(p_agent_observed, '{}'::jsonb), p_output_commit, p_output_hashes, p_results, coalesce(p_unknown_metadata, '[]'::jsonb), coalesce(p_isolation, '[]'::jsonb), p_kind, p_request_id, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_run_manifest', p_actor, jsonb_build_object('status', 'recorded', 'run_manifest_id', v_id, 'all_checks_passed', not exists (select 1 from jsonb_array_elements(p_results) r where r->>'outcome' <> 'pass')));
end $$;

-- Independent assessment: the assessor is a member other than the run's creator. Links the proof to coverage units given.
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

revoke all on function record_coverage_unit(uuid, text, text, text, jsonb, text, uuid, uuid) from public;
revoke all on function coverage_inventory(uuid, uuid) from public;
revoke all on function create_generation_contract(uuid, uuid, text, text, jsonb, jsonb, jsonb, jsonb, jsonb, uuid, uuid) from public;
revoke all on function record_run_manifest(uuid, text, text, jsonb, jsonb, jsonb, jsonb, text, text, jsonb, text, jsonb, jsonb, jsonb, jsonb, uuid, uuid) from public;
revoke all on function record_proof(uuid, text, text, jsonb, uuid, uuid) from public;
