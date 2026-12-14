-- CyberOS SDD - schema v0, part 191: the users row of the person that a pending owner recovery names (T-GOD03-02; revision v0.29;
-- DEC-429; spec SPEC v0.38 REQ-DIST-15, AC-65; plan §24a; the review of ea4d103c1, finding M-1). The number is provisional: it
-- takes the next free number at merge. Security-sensitive (sign-in and who is S): reviewed at high effort.
--
-- The problem: 0186 (M-7) stops a GOD change that gives the pending address to another users row while the recovery is pending.
-- Two cases stay open. (a) Before the start, an act gives the address to another users row, and the named person has no users
-- row. (b) While the recovery is pending, an act changes the id of the named person's users row (the guard fires only on a change
-- of email). In each case the sign-in callback's users upsert fails on users_email_key, so recover_owner never runs.
--
-- owner_recovery_users_row  the sign-in callback calls it only after its users upsert fails on users_email_key. It acts only for
--                       the address that the pending owner recovery names. The actor must pass the owner's identity checks for
--                       that address (owner_identity_refusal). The actor must have no users row. Then it moves the address off
--                       the other users row. It makes the actor's users row, not admitted. Then recover_owner runs as before.
--                       Each other row that holds the address, in any case of its letters, gets its own sign-in address when
--                       that address is free. Else it gets a fixed address that no mail reaches: 'moved-' || id || '@invalid'
--                       (RFC 2606). Every other call answers 'nothing' and changes nothing. The answer, with the ids of the
--                       rows that lost the address, goes to the request log under the call's request id.
-- Privileges: owner_recovery_users_row is granted to service_role only, as recover_owner is. The sign-in callback calls it as the
-- service role. No client role calls it.

create function owner_recovery_users_row(p_actor uuid, p_display_name text, p_request_id uuid) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; o record; v_own text; v_moved uuid[] := '{}';
        v_nothing constant jsonb := jsonb_build_object('status', 'nothing');
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock, as recover_owner takes it: the pending recovery stays as read
  v_resp := replay(p_request_id, 'owner_recovery_users_row', p_actor); if v_resp is not null then return v_resp; end if;
  select email into v_email from owner_recovery_pending();
  -- one answer for every call that the pending owner recovery does not name: none pending, lapsed, another address, the identity
  -- checks failing, or a users row of the actor's own already there
  if v_email is null or owner_identity_refusal(p_actor, v_email) is not null or exists (select 1 from users where id = p_actor) then
    return v_nothing;
  end if;
  -- each other row that holds the address, in any case of its letters
  for o in select u.id from users u where lower(btrim(u.email)) = v_email order by u.id for update loop
    -- the row's own sign-in address when it is free, else the fixed address that no mail reaches
    v_own := god_sign_in_address(o.id);
    update users set email = case when v_own is not null and v_own <> v_email and not exists (select 1 from users x where lower(btrim(x.email)) = v_own)
                                  then v_own else 'moved-' || o.id || '@invalid' end
     where id = o.id;
    v_moved := v_moved || o.id;
  end loop;
  if cardinality(v_moved) = 0 then return v_nothing; end if;   -- no other row holds it: the upsert failed for another reason
  insert into users (id, email, display_name) values (p_actor, v_email, p_display_name);
  return log_and_return(p_request_id, 'owner_recovery_users_row', p_actor,
    jsonb_build_object('status', 'made', 'user_id', p_actor, 'moved_from', to_jsonb(v_moved)));
end $$;
revoke all on function owner_recovery_users_row(uuid, text, uuid) from public, anon, authenticated;
grant execute on function owner_recovery_users_row(uuid, text, uuid) to service_role;
