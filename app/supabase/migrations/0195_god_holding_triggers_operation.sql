-- CyberOS SDD - schema v0, part 195: the holding triggers read the operation of the act, and the functions that read S's holding
-- as S call one rule (T-GOD03-03; revision v0.29; DEC-427, DEC-430; spec SPEC v0.38 REQ-GOD-01, AC-GOD-01; ADR-016 point 4;
-- plan §24a; the review of d3dad9ea0, findings M-1 and L-4). The number is provisional: it takes the next free number at merge.
-- Security-sensitive (who holds GOD, and the entries of the GOD record): reviewed at high effort.
--
-- M-1, the problem: god_holders_service_statement and org_admins_god_entries wrote the names of two operations as text. The walk
-- of tests/keys_export_denylist.test.ts reads each such text as a name, and follows it into the operation's own text. Two facts
-- make the names not necessary:
--   1. No declared operation names god_holders or org_admins as its subject kind. Of the operations that take any kind, a GOD
--      delete does not change its subject, and a GOD read writes nothing. Thus an applying act whose subject is the changed row is
--      a GOD change.
--   2. Only a GOD delete deletes these rows: range_end_guard refuses each other delete, and no function deletes from them by name.
--      Thus a delete inside an applying act is a GOD delete.
-- tests/god_acts.test.ts pins both facts.
--
-- god_holders_service_statement  an update reads the applying act whose subject is this holding. The delete branch takes any
--                                applying act. Each entry gets the operation of the act. The same rows get the same entries
--                                and the same refusals.
-- org_admins_god_entries         the same. An update continues only when the subject of the act is this row.
--
-- L-4, the problem: move_org_admin and revoke_god each wrote their own copy of the rule "S holds GOD as S" (DEC-248).
-- move_org_admin                 calls god_owner_row_holds for the recovered S's row, and for the outgoing S's row before it ends.
-- revoke_god                     calls god_owner_row_holds to find S's row that holds GOD as S.
-- The answers do not change. Privileges: a patched function keeps its grants.

create function migration_0195_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0195: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- M-1: god_holders_service_statement
select migration_0195_patch('god_holders_service_statement()',
$a$    if v_op = 'god_delete' and old.effective_to is null then
      perform god_holding_entry('revocation', 'god_delete', old.user_id, old.granted_by, v_approver, 'god_holders', old.id);$a$,
$a$    -- only a GOD delete deletes a holding, so the applying act is one (0195, the review of d3dad9ea0, M-1)
    if v_op is not null and old.effective_to is null then
      perform god_holding_entry('revocation', v_op, old.user_id, old.granted_by, v_approver, 'god_holders', old.id);$a$);
select migration_0195_patch('god_holders_service_statement()',
$a$    v_act := god_applying_act_on('god_change', 'god_holders', old.id::text);$a$,
$a$    -- the applying act whose subject is this holding. No declared operation names a holding as its subject. A GOD delete does
    -- not change its subject, and a GOD read writes nothing. Thus the act is a GOD change (0195, the review of d3dad9ea0, M-1).
    -- Only inside an act: a statement outside one does not read god_acts.
    if coalesce(current_setting('cyberos.god_act', true), '') <> '' then
      select a.operation, a.approved_by into v_op, v_approver from god_acts a
       where a.id = try_uuid(current_setting('cyberos.god_act', true)) and a.state = 'applying' and a.applying_txid = txid_current()
         and a.subject_kind = 'god_holders' and a.subject_id = old.id::text;
    end if;
    v_act := v_op is not null;$a$);
select migration_0195_patch('god_holders_service_statement()',
$a$  if v_act then
    select a.approved_by into v_approver from god_acts a where a.id = nullif(current_setting('cyberos.god_act', true), '')::uuid;
    v_old_live$a$,
$a$  if v_act then
    v_old_live$a$);
select migration_0195_patch('god_holders_service_statement()',
$a$      perform god_holding_entry('revocation', 'god_change', old.user_id, old.granted_by, v_approver, 'god_holders', old.id);$a$,
$a$      perform god_holding_entry('revocation', v_op, old.user_id, old.granted_by, v_approver, 'god_holders', old.id);$a$);
select migration_0195_patch('god_holders_service_statement()',
$a$      perform god_holding_entry('grant', 'god_change', new.user_id, new.granted_by, v_approver, 'god_holders', new.id);$a$,
$a$      perform god_holding_entry('grant', v_op, new.user_id, new.granted_by, v_approver, 'god_holders', new.id);$a$);

