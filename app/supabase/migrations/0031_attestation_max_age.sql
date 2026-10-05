-- CyberOS SDD — schema v0, part 31: maximum age of a workstation attestation (DEC-083; EVAL-ATTEST-T2 "re-attest … at least
-- every 30 days"; plan §4.5 "re-attested on any change and periodically"; follow-up of T-AIPORT01-03; Gate 1 DEC-063).
-- Redefines record_attestation and current_attestation (0029).
-- - An attestation expires at most 30 days after it is recorded: no expiry given → attested_at + 30 days; a later expiry is
--   refused. Configuration drift and revocation still lapse it at once (0029).
-- - Rows recorded before this migration without an expiry get attested_at + 30 days, and current_attestation applies the same
--   bound, so no attestation outlives 30 days whatever its row says.

update device_attestations set expires_at = attested_at + interval '30 days'
 where expires_at is null or expires_at > attested_at + interval '30 days';

create or replace function record_attestation(p_device uuid, p_runtime text, p_config_sha256 text, p_statements jsonb, p_expires_at timestamptz, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_key text; v_id uuid; v_expires timestamptz;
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
  if p_expires_at is not null and p_expires_at > now() + interval '30 days' then
    raise exception 'ERR_UNPROCESSABLE: an attestation is valid at most 30 days (DEC-083)' using errcode = 'P0001';
  end if;
  v_expires := coalesce(p_expires_at, now() + interval '30 days');
  update device_attestations set superseded_at = now() where device_id = p_device and superseded_at is null and revoked_at is null;
  insert into device_attestations (device_id, runtime, config_sha256, statements, attested_by, expires_at, request_id)
    values (p_device, p_runtime, p_config_sha256, p_statements, p_actor, v_expires, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_attestation', p_actor, jsonb_build_object('status', 'attested', 'attestation_id', v_id, 'device_id', p_device,
    'config_sha256', p_config_sha256, 'expires_at', v_expires));
end $$;

create or replace function current_attestation(p_device uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'runtime', runtime, 'config_sha256', config_sha256, 'attested_at', attested_at, 'expires_at', expires_at)
    from device_attestations
   where device_id = p_device and superseded_at is null and revoked_at is null
     and now() < least(coalesce(expires_at, attested_at + interval '30 days'), attested_at + interval '30 days')
$$;
