-- CyberOS SDD — schema v0, part 29: route assurance for workstation results (T-AIPORT01-03; plan §4.5 tiers, §4.6 route checks;
-- spec REQ-AI-04, REQ-AI-05, REQ-AI-11, AC-27; EVAL-ATTEST-T2; DEC-019 minimum tiers; Gate 1 DEC-063 under revision v0.5).
-- Redefines connector_claim, connector_result and connector_fail (0028).
-- - Attestation (tier T2): the workstation owner records a signed operator attestation for one paired device: the EVAL-ATTEST-T2
--   statements for its runtime, all affirmed, bound to the configuration digest the connector computes (runtime, version,
--   endpoint, model, digest, quantization, context). One current attestation per device; a new one supersedes it; the owner or
--   S revokes it. Recording one is the owner's act and needs no other authorization.
-- - Claim tells the connector the tier the job requires (the profile's tier; DEC-019's protected-content minimum T2 when the
--   profile sets none) and the device's current attestation, so the connector refuses before dispatch when it cannot meet it.
-- - Result: the connector's observed assurance is re-checked here: tier at least the required one; a T2 claim must name the
--   device's current, unrevoked, unexpired attestation and the same configuration digest — any drift since attestation lapses
--   the claim (plan §4.6 "configuration change after attestation"). T0 is never accepted; T3 is reserved and refused.
-- - Fail: adds reasons route_not_local, capability_missing and assurance_unmet (REQ-AI-03, REQ-AI-11).

create table if not exists device_attestations (
  id              uuid primary key default gen_random_uuid(),
  device_id       uuid not null references devices(id),
  runtime         text not null check (runtime in ('lmstudio', 'ollama')),
  config_sha256   text not null check (config_sha256 ~ '^[0-9a-f]{64}$'),
  statements      jsonb not null,
  attested_by     uuid not null references users(id),
  attested_at     timestamptz not null default now(),
  expires_at      timestamptz,
  superseded_at   timestamptz,
  revoked_at      timestamptz,
  revoked_by      uuid references users(id),
  request_id      uuid not null unique
);
create unique index if not exists device_attestations_current_uq on device_attestations (device_id) where superseded_at is null and revoked_at is null;
alter table device_attestations enable row level security;
-- No client grants: read and written only through the functions below (service role).

-- The statements of EVAL-ATTEST-T2 an attestation must affirm, per runtime.
create or replace function attestation_statements(p_runtime text) returns text[]
language sql immutable set search_path = public as $$
  select array['loopback_only', 'no_cloud_models', 'no_tool_integrations', 'chat_storage_off', 'logs_within_7_days', 'no_synced_copies', 'loss_reported_as_incident']
    || case p_runtime when 'lmstudio' then array['runtime_auth_on', 'lm_link_off', 'serve_on_network_off', 'mcp_via_api_off']
                      when 'ollama'   then array['ollama_host_loopback', 'not_signed_in_cloud', 'no_api_key', 'context_set_explicitly']
                      else array[]::text[] end
$$;

