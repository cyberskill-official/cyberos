-- CyberOS SDD — schema v0, part 108: the attestation listing for S (REQ-AI-14, AC-63; T-STATE01-07; REC-AUDIT-005 db-discovery-ai-3 #7).
-- revoke_attestation already allowed an organization admin, but nothing let S find an attestation id, and attestation history had
-- no read path.
--
-- - attestation_ends_at(attested_at, expires_at): when an attestation stops counting, its own expiry capped at 30 days (0031). The
--   one place that formula lives: current_attestation (redefined here, same signature, grants and result) and the listing call it.
-- - attestation_listing(actor): S only (ERR_FORBIDDEN otherwise). Every paired device's attestations, newest first, by identifier
--   only: attestation, device id and name, owner id and email, runtime, configuration digest, attested and expiry times, and one
--   state. 'revoked' (with who and when) wins over 'superseded'; 'current' is the row current_attestation returns for its device
--   (DEC-248 (2): one derivation of current), anything else is 'expired'. No statements, no project content (REQ-ACC-03).
-- Who may revoke is unchanged. Execute is service_role only. tests/api/attestation_listing.test.ts, tests/review6_attestations_history.test.ts.

create or replace function attestation_ends_at(p_attested_at timestamptz, p_expires_at timestamptz) returns timestamptz
language sql stable set search_path = public as $$
  select least(coalesce(p_expires_at, p_attested_at + interval '30 days'), p_attested_at + interval '30 days')
$$;
revoke execute on function attestation_ends_at(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function attestation_ends_at(timestamptz, timestamptz) to service_role;

create or replace function current_attestation(p_device uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'runtime', runtime, 'config_sha256', config_sha256, 'attested_at', attested_at, 'expires_at', expires_at)
    from device_attestations
   where device_id = p_device and superseded_at is null and revoked_at is null
     and now() < attestation_ends_at(attested_at, expires_at)
$$;
revoke execute on function current_attestation(uuid) from public, anon, authenticated;
grant execute on function current_attestation(uuid) to service_role;

create or replace function attestation_listing(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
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
    from device_attestations a join devices d on d.id = a.device_id join users o on o.id = d.user_id left join users r on r.id = a.revoked_by), '[]'::jsonb));
end $$;
revoke execute on function attestation_listing(uuid) from public, anon, authenticated;
grant execute on function attestation_listing(uuid) to service_role;
