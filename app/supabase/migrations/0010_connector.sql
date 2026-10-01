-- CyberOS SDD — schema v0, part 10: workstation connector job model (architecture §7; spec REQ-AI-08/09; ADR-003).
-- Pairing: member generates a one-time code in the GUI; the connector exchanges it for a device token (only its hash is
-- stored). Claim: outbound polling, lease 60 s renewable, one active job per device, expiry 10 min, membership + pairing
-- rechecked on claim and on result. Result: stale draft → stored for reconciliation (as a proposal on the old base),
-- never applied; a proposal is never applied automatically anyway (REQ-AI-02). Inference only — no other access.

create table if not exists devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id),
  name         text not null,
  token_hash   text not null unique,
  paired_at    timestamptz not null default now(),
  revoked_at   timestamptz,
  last_seen_at timestamptz
);
create table if not exists pairing_codes (
  code       text primary key,
  user_id    uuid not null references users(id),
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
alter table inference_jobs add column if not exists device_id uuid references devices(id);
alter table inference_jobs add column if not exists result jsonb;
alter table inference_jobs add column if not exists result_proposal_id uuid references proposals(id);
alter table inference_jobs add column if not exists result_stale boolean;
alter table inference_jobs add column if not exists completed_at timestamptz;

alter table devices enable row level security;
alter table pairing_codes enable row level security;
create policy devices_self_read on devices for select using (user_id = auth.uid());
-- pairing_codes: no direct access.

create or replace function create_pairing_code(p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_code text;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_admitted(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  v_code := upper(substr(encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'), 1, 8));
  insert into pairing_codes (code, user_id, expires_at) values (v_code, p_actor, now() + interval '10 minutes');
  return log_and_return(p_request_id, 'create_pairing_code', p_actor, jsonb_build_object('status', 'issued', 'code', v_code, 'expires_in_seconds', 600));
end $$;

-- Connector side: exchange the one-time code; the server stores only the token hash. The device token is returned once.
create or replace function pair_device(p_code text, p_device_name text, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_id uuid;
begin
  select user_id into v_user from pairing_codes where code = p_code and used_at is null and expires_at > now() for update;
  if not found then raise exception 'ERR_FORBIDDEN: invalid or expired pairing code' using errcode = 'P0001'; end if;
  update pairing_codes set used_at = now() where code = p_code;
  insert into devices (user_id, name, token_hash) values (v_user, p_device_name, p_token_hash) returning id into v_id;
  return jsonb_build_object('status', 'paired', 'device_id', v_id, 'user_id', v_user);
end $$;

create or replace function revoke_device(p_device uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  update devices set revoked_at = now() where id = p_device and user_id = p_actor and revoked_at is null;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return log_and_return(p_request_id, 'revoke_device', p_actor, jsonb_build_object('status', 'revoked', 'device_id', p_device));
end $$;

create or replace function expire_jobs() returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update inference_jobs set status = 'expired' where status = 'queued' and expires_at < now();
  get diagnostics n = row_count;
  update inference_jobs set status = 'queued', device_id = null, lease_until = null where status = 'claimed' and lease_until < now() and expires_at >= now();  -- lease lapsed: back to the queue
  update inference_jobs set status = 'expired' where status = 'claimed' and expires_at < now();
  return n;
end $$;

-- Claim one job for the paired user's currently authorized projects; one active lease per device.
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
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'lease_seconds', 60, 'request', v_job.request, 'request_sha256', v_job.request_sha256);
end $$;

create or replace function connector_renew(p_token_hash text, p_job uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dev uuid;
begin
  select id into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  update inference_jobs set lease_until = now() + interval '60 seconds' where id = p_job and device_id = v_dev and status = 'claimed' and lease_until > now() and expires_at > now();
  if not found then raise exception 'ERR_STALE: lease not held' using errcode = 'P0001'; end if;
  return jsonb_build_object('status', 'renewed', 'lease_seconds', 60);
end $$;

-- Result: rechecks device, lease, membership and draft version. Stored as an editable AI proposal on the request's base
-- version; if the draft moved on, it is flagged stale and left for reconciliation (applying it will conflict, REQ-J02-04).
create or replace function connector_result(p_token_hash text, p_job uuid, p_result jsonb, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_job record; v_base integer; v_current integer; v_draft uuid; v_proposal uuid; v_content jsonb;
begin
  select response into v_resp from request_log where request_id = p_request_id; if found then return v_resp; end if;
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  select * into v_job from inference_jobs where id = p_job for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_job.device_id is distinct from v_dev.id or v_job.status <> 'claimed' then raise exception 'ERR_STALE: job not held by this device' using errcode = 'P0001'; end if;
  if v_job.lease_until < now() or v_job.expires_at < now() then raise exception 'ERR_STALE: lease or job expired' using errcode = 'P0001'; end if;
  if not is_current_member(v_job.project_id, v_dev.user_id) then raise exception 'ERR_FORBIDDEN: membership no longer current' using errcode = 'P0001'; end if;
  if p_result ? 'tool_calls' then raise exception 'ERR_UNPROCESSABLE: tool-call outputs are rejected (inference only)' using errcode = 'P0001'; end if;
  v_draft := (v_job.request->'source_draft'->>'draft_id')::uuid; v_base := (v_job.request->'source_draft'->>'version')::integer;
  select current_version into v_current from drafts where id = v_draft;
  v_content := coalesce(p_result->'proposal', '{}'::jsonb);
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (v_job.conversation_id, v_job.project_id, 'ai', v_base, v_content, v_dev.user_id) returning id into v_proposal;
  update inference_jobs set status = 'completed', result = p_result, result_proposal_id = v_proposal, result_stale = (v_current <> v_base), completed_at = now(), lease_until = null where id = p_job;
  v_resp := jsonb_build_object('status', 'stored', 'job_id', p_job, 'proposal_id', v_proposal, 'stale_draft', v_current <> v_base, 'applied', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_result', v_dev.user_id, v_resp);
  return v_resp;
end $$;

revoke all on function create_pairing_code(uuid, uuid) from public;
revoke all on function pair_device(text, text, text) from public;
revoke all on function revoke_device(uuid, uuid, uuid) from public;
revoke all on function expire_jobs() from public;
revoke all on function connector_claim(text) from public;
revoke all on function connector_renew(text, uuid) from public;
revoke all on function connector_result(text, uuid, jsonb, uuid) from public;
