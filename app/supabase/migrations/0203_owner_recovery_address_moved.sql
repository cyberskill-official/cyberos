-- CyberOS SDD - schema v0, part 203: the recovery moves the named address off another users row in its one act (T-GOD03-02;
-- revision v0.30, R22, Q22 A'; DEC-512, DEC-517; spec REQ-DIST-15, AC-65; plan section 24a). The number is provisional: it takes
-- the next free number at merge. Security-sensitive (sign-in and who is S): reviewed at high effort.
--
-- It replaces 0191. The review of 2cb808ceb (M-1) found four faults in owner_recovery_users_row: it ran in its own transaction
-- before recover_owner, only the request log named the moved rows, it moved a row whose address differed only in letter case,
-- and it moved a row whose own sign-in address is the named address.
--
-- owner_recovery_users_row        dropped. The sign-in callback calls recover_owner after its users upsert fails on
--                                 users_email_key.
-- recover_owner                   takes p_display_name. The old signature is dropped. The new steps run only when the person
--                                 that the pending recovery names has no users row. They run in the same act, under the
--                                 same owner lock:
--                                 1. The callback writes the sign-in address as the provider gives it. The users row whose
--                                    email equals that address blocks the insert. Only that row moves.
--                                 2. The row does not move when its own sign-in address is the named address. Then the answer
--                                    is nothing, and nothing changes.
--                                 3. A row whose address differs only in letter case does not block the insert. It stays.
--                                 4. The row moves to its own sign-in address when that address is free. Else it moves to
--                                    'moved-' || id || '@invalid' (RFC 2606). No mail reaches that address.
--                                 5. The person's users row is made with the address as written. It is not admitted yet.
--                                 6. One decision with the method owner-recovery-address-moved is recorded. It names the
--                                    moved row (subject_user), the person (actor_id) and the named address (email). Its
--                                    request id is the md5 of the call's request id and the moved row's id, as a uuid.
--                                 7. The recovery then completes as before.
--                                 A cancelled, replaced or lapsed recovery moves nothing.
-- installation_decisions          the method list and the subject check take owner-recovery-address-moved.
-- installation_decisions_owner_fixed  lists the method: no GOD act inserts, changes or deletes such a decision.
-- Privileges: recover_owner(uuid, uuid, text) is granted to service_role only, as before.

create function migration_0203_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0203: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

drop function owner_recovery_users_row(uuid, text, uuid);

alter table installation_decisions
  drop constraint installation_decisions_method_check,
  add constraint installation_decisions_method_check check (method = any (array['first-owner', 'handover', 'owner-recovery-started',
    'owner-recovery-cancelled', 'owner-recovery-sign-in', 'member-keys-allowed', 'member-keys-withdrawn', 'admission-ended',
    'owner-recovery-address-moved'])),
  drop constraint installation_decisions_subject_check,
  add constraint installation_decisions_subject_check check ((method in ('admission-ended', 'owner-recovery-address-moved')) = (subject_user is not null));

select migration_0203_patch('installation_decisions_owner_fixed()',
$a$  if (tg_op = 'INSERT' and new.method in ('first-owner', 'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in'))
     or (tg_op in ('UPDATE', 'DELETE')
         and old.method in ('first-owner', 'handover', 'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in'))$a$,
$a$  -- owner-recovery-address-moved: the recovery's move of the named address off another users row (revision v0.30, R22)
  if (tg_op = 'INSERT' and new.method in ('first-owner', 'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in',
                                         'owner-recovery-address-moved'))
     or (tg_op in ('UPDATE', 'DELETE')
         and old.method in ('first-owner', 'handover', 'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in',
                            'owner-recovery-address-moved'))$a$);

drop function recover_owner(uuid, uuid);
create function recover_owner(p_actor uuid, p_request_id uuid, p_display_name text default null) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_written text; v_moved uuid; v_own text;
        v_nothing constant jsonb := jsonb_build_object('status', 'nothing');
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock: a handover at the same time waits, or this waits for it
  v_resp := replay(p_request_id, 'recover_owner', p_actor); if v_resp is not null then return v_resp; end if;
  select email into v_email from owner_recovery_pending();
  -- one answer for every sign-in the pending owner recovery does not name: none pending, lapsed, another email, the identity
  -- checks failing
  if v_email is null or owner_identity_refusal(p_actor, v_email) is not null then
    return v_nothing;
  end if;
  if not exists (select 1 from users where id = p_actor) then
    -- the person has no users row: the sign-in callback's insert failed on users_email_key (revision v0.30, R22). The address as
    -- the callback writes it, the sign-in address as the provider gives it; the row that holds it as written blocks the insert
    select au.email into v_written from auth.users au where au.id = p_actor;
    select u.id into v_moved from users u where u.email = v_written for update;
    if v_moved is null then return v_nothing; end if;   -- no row blocks it: the insert failed for another reason, or none was made
    -- a row whose own sign-in address is the named address keeps it, and the recovery changes nothing
    v_own := god_sign_in_address(v_moved);
    if v_own is not distinct from v_email then return v_nothing; end if;
    -- the row's own sign-in address when it is free, else the fixed address that no mail reaches
    update users set email = case when v_own is not null and not exists (select 1 from users x where lower(btrim(x.email)) = v_own)
                                  then v_own else 'moved-' || v_moved || '@invalid' end
     where id = v_moved;
    insert into users (id, email, display_name) values (p_actor, v_written, p_display_name);
    -- the decision that names the moved row, after the person's row (actor_id and subject_user name users rows); its request id
    -- comes from the call's, so a replay gives the same one
    insert into installation_decisions (method, actor_id, subject_user, email, request_id)
      values ('owner-recovery-address-moved', p_actor, v_moved, v_email, md5(p_request_id::text || v_moved::text)::uuid);
    v_resp := move_org_admin(p_actor, 'owner-recovery-sign-in', p_actor, p_request_id);
    -- the identity checks above are the move's only refusal of a recovered sign-in, so it moves; else the whole act rolls back
    if v_resp->>'status' <> 'moved' then
      raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the owner recovery moved an address but not the role' using errcode = 'P0001';
    end if;
  else
    v_resp := move_org_admin(p_actor, 'owner-recovery-sign-in', p_actor, p_request_id);
    if v_resp->>'status' <> 'moved' then return v_nothing; end if;
  end if;
  -- the verified address becomes the email, unless another users row holds it (users_email_key): the recovery then completes and
  -- the email stays, so no row written by a GOD act stops the owner recovery
  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = case when admitted_at is null then p_actor else admitted_by end,
                   email = case when exists (select 1 from users o where o.id <> p_actor and o.email = v_email) then email else v_email end
   where id = p_actor;
  return log_and_return(p_request_id, 'recover_owner', p_actor, v_resp);
end $$;
revoke all on function recover_owner(uuid, uuid, text) from public, anon, authenticated;
grant execute on function recover_owner(uuid, uuid, text) to service_role;

drop function migration_0203_patch(text, text, text);
