-- CyberOS SDD - schema v0, part 175: who is S, the holdings and the operations of an act (T-GOD03-02; revision v0.29; DEC-427,
-- DEC-429, DEC-507; spec SPEC v0.38 REQ-GOD-01, REQ-GOD-05, REQ-GOD-11, REQ-CH-06, REQ-DIST-15, AC-GOD-01, AC-89, AC-65; ADR-016
-- points 2 and 4; ADR-017 point 4; plan §24a; baseline v0.11 D-082).
-- Security-sensitive (access rules): reviewed at high effort. The number is provisional: it takes the next free number at merge.
--
-- god:not_owner          each raise of it asks god_set_aside: grant_god, revoke_god, hand_over_org_admin (with its status-form
--                        refusals and those of move_org_admin for a handover), owner_never_service, users_kind_fixed, the closed
--                        step of set_first_owner_email, end_admission for S or a holder, register_service_identity,
--                        retire_service_identity and rotate_service_credential. propose_god_act and approve_god_act check the
--                        causes of god_not_owner_cause only for an act that does not name god:not_owner; the guards decide.
-- god:session_only       grant_god, revoke_god, correct_god_entry and set_answerable_person ask god_set_aside for it.
--                        god_run_operation gives them the agent channel, as before, so only an act that names the code runs
--                        one (channel:approval_needs_session does not). propose_god_act refuses an act of a session-only
--                        function only when the act does not name god:session_only.
-- the other settable codes  correct_god_entry (god:not_corrector), set_answerable_person (god:not_answerable_changer) and
--                        revoke_direction_token (god:not_token_revoker) ask god_set_aside.
-- god_operations()       grant_god, revoke_god, hand_over_org_admin, correct_god_entry, revoke_direction_token, the approval
--                        inbox's four functions (raise_request, withdraw_request, grant_request, decline_request) and two
--                        functions of the paired credential (approve_pairing, revoke_paired_credential) become declared
--                        operations (set_answerable_person is one already). cancel_owner_recovery leaves the list (DEC-429).
--                        The guards of the inbox's functions, of request_decide and of the two credential functions ask
--                        god_set_aside for their rule codes (items agt01-inbox-setaside and ch01-session-setaside-mechanism).
--                        The two credential functions are not complete: how a used act sets aside their rules stays open in
--                        item god03-used-act-mechanism (PRG-3590, review H-7).
-- cancel_owner_recovery  never asks god_set_aside. It refuses anyone but S, and an S who got the role by a GOD act
--                        (owner_role_by_god_act), with god:recovery_cancel_not_owner.
-- the owner recovery     its sign-in ends every GOD holding other than the new S's, each with a revocation entry; it admits S
--                        again and sets S's email to the verified address, also when the person it names is the current S.
--                        start_owner_recovery refuses core:never_owned only when no org_admins row and no first-owner decision
--                        exist, and current-owner only while that owner is admitted under their sign-in address.
--                        set_maintenance refuses to start a window while a recovery is pending. The installer ends an open
--                        window first with end_maintenance_for_owner_recovery, which records the operator.
-- installation_decisions a handover's decision names the GOD act that made it (god_act_id). A GOD change of method, decided_at
--                        or god_act_id is refused with god:recovery_cancel_not_owner. A GOD insert of a decision of the first
--                        owner or of the owner recovery is refused with the same code. 0176 replaced the delete rule of this
--                        migration. It refuses a GOD change or delete of each decision of the first owner, of a handover and
--                        of the owner recovery. A handover by a GOD act keeps a pending owner recovery. A handover by an S
--                        who got the role by a GOD act keeps it too.
-- Privileges: end_maintenance_for_owner_recovery and owner_role_by_god_act are granted to no role (the installer connects as the
-- owner). A patched function keeps its grants.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- a patch of one function: the anchor is found exactly once, or the migration stops. Dropped at the end of this migration.
create function migration_0175_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0175: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- propose_god_act: god:not_owner is a code an act names; a session-only operation needs god:session_only among the act's codes; the
-- causes of god:not_owner are checked only for an act that does not name the code; the owner lock first for an act of the handover
select migration_0175_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
$a$    -- the three never-set-aside codes of U-60 A and the record raised as literals with their own code, so the schema scan reads
    -- them (review round 7, M1); every other code of the never list (god_never_set_aside(): god.ts GOD_NEVER_SET_ASIDE and
    -- GOD_STATUS_NEVER_CODES; revision v0.26.7, DEC-403) refused below as one no act sets aside
    if c = 'god:not_owner' then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
    elsif c = 'god:statement_not_approved' then$a$,
$a$    -- the two never-set-aside codes of the act and the record raised as literals with their own code, so the schema scan reads
    -- them (review round 7, M1); every other code of the never list (god_never_set_aside(): god.ts GOD_NEVER_SET_ASIDE and
    -- GOD_STATUS_NEVER_CODES; revision v0.26.7, DEC-403) refused below as one no act sets aside. god:not_owner is settable
    -- (0175, revision v0.29)
    if c = 'god:statement_not_approved' then$a$);
select migration_0175_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
$a$  -- the channel of the operation (ADR-017 point 4; revision v0.27.1): god_run_operation gives agent to a function that refuses
  -- with god:session_only (channels.ts SESSION_ONLY_GOD_FUNCTIONS), and to an approval function (APPROVAL_FUNCTIONS) when
  -- the act does not name channel:approval_needs_session. The function would refuse, so the act is refused here: nobody
  -- approves an act that cannot apply.
  if op.fn = any(array['grant_god', 'revoke_god', 'correct_god_entry', 'set_answerable_person']) then$a$,
$a$  -- the channel of the operation (ADR-017 point 4; revision v0.27.1): god_run_operation gives agent to a function that refuses
  -- with god:session_only (channels.ts SESSION_ONLY_GOD_FUNCTIONS), which then refuses unless the act names god:session_only (its
  -- guard asks god_set_aside), and to an approval function (APPROVAL_FUNCTIONS) when the act does not name
  -- channel:approval_needs_session. The function would refuse, so the act is refused here: nobody approves an act that cannot
  -- apply (0175, revision v0.29).
  if op.fn = any(array['grant_god', 'revoke_god', 'correct_god_entry', 'set_answerable_person'])
     and array_position(v_codes, 'god:session_only') is null then$a$);
select migration_0175_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
$a$the operation % is done only in the organization owner''s signed-in browser session (god:session_only), so no GOD act runs it', p_operation using errcode = 'P0001';$a$,
$a$the operation % is done only in the organization owner''s signed-in browser session (god:session_only); a GOD act runs it only when the act names that code', p_operation using errcode = 'P0001';$a$);
select migration_0175_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
$a$  -- who is S (revision v0.26.3, DEC-370; DEC-402): a holding, the owner's record, the agents and credentials they name, the users
  -- row of S, of a holder or of an identity, and for god_change and god_delete the installation settings and the sign-in handovers,
  -- a users id and an address other than the account's own; a delete whose dependents include one. Never set aside.
  v_cause := god_not_owner_cause(p_operation, p_subject_kind, p_subject_id, v_args);
  if v_cause is not null then$a$,
