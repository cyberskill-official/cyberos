-- CyberOS SDD - schema v0, part 174: the lists of paired credentials (T-CH01-02; spec §27 REQ-CH-03; ADR-017 points 2 and 5; plan
-- §25 and §6 row CH-01, revocation, expiry and re-pairing; DEC-248 clauses 2 and 4). It depends on 0163 and 0173. The number is
-- provisional: it is taken as the next free one at merge (tasks §35). Security-sensitive (access rules): reviewed at high effort.
--
-- why          migration 0163 gives service_role no privilege on paired_credentials, so the screens cannot read the table. These two
--              read functions give each screen what it shows and never the credential's hash.
-- person       my_paired_credentials(actor): the actor's own credentials, newest first. Each row gives the device, the source, when
--              it was made, expires and was last used, when and by whom it was revoked, and its state. The state comes from
--              paired_credential_state(), the one function that decides it (channels.ts CREDENTIAL_STATES). A person who is not
--              admitted still sees their own list: it holds nothing of another person.
-- owner        paired_credentials_admin_view(actor): S's list of every credential, by person and device (REQ-CH-03 "S sees every
--              credential by person and device"). Anyone else is refused [core:not_owner] 403, as provider_keys_admin_view is.
--              The guard asks god_set_aside, as the guard of every read of S does.
-- revoke       the person and S revoke a credential by revoke_paired_credential (0173), unchanged.
-- self         paired_credential_id(hash): the id of the credential that has this hash, else null. The revoke route asks it for
--              the credential that signs a request: a bearer revokes only that credential (the CLI's logout). A browser session
--              keeps the rules of 0173 (the coordinator's reading M-4; pending:ch01-bearer-revoke).
-- replay       pairing_code_matches(pairing, code hash): whether the pairing holds this code's hash. approve_pairing replays the
--              answer of an earlier request with the same request id, and that answer holds no code. The route asks this function
--              before it shows a code in a redirect: a code that the database does not hold is never sent to a client.
-- Privileges: all four functions are granted to service_role only; the application calls them with the signed-in actor.

create function my_paired_credentials(p_actor uuid) returns jsonb
  language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'device_label', c.device_label, 'source', c.source,
      'created_at', c.created_at, 'expires_at', c.expires_at, 'last_used_at', c.last_used_at,
      'revoked_at', c.revoked_at, 'revoked_by_email', r.email, 'state', paired_credential_state(c.revoked_at, c.expires_at))
      order by c.created_at desc, c.id), '[]'::jsonb)
  from paired_credentials c left join users r on r.id = c.revoked_by
  where p_actor is not null and c.user_id = p_actor
$$;
grant execute on function my_paired_credentials(uuid) to service_role;   -- read-only, declared outside god_operations() (god.ts)

create function paired_credentials_admin_view(p_actor uuid) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'user_id', c.user_id, 'email', u.email, 'device_label', c.device_label,
      'source', c.source, 'created_at', c.created_at, 'expires_at', c.expires_at, 'last_used_at', c.last_used_at,
      'revoked_at', c.revoked_at, 'revoked_by_email', r.email, 'state', paired_credential_state(c.revoked_at, c.expires_at))
      order by u.email, c.device_label, c.created_at desc, c.id)
    from paired_credentials c join users u on u.id = c.user_id left join users r on r.id = c.revoked_by), '[]'::jsonb);
end $$;
grant execute on function paired_credentials_admin_view(uuid) to service_role;   -- read-only, declared outside god_operations() (god.ts)

create function paired_credential_id(p_hash text) returns uuid
  language sql stable security definer set search_path = public as $$
  select c.id from paired_credentials c where p_hash ~ '^[0-9a-f]{64}$' and c.hash = p_hash
$$;
grant execute on function paired_credential_id(text) to service_role;   -- read-only, declared outside god_operations() (god.ts)

create function pairing_code_matches(p_pairing uuid, p_code_sha256 text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from pairing_authorizations a where a.id = p_pairing and a.code_sha256 = p_code_sha256)
$$;
grant execute on function pairing_code_matches(uuid, text) to service_role;   -- read-only, declared outside god_operations() (god.ts)
