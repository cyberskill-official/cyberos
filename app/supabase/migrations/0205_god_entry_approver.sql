-- CyberOS SDD - schema v0, part 205: an entry that a GOD act makes names the act's approver (T-GOD03-02; revision v0.30, R24,
-- Q24 A; DEC-512, DEC-517; spec REQ-GOD-06, REQ-GOD-04; ADR-016 point 5). The number is provisional: it takes the next free
-- number at merge. Security-sensitive (the GOD record): reviewed at high effort.
--
-- god_entry_approver  new: the approver of an entry. Inside an applying GOD act it is god_acts.approved_by, found as the two
--                     holding triggers find it (cyberos.god_act, the state applying and applying_txid). Outside an act it is the
--                     function's actor. No EXECUTE beyond the owner.
-- The functions that make a grant, revocation, credential or correction entry call it in place of p_actor for the approver:
-- grant_god (both overloads), revoke_god (its two entries), end_admission, retire_service_identity, rotate_service_credential,
-- correct_god_entry (its correction entry) and move_org_admin (its two recovery entries and its two handover entries). Before, a
-- GOD act of a directed or unattended agent named the agent (the act's holder, god_run_operation's p_actor) as approver. For a
-- person holder approved_by is the holder, so nothing changes for a person's act. The granter does not change.
-- No data changes: the GOD record is append-only, and its earlier entries stay as written.

create function god_entry_approver(p_actor uuid) returns uuid
language sql stable set search_path = public as $$
  select coalesce((select a.approved_by from god_acts a
                    where a.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and a.state = 'applying'
                      and a.applying_txid = txid_current()), p_actor)
$$;
revoke all on function god_entry_approver(uuid) from public;

create function migration_0205_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0205: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

select migration_0205_patch('grant_god(uuid,uuid,uuid,text)',
  $a$god_holding_entry('grant', 'grant_god', p_user, p_actor, p_actor, 'god_holders', v_id)$a$,
  $a$god_holding_entry('grant', 'grant_god', p_user, p_actor, god_entry_approver(p_actor), 'god_holders', v_id)$a$);
select migration_0205_patch('grant_god(uuid,text,uuid,uuid,text)',
  $a$god_holding_entry('grant', 'grant_god', p_user, p_actor, p_actor, 'god_holders', v_id, v_statement)$a$,
  $a$god_holding_entry('grant', 'grant_god', p_user, p_actor, god_entry_approver(p_actor), 'god_holders', v_id, v_statement)$a$);
select migration_0205_patch('revoke_god(uuid,uuid,uuid,text)',
  $a$god_holding_entry('revocation', 'revoke_god', h.user_id, h.granted_by, p_actor, 'god_holders', h.id)$a$,
  $a$god_holding_entry('revocation', 'revoke_god', h.user_id, h.granted_by, god_entry_approver(p_actor), 'god_holders', h.id)$a$);
select migration_0205_patch('revoke_god(uuid,uuid,uuid,text)',
  $a$god_holding_entry('revocation', 'revoke_god', o.user_id, null, p_actor, 'org_admins', o.id)$a$,
  $a$god_holding_entry('revocation', 'revoke_god', o.user_id, null, god_entry_approver(p_actor), 'org_admins', o.id)$a$);
select migration_0205_patch('end_admission(uuid,text,uuid,uuid,text)',
  $a$god_holding_entry('revocation', 'end_admission', h.user_id, h.granted_by, p_actor, 'god_holders', h.id)$a$,
  $a$god_holding_entry('revocation', 'end_admission', h.user_id, h.granted_by, god_entry_approver(p_actor), 'god_holders', h.id)$a$);
select migration_0205_patch('retire_service_identity(uuid,uuid,uuid,text)',
  $a$god_holding_entry('revocation', 'retire_service_identity', h.user_id, h.granted_by, p_actor, 'god_holders', h.id)$a$,
  $a$god_holding_entry('revocation', 'retire_service_identity', h.user_id, h.granted_by, god_entry_approver(p_actor), 'god_holders', h.id)$a$);
select migration_0205_patch('rotate_service_credential(uuid,timestamptz,text,uuid,uuid,text)',
  $a$god_holding_entry('credential', 'rotate_service_credential', p_identity, h.granted_by, p_actor, 'service_credentials', v_cred)$a$,
  $a$god_holding_entry('credential', 'rotate_service_credential', p_identity, h.granted_by, god_entry_approver(p_actor), 'service_credentials', v_cred)$a$);
select migration_0205_patch('correct_god_entry(bigint,text,jsonb,uuid,uuid,text)',
  $a$'cites_seq', p_seq, 'approver_id', p_actor, 'statement', v_reason,$a$,
  $a$'cites_seq', p_seq, 'approver_id', god_entry_approver(p_actor), 'statement', v_reason,$a$);
select migration_0205_patch('move_org_admin(uuid,text,uuid,uuid)',
  $a$god_holding_entry('revocation', v_op, h.user_id, h.granted_by, p_actor, 'god_holders', h.id)$a$,
  $a$god_holding_entry('revocation', v_op, h.user_id, h.granted_by, god_entry_approver(p_actor), 'god_holders', h.id)$a$);
select migration_0205_patch('move_org_admin(uuid,text,uuid,uuid)',
  $a$god_holding_entry('revocation', v_op, v_from, null, p_actor, 'installation_decisions', v_id)$a$,
  $a$god_holding_entry('revocation', v_op, v_from, null, god_entry_approver(p_actor), 'installation_decisions', v_id)$a$);
select migration_0205_patch('move_org_admin(uuid,text,uuid,uuid)',
  $a$god_holding_entry('grant', v_op, v_from, v_from, p_actor, 'god_holders', v_row)$a$,
  $a$god_holding_entry('grant', v_op, v_from, v_from, god_entry_approver(p_actor), 'god_holders', v_row)$a$);
select migration_0205_patch('move_org_admin(uuid,text,uuid,uuid)',
  $a$god_holding_entry('grant', v_op, p_to, null, p_actor, 'installation_decisions', v_id)$a$,
  $a$god_holding_entry('grant', v_op, p_to, null, god_entry_approver(p_actor), 'installation_decisions', v_id)$a$);

select migration_0205_patch('move_org_admin(uuid,text,uuid,uuid)',
  $a$too, because the text names no other granter. The entry's approver is the actor, so the entry of a handover by an act names
    -- the act's holder (0186, reading of the review of fc59262e5, L-4).$a$,
  $a$too, because the text names no other granter (REQ-GOD-01; revision v0.30, R23). The entry's approver is the act's approver
    -- inside a GOD act, else the actor (god_entry_approver; REQ-GOD-06; revision v0.30, R24).$a$);

drop function migration_0205_patch(text, text, text);
