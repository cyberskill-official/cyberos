-- CyberOS SDD — schema v0, part 114: cloud profiles and the server's sender (T-KEYS01-04; spec REQ-KEY-11, AC-75; REQ-AI-02,
-- REQ-AI-13; ADR-010 points 4 and 5; DEC-300, DEC-093). Until now every request went to a paired workstation (ADR-003) and the
-- catalog took workstation entries only (0100). A cloud profile names its provider adapter and an HTTPS endpoint on that adapter's
-- host; its jobs go through the same inference_jobs lifecycle and the same claim, renew, result and fail logic as a workstation's,
-- claimed by the server (device_id null) with a lease of 180 seconds, and never offered to a connector.
--
-- profiles              gains adapter and endpoint (null for a local profile). A profile with an adapter is a cloud profile with
--                       runtime 'cloud:<adapter>' (the form 0005 reserved), an adapter of the registry (app/src/domain/providers) and
--                       an endpoint that is https:// on the adapter's host exactly (no user information, no port); check constraints
--                       hold it for any writer. A cloud row inserted by SQL before 0114, with no adapter, stays valid; the server
--                       ends its jobs failed invalid_request (no adapter to send through).
-- cloud_adapter_host    the adapter's provider host, the one place the database names it; pinned to the registry's host by
--                       tests/provider_adapter.test.ts (state rule clause 1, DEC-248).
-- add_catalog_profile   a new overload with p_adapter and p_endpoint (the existing signature cannot carry them) holds the one
--                       implementation: S only, as 0100, plus for a cloud profile adapter_unknown, endpoint_not_https or
--                       endpoint_wrong_host as the refusal's code. The 0100 signature keeps its grants and calls it with no adapter,
--                       so a local entry is added as before. Added disabled, unpaid (the source and its reservation are T-KEYS01-05's).
-- job_held              the held-job check connector_held_job made, for a device or for the server (p_device null): the job is
--                       claimed by that holder under that claim, its lease and its life not over, its requester still a member.
-- check_result_envelope the result checks connector_result made before the held-job check (an object; no tool or function call
--                       anywhere; only proposal, usage, observed, warnings; a proposal object).
-- store_job_result      the rest of connector_result: REQ-AI-13 recheck (answered refused, reservation released), the workstation's
--                       assurance (a device only: a server send has no device to attest), the proposal's shape against the material
--                       the request was built from (invalid_output, DR-1), the proposal stored, the reservation settled, the answer logged.
-- fail_held_job         the rest of connector_fail: the job ends failed with its failure, its reservation released, the answer logged.
-- job_renew             the lease renewal connector_renew made, for a device (60 s) or the server (180 s).
-- connector_*           patched to call these, signatures and grants unchanged; connector_claim never hands out a cloud job.
-- cloud_claim           the server claims one queued cloud job just before sending it: expire_jobs first, then the job if it is
--                       queued and alive, its profile cloud, its requester admitted and a current member, REQ-AI-13's conditions
--                       met (skip locked: a concurrent sender gets none); lease 180 s, a new claim id, the captured request and its
--                       material (connector_material), and the profile's adapter, endpoint and model. No key here or anywhere.
-- cloud_renew, cloud_result, cloud_fail   the server's renew, result and fail over the same cores, keyed by job and claim; the
--                       request_log actor is the requester. cloud_fail's reasons are declared once in TypeScript (CLOUD_FAILURE_REASONS,
--                       pinned to the list below); a provider's failure is stored as its code and HTTP status only, never its text:
--                       a detail is kept only for the reasons the application's own validation gives (invalid_request,
--                       invalid_output, tool_call_output).
-- cloud_queued_jobs     the cron sweep's list: queued cloud jobs, oldest first.
-- expire_jobs           a lapsed server lease is requeued like a workstation's, and the availability details name the server.
-- inference_job_view    a queued cloud job is waiting, not "no workstation" (it never needs one).
-- Privileges: every new function revoked from PUBLIC, anon and authenticated and granted to service_role; patched functions keep
-- their grants. tests/cloud_jobs.test.ts, tests/provider_adapter.test.ts, tests/api/admin_profiles.test.ts.