$a$  -- who is S (revision v0.26.3, DEC-370; DEC-402): a holding, the owner's record, the agents and credentials they name, the users
  -- row of S, of a holder or of an identity, and for god_change and god_delete the installation settings and the sign-in handovers,
  -- a users id and an address other than the account's own; a delete whose dependents include one. An act that names
  -- god:not_owner passes here, and the guards of its operation ask god_set_aside when it applies (0175, revision v0.29)
  v_cause := god_not_owner_cause(p_operation, p_subject_kind, p_subject_id, v_args);
  if v_cause is not null and array_position(v_codes, 'god:not_owner') is null then$a$);
select migration_0175_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
$a$  -- the owner lock before the GOD record's lock for an act of cancel_owner_recovery, as in approve_god_act (review of e10bed65c, M1)
  if v_unattended and op.fn = 'cancel_owner_recovery' then lock table installation_settings in exclusive mode; end if;$a$,
$a$  -- the owner lock before the GOD record's lock for an act of the owner's handover, as in approve_god_act (review of e10bed65c,
  -- M1; 0175: cancel_owner_recovery is no operation)
  if v_unattended and op.fn = 'hand_over_org_admin' then lock table installation_settings in exclusive mode; end if;$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- approve_god_act: the owner lock first for an act of the handover; a cause of god:not_owner makes an act stale only when the act
-- does not name the code
select migration_0175_patch('approve_god_act(uuid, text, uuid, uuid, text)',
$a$  -- An act of cancel_owner_recovery takes the owner lock before the GOD record's lock. hand_over_org_admin and move_org_admin$a$,
$a$  -- An act of hand_over_org_admin takes the owner lock before the GOD record's lock (0175; before it, cancel_owner_recovery's act
  -- did). hand_over_org_admin and move_org_admin$a$);
select migration_0175_patch('approve_god_act(uuid, text, uuid, uuid, text)',
$a$              where g.id = p_act and o.fn = 'cancel_owner_recovery' and g.state = 'proposed' and p_actor is not null$a$,
$a$              where g.id = p_act and o.fn = 'hand_over_org_admin' and g.state = 'proposed' and p_actor is not null$a$);
select migration_0175_patch('approve_god_act(uuid, text, uuid, uuid, text)',
$a$     or god_not_owner_cause(a.operation, a.subject_kind, a.subject_id, a.args) is not null   -- came under who is S since the proposal (DEC-370)$a$,
$a$     or (god_not_owner_cause(a.operation, a.subject_kind, a.subject_id, a.args) is not null   -- came under who is S since the proposal (DEC-370)
         and not ('god:not_owner' = any(a.rule_codes)))                                    -- unless the act names it (0175)$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the session-only functions and the owner's refusals of grant_god (both forms), revoke_god, correct_god_entry and
-- set_answerable_person ask god_set_aside (0175, revision v0.29)
do $patch$
declare
  v_old_session constant text := $a$  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session.' using errcode = 'P0001';
  end if;$a$;
  v_old_owner constant text := $a$  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
  end if;$a$;
  f record;
begin
  for f in select * from (values
      ('grant_god(uuid, uuid, uuid, text)', 'users', 'p_user', true),
      ('grant_god(uuid, text, uuid, uuid, text)', 'users', 'p_user', true),
      ('revoke_god(uuid, uuid, uuid, text)', 'users', 'p_user', true),
      ('correct_god_entry(bigint, text, jsonb, uuid, uuid, text)', 'installation', 'god_installation_id()', false),
      ('set_answerable_person(uuid, uuid, uuid, uuid, text)', 'service_identities', 'p_identity', false)) x(fn, kind, id, owner) loop
    perform migration_0175_patch(f.fn, v_old_session, format($a$  if p_channel is distinct from 'session' and not god_set_aside('god:session_only', %L, %s) then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session.' using errcode = 'P0001';
  end if;$a$, f.kind, f.id));
    if f.owner then
      perform migration_0175_patch(f.fn, v_old_owner, format($a$  if (p_actor is null or not is_org_admin(p_actor)) and not god_set_aside('god:not_owner', %L, %s) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
  end if;$a$, f.kind, f.id));
    end if;
  end loop;
end $patch$;
select migration_0175_patch('correct_god_entry(bigint, text, jsonb, uuid, uuid, text)',
$a$  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_corrector]$a$,
$a$  if (p_actor is null or not is_org_admin(p_actor)) and not god_set_aside('god:not_corrector', 'installation', god_installation_id()) then
    raise exception 'ERR_FORBIDDEN: [god:not_corrector]$a$);
select migration_0175_patch('set_answerable_person(uuid, uuid, uuid, uuid, text)',
$a$  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_answerable_changer]$a$,
$a$  if (p_actor is null or not is_org_admin(p_actor)) and not god_set_aside('god:not_answerable_changer', 'service_identities', p_identity) then
    raise exception 'ERR_FORBIDDEN: [god:not_answerable_changer]$a$);
-- revoke_direction_token: a declared operation on the installation, the token named in its inputs (0175)
select migration_0175_patch('revoke_direction_token(uuid, uuid, uuid, text)',
$a$  if p_actor is null or not is_admitted(p_actor) or (p_actor is distinct from t.person and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_token_revoker]$a$,
$a$  if (p_actor is null or not is_admitted(p_actor) or (p_actor is distinct from t.person and not is_org_admin(p_actor)))
     and not god_set_aside('god:not_token_revoker', 'installation', god_installation_id()) then
    raise exception 'ERR_NOT_FOUND: [god:not_token_revoker]$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the owner's handover: a declared operation whose refusals of who is S ask god_set_aside (DEC-427, DEC-507 Q32 A, row L2)
select migration_0175_patch('hand_over_org_admin(uuid, uuid, uuid, text)',
$a$  if not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner hands over the organization owner''s role.' using errcode = 'P0001';
  end if;
  if p_to = p_actor then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'self'); end if;
  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first row lock: waits for an end in flight (0135)
  if not is_admitted(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'not-admitted'); end if;$a$,
$a$  -- who is S: a GOD act that names god:not_owner on the person named sets these aside (0175, revision v0.29; DEC-427, DEC-507)
  if not is_org_admin(p_actor) and not god_set_aside('god:not_owner', 'users', p_to) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner hands over the organization owner''s role.' using errcode = 'P0001';
  end if;
  if p_to = p_actor and not god_set_aside('god:not_owner', 'users', p_to) then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'self');
  end if;
  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first row lock: waits for an end in flight (0135)
  if not is_admitted(p_to) and not god_set_aside('god:not_owner', 'users', p_to) then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'not-admitted');
  end if;$a$);

-- the GOD act that made a handover's decision, so the cancel's chain rule reads it (ADR-016 point 2). Set by move_org_admin only.
alter table installation_decisions add column god_act_id uuid;
alter table installation_decisions add constraint installation_decisions_god_act_check check (god_act_id is null or method = 'handover');

