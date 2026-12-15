-- CyberOS SDD - schema v0, part 186: the review fixes of fc59262e5 for who is S and the owner recovery (T-GOD03-02; revision
-- v0.29; DEC-427, DEC-429; spec SPEC v0.38 REQ-GOD-01, REQ-DIST-15; ADR-016 point 2; plan §24a; the C-37 review of fc59262e5,
-- findings H-3, H-4, H-5, M-7, L-2 and L-4). The number is provisional: it takes the next free number at merge.
-- Security-sensitive (who is S, who holds GOD, the owner recovery): reviewed at high effort.
--
-- S's holding as S      (H-3) org_admins.god_revoked_at: the time when a GOD act revoked S's holding as S (REQ-GOD-01: it ends
--                       when S changes or when a GOD act revokes it). revoke_god sets it, with its revocation entry, only inside
--                       the GOD act that runs revoke_god on S. S's own revoke_god with no act ends only S's god_holders rows, as
--                       before. The time is ended once, as effective_to is (range_end_guard). is_current_god and god_holding_ref
--                       read god_owner_holds(). S grants GOD again with grant_god, as a god_holders row of S's own. The next S
--                       holds GOD as S with no grant, because a new org_admins row has no revocation.
-- the owner recovery    (H-4) the recovered sign-in writes a revocation entry for the outgoing S's holding as S, naming the
--                       recovery's decision, when that holding was not revoked before. When the recovery names the current S
--                       and a GOD act revoked S's holding as S, the sign-in ends S's row and starts a new one, so S holds GOD
--                       as S again from the recovery (REQ-DIST-15), with a grant entry. A handover makes a holding for the
--                       outgoing S only when that S still held GOD as S.
-- maintenance_windows   (H-5) a GOD change does not open an ended window again while an owner recovery is pending
--                       (REQ-DIST-15: no maintenance window starts while a recovery is pending): god:recovery_cancel_not_owner.
-- users                 (M-7) while an owner recovery is pending, a GOD change does not give the pending address to a users row
--                       other than the named person's: the named person's sign-in would then fail on the unique address before
--                       recover_owner runs. god:recovery_cancel_not_owner. The named person is the account whose sign-in address
--                       is the pending address.
-- god_run_operation     (L-2) its comment says that an act runs a session-only function when the act names god:session_only.
-- move_org_admin        (L-4) reading: REQ-GOD-01 names the outgoing owner as the granter of the holding that a handover makes.
--                       A handover by a GOD act names that owner too, because the text names no other granter. The entry's
--                       approver is the handover's actor, so the entry of a handover by an act names the act's holder.
-- not built here: H-1 (the chain rule of 0184) waits on revision v0.30 Q18; 0184 stays as it is.
-- Privileges: god_owner_holds and the two new trigger functions are granted to no role. A patched or replaced function keeps its
-- grants.

-- a patch of one function: the anchor is found exactly once, or the migration stops. Dropped at the end of this migration.
create function migration_0186_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0186: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- H-3: S's holding as S, revoked by a GOD act
alter table org_admins add column god_revoked_at timestamptz;
drop trigger org_admins_guard on org_admins;
create trigger org_admins_guard before delete or update on org_admins
  for each row execute function range_end_guard('effective_to', 'god_revoked_at');

