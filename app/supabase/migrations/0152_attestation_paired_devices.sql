-- CyberOS SDD — schema v0, part 152: an attestation counts only for a paired device (REQ-AI-14, AC-63; REC-AUDIT-006 DB1-1).
-- Provisional number: the merge slot gives the final one (docs/guide/agent.md, rule 5).
--
-- Before: when S unpaired a device, or end_admission revoked a person's devices, the last attestation of that device stayed
-- 'current' in attestation_listing, and S saw a revoke control for a device that no connector path accepts. The connector paths
-- read the device by its token with revoked_at null, so "current" had two meanings (DEC-248 clause 2).
--
-- - current_attestation(device): returns null when the device is revoked. The listing, check_result_assurance and the claim's
--   assurance block all call it, so they share one rule. Same signature, grants and result.
-- - attestation_listing(actor): lists the attestations of paired devices only (REQ-AI-14: "the attestations of every paired
--   device"). Body as 0151 defined it, with `d.revoked_at is null` added to the join; the refusal and its code do not change.
-- tests/api/attestation_listing.test.ts.

create or replace function current_attestation(p_device uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', a.id, 'runtime', a.runtime, 'config_sha256', a.config_sha256, 'attested_at', a.attested_at, 'expires_at', a.expires_at)
    from device_attestations a join devices d on d.id = a.device_id and d.revoked_at is null
   where a.device_id = p_device and a.superseded_at is null and a.revoked_at is null
     and now() < attestation_ends_at(a.attested_at, a.expires_at)
$$;
revoke execute on function current_attestation(uuid) from public, anon, authenticated;
grant execute on function current_attestation(uuid) to service_role;

create or replace function attestation_listing(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object('attestations', coalesce((select jsonb_agg(jsonb_build_object(
      'attestation_id', a.id, 'device_id', d.id, 'device_name', d.name, 'owner_id', d.user_id, 'owner_email', o.email,
      'runtime', a.runtime, 'config_sha256', a.config_sha256, 'attested_at', a.attested_at,
      'expires_at', attestation_ends_at(a.attested_at, a.expires_at),
      'state', case when a.revoked_at is not null then 'revoked'
                    when a.superseded_at is not null then 'superseded'
                    when current_attestation(a.device_id)->>'id' = a.id::text then 'current'
                    else 'expired' end,
      'revoked_at', a.revoked_at, 'revoked_by', a.revoked_by, 'revoked_by_email', r.email)
    order by a.attested_at desc, a.id)
    from device_attestations a join devices d on d.id = a.device_id and d.revoked_at is null
    join users o on o.id = d.user_id left join users r on r.id = a.revoked_by), '[]'::jsonb));
end $$;
revoke execute on function attestation_listing(uuid) from public, anon, authenticated;
grant execute on function attestation_listing(uuid) to service_role;