create or replace function record_attestation(p_device uuid, p_runtime text, p_config_sha256 text, p_statements jsonb, p_expires_at timestamptz, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_key text; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select * into v_dev from devices where id = p_device for update;
  if not found or v_dev.user_id <> p_actor then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- only the owner attests its device
  if v_dev.revoked_at is not null then raise exception 'ERR_FORBIDDEN: device revoked' using errcode = 'P0001'; end if;
  if not is_admitted(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_runtime not in ('lmstudio', 'ollama') then raise exception 'ERR_UNPROCESSABLE: runtime must be lmstudio or ollama' using errcode = 'P0001'; end if;
  if p_config_sha256 is null or p_config_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: config digest must be a sha256 hex digest' using errcode = 'P0001'; end if;
  if p_statements is null or jsonb_typeof(p_statements) <> 'object' then raise exception 'ERR_UNPROCESSABLE: statements must be an object' using errcode = 'P0001'; end if;
  foreach v_key in array attestation_statements(p_runtime) loop
    if p_statements->v_key is distinct from 'true'::jsonb then raise exception 'ERR_UNPROCESSABLE: statement % is not affirmed', v_key using errcode = 'P0001'; end if;
  end loop;
  if p_expires_at is not null and p_expires_at <= now() then raise exception 'ERR_UNPROCESSABLE: expiry must be in the future' using errcode = 'P0001'; end if;
  update device_attestations set superseded_at = now() where device_id = p_device and superseded_at is null and revoked_at is null;
  insert into device_attestations (device_id, runtime, config_sha256, statements, attested_by, expires_at, request_id)
    values (p_device, p_runtime, p_config_sha256, p_statements, p_actor, p_expires_at, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_attestation', p_actor, jsonb_build_object('status', 'attested', 'attestation_id', v_id, 'device_id', p_device, 'config_sha256', p_config_sha256));
end $$;

create or replace function revoke_attestation(p_attestation uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_owner uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select d.user_id into v_owner from device_attestations a join devices d on d.id = a.device_id where a.id = p_attestation and a.revoked_at is null;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_owner <> p_actor and not is_org_admin(p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  update device_attestations set revoked_at = now(), revoked_by = p_actor where id = p_attestation;
  return log_and_return(p_request_id, 'revoke_attestation', p_actor, jsonb_build_object('status', 'revoked', 'attestation_id', p_attestation));
end $$;

-- The device's attestation in force now, or null.
create or replace function current_attestation(p_device uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'runtime', runtime, 'config_sha256', config_sha256, 'attested_at', attested_at, 'expires_at', expires_at)
    from device_attestations
   where device_id = p_device and superseded_at is null and revoked_at is null and (expires_at is null or expires_at > now())
$$;

create or replace function tier_rank(p_tier text) returns integer language sql immutable set search_path = public as $$
  select case p_tier when 'T0' then 0 when 'T1' then 1 when 'T2' then 2 when 'T3' then 3 end
$$;

-- The tier a job requires: the profile's tier, else DEC-019's minimum for protected content (T2).
create or replace function job_required_tier(p_job uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(p.tier, 'T2') from inference_jobs j left join profiles p on p.id = j.profile_id where j.id = p_job
$$;

create or replace function connector_claim(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dev record; v_job record;
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  if not is_admitted(v_dev.user_id) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  update devices set last_seen_at = now() where id = v_dev.id;
  perform expire_jobs();
  if exists (select 1 from inference_jobs where device_id = v_dev.id and status = 'claimed' and lease_until > now()) then
    return jsonb_build_object('status', 'busy');   -- one active job per device
  end if;
  select j.* into v_job from inference_jobs j
    where j.status = 'queued' and j.expires_at > now() and j.created_by = v_dev.user_id and is_current_member(j.project_id, v_dev.user_id)
    order by j.created_at limit 1 for update skip locked;
  if not found then return jsonb_build_object('status', 'none'); end if;
  update inference_jobs set status = 'claimed', device_id = v_dev.id, lease_until = now() + interval '60 seconds' where id = v_job.id;
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'lease_seconds', 60,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material', connector_material(v_job.id),
    'assurance', jsonb_build_object('required_tier', job_required_tier(v_job.id), 'attestation', current_attestation(v_dev.id)));
end $$;

-- The observed assurance a result or the connector claims, checked against the job and the device's attestation.
create or replace function check_result_assurance(p_job uuid, p_device uuid, p_observed jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
declare v_a jsonb := p_observed->'assurance'; v_tier text; v_required text := job_required_tier(p_job); v_att jsonb;
begin
  if v_a is null or jsonb_typeof(v_a) <> 'object' then raise exception 'ERR_UNPROCESSABLE: result carries no observed assurance' using errcode = 'P0001'; end if;
  v_tier := v_a->>'tier';
  if tier_rank(v_tier) is null or v_tier = 'T3' then raise exception 'ERR_UNPROCESSABLE: unknown or reserved assurance tier' using errcode = 'P0001'; end if;
  if tier_rank(v_tier) < tier_rank(v_required) then
    raise exception 'ERR_UNPROCESSABLE: assurance % below the required %', v_tier, v_required using errcode = 'P0001';
  end if;
  if v_tier = 'T0' then raise exception 'ERR_UNPROCESSABLE: assurance T0 is never accepted' using errcode = 'P0001'; end if;
  if v_tier = 'T2' then
    v_att := current_attestation(p_device);
    if v_att is null or v_att->>'id' is distinct from v_a->>'attestation_id' then
      raise exception 'ERR_UNPROCESSABLE: attestation lapsed (not the current attestation of this device)' using errcode = 'P0001';
    end if;
    if v_att->>'config_sha256' is distinct from v_a->>'config_sha256' then
      raise exception 'ERR_UNPROCESSABLE: attestation lapsed (configuration changed since attestation)' using errcode = 'P0001';
    end if;
  end if;
end $$;

create or replace function connector_result(p_token_hash text, p_job uuid, p_result jsonb, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_job inference_jobs; v_base integer; v_current integer; v_draft uuid; v_proposal uuid; v_key text;
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_result', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' then raise exception 'ERR_UNPROCESSABLE: result must be an object' using errcode = 'P0001'; end if;
  if jsonb_path_exists(p_result, 'lax $.**.tool_calls') or jsonb_path_exists(p_result, 'lax $.**.function_call')
     or jsonb_path_exists(p_result, 'lax $.** ? (@.type == "tool_use" || @.type == "tool_call" || @.type == "function_call")') then
    raise exception 'ERR_UNPROCESSABLE: tool-call outputs are rejected (inference only)' using errcode = 'P0001';
  end if;
  for v_key in select jsonb_object_keys(p_result) loop
    if v_key not in ('proposal', 'usage', 'observed', 'warnings') then raise exception 'ERR_UNPROCESSABLE: unknown result field %', v_key using errcode = 'P0001'; end if;
  end loop;
  if jsonb_typeof(p_result->'proposal') is distinct from 'object' then raise exception 'ERR_UNPROCESSABLE: proposal must be an object' using errcode = 'P0001'; end if;
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job);
  perform check_result_assurance(p_job, v_dev.id, coalesce(p_result->'observed', '{}'::jsonb));
  v_draft := (v_job.request->'source_draft'->>'draft_id')::uuid; v_base := (v_job.request->'source_draft'->>'version')::integer;
  select current_version into v_current from drafts where id = v_draft;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (v_job.conversation_id, v_job.project_id, 'ai', v_base, p_result->'proposal', v_dev.user_id) returning id into v_proposal;
  update inference_jobs set status = 'completed', result = p_result, result_proposal_id = v_proposal, result_stale = (v_current <> v_base), completed_at = now(), lease_until = null where id = p_job;
  v_resp := jsonb_build_object('status', 'stored', 'job_id', p_job, 'proposal_id', v_proposal, 'stale_draft', v_current <> v_base, 'applied', false,
                               'assurance_tier', p_result->'observed'->'assurance'->>'tier');
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_result', v_dev.user_id, v_resp);
  return v_resp;
end $$;

create or replace function connector_fail(p_token_hash text, p_job uuid, p_reason text, p_detail text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_job inference_jobs;
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_fail', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason not in ('tool_call_output', 'invalid_request', 'invalid_output', 'endpoint_refused', 'runtime_error',
                      'route_not_local', 'capability_missing', 'assurance_unmet') then
    raise exception 'ERR_UNPROCESSABLE: unknown failure reason' using errcode = 'P0001';
  end if;
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job);
  update inference_jobs set status = 'failed', failure = jsonb_build_object('reason', p_reason, 'detail', left(coalesce(p_detail, ''), 500)),
    completed_at = now(), lease_until = null where id = p_job;
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
  v_resp := jsonb_build_object('status', 'failed', 'job_id', p_job, 'reason', p_reason, 'proposed', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_fail', v_dev.user_id, v_resp);
  return v_resp;
end $$;

revoke execute on function attestation_statements(text), record_attestation(uuid, text, text, jsonb, timestamptz, uuid, uuid), revoke_attestation(uuid, uuid, uuid),
  current_attestation(uuid), tier_rank(text), job_required_tier(uuid), check_result_assurance(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function attestation_statements(text), record_attestation(uuid, text, text, jsonb, timestamptz, uuid, uuid), revoke_attestation(uuid, uuid, uuid),
  current_attestation(uuid), tier_rank(text), job_required_tier(uuid), check_result_assurance(uuid, uuid, jsonb) to service_role;
revoke all on device_attestations from anon, authenticated;
grant all on device_attestations to service_role;