-- move_org_admin: a handover by an act that names god:not_owner sets the identity causes aside; the recovery always checks them. A
-- handover by a GOD act records the act on its decision. A handover by a GOD act, or by an S who got the role by one, keeps a
-- pending owner recovery (the recovery stays available after any GOD act). The owner recovery's sign-in ends every GOD holding
-- other than the new S's, each with a revocation entry that names the recovery, and it also completes for the current S
-- (REQ-DIST-15; ADR-016 point 2; revision v0.29)
create or replace function move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_email text; v_reason text; v_from uuid; v_id uuid; v_at timestamptz; v_row uuid; v_op text := replace(p_method, '-', '_');
        v_same boolean := false; h god_holders; v_act uuid := nullif(current_setting('cyberos.god_act', true), '')::uuid; v_keep boolean;
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock; the caller already holds it when it checked its actor
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- after the owner lock, before any row lock or write
  select lower(btrim(coalesce(email, ''))) into v_email from auth.users where id = p_to;
  v_reason := owner_identity_refusal(p_to, v_email);
  if v_reason is not null and (p_method <> 'handover' or not god_set_aside('god:not_owner', 'users', p_to)) then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', v_reason);
  end if;
  if is_org_admin(p_to) then
    -- the recovered sign-in of the current S: S keeps the role, and the recovery completes (0175)
    if p_method = 'owner-recovery-sign-in' then v_same := true;
    elsif p_method <> 'handover' or not god_set_aside('god:not_owner', 'users', p_to) then
      return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'already-owner');
    end if;
  end if;
  -- a handover by a GOD act, or by an S who got the role by one, keeps a pending owner recovery: else it would end the recovery as
  -- the cancel does, which neither may do (ADR-016 point 2). Read before the move, of the outgoing S.
  v_keep := p_method = 'handover' and (v_act is not null or owner_role_by_god_act());
  if v_same then
    v_from := p_to;
  else
    update org_admins set effective_to = now() where effective_to is null returning user_id into v_from;
    insert into org_admins (user_id, created_by) values (p_to, p_actor);
  end if;
  -- the decision names the new S's sign-in address; an identity made S by a GOD act has none, so its users email stands
  insert into installation_decisions (method, actor_id, email, request_id, god_act_id)
    values (p_method, p_actor, coalesce(nullif(v_email, ''), (select lower(btrim(u.email)) from users u where u.id = p_to)), p_request_id,
            case when p_method = 'handover' then v_act end)
    returning id, decided_at into v_id, v_at;
  if not v_keep then
    update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now()
      where id = 1 and owner_recovery_email is not null;
  end if;
  if p_method = 'owner-recovery-sign-in' then
    -- the owner recovery ends every GOD holding other than the new S's, each with a revocation entry naming the recovery by its
    -- operation (REQ-DIST-15, AC-65; ADR-016 point 2; revision v0.29, DEC-427, DEC-429)
    for h in update god_holders set effective_to = now(), revoked_by = p_to where effective_to is null and user_id <> p_to returning * loop
      perform god_holding_entry('revocation', v_op, h.user_id, h.granted_by, p_actor, 'god_holders', h.id);
    end loop;
  elsif v_from is not null and v_from <> p_to and not exists (select 1 from god_holders where user_id = v_from and effective_to is null) then
    -- the outgoing owner's holding on a handover (REQ-DIST-14): they keep GOD as a holder, a row of their own when they held it only
    -- as S, its granter the outgoing S carrying their holding on in this act; a row they already had stays
    insert into god_holders (user_id, granted_by) values (v_from, v_from) returning id into v_row;
    perform god_holding_entry('grant', v_op, v_from, v_from, p_actor, 'god_holders', v_row);
  end if;
  -- the new S holds GOD as S, without a grant (D-065, proposal 1); the current S already does
  if not v_same then perform god_holding_entry('grant', v_op, p_to, null, p_actor, 'installation_decisions', v_id); end if;
  return jsonb_build_object('status', 'moved', 'method', p_method, 'from_user_id', v_from, 'to_user_id', p_to,
    'decision_id', v_id, 'decided_at', v_at);
end $$;