alter table profiles add column if not exists adapter text;
alter table profiles add column if not exists endpoint text;

create or replace function cloud_adapter_host(p_adapter text)
 returns text
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case p_adapter when 'anthropic' then 'api.anthropic.com' end;
$function$;

alter table profiles add constraint profiles_adapter_check check (adapter = any (array['anthropic']));
alter table profiles add constraint profiles_cloud_fields_check check (
  (adapter is null) = (endpoint is null) and (adapter is null or (route_class = 'cloud' and runtime = 'cloud:' || adapter)));
alter table profiles add constraint profiles_endpoint_check check (
  endpoint is null or (length(endpoint) <= 500 and substring(endpoint from '^https://([^/?#]*)') = cloud_adapter_host(adapter)));

-- ---------- catalog ----------
create or replace function add_catalog_profile(p_name text, p_runtime text, p_route_class text, p_model_id text, p_model_digest text, p_tier text,
                                               p_evaluation_ref text, p_evaluation_sha256 text, p_evaluated_at timestamptz,
                                               p_adapter text, p_endpoint text, p_actor uuid, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_catalog_profile', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S adds a catalog entry (U-04)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_model_id), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: a catalog entry needs a name and a model id' using errcode = 'P0001'; end if;
  if p_adapter is not null or p_endpoint is not null then   -- REQ-KEY-11: the adapter, and an HTTPS endpoint on its provider's host (0114)
    if p_route_class is distinct from 'cloud' then
      raise exception 'ERR_UNPROCESSABLE: only a cloud profile names an adapter and an endpoint' using errcode = 'P0001'; end if;
    if cloud_adapter_host(p_adapter) is null then
      raise exception 'ERR_UNPROCESSABLE: adapter_unknown: a cloud profile names an adapter of the registry' using errcode = 'P0001'; end if;
    if p_endpoint is null or p_endpoint !~ '^https://' then
      raise exception 'ERR_UNPROCESSABLE: endpoint_not_https: a cloud endpoint is https://' using errcode = 'P0001'; end if;
    if length(p_endpoint) > 500 or substring(p_endpoint from '^https://([^/?#]*)') is distinct from cloud_adapter_host(p_adapter) then
      raise exception 'ERR_UNPROCESSABLE: endpoint_wrong_host: the endpoint''s host must be %', cloud_adapter_host(p_adapter) using errcode = 'P0001'; end if;
    if p_runtime is distinct from 'cloud:' || p_adapter then
      raise exception 'ERR_UNPROCESSABLE: a cloud profile''s runtime is cloud:<adapter>' using errcode = 'P0001'; end if;
  else   -- a workstation entry, as 0100
    if p_runtime is null or p_runtime not in ('lmstudio', 'ollama') then
      raise exception 'ERR_UNPROCESSABLE: runtime must be lmstudio or ollama for a workstation profile (a cloud profile names its adapter and endpoint)' using errcode = 'P0001'; end if;
    if p_route_class is distinct from 'local' then
      raise exception 'ERR_UNPROCESSABLE: route class must be local for a workstation runtime' using errcode = 'P0001'; end if;
  end if;
  if p_tier is null or p_tier not in ('T1', 'T2') then   -- DEC-019: T2 for protected content, T1 for synthetic fixtures; T0 never, T3 reserved
    raise exception 'ERR_UNPROCESSABLE: tier must be T1 or T2 (DEC-019)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_evaluation_ref), '') = '' or p_evaluation_sha256 is null or p_evaluation_sha256 !~ '^[0-9a-f]{64}$' or p_evaluated_at is null then
    raise exception 'ERR_UNPROCESSABLE: a catalog entry needs its evaluation record: report path, its SHA-256 and the evaluation date (REQ-AI-03, AC-06)' using errcode = 'P0001'; end if;
  if exists (select 1 from profiles where name = p_name) then raise exception 'ERR_CONFLICT: a profile with this name exists' using errcode = 'P0001'; end if;
  begin
    insert into profiles (name, runtime, route_class, model_id, model_digest, tier, evaluation_ref, evaluation_sha256, evaluated_at, adapter, endpoint, created_by)
      values (p_name, p_runtime, p_route_class, p_model_id, p_model_digest, p_tier, p_evaluation_ref, p_evaluation_sha256, p_evaluated_at, p_adapter, p_endpoint, p_actor)
      returning id into v_id;
  exception when unique_violation then   -- a concurrent add of the same name
    raise exception 'ERR_CONFLICT: a profile with this name exists' using errcode = 'P0001';
  end;
  v_resp := jsonb_build_object('status', 'added', 'profile_id', v_id, 'enabled', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_catalog_profile', p_actor, v_resp);
  return v_resp;
end $function$;

create or replace function add_catalog_profile(p_name text, p_runtime text, p_route_class text, p_model_id text, p_model_digest text, p_tier text,
                                               p_evaluation_ref text, p_evaluation_sha256 text, p_evaluated_at timestamptz, p_actor uuid, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  perform maintenance_guard();
  return add_catalog_profile(   -- a workstation entry; a cloud entry names its adapter and endpoint through the overload above (0114)
                             p_name, p_runtime, p_route_class, p_model_id, p_model_digest, p_tier, p_evaluation_ref, p_evaluation_sha256,
                             p_evaluated_at, null, null, p_actor, p_request_id);
end $function$;

-- ---------- the shared cores of the workstation and the server paths ----------
create or replace function job_held(p_job uuid, p_claim uuid, p_device uuid, p_user uuid)
 returns inference_jobs
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_job inference_jobs; v_holder text := case when p_device is null then 'the server' else 'this device' end;
begin
  select * into v_job from inference_jobs where id = p_job and device_id is not distinct from p_device for update;
  if not found or v_job.status <> 'claimed' then raise exception 'ERR_STALE: job not held by %', v_holder using errcode = 'P0001'; end if;   -- no existence probe (DEC-173)
  if p_claim is null or v_job.claim_id is distinct from p_claim then raise exception 'ERR_STALE: result from an earlier claim of this job' using errcode = 'P0001'; end if;
  if v_job.lease_until < now() or v_job.expires_at < now() then raise exception 'ERR_STALE: lease or job expired' using errcode = 'P0001'; end if;
  if not is_current_member(v_job.project_id, p_user) then raise exception 'ERR_FORBIDDEN: membership no longer current' using errcode = 'P0001'; end if;
  return v_job;
end $function$;

create or replace function check_result_envelope(p_result jsonb)
 returns void
 language plpgsql
 immutable
 set search_path to 'public'
as $function$
declare v_key text;
begin
  if p_result is null or jsonb_typeof(p_result) <> 'object' then raise exception 'ERR_UNPROCESSABLE: result must be an object' using errcode = 'P0001'; end if;
  if jsonb_path_exists(p_result, 'lax $.**.tool_calls') or jsonb_path_exists(p_result, 'lax $.**.function_call')
     or jsonb_path_exists(p_result, 'lax $.** ? (@.type == "tool_use" || @.type == "tool_call" || @.type == "function_call")') then
    raise exception 'ERR_UNPROCESSABLE: tool-call outputs are rejected (inference only)' using errcode = 'P0001';
  end if;
  for v_key in select jsonb_object_keys(p_result) loop
    if v_key not in ('proposal', 'usage', 'observed', 'warnings') then raise exception 'ERR_UNPROCESSABLE: unknown result field %', v_key using errcode = 'P0001'; end if;
  end loop;
  if jsonb_typeof(p_result->'proposal') is distinct from 'object' then raise exception 'ERR_UNPROCESSABLE: proposal must be an object' using errcode = 'P0001'; end if;
end $function$;

create or replace function store_job_result(p_job inference_jobs, p_result jsonb, p_actor uuid, p_op text, p_request_id uuid, p_device uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_resp jsonb; v_base integer; v_current integer; v_draft uuid; v_proposal uuid; v_issues text[]; v_reason text;
begin
  perform maintenance_guard();
  v_reason := inference_request_refusal(p_job.project_id, p_job.profile_id);
  if v_reason is not null then   -- REQ-AI-13: answered, not raised, so ending the job and releasing its reservation commit (0105)
    update inference_jobs set status = 'refused', refusal_reason = v_reason, completed_at = now(), lease_until = null, claim_id = null
     where id = p_job.id;
    update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job.id and status = 'reserved';
    v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job.id, 'reason', v_reason, 'proposed', false);
    insert into request_log (request_id, operation, actor_id, response) values (p_request_id, p_op, p_actor, v_resp);
    return v_resp;
  end if;
  if p_device is not null then   -- a workstation's assurance (0031); the server's send has no device to attest (0114)
    perform check_result_assurance(p_job.id, p_device, coalesce(p_result->'observed', '{}'::jsonb));
  end if;
  v_draft := (p_job.request->'source_draft'->>'draft_id')::uuid; v_base := (p_job.request->'source_draft'->>'version')::integer;
  -- DR-1: the proposal keeps the shape of the draft it was made from (the content the sender received, 0028 connector_material).
  v_issues := proposal_shape_issues(p_result->'proposal', connector_material(p_job.id)->'source_draft');
  if cardinality(v_issues) > 0 then
    raise exception 'ERR_UNPROCESSABLE: invalid_output: proposal does not match the draft''s fields: %',
      array_to_string(v_issues[1:10], '; ') || case when cardinality(v_issues) > 10 then format('; and %s more', cardinality(v_issues) - 10) else '' end using errcode = 'P0001';
  end if;
  select current_version into v_current from drafts where id = v_draft;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (p_job.conversation_id, p_job.project_id, 'ai', v_base, p_result->'proposal', p_actor) returning id into v_proposal;
  update inference_jobs set status = 'completed', result = p_result, result_proposal_id = v_proposal, result_stale = (v_current <> v_base), completed_at = now(), lease_until = null where id = p_job.id;
  perform settle_job_reservation(p_job.id, p_result -> 'usage');                      -- settled with its result (F-094)
  v_resp := jsonb_build_object('status', 'stored', 'job_id', p_job.id, 'proposal_id', v_proposal, 'stale_draft', v_current <> v_base, 'applied', false,
                               'assurance_tier', p_result->'observed'->'assurance'->>'tier');
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, p_op, p_actor, v_resp);
  return v_resp;
end $function$;

create or replace function fail_held_job(p_job uuid, p_failure jsonb, p_actor uuid, p_op text, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  update inference_jobs set status = 'failed', failure = p_failure, completed_at = now(), lease_until = null where id = p_job;
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
  v_resp := jsonb_build_object('status', 'failed', 'job_id', p_job, 'reason', p_failure->>'reason', 'proposed', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, p_op, p_actor, v_resp);
  return v_resp;
end $function$;

create or replace function job_renew(p_job uuid, p_claim uuid, p_device uuid, p_user uuid, p_seconds integer)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_project uuid;
begin
  perform maintenance_guard();
  select project_id into v_project from inference_jobs
   where id = p_job and device_id is not distinct from p_device and claim_id = p_claim and status = 'claimed' and lease_until > now() and expires_at > now();
  if not found then raise exception 'ERR_STALE: lease not held' using errcode = 'P0001'; end if;   -- no existence probe (DEC-173)
  if v_project is not null and not is_current_member(v_project, p_user) then
    raise exception 'ERR_FORBIDDEN: membership no longer current' using errcode = 'P0001';
  end if;
  update inference_jobs set lease_until = now() + make_interval(secs => p_seconds)
   where id = p_job and device_id is not distinct from p_device and claim_id = p_claim and status = 'claimed' and lease_until > now() and expires_at > now();
  if not found then raise exception 'ERR_STALE: lease not held' using errcode = 'P0001'; end if;
end $function$;

-- ---------- the workstation path, over the cores (signatures and grants unchanged) ----------
create or replace function connector_held_job(p_device uuid, p_user uuid, p_job uuid, p_claim uuid)
 returns inference_jobs
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  return job_held(p_job, p_claim, p_device, p_user);
end $function$;

create or replace function connector_claim(p_token_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_dev record; v_job record; v_claim uuid := gen_random_uuid();
begin
  perform maintenance_guard();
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
      and inference_request_refusal(j.project_id, j.profile_id) is null   -- REQ-AI-13 (0105; expire_jobs above has ended such jobs)
      and not exists (select 1 from profiles p where p.id = j.profile_id and p.route_class = 'cloud')   -- REQ-KEY-11: the server's (0114)
    order by j.created_at limit 1 for update skip locked;
  if not found then return jsonb_build_object('status', 'none'); end if;
  update inference_jobs set status = 'claimed', device_id = v_dev.id, lease_until = now() + interval '60 seconds', claim_id = v_claim, attempts = attempts + 1 where id = v_job.id;
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'claim_id', v_claim, 'attempt', v_job.attempts + 1, 'lease_seconds', 60,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material', connector_material(v_job.id),
    'assurance', jsonb_build_object('required_tier', job_required_tier(v_job.id), 'attestation', current_attestation(v_dev.id)));
end $function$;

create or replace function connector_renew(p_token_hash text, p_job uuid, p_claim uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_dev record;
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  if not is_admitted(v_dev.user_id) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform job_renew(p_job, p_claim, v_dev.id, v_dev.user_id, 60);
  update devices set last_seen_at = now() where id = v_dev.id;
  return jsonb_build_object('status', 'renewed', 'lease_seconds', 60);
end $function$;

create or replace function connector_result(p_token_hash text, p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_resp jsonb; v_dev record; v_job inference_jobs;
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_result', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  return store_job_result(v_job, p_result, v_dev.user_id, 'connector_result', p_request_id, v_dev.id);
end $function$;

create or replace function connector_fail(p_token_hash text, p_job uuid, p_claim uuid, p_reason text, p_detail text, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_resp jsonb; v_dev record;
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_fail', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason not in ('tool_call_output', 'invalid_request', 'invalid_output', 'endpoint_refused', 'runtime_error', 'runtime_unavailable',
                      'route_not_local', 'capability_missing', 'assurance_unmet') then
    raise exception 'ERR_UNPROCESSABLE: unknown failure reason' using errcode = 'P0001';
  end if;
  perform connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'detail', left(coalesce(p_detail, ''), 500)), v_dev.user_id, 'connector_fail', p_request_id);
end $function$;

-- ---------- the server path (REQ-KEY-11; ADR-010 point 5) ----------
create or replace function cloud_claim(p_job uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_job inference_jobs; v_prof profiles; v_claim uuid := gen_random_uuid();
begin
  perform maintenance_guard();
  perform expire_jobs();   -- a lapsed lease requeued, an expired job ended, a paused or unavailable one refused (0105)
  select j.* into v_job from inference_jobs j join profiles p on p.id = j.profile_id
    where j.id = p_job and j.status = 'queued' and j.expires_at > now() and p.route_class = 'cloud'
      and is_admitted(j.created_by) and is_current_member(j.project_id, j.created_by)
      and inference_request_refusal(j.project_id, j.profile_id) is null   -- REQ-AI-13 at hand-out
    for update of j skip locked;
  if not found then return jsonb_build_object('status', 'none', 'job_id', p_job); end if;
  select * into v_prof from profiles where id = v_job.profile_id;
  update inference_jobs set status = 'claimed', device_id = null, lease_until = now() + interval '180 seconds', claim_id = v_claim, attempts = attempts + 1
   where id = v_job.id;
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'claim_id', v_claim, 'attempt', v_job.attempts + 1, 'lease_seconds', 180,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material', connector_material(v_job.id),
    'created_by', v_job.created_by, 'project_id', v_job.project_id,
    'profile', jsonb_build_object('id', v_prof.id, 'adapter', v_prof.adapter, 'endpoint', v_prof.endpoint, 'model_id', v_prof.model_id));
end $function$;

create or replace function cloud_renew(p_job uuid, p_claim uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_user uuid;
begin
  perform maintenance_guard();
  select created_by into v_user from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: lease not held' using errcode = 'P0001'; end if;
  perform job_renew(p_job, p_claim, null, v_user, 180);
  return jsonb_build_object('status', 'renewed', 'lease_seconds', 180);
end $function$;

create or replace function cloud_result(p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_resp jsonb; v_user uuid; v_job inference_jobs;
begin
  perform maintenance_guard();
  select created_by into v_user from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: job not held by the server' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'cloud_result', v_user, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  v_job := job_held(p_job, p_claim, null, v_user);
  return store_job_result(v_job, p_result, v_user, 'cloud_result', p_request_id, null);
end $function$;

create or replace function cloud_fail(p_job uuid, p_claim uuid, p_reason text, p_http_status integer, p_detail text, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_resp jsonb; v_user uuid;
begin
  perform maintenance_guard();
  select created_by into v_user from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: job not held by the server' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'cloud_fail', v_user, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason is null or p_reason not in ('key_unavailable', 'key_invalid', 'provider_forbidden', 'provider_rate_limited', 'provider_unavailable',
                      'provider_error', 'provider_timeout', 'provider_unreachable', 'invalid_request', 'invalid_output', 'tool_call_output') then
    raise exception 'ERR_UNPROCESSABLE: unknown failure reason' using errcode = 'P0001';
  end if;
  if p_http_status is not null and (p_http_status < 100 or p_http_status > 599) then
    raise exception 'ERR_UNPROCESSABLE: http status out of range' using errcode = 'P0001';
  end if;
  perform job_held(p_job, p_claim, null, v_user);
  -- ADR-010 point 6: a provider's failure is its code and HTTP status, never its text; a detail only from the application's own checks.
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'http_status', p_http_status,
    'detail', case when p_reason in ('invalid_request', 'invalid_output', 'tool_call_output') then left(coalesce(p_detail, ''), 500)
                   when p_http_status is not null then format('HTTP %s', p_http_status) else '' end),
    v_user, 'cloud_fail', p_request_id);
end $function$;

create or replace function cloud_queued_jobs(p_limit integer)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(id order by created_at), '[]'::jsonb) from (
    select j.id, j.created_at from inference_jobs j join profiles p on p.id = j.profile_id
     where j.status = 'queued' and j.expires_at > now() and p.route_class = 'cloud'
     order by j.created_at limit greatest(0, least(coalesce(p_limit, 50), 500))) q;
$function$;

-- ---------- expiry and the job view ----------
create or replace function expire_jobs()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare n integer;
begin
  perform maintenance_guard();
  update inference_jobs set status = 'expired',
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'expired_waiting',
           'detail', case when exists (select 1 from profiles p where p.id = profile_id and p.route_class = 'cloud')
                          then 'the server did not send the job before it expired' else 'no paired workstation took the job before it expired' end))
   where status = 'queued' and expires_at < now();
  get diagnostics n = row_count;
  update inference_jobs set status = 'expired', lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'expired_running', 'device_id', device_id,
           'detail', case when device_id is null then 'the job expired while the server held it' else 'the job expired while a workstation held it' end))
   where status = 'claimed' and expires_at < now();
  update inference_jobs set status = 'queued', device_id = null, lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'lease_lapsed', 'device_id', device_id,
           'detail', case when device_id is null then 'the server''s send ended without a result (stopped or timed out); the job waits for the next send'
                          else 'the workstation stopped renewing its lease (asleep, disconnected, runtime unloaded or stopped)' end))
   where status = 'claimed' and lease_until < now() and expires_at >= now();
  update inference_jobs set status = 'refused', refusal_reason = inference_request_refusal(project_id, profile_id), expires_at = null
   where status = 'queued' and inference_request_refusal(project_id, profile_id) is not null;   -- REQ-AI-13: ended, never handed out (0105)
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.status in ('expired', 'refused') and r.status = 'reserved';
  perform settle_job_reservation(j.id, j.result -> 'usage') from inference_jobs j       -- completed before 0058 (F-094)
    where j.status = 'completed' and exists (select 1 from allowance_reservations r where r.job_id = j.id and r.status = 'reserved');
  return n;
