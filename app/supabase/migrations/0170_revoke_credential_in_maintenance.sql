-- CyberOS SDD - schema v0, part 170: the person or S can revoke a paired credential during a maintenance window (T-CH01-01;
-- DEC-452, revision v0.27.2; spec REQ-CH-03, section 13 row "Recovery in progress"; ADR-014 Context; ADR-017 point 2). It
-- depends on 0164. The function keeps its signature, its attributes and its grant.
--
-- the problem    revoke_paired_credential (0163, 0164) called maintenance_guard first, and it wrote its request log through
--                log_and_return, which calls maintenance_guard too. So during a maintenance window nobody could revoke a
--                credential. This was true also for a lost or leaked credential.
-- the change     The function makes no maintenance check. It writes its request log through god_log_and_return, the logging
--                helper that makes no maintenance check (ADR-016 point 4). Its other checks, its lock order (the users row,
--                then the credential, as end_admission) and its answers stay the same as in 0164.
-- a restore      A restore from a backup that was made before the revocation undoes it. Then the credential is valid again
--                until someone revokes it again or it expires. The operator's guide says so (docs/guide/operator.md).

create or replace function revoke_paired_credential(p_credential uuid, p_actor uuid, p_request_id uuid) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; c paired_credentials;
begin
  -- no maintenance_guard: a revocation also works during a maintenance window (DEC-452)
  v_resp := replay(p_request_id, 'revoke_paired_credential', p_actor); if v_resp is not null then return v_resp; end if;
  -- the users row first, then the credential: the order of end_admission (security review of 08ac048bb)
  perform 1 from users u where u.id = (select x.user_id from paired_credentials x where x.id = p_credential) for key share;
  select * into c from paired_credentials
    where id = p_credential and p_actor is not null and is_admitted(p_actor) and (user_id = p_actor or is_org_admin(p_actor)) for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if c.revoked_at is not null then
    v_resp := jsonb_build_object('status', 'unchanged', 'credential_id', c.id, 'state', 'revoked', 'revoked_at', c.revoked_at);
  else
    update paired_credentials set revoked_at = now(), revoked_by = p_actor where id = c.id;
    v_resp := jsonb_build_object('status', 'revoked', 'credential_id', c.id, 'state', 'revoked', 'revoked_at', now());
  end if;
  return god_log_and_return(p_request_id, 'revoke_paired_credential', p_actor, v_resp);   -- the helper makes no maintenance check
end $$;
