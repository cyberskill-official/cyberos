-- CyberOS SDD - schema v0, part 178: the review fixes of 0175 (T-GOD03-02; revision v0.29; DEC-427, DEC-429, DEC-248; spec SPEC
-- v0.38 REQ-GOD-11, REQ-DIST-15; ADR-016 point 4; plan §24a; baseline v0.11 D-082).
-- Security-sensitive (access rules): reviewed at high effort. The number is provisional: it takes the next free number at merge.
--
-- H-1 (god:not_owner)   admit_user checks its cause of god_not_owner_cause inside the GOD act that applies it, and only
--                        god_set_aside lets the cause through (DEC-248 clause 2); god_delete does so for its causes since 0176.
--                        propose_god_act and approve_god_act still refuse an act with a cause that does not name god:not_owner:
--                        that early refusal never lets an act through. Every cause stays settable (tasks §43 T-GOD03-01, plan §24a, Q32 A).
-- M-1 (users.kind)       inside a GOD act, a change of users.kind for the person whom a pending owner recovery names is refused with
--                        god:recovery_cancel_not_owner, which no act sets aside (D-082, REQ-DIST-15). Any other change of kind keeps
--                        god:not_owner, which an act that names it sets aside.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- a patch of one function: the anchor is found exactly once, or the migration stops. Dropped at the end of this migration.
create function migration_0178_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0178: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- H-1: admit_user checks its cause of god:not_owner when a GOD act applies it, and god_set_aside decides. god_delete does this
-- already for its two causes (0176); admit_user is the one other operation that god_not_owner_cause names.
select migration_0178_patch('admit_user(uuid, text, uuid, uuid, text)',
$a$declare v_resp jsonb;$a$, $a$declare v_resp jsonb; v_cause text;$a$);
select migration_0178_patch('admit_user(uuid, text, uuid, uuid, text)',
$a$  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'users', p_user) then$a$,
$a$  -- who is S (DEC-370): inside the GOD act that names this admission, the cause admission-account refuses unless god_set_aside lets
  -- it through. The proposal and the approval only refuse early; they do not decide a set-aside (0178, review of 0175, H-1)
  if god_applying_act_on('admit_user', 'users', p_user) then
    v_cause := god_not_owner_cause('admit_user', 'users', p_user::text, jsonb_build_object('p_email', p_email));
    if v_cause is not null and not god_set_aside('god:not_owner', 'users', p_user) then perform god_raise_not_owner(v_cause); end if;
  end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'users', p_user) then$a$);

-- M-1: the kind of the person whom a pending owner recovery names
create or replace function users_kind_fixed() returns trigger
language plpgsql set search_path = public as $$
declare v_email text; v_named boolean;
begin
  if new.kind is distinct from old.kind then
    -- the person whom a pending owner recovery names stays a person, also by a GOD act (D-082, REQ-DIST-15; 0178, review of
    -- 0175, M-1): else the recovered sign-in would make an identity S
    if coalesce(current_setting('cyberos.god_act', true), '') <> '' then
      select p.email into v_email from owner_recovery_pending() p;
      v_named := v_email is not null and v_email in (lower(btrim(coalesce(old.email, ''))), lower(btrim(coalesce(new.email, ''))));
      -- the sign-in address is read only when the auth schema exists (a database with no sign-in has none)
      if v_email is not null and not v_named and to_regclass('auth.users') is not null then
        v_named := god_sign_in_address(old.id) is not distinct from v_email;
      end if;
      if v_named then
        raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] A GOD act does not change whether the person whom a pending owner recovery names is a person or an identity.' using errcode = 'P0001';
      end if;
    end if;
    -- who is S (DEC-370 B3, DEC-395): god:not_owner, which a GOD act that names it on the person sets aside (0175)
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('god:not_owner', 'users', new.id) then exit god_aside; end if; end if; raise exception 'ERR_FORBIDDEN: [god:not_owner] A person never becomes an agent or service identity, nor an identity a person.' using errcode = 'P0001'; end;
  end if;
  return new;
end $$;

drop function migration_0178_patch(text, text, text);