end $function$;

create or replace function inference_job_view(p_job uuid, p_actor uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_job inference_jobs; v_seen timestamptz; v_devices integer; v_connected boolean; v_state text; v_reason text; v_cloud boolean;
begin
  if not exists (select 1 from maintenance_windows where ended_at is null) then
    perform expire_jobs();                                                        -- a write: skipped during a window (review4)
  end if;
  select * into v_job from inference_jobs where id = p_job;
  if not found or not is_current_member(v_job.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  select count(*), max(last_seen_at) into v_devices, v_seen from devices where user_id = v_job.created_by and revoked_at is null;
  v_connected := v_seen is not null and v_seen > now() - interval '45 seconds';
  v_cloud := exists (select 1 from profiles where id = v_job.profile_id and route_class = 'cloud');   -- sent by the server, never a workstation (0114)
  v_state := case v_job.status when 'queued' then case when v_connected or v_cloud then 'waiting' else 'unavailable' end
                               when 'claimed' then 'running' else v_job.status end;
  v_reason := case
    when v_state = 'unavailable' and v_devices = 0 then 'no workstation is paired for the requester'
    when v_state = 'unavailable' then 'no paired workstation is connected (asleep, offline or connector stopped); the request waits until it expires and is never sent elsewhere'
    when v_job.status = 'failed' then v_job.failure->>'reason'
    when v_job.status = 'expired' then 'no result before the job expired'
    when v_job.status = 'refused' then v_job.refusal_reason
    else null end;
  return jsonb_build_object('job_id', v_job.id, 'status', v_job.status, 'state', v_state, 'reason', v_reason,
    'failure', v_job.failure, 'attempts', v_job.attempts, 'availability', v_job.availability,
    'expires_at', v_job.expires_at, 'proposal_id', v_job.result_proposal_id, 'stale_draft', v_job.result_stale,
    'assurance_tier', v_job.result->'observed'->'assurance'->>'tier',
    'workstation', jsonb_build_object('paired_devices', v_devices, 'last_seen_at', v_seen, 'connected', v_connected),
    'manual_work_available', true);
end $function$;

-- ---------- privileges: new functions to service_role only ----------
do $$
declare f text;
begin
  foreach f in array array[
    'cloud_adapter_host(text)',
    'add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, text, text, uuid, uuid)',
    'job_held(uuid, uuid, uuid, uuid)', 'check_result_envelope(jsonb)', 'store_job_result(inference_jobs, jsonb, uuid, text, uuid, uuid)',
    'fail_held_job(uuid, jsonb, uuid, text, uuid)', 'job_renew(uuid, uuid, uuid, uuid, integer)',
    'cloud_claim(uuid)', 'cloud_renew(uuid, uuid)', 'cloud_result(uuid, uuid, jsonb, uuid)', 'cloud_fail(uuid, uuid, text, integer, text, uuid)',
    'cloud_queued_jobs(integer)']
  loop
    execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', f, f);
  end loop;
end $$;