-- recover_owner: the person the pending recovery names, the current S included, becomes S, is admitted again and gets the verified
-- address as their email (REQ-DIST-15; 0175)
create or replace function recover_owner(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_nothing constant jsonb := jsonb_build_object('status', 'nothing');
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock: a handover at the same time waits, or this waits for it
  v_resp := replay(p_request_id, 'recover_owner', p_actor); if v_resp is not null then return v_resp; end if;
  select email into v_email from owner_recovery_pending();
  -- one answer for every sign-in the pending owner recovery does not name: none pending, lapsed, another email, the identity
  -- checks failing, the users row missing
  if v_email is null or owner_identity_refusal(p_actor, v_email) is not null or not exists (select 1 from users where id = p_actor) then
    return v_nothing;
  end if;
  v_resp := move_org_admin(p_actor, 'owner-recovery-sign-in', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_nothing; end if;
  -- the verified address becomes the email, unless another users row holds it (users_email_key): the recovery then completes and
  -- the email stays, so no row written by a GOD act stops the owner recovery
  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = case when admitted_at is null then p_actor else admitted_by end,
                   email = case when exists (select 1 from users o where o.id <> p_actor and o.email = v_email) then email else v_email end
   where id = p_actor;
  return log_and_return(p_request_id, 'recover_owner', p_actor, v_resp);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the other raises of god:not_owner ask god_set_aside (0175, revision v0.29; DEC-427, DEC-507)
-- A trigger runs as the writer, who may not execute god_set_aside: it asks only inside a GOD act's work, as role_holder_person_only
-- does (0172).
create or replace function owner_never_service() returns trigger
language plpgsql set search_path = public as $$
begin
  -- an identity is never S, unless a GOD act that names god:not_owner on the row or on the person sets it aside (0175)
  if exists (select 1 from users where id = new.user_id and kind = 'service') then
    -- the org_admins row, or the person (the handover's subject)
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('god:not_owner', 'org_admins', new.id) then exit god_aside; end if; end if;
      <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('god:not_owner', 'users', new.user_id) then exit god_aside; end if; end if; raise exception 'ERR_FORBIDDEN: [god:not_owner] An agent or service identity is never the organization owner.' using errcode = 'P0001'; end;
    end;
  end if;
  return new;
end $$;
create or replace function users_kind_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  -- who is S (DEC-370 B3, DEC-395): god:not_owner, which a GOD act that names it on the person sets aside (0175)
  if new.kind is distinct from old.kind then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('god:not_owner', 'users', new.id) then exit god_aside; end if; end if; raise exception 'ERR_FORBIDDEN: [god:not_owner] A person never becomes an agent or service identity, nor an identity a person.' using errcode = 'P0001'; end;
  end if;
  return new;
end $$;
select migration_0175_patch('set_first_owner_email(text)',
$a$  -- closed for good once any S has ever existed (also one from before this migration, with no decision row: review low 4); who is
  -- S, never set aside (DEC-370 B3, DEC-395): god:not_owner, which god_set_aside always answers no
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then$a$,
$a$  -- closed for good once any S has ever existed (also one from before this migration, with no decision row: review low 4); who is
  -- S (DEC-370 B3, DEC-395): god:not_owner, which a GOD act that names it on the installation sets aside (0175)
  if (exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner'))
     and not god_set_aside('god:not_owner', 'installation', god_installation_id()) then$a$);
select migration_0175_patch('end_admission(uuid, text, uuid, uuid, text)',
$a$  -- who is S, never set aside (revision v0.26.3, DEC-370 B1): ending S's or a holder's admission is S's alone, god:not_owner; any
  -- other person's, the uncoded status-form core:not_owner as before (0147, M3)
  if p_actor is null or not is_org_admin(p_actor) then
    if is_org_admin(p_user) or is_current_god(p_user, 'session') then$a$,
$a$  -- who is S (revision v0.26.3, DEC-370 B1): ending S's or a holder's admission is S's, god:not_owner, which a GOD act that names
  -- it sets aside (0175); any other person's, the uncoded status-form core:not_owner as before (0147, M3)
  if p_actor is null or not is_org_admin(p_actor) then
    if (is_org_admin(p_user) or is_current_god(p_user, 'session')) and not god_set_aside('god:not_owner', 'users', p_user) then$a$);
select migration_0175_patch('end_admission(uuid, text, uuid, uuid, text)',
$a$  if v_admitted is not null and is_org_admin(p_user) then   -- S's own admission (DEC-370 B1): hand over the role first$a$,
$a$  if v_admitted is not null and is_org_admin(p_user) and not god_set_aside('god:not_owner', 'users', p_user) then   -- S's own admission (DEC-370 B1): hand over the role first, or a GOD act that names the code (0175)$a$);
select migration_0175_patch('register_service_identity(text, uuid, boolean, timestamptz, text, uuid, uuid, text)',
$a$  if p_actor is null or not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)$a$,
$a$  if (p_actor is null or not is_org_admin(p_actor)) and not god_set_aside('god:not_owner', 'installation', god_installation_id()) then   -- who is S (DEC-370 B1; 0175)$a$);
select migration_0175_patch('register_service_identity(text, uuid, boolean, text, timestamptz, text, uuid, uuid, text)',
$a$  if p_actor is null or not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)$a$,
$a$  if (p_actor is null or not is_org_admin(p_actor)) and not god_set_aside('god:not_owner', 'installation', god_installation_id()) then   -- who is S (DEC-370 B1; 0175)$a$);
select migration_0175_patch('retire_service_identity(uuid, uuid, uuid, text)',
$a$    -- a holding identity's retirement ends a holding: who is S, never set aside (DEC-370 B1); any other, the core rule as before
    if is_current_god(p_identity, 'session') then$a$,
$a$    -- a holding identity's retirement ends a holding: who is S (DEC-370 B1), which a GOD act that names it sets aside (0175); any
    -- other, the core rule as before
    if is_current_god(p_identity, 'session') and not god_set_aside('god:not_owner', 'service_identities', p_identity) then$a$);
select migration_0175_patch('rotate_service_credential(uuid, timestamptz, text, uuid, uuid, text)',
$a$  if p_actor is null or not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)$a$,
$a$  if (p_actor is null or not is_org_admin(p_actor)) and not god_set_aside('god:not_owner', 'service_identities', p_identity) then   -- who is S (DEC-370 B1; 0175)$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the approval inbox and the paired credential: declared operations whose guards ask god_set_aside (Q32 A, DEC-507; items
-- agt01-inbox-setaside and ch01-session-setaside-mechanism). The maintenance check stays its own (DEC-386).
select migration_0175_patch('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)',
$a$  if p_actor is null or not (is_admitted(p_actor) or agent_account_current(p_actor)) then$a$,
$a$  if (p_actor is null or not (is_admitted(p_actor) or agent_account_current(p_actor)))
     and not god_set_aside('core:not_admitted', 'installation', god_installation_id()) then$a$);
select migration_0175_patch('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)',
$a$    if not is_current_member(v_project, p_actor) then
      raise exception 'ERR_NOT_FOUND: [C-06-membership]$a$,
$a$    if not is_current_member(v_project, p_actor) and not god_set_aside('C-06-membership', 'installation', god_installation_id()) then
      raise exception 'ERR_NOT_FOUND: [C-06-membership]$a$);
select migration_0175_patch('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)',
$a$  if who_grants(v_id) = p_actor then
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant]$a$,
$a$  if who_grants(v_id) = p_actor and not god_set_aside('agent:request_own_grant', 'installation', god_installation_id()) then
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant]$a$);
select migration_0175_patch('withdraw_request(uuid, uuid, uuid)',
$a$  if p_actor is null or r.raised_by <> p_actor then
    raise exception 'ERR_NOT_FOUND: [agent:not_request_party]$a$,
$a$  if (p_actor is null or r.raised_by <> p_actor) and not god_set_aside('agent:not_request_party', 'approval_requests', p_request) then
    raise exception 'ERR_NOT_FOUND: [agent:not_request_party]$a$);
select migration_0175_patch('request_decide(uuid, text, uuid, uuid, text)',
$a$  if p_actor is null or (r.raised_by <> p_actor and who_grants(p_request) is distinct from p_actor) then
    raise exception 'ERR_NOT_FOUND: [agent:not_request_party]$a$,
$a$  if (p_actor is null or (r.raised_by <> p_actor and who_grants(p_request) is distinct from p_actor))
     and not god_set_aside('agent:not_request_party', 'approval_requests', p_request) then
    raise exception 'ERR_NOT_FOUND: [agent:not_request_party]$a$);
select migration_0175_patch('request_decide(uuid, text, uuid, uuid, text)',
$a$  if who_grants(p_request) is distinct from p_actor or not exists (select 1 from users where id = p_actor and kind = 'person') then$a$,
$a$  if (who_grants(p_request) is distinct from p_actor or not exists (select 1 from users where id = p_actor and kind = 'person'))
     and not god_set_aside('agent:not_request_granter', 'approval_requests', p_request) then$a$);
select migration_0175_patch('request_decide(uuid, text, uuid, uuid, text)',
$a$  if r.raised_by = p_actor then
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant]$a$,
$a$  if r.raised_by = p_actor and not god_set_aside('agent:request_own_grant', 'approval_requests', p_request) then
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant]$a$);
select migration_0175_patch('approve_pairing(text, text, text, text, text, text, uuid, uuid, text)',
$a$  if p_actor is null or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted]$a$,
$a$  if (p_actor is null or not is_admitted(p_actor)) and not god_set_aside('core:not_admitted', 'users', p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted]$a$);
select migration_0175_patch('revoke_paired_credential(uuid, uuid, uuid)',
$a$  if p_actor is null or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted]$a$,
$a$  if (p_actor is null or not is_admitted(p_actor)) and not god_set_aside('core:not_admitted', 'paired_credentials', p_credential) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted]$a$);
select migration_0175_patch('revoke_paired_credential(uuid, uuid, uuid)',
$a$  if v_person <> p_actor and not is_org_admin(p_actor) then$a$,
$a$  if v_person <> p_actor and not is_org_admin(p_actor) and not god_set_aside('channel:not_credential_party', 'paired_credentials', p_credential) then$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the cancel of a pending owner recovery: outside the act's operations, never asks god_set_aside (DEC-429), and refuses an S who got
-- the role by a GOD act (ADR-016 point 2)

-- owner_role_by_god_act: true when the current S got the role by a GOD act (ADR-016 point 2): the current S's org_admins row came
-- from a GOD act, or from a handover by an S whose row came from a GOD act, counting only the rows since the last decision with the
-- method owner-recovery-sign-in or first-owner. Only the current S hands over outside an act, so the chain is cut only by such a
-- decision: the role came by a GOD act when, since that decision, a GOD act made a handover (the decision names the act) or a GOD
-- act changed an org_admins row of that time (the GOD record's act entry names the row).
create or replace function owner_role_by_god_act() returns boolean
language sql stable security definer set search_path = public as $$
  with r as (select max(d.decided_at) as since from installation_decisions d where d.method in ('owner-recovery-sign-in', 'first-owner'))
  select exists (select 1 from installation_decisions d, r where d.method = 'handover' and d.god_act_id is not null
                   and (r.since is null or d.decided_at >= r.since))
      or exists (select 1 from god_record g join org_admins o on g.subject_id = o.id::text, r
                  where g.entry_kind = 'act' and g.subject_kind = 'org_admins' and (r.since is null or o.effective_from >= r.since));
$$;
revoke execute on function owner_role_by_god_act() from public, anon, authenticated, service_role;

select migration_0175_patch('cancel_owner_recovery(uuid, uuid, uuid, text)',
$a$  if not is_org_admin(p_actor) then   -- 0174 (DEC-429): the cancel's own code, which no GOD act sets aside$a$,
$a$  -- 0174, 0175 (DEC-429; ADR-016 point 2): the cancel's own code, which no GOD act sets aside: anyone but S, and an S who got the
  -- role by a GOD act
  if not is_org_admin(p_actor) or owner_role_by_god_act() then$a$);
select migration_0175_patch('cancel_owner_recovery(uuid, uuid, uuid, text)',
$a$  if v_pending is distinct from p_decision_id and not god_set_aside('core:recovery_replaced', 'installation', god_installation_id()) then$a$,
$a$  -- no GOD act runs the cancel, so it asks no god_set_aside (DEC-429; 0175)
  if v_pending is distinct from p_decision_id then$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- start_owner_recovery: "never had an S" means no org_admins row and no first-owner decision; the current owner's own address is
-- refused only while that owner is admitted and their users email is their sign-in address (REQ-DIST-15; revision v0.29)
select migration_0175_patch('start_owner_recovery(text, text, text, uuid)',
$a$  if not exists (select 1 from org_admins) then return jsonb_build_object('status', 'refused', 'reason', 'core:never_owned'); end if;
  if exists (select 1 from org_admins a join users u on u.id = a.user_id left join auth.users au on au.id = a.user_id
             where a.effective_to is null and v_email in (lower(btrim(u.email)), lower(btrim(au.email)))) then$a$,
$a$  if not exists (select 1 from org_admins) and not exists (select 1 from installation_decisions where method = 'first-owner') then
    return jsonb_build_object('status', 'refused', 'reason', 'core:never_owned');
  end if;
  -- the current owner's address, while that owner is admitted and their email is their sign-in address (with no auth account, the
  -- users email stands)
  if exists (select 1 from org_admins a join users u on u.id = a.user_id left join auth.users au on au.id = a.user_id
             where a.effective_to is null and u.admitted_at is not null
               and lower(btrim(u.email)) = coalesce(lower(btrim(au.email)), lower(btrim(u.email)))
               and v_email = lower(btrim(u.email))) then$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- set_maintenance refuses to start a window while an owner recovery is pending, with the cancel's code (REQ-DIST-15; revision v0.29)
select migration_0175_patch('set_maintenance(boolean, text, uuid, uuid)',
$a$  lock table maintenance_windows in exclusive mode;
  select * into w from maintenance_windows where ended_at is null;
  if p_active then
    if found then$a$,
$a$  lock table maintenance_windows in exclusive mode;
  select * into w from maintenance_windows where ended_at is null;
  if p_active then
    -- no window starts while an owner recovery is pending, so the recovered sign-in completes (0175). The window's lock serializes
    -- this with start_owner_recovery, whose maintenance_guard takes ROW SHARE of maintenance_windows before the owner lock: no
    -- owner lock is taken here, so the order of the two locks stays one
    if not found and exists (select 1 from owner_recovery_pending()) then
      raise exception 'ERR_CONFLICT: [god:recovery_cancel_not_owner] A maintenance window does not start while an owner recovery is pending, also not by a GOD act.' using errcode = 'P0001';
    end if;
    if found then$a$);

-- the end of a window by the installer's owner recovery names the operator, as the recovery's decision does (0175)
alter table maintenance_windows add column end_operator text
  check (end_operator is null or (btrim(end_operator) <> '' and length(end_operator) <= 200));
alter table maintenance_windows drop constraint maintenance_windows_check;
alter table maintenance_windows add constraint maintenance_windows_check
  check ((ended_at is null) = (ended_by is null and end_operator is null) and (ended_by is null or end_operator is null));
drop trigger maintenance_windows_guard on maintenance_windows;
create trigger maintenance_windows_guard before delete or update on maintenance_windows
  for each row execute function range_end_guard('ended_at', 'ended_by', 'end_reason', 'end_operator');

-- end_maintenance_for_owner_recovery: the installer's recover-owner command ends an open window first and records the end, with the
-- operator and the reason of the recovery (REQ-DIST-15; revision v0.29). It makes no maintenance check: it ends the window. An
-- operator or a reason that start_owner_recovery refuses changes nothing here, and that refusal answers in the same transaction.
create or replace function end_maintenance_for_owner_recovery(p_operator text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w maintenance_windows; v_op text := btrim(coalesce(p_operator, '')); v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_op = '' or length(v_op) > 200 or v_reason = '' or length(v_reason) > 1000 then
    return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape');
  end if;
  lock table maintenance_windows in exclusive mode;
  select * into w from maintenance_windows where ended_at is null;
  if not found then return jsonb_build_object('status', 'unchanged', 'active', false); end if;
  update maintenance_windows set ended_at = now(), end_operator = v_op, end_reason = 'Ended by the owner recovery: ' || v_reason
   where id = w.id returning * into w;
  return jsonb_build_object('status', 'cleared', 'active', false, 'window_id', w.id, 'ended_at', w.ended_at);
end $$;
revoke execute on function end_maintenance_for_owner_recovery(text, text) from public, anon, authenticated, service_role;

-- maintenance_view names the operator of a window that the owner recovery ended
select migration_0175_patch('maintenance_view(uuid)',
$a$'ended_at', h.ended_at, 'ended_by', eu.email, 'end_reason', h.end_reason)$a$,
$a$'ended_at', h.ended_at, 'ended_by', coalesce(eu.email, h.end_operator), 'end_reason', h.end_reason)$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- installation_decisions: a GOD act changes no decision's method, time or act, deletes no decision of a handover by a GOD act, and
-- inserts no decision of the first owner or of the owner recovery, also when it sets aside core:record_immutable: the cancel's
-- chain (owner_role_by_god_act) and the recovery read them (ADR-016 points 2 and 4; revision v0.29). Another decision row is
-- deleted only as before, by an act that names core:record_immutable on it (the subjects of god_delete are T-GOD03-03's). The
-- trigger runs before installation_decisions_immutable (the triggers fire by name), so the cancel's code answers.
create or replace function installation_decisions_owner_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('cyberos.god_act', true), '') = '' then return case when tg_op = 'DELETE' then old else new end; end if;
  if (tg_op = 'INSERT' and new.method in ('first-owner', 'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in'))
     or (tg_op = 'UPDATE' and (new.method is distinct from old.method or new.decided_at is distinct from old.decided_at
                               or new.god_act_id is distinct from old.god_act_id))
     or (tg_op = 'DELETE' and old.method = 'handover' and old.god_act_id is not null) then
    raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] A decision of the organization owner''s role keeps its method, its time and its GOD act, a handover by a GOD act keeps its decision, and a GOD act adds no decision of the first owner or of the owner recovery, also not by a GOD act.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function installation_decisions_owner_fixed() from public, anon, authenticated, service_role;
create trigger installation_decisions_god_owner_fixed before insert or update or delete on installation_decisions
  for each row execute function installation_decisions_owner_fixed();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the declared operations (god.ts GOD_OPERATIONS): the owner's acts, the approval inbox and the paired credential join; the cancel of
-- a pending owner recovery leaves (DEC-429; Q32 A, DEC-507)
create or replace function god_operations()
 returns table(name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
 language sql immutable set search_path to 'public'
as $function$
  values
    ('add_catalog_profile', 'add_catalog_profile', 'installation', null, null, 'none',
     'Adds an AI profile to the installation''s catalog, with the inputs below, not yet enabled.',
     'It is not undone by this act: the organization owner disables the profile, as a new record; this one stays.'),
    ('add_member', 'add_member', 'projects', 'p_project', null, 'none',
     'Adds the person named in the inputs as a member of the project named as the subject.',
     'It is not undone by this act: the member is removed later, as a new record; this one stays.'),
    ('admit_user', 'admit_user', 'users', 'p_user', null, 'change',
     'Admits the person named as the subject, under the address given in the inputs.',
     'The record changes in place: the admission is ended by ending it on the Organization screen; the GOD record keeps the fingerprint of what was there before.'),
    ('answer_question', 'answer_question', 'questions', 'p_question', null, 'none',
     'Records the answer below to the clarification question named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('apply_adapter_migration', 'apply_adapter_migration', 'projects', 'p_project', null, 'none',
     'Upgrades the project''s toolkit export, named in the inputs, to the version given, in the project named as the subject.',
     'It is not undone by this act: the upgrade is rolled back, as a new record; this one stays.'),
    ('apply_proposal', 'apply_proposal', 'proposals', 'p_proposal', null, 'change',
     'Applies the proposal named as the subject to its draft, with the content below, as a new draft version.',
     'The record changes in place: the draft keeps every earlier version, and a later save puts other content back; the GOD record keeps the fingerprint of what was there before.'),
    ('appoint_approver', 'appoint_approver', 'projects', 'p_project', null, 'none',
     'Makes the person named in the inputs the approver of the project named as the subject, ending the current approver''s assignment.',
     'It is not undone by this act: another approver is appointed, as a new record; this one stays.'),
    ('approve_pairing', 'approve_pairing', 'users', null, null, 'none',
     'Approves, for the holder named as the subject, the pairing of the workstation or tool below. The pairing code is valid for ten minutes and is redeemed once.',
     'It is not undone by this act: an unused approval expires after ten minutes, and a credential paired with it is revoked on its own.'),
    ('ask_question', 'ask_question', 'conversations', 'p_conversation', null, 'none',
     'Adds the question below to the clarification conversation named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('authorize_object_access', 'authorize_object_access', 'projects', 'p_project', null, 'none',
     'Lets the stored file named in the inputs, of the project named as the subject, be read, and records the read.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('bind_attachment', 'bind_attachment', 'object_uploads', 'p_upload', null, 'change',
     'Attaches the stored file of the upload named as the subject, after its size and fingerprint are verified.',
     'The record changes in place: the upload stays bound; the GOD record keeps the fingerprint of what was there before.'),
    ('cancel_inference_job', 'cancel_inference_job', 'inference_jobs', 'p_job', null, 'change',
     'Cancels the AI job named as the subject.',
     'The record changes in place: a cancelled job does not run again; a new request queues a new job; the GOD record keeps the fingerprint of what was there before.'),
    ('correct_god_entry', 'correct_god_entry', 'installation', null, null, 'none',
     'Records a correction of the GOD record entry named in the inputs: a new entry that cites it, with the corrected fields and the reason below.',
     'It cannot be undone in the application: the correction is a new entry of the GOD record. It is never changed or deleted; a later correction cites it.'),
    ('create_draft', 'create_draft', 'projects', 'p_project', null, 'none',
     'Creates a draft with the title below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_generation_contract', 'create_generation_contract', 'projects', 'p_project', null, 'none',
     'Freezes a generation contract with the inputs below for the revision named in them, in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_inference_request', 'create_inference_request', 'conversations', 'p_conversation', null, 'none',
     'Queues an AI job for the clarification conversation named as the subject, on the AI profile named in the inputs.',
     'It is not undone by this act: the job is cancelled before it runs, as a new record; this one stays.'),
    ('create_package', 'create_package', 'projects', 'p_project', null, 'none',
     'Creates a package with the title below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_pairing_code', 'create_pairing_code', 'users', null, null, 'none',
     'Issues a pairing code for a workstation of the person or identity named as the subject, valid for ten minutes and redeemed once.',
     'It is not undone by this act: an unused code expires after ten minutes, and a workstation paired with it is revoked on its own.'),
    ('create_project', 'create_project', 'installation', null, null, 'none',
     'Creates a project with the name below on the installation, its approver the person named in the inputs.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_revision', 'create_revision', 'packages', 'p_package', null, 'none',
     'Creates a revision with the content below in the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('declare_contribution', 'declare_contribution', 'package_revisions', 'p_revision', null, 'none',
     'Declares the contribution below to the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('decline_request', 'decline_request', 'approval_requests', 'p_request', null, 'change',
     'Declines the approval request named as the subject.',
     'The record changes in place: a declined request is not granted later, and a new request is raised; the GOD record keeps the fingerprint of what was there before.'),
    ('deselect_context', 'deselect_context', 'context_selections', 'p_selection', null, 'change',
     'Removes the selected context named as the subject from its conversation.',
     'The record changes in place: the context is selected again by a new selection; the GOD record keeps the fingerprint of what was there before.'),
    ('designate_evidence_reviewer', 'designate_evidence_reviewer', 'projects', 'p_project', null, 'none',
     'Designates the person named in the inputs as the evidence reviewer of the project named as the subject.',
     'It is not undone by this act: another evidence reviewer is designated, as a new record; this one stays.'),
    ('discard_proposal', 'discard_proposal', 'proposals', 'p_proposal', null, 'change',
     'Discards the proposal named as the subject, so it is never applied.',
     'The record changes in place: a discarded proposal is not applied again; the GOD record keeps the fingerprint of what was there before.'),
    ('end_admission', 'end_admission', 'users', 'p_user', null, 'change',
     'Ends the admission of the person named as the subject, with the reason below, and ends their memberships and roles.',
     'The record changes in place: the organization owner''s admit act admits the person again, and the revoked paired credentials stay revoked; the GOD record keeps the fingerprint of what was there before.'),
    ('export_project_archive', 'export_project_archive', 'projects', 'p_project', null, 'none',
     'Exports the complete archive of the project named as the subject.',
     'It cannot be undone: the archive made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_review_bundle_delivery', 'export_review_bundle', 'submissions', 'p_subject', null, 'none',
     'Exports the review bundle of the delivered version named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_review_bundle_revision', 'export_review_bundle', 'package_revisions', 'p_subject', null, 'none',
     'Exports the review bundle of the revision named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_task_bundle', 'export_task_bundle', 'package_revisions', 'p_revision', null, 'none',
     'Exports the task bundle of the tasks named below, of the revision named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('gate1_approve', 'gate1_approve', 'package_revisions', 'p_revision', null, 'none',
     'Records the Gate 1 approval of the revision named as the subject.',
     'A recorded verdict is never changed; it is not undone, and only a later act can add to the record.'),
    ('gate2_accept', 'gate2_accept', 'submissions', 'p_submission', null, 'none',
     'Records the delivery acceptance of the delivered version named as the subject.',
     'A recorded verdict is never changed; it is not undone, and only a later act can add to the record.'),
    ('god_change', 'god_change', null, 'p_id', 'p_kind', 'change',
     'Changes the fields given in the inputs of the subject record, and nothing else of it.',
     'The record changes in place: a later act can change it back; the GOD record keeps the fingerprint of what was there before.'),
    ('god_delete', 'god_delete', null, 'p_id', 'p_kind', 'delete',
     'Deletes the subject record and every record listed below that depends on it.',
     'It cannot be undone in the application: the GOD record keeps only fingerprints, so the content comes back only by restoring a backup made before the act.'),
    ('god_read', 'god_read', null, 'p_id', 'p_kind', 'none',
     'Reads the subject record and returns it only in the answer to the holder and the approver; nothing of it is kept.',
     'Nothing changes: the record is only read, and the GOD record keeps only its fingerprint.'),
    ('grant_god', 'grant_god', 'users', 'p_user', null, 'none',
     'Grants GOD to the person or the agent identity named as the subject. A grant to an agent identity carries the standing statement below.',
     'It is not undone by this act: the holding is revoked, as a new record; this one stays.'),
    ('grant_request', 'grant_request', 'approval_requests', 'p_request', null, 'change',
     'Grants the approval request named as the subject.',
     'The record changes in place: a granted request is not declined later, and the grant stays recorded; the GOD record keeps the fingerprint of what was there before.'),
    ('hand_over_org_admin', 'hand_over_org_admin', 'users', 'p_to', null, 'none',
     'Hands the organization owner''s role over to the person named as the subject. The outgoing owner keeps GOD as a holder until it is revoked.',
     'It is not undone by this act: the new organization owner hands the role over again, or the installer''s owner recovery gives the role to the person it names; this one stays.'),
    ('import_project_archive', 'import_project_archive', 'projects', 'p_project', null, 'none',
     'Imports the archive below into the project named as the subject, mapping the people as given.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('mark_ready', 'mark_ready', 'package_revisions', 'p_revision', null, 'change',
     'Marks the revision named as the subject ready for Gate 1.',
     'The record changes in place: a ready revision is superseded only by a new revision; the GOD record keeps the fingerprint of what was there before.'),
    ('propose', 'propose', 'conversations', 'p_conversation', null, 'none',
     'Stores the content below as a proposal in the clarification conversation named as the subject, never applied by this act.',
     'It is not undone by this act: the proposal is discarded, as a new record; this one stays.'),
    ('queue_inference', 'queue_inference', 'conversations', 'p_conversation', null, 'none',
     'Queues an AI job for this agent. The job is for the clarification conversation named as the subject. It runs on the AI profile named in the inputs. For a local job, the agent''s own workstation connector receives the content of the draft versions listed below when it claims the job. For a job on a cloud profile, the server sends that content to the profile''s provider. The project stores the result of the job as a proposal that names this agent. This act does not apply the proposal. The job lives ten minutes from the application of the act, as each job does.',
     'It is not undone by this act: the job is cancelled before it runs, as a new record; this one stays.'),
    ('raise_finding', 'raise_finding', 'submissions', 'p_submission', null, 'none',
     'Raises the finding below against the delivered version named as the subject.',
     'It is not undone by this act: the finding is resolved, as a new record; this one stays.'),
    ('raise_request', 'raise_request', 'installation', null, null, 'none',
     'Raises the approval request below, of the kind and on the subject named in the inputs, for the person the rule names to grant or decline.',
     'It is not undone by this act: the request is withdrawn, as a new record; this one stays.'),
    ('reconcile_capability', 'reconcile_capability', 'projects', 'p_project', null, 'none',
     'Records the capability reconciliation below in the project named as the subject, naming the accepted delivered version given.',
     'It is not undone by this act: a later reconciliation of the capability is recorded, as a new record; this one stays.'),
    ('record_assessment', 'record_assessment', 'submissions', 'p_submission', null, 'none',
     'Records the evidence assessment below of the delivered version named as the subject.',
     'It is not undone by this act: a later assessment of the criterion is recorded, as a new record; this one stays.'),
    ('record_assumption', 'record_assumption', 'conversations', 'p_conversation', null, 'none',
     'Records the assumption below in the clarification conversation named as the subject.',
     'It is not undone by this act: its status is set, as a new record; this one stays.'),
    ('record_attestation', 'record_attestation', 'devices', 'p_device', null, 'none',
     'Records the confirmation below of the workstation named as the subject.',
     'It is not undone by this act: the confirmation is revoked, as a new record; this one stays.'),
    ('record_coverage_unit', 'record_coverage_unit', 'projects', 'p_project', null, 'none',
     'Records the source coverage unit below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_handoff', 'record_handoff', 'package_revisions', 'p_revision', null, 'none',
     'Records a handoff for a coding agent of the tasks below, of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_independent_review_delivery', 'record_independent_review', 'submissions', 'p_subject', null, 'none',
     'Records the independent review below of the delivered version named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_independent_review_revision', 'record_independent_review', 'package_revisions', 'p_subject', null, 'none',
     'Records the independent review below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_lesson', 'record_lesson', 'projects', 'p_project', null, 'none',
     'Records the lesson below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_migration_dry_run', 'record_migration_dry_run', 'projects', 'p_project', null, 'none',
     'Records the trial run below of a toolkit export upgrade in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_override', 'record_override', 'projects', 'p_project', null, 'none',
     'Records an override of the rule named below on the revision or delivered version named in the inputs, in the project named as the subject.',
     'A recorded override is never changed or deleted; it cannot be undone, and the record keeps it with its rationale.'),
    ('record_projection', 'record_projection', 'package_revisions', 'p_revision', null, 'none',
     'Records the toolkit export below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_proof', 'record_proof', 'run_manifests', 'p_run', null, 'none',
     'Records the regeneration proof below for the run named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_release', 'record_release', 'projects', 'p_project', null, 'none',
     'Records the release below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_review', 'record_review', 'package_revisions', 'p_revision', null, 'none',
     'Records the review below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_run_manifest', 'record_run_manifest', 'generation_contracts', 'p_contract', null, 'none',
     'Records the run manifest below under the generation contract named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_submission_review', 'record_submission_review', 'submissions', 'p_submission', null, 'none',
     'Records the review below of the delivered version named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('register_service_identity', 'register_service_identity', 'installation', null, null, 'none',
     'Registers the agent identity below on the installation and issues its credential.',
     'It is not undone by this act: the identity is retired, as a new record; this one stays.'),
    ('remove_member', 'remove_member', 'projects', 'p_project', null, 'none',
     'Ends the membership of the person named in the inputs in the project named as the subject.',
     'It is not undone by this act: the person is added again, as a new record; this one stays.'),
    ('remove_member_by_owner', 'remove_member_by_owner', 'projects', 'p_project', null, 'none',
     'Ends, as the organization owner, the membership of the person named in the inputs in the project named as the subject.',
     'It is not undone by this act: the person is added again, as a new record; this one stays.'),
    ('remove_provider_key', 'remove_provider_key', 'profiles', 'p_profile', null, 'none',
     'Removes the AI key named in the inputs from the AI profile named as the subject.',
     'It is not undone by this act: a key is saved again, as a new record; this one stays.'),
    ('report_progress', 'report_progress', 'packages', 'p_package', null, 'none',
     'Records the progress report below in the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('resolve_finding', 'resolve_finding', 'findings', 'p_finding', null, 'none',
     'Records the resolution below of the finding named as the subject.',
     'It is not undone by this act: the finding is reopened, as a new record; this one stays.'),
    ('resolve_review_finding', 'resolve_review_finding', 'reviews', 'p_review', null, 'none',
     'Records the resolution below of a finding of the review named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('retire_service_identity', 'retire_service_identity', 'service_identities', 'p_identity', null, 'change',
     'Retires the agent identity named as the subject, ending its credential and any GOD holding.',
     'The record changes in place: a retired identity is not brought back; a new identity is registered; the GOD record keeps the fingerprint of what was there before.'),
    ('revoke_attestation', 'revoke_attestation', 'device_attestations', 'p_attestation', null, 'change',
     'Revokes the workstation confirmation named as the subject.',
     'The record changes in place: the workstation is confirmed again by a new confirmation; the GOD record keeps the fingerprint of what was there before.'),
    ('revoke_device', 'revoke_device', 'devices', 'p_device', null, 'change',
     'Revokes the workstation named as the subject, so its token is refused.',
     'The record changes in place: the workstation is paired again as a new one; the GOD record keeps the fingerprint of what was there before.'),
    ('revoke_direction_token', 'revoke_direction_token', 'installation', null, null, 'none',
     'Revokes the direction token named in the inputs, so no act carries it again.',
     'It cannot be undone: a revoked direction token stays revoked. The person who directs the agent makes a new token.'),
    ('revoke_god', 'revoke_god', 'users', 'p_user', null, 'none',
     'Revokes the GOD holding of the person or the agent identity named as the subject.',
     'It is not undone by this act: GOD is granted again, as a new record; this one stays.'),
    ('revoke_paired_credential', 'revoke_paired_credential', 'paired_credentials', 'p_credential', null, 'change',
     'Revokes the paired credential named as the subject, so it is refused from now on.',
     'The record changes in place: a revoked credential stays revoked, and the person pairs the device again; the GOD record keeps the fingerprint of what was there before.'),
    ('rollback_adapter_migration', 'rollback_adapter_migration', 'projects', 'p_project', null, 'none',
     'Rolls back the latest toolkit export upgrade named in the inputs, in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('rotate_service_credential', 'rotate_service_credential', 'service_identities', 'p_identity', null, 'change',
     'Ends the credential of the agent identity named as the subject and issues a new one.',
     'The record changes in place: the ended credential is never accepted again; the GOD record keeps the fingerprint of what was there before.'),
    ('run_job', null, 'job_route', null, null, 'none',
     'Lets the agent run the scheduled job named as the subject once, within fifteen minutes of the approval.',
     'A run cannot be undone: what the job sends or writes stays sent or written.'),
    ('save_draft', 'save_draft', 'drafts', 'p_draft', null, 'change',
     'Saves the content below as a new version of the draft named as the subject.',
     'The record changes in place: the draft keeps every earlier version, and a later save puts other content back; the GOD record keeps the fingerprint of what was there before.'),
    ('save_provider_key', 'save_provider_key', 'profiles', 'p_profile', null, 'none',
     'Saves the AI key below for the AI profile named as the subject.',
     'It is not undone by this act: the key is removed, as a new record; this one stays.'),
    ('select_context', 'select_context', 'conversations', 'p_conversation', null, 'none',
     'Selects the context named below for the clarification conversation named as the subject.',
     'It is not undone by this act: the context is removed, as a new record; this one stays.'),
    ('select_project_profile', 'select_project_profile', 'projects', 'p_project', null, 'none',
     'Selects or deselects, as given, the AI profile named in the inputs for the project named as the subject.',
     'It is not undone by this act: the selection is changed again, as a new record; this one stays.'),
    ('set_adapter_config', 'set_adapter_config', 'projects', 'p_project', null, 'none',
     'Sets the toolkit export settings below for the project named as the subject.',
     'It is not undone by this act: the settings are set again, as a new record; this one stays.'),
    ('set_ai_pause', 'set_ai_pause', 'projects', 'p_project', null, 'none',
     'Pauses or resumes, as given, AI work in the project named as the subject.',
     'It is not undone by this act: it is paused or resumed again, as a new record; this one stays.'),
    ('set_answerable_person', 'set_answerable_person', 'service_identities', 'p_identity', null, 'change',
     'Gives the agent identity named as the subject the answerable person named in the inputs.',
     'The record changes in place. The organization owner gives the identity another answerable person as a new change. The change record and the GOD record keep what was there before.'),
    ('set_assumption_status', 'set_assumption_status', 'assumptions', 'p_assumption', null, 'change',
     'Sets the status below on the assumption named as the subject.',
     'The record changes in place: the status is set again; the GOD record keeps the fingerprint of what was there before.'),
    ('set_authorization', 'set_authorization', 'packages', 'p_package', null, 'none',
     'Sets the external work setting of the package named as the subject to the state below.',
     'It is not undone by this act: the setting is changed again, as a new record; this one stays.'),
    ('set_full_separation', 'set_full_separation', 'installation', null, null, 'none',
     'Turns "Require full separation" on or off for the installation, as given.',
     'It is not undone by this act: it is turned the other way, as a new record; this one stays.'),
    ('set_maintenance', 'set_maintenance', 'installation', null, null, 'none',
     'Starts or ends the installation''s maintenance window, as given, with the reason below.',
     'It is not undone by this act: the window is ended or started again, as a new record; this one stays.'),
    ('set_member_keys', 'set_member_keys', 'profiles', 'p_profile', null, 'none',
     'Allows or stops members'' own AI keys for the AI profile named as the subject, as given.',
     'It is not undone by this act: it is changed again, as a new record; this one stays.'),
    ('set_module_state', 'set_module_state', 'installation', null, null, 'none',
     'Switches the module named below on or off on the installation, as given.',
     'It is not undone by this act: it is switched the other way, as a new record; this one stays.'),
    ('set_notice_setting', 'set_notice_setting', 'users', null, null, 'none',
     'Turns the email notices of the person or identity named as the subject on or off, as given.',
     'It is not undone by this act: it is turned the other way, as a new record; this one stays.'),
    ('set_profile_enabled', 'set_profile_enabled', 'profiles', 'p_profile', null, 'none',
     'Enables or disables, as given, the AI profile named as the subject.',
     'It is not undone by this act: it is enabled or disabled again, as a new record; this one stays.'),
    ('stage_attachment', 'stage_attachment', 'projects', 'p_project', null, 'none',
     'Stages an upload of the stored file described below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('start_conversation', 'start_conversation', 'projects', 'p_project', null, 'none',
     'Starts a clarification conversation with the intent below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('submit_delivery', 'submit_delivery', 'packages', 'p_package', null, 'none',
     'Submits the delivered version below for the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('withdraw_request', 'withdraw_request', 'approval_requests', 'p_request', null, 'change',
     'Withdraws the approval request named as the subject, so it is never granted.',
     'The record changes in place: a withdrawn request is not granted later, and a new request is raised; the GOD record keeps the fingerprint of what was there before.')
$function$;

drop function migration_0175_patch(text, text, text);