-- S holds GOD as S: the current owner's row, its holding as S not revoked by a GOD act (REQ-GOD-01)
create function god_owner_holds(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user is not null
     and exists (select 1 from org_admins o where o.user_id = p_user and o.effective_to is null and o.god_revoked_at is null)
$$;
revoke all on function god_owner_holds(uuid) from public, anon, authenticated, service_role;

create or replace function is_current_god(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select god_owner_holds(p_user)
      or (exists (select 1 from god_holders where user_id = p_user and effective_to is null)
          and (is_admitted(p_user) or exists (select 1 from service_identities where user_id = p_user and retired_at is null)));
$$;

select migration_0186_patch('god_holding_ref(uuid)',
$a$              when is_org_admin(p_user) then 'owner:'$a$,
$a$              when god_owner_holds(p_user) then 'owner:'$a$);

select migration_0186_patch('revoke_god(uuid, uuid, uuid, text)',
$a$declare v_resp jsonb; h god_holders; v_n integer := 0;$a$,
$a$declare v_resp jsonb; h god_holders; o org_admins; v_n integer := 0;$a$);
select migration_0186_patch('revoke_god(uuid, uuid, uuid, text)',
$a$    v_n := v_n + 1;
  end loop;$a$,
$a$    v_n := v_n + 1;
  end loop;
  -- S's holding as S ends when a GOD act revokes it (REQ-GOD-01; 0186, the review of fc59262e5, H-3). Only the act that runs this
  -- function on S ends it. S's own call with no act ends only S's god_holders rows.
  if god_applying_act_on('revoke_god', 'users', p_user::text) then
    for o in update org_admins set god_revoked_at = now() where user_id = p_user and effective_to is null and god_revoked_at is null returning * loop
      perform god_holding_entry('revocation', 'revoke_god', o.user_id, null, p_actor, 'org_admins', o.id);
      v_n := v_n + 1;
    end loop;
  end if;$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- H-4 and L-4: the owner recovery ends the outgoing S's holding as S with its entry; the recovered S holds GOD as S again
select migration_0186_patch('move_org_admin(uuid, text, uuid, uuid)',
$a$v_keep boolean;$a$,
$a$v_keep boolean;
        v_from_as_s boolean := false; v_regranted boolean := false;$a$);
select migration_0186_patch('move_org_admin(uuid, text, uuid, uuid)',
$a$  if v_same then
    v_from := p_to;
  else
    update org_admins set effective_to = now() where effective_to is null returning user_id into v_from;$a$,
$a$  if v_same then
    v_from := p_to;
    -- the recovery names the current S: S holds GOD as S from the recovery (REQ-DIST-15), also when a GOD act revoked that holding.
    -- The revocation's time stays as written, so S's row ends and a new one starts (0186, the review of fc59262e5, H-3)
    if exists (select 1 from org_admins where user_id = p_to and effective_to is null and god_revoked_at is not null) then
      update org_admins set effective_to = now() where effective_to is null;
      insert into org_admins (user_id, created_by) values (p_to, p_actor);
      v_regranted := true;
    end if;
  else
    update org_admins set effective_to = now() where effective_to is null returning user_id, god_revoked_at is null into v_from, v_from_as_s;$a$);
select migration_0186_patch('move_org_admin(uuid, text, uuid, uuid)',
$a$      perform god_holding_entry('revocation', v_op, h.user_id, h.granted_by, p_actor, 'god_holders', h.id);
    end loop;
  elsif v_from is not null and v_from <> p_to and not exists (select 1 from god_holders where user_id = v_from and effective_to is null) then
    -- the outgoing owner's holding on a handover (REQ-DIST-14): they keep GOD as a holder, a row of their own when they held it only
    -- as S, its granter the outgoing S carrying their holding on in this act; a row they already had stays$a$,
$a$      perform god_holding_entry('revocation', v_op, h.user_id, h.granted_by, p_actor, 'god_holders', h.id);
    end loop;
    -- the outgoing S's holding as S ends too, with its revocation entry naming the recovery (REQ-GOD-01, REQ-DIST-15; 0186, the
    -- review of fc59262e5, H-4). A holding as S that a GOD act revoked before has its entry already.
    if v_from is not null and v_from <> p_to and v_from_as_s then
      perform god_holding_entry('revocation', v_op, v_from, null, p_actor, 'installation_decisions', v_id);
    end if;
  elsif v_from is not null and v_from <> p_to and v_from_as_s
        and not exists (select 1 from god_holders where user_id = v_from and effective_to is null) then
    -- the outgoing owner's holding on a handover (REQ-DIST-14): they keep GOD as a holder, a row of their own when they held it only
    -- as S; a row they already had stays. REQ-GOD-01 names the outgoing owner as the granter. A handover by a GOD act names them
    -- too, because the text names no other granter. The entry's approver is the actor, so the entry of a handover by an act names
    -- the act's holder (0186, reading of the review of fc59262e5, L-4).$a$);
select migration_0186_patch('move_org_admin(uuid, text, uuid, uuid)',
$a$  if not v_same then perform god_holding_entry('grant', v_op, p_to, null, p_actor, 'installation_decisions', v_id); end if;$a$,
$a$  if not v_same or v_regranted then perform god_holding_entry('grant', v_op, p_to, null, p_actor, 'installation_decisions', v_id); end if;$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- H-5: no GOD change opens an ended maintenance window again while an owner recovery is pending
create function maintenance_windows_reopen_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.ended_at is not null and new.ended_at is null and exists (select 1 from owner_recovery_pending()) then
    raise exception 'ERR_CONFLICT: [god:recovery_cancel_not_owner] A maintenance window does not start while an owner recovery is pending, also not by a GOD act. Detail: an ended window does not open again' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function maintenance_windows_reopen_guard() from public, anon, authenticated, service_role;
create trigger maintenance_windows_reopen_guard before update of ended_at on maintenance_windows
  for each row execute function maintenance_windows_reopen_guard();


-- ---------------------------------------------------------------------------------------------------------------------------------
-- M-7: while an owner recovery is pending, no GOD change gives its address to a users row other than the named person's
create function users_pending_email_guard() returns trigger
language plpgsql set search_path = public as $$
declare v_email text;
begin
  if coalesce(current_setting('cyberos.god_act', true), '') <> '' then
    select p.email into v_email from owner_recovery_pending() p;
    if v_email is not null and lower(btrim(coalesce(new.email, ''))) = v_email
       and lower(btrim(coalesce(old.email, ''))) is distinct from v_email
       -- the named person is the account whose sign-in address is the pending address (a database with no sign-in has none)
       and (to_regclass('auth.users') is null or god_sign_in_address(new.id) is distinct from v_email) then
      raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] A GOD act does not give the address that a pending owner recovery names to another person.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke all on function users_pending_email_guard() from public, anon, authenticated, service_role;
create trigger users_pending_email_guard before update of email on users
  for each row execute function users_pending_email_guard();


-- ---------------------------------------------------------------------------------------------------------------------------------
-- L-2: the comment of god_run_operation on a session-only function
select migration_0186_patch('god_run_operation(god_acts)',
$a$  -- function that refuses with god:session_only (channels.ts SESSION_ONLY_GOD_FUNCTIONS): no GOD act runs it. session when the$a$,
$a$  -- function that refuses with god:session_only (channels.ts SESSION_ONLY_GOD_FUNCTIONS): an act runs it only when the act names
  -- god:session_only, which the function's guard asks god_set_aside for (0177). session when the$a$);

drop function migration_0186_patch(text, text, text);