-- M-1: org_admins_god_entries
select migration_0195_patch('org_admins_god_entries()',
$a$declare v_op text; v_approver uuid; v_old boolean; v_new boolean; v_moved boolean;$a$,
$a$declare v_op text; v_approver uuid; v_kind text; v_subject text; v_old boolean; v_new boolean; v_moved boolean;$a$);
select migration_0195_patch('org_admins_god_entries()',
$a$  select a.operation, a.approved_by into v_op, v_approver from god_acts a$a$,
$a$  select a.operation, a.approved_by, a.subject_kind, a.subject_id into v_op, v_approver, v_kind, v_subject from god_acts a$a$);
select migration_0195_patch('org_admins_god_entries()',
$a$    if v_op = 'god_delete' and god_owner_row_holds(old.effective_to, old.god_revoked_at) then
      perform god_holding_entry('revocation', 'god_delete', old.user_id, null, v_approver, 'org_admins', old.id);$a$,
$a$    -- only a GOD delete deletes an org_admins row, so the applying act is one (0195, the review of d3dad9ea0, M-1)
    if v_op is not null and god_owner_row_holds(old.effective_to, old.god_revoked_at) then
      perform god_holding_entry('revocation', v_op, old.user_id, null, v_approver, 'org_admins', old.id);$a$);
select migration_0195_patch('org_admins_god_entries()',
$a$  if not god_applying_act_on('god_change', 'org_admins', old.id::text) then return new; end if;$a$,
$a$  -- only the applying act whose subject is this row. No declared operation names an org_admins row as its subject. A GOD delete
  -- does not change its subject, and a GOD read writes nothing. Thus the act is a GOD change (0195, the review of d3dad9ea0, M-1).
  if v_kind is distinct from 'org_admins' or v_subject is distinct from old.id::text then return new; end if;$a$);
select migration_0195_patch('org_admins_god_entries()',
$a$    perform god_holding_entry('revocation', 'god_change', old.user_id, null, v_approver, 'org_admins', old.id);$a$,
$a$    perform god_holding_entry('revocation', v_op, old.user_id, null, v_approver, 'org_admins', old.id);$a$);
select migration_0195_patch('org_admins_god_entries()',
$a$    perform god_holding_entry('grant', 'god_change', new.user_id, null, v_approver, 'org_admins', new.id);$a$,
$a$    perform god_holding_entry('grant', v_op, new.user_id, null, v_approver, 'org_admins', new.id);$a$);

-- L-4: move_org_admin
select migration_0195_patch('move_org_admin(uuid, text, uuid, uuid)',
$a$    if exists (select 1 from org_admins where user_id = p_to and effective_to is null and god_revoked_at is not null) then$a$,
$a$    if exists (select 1 from org_admins where user_id = p_to and effective_to is null and not god_owner_row_holds(effective_to, god_revoked_at)) then$a$);
select migration_0195_patch('move_org_admin(uuid, text, uuid, uuid)',
$a$    update org_admins set effective_to = now() where effective_to is null returning user_id, god_revoked_at is null into v_from, v_from_as_s;$a$,
$a$    -- the outgoing S's row, read before it ends: S held GOD as S on it when god_owner_row_holds says so (0195, the review of
    -- d3dad9ea0, L-4)
    select user_id, god_owner_row_holds(effective_to, god_revoked_at) into v_from, v_from_as_s from org_admins where effective_to is null for update;
    update org_admins set effective_to = now() where effective_to is null;$a$);

-- L-4: revoke_god
select migration_0195_patch('revoke_god(uuid, uuid, uuid, text)',
$a$    for o in update org_admins set god_revoked_at = now() where user_id = p_user and effective_to is null and god_revoked_at is null returning * loop$a$,
$a$    for o in update org_admins set god_revoked_at = now() where user_id = p_user and god_owner_row_holds(effective_to, god_revoked_at) returning * loop$a$);

drop function migration_0195_patch(text, text, text);
