-- CyberOS SDD - schema v0, part 192: the grant and revocation entries of a GOD change or delete of a holding (T-GOD03-03;
-- revision v0.29; DEC-427, DEC-430; spec SPEC v0.38 REQ-GOD-01, AC-GOD-01; ADR-016 point 4; plan §24a; the review of ea4d103c1,
-- finding M-2). The number is provisional: it takes the next free number at merge. Security-sensitive (who holds GOD): reviewed
-- at high effort.
--
-- The problem: 0187 (M-1) writes the entries of a GOD change of a god_holders row. A GOD delete of a live holding writes no
-- revocation entry. A GOD delete of a holder's users row writes none either, and the holding goes with it as a dependent. A GOD
-- change of S's org_admins row (user_id, effective_to or god_revoked_at) or a GOD delete of S's current row ends, starts or moves
-- S's holding as S with no entry.
--
-- god_holders_service_statement  a new branch for a delete. Inside the GOD delete that is applied in this transaction, the
--                       delete of a live holding (effective_to null) writes one revocation entry: operation god_delete, the
--                       holder, the granter, the act's approver, subject the god_holders row. This covers the holding as the
--                       act's subject and as a dependent of the holder's users row. A delete of an ended holding writes none.
--                       The new trigger god_holders_deleted_entry runs it after each deleted row.
-- org_admins_god_entries  a new trigger function. S holds GOD as S while the row is current (effective_to null). Its
--                       god_revoked_at must also be null. Inside the GOD change of the row, the end of that holding is one
--                       revocation entry. Its start is one grant entry. A move is one revocation entry and one grant entry.
--                       Inside a GOD delete, the delete of a row that holds is one revocation entry. Each entry names
--                       operation god_change or god_delete, the holder, no granter (S holds GOD as S with no grant), the
--                       act's approver and the org_admins row.
--                       The other writers of org_admins (move_org_admin, revoke_god) write their own entries. They are not
--                       god_change or god_delete, so this trigger writes no second entry for them.
-- Privileges: org_admins_god_entries is granted to no role. A patched function keeps its grants.

create function migration_0192_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0192: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- a GOD delete of a live holding is a revocation
select migration_0192_patch('god_holders_service_statement()',
$a$declare v_act boolean := false; v_approver uuid; v_old_live boolean; v_new_live boolean; v_moved boolean;
begin
  if tg_op = 'UPDATE' then$a$,
$a$declare v_act boolean := false; v_approver uuid; v_old_live boolean; v_new_live boolean; v_moved boolean; v_op text;
begin
  -- the delete of a live holding inside a GOD delete, as the act's subject or as a dependent of the holder's users row, is one
  -- revocation entry (REQ-GOD-01, AC-GOD-01; 0192, the review of ea4d103c1, M-2). This branch runs after the delete.
  if tg_op = 'DELETE' then
    -- only inside an act: a statement outside one does not read god_acts, which the service role cannot read
    if coalesce(current_setting('cyberos.god_act', true), '') <> '' then
      select a.operation, a.approved_by into v_op, v_approver from god_acts a
       where a.id = try_uuid(current_setting('cyberos.god_act', true)) and a.state = 'applying' and a.applying_txid = txid_current();
    end if;
    if v_op = 'god_delete' and old.effective_to is null then
      perform god_holding_entry('revocation', 'god_delete', old.user_id, old.granted_by, v_approver, 'god_holders', old.id);
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then$a$);
create trigger god_holders_deleted_entry after delete on god_holders
  for each row execute function god_holders_service_statement();


-- ---------------------------------------------------------------------------------------------------------------------------------
-- a GOD change or delete of S's org_admins row: the grant and the revocation of S's holding as S
create function org_admins_god_entries() returns trigger
language plpgsql set search_path = public as $$
declare v_op text; v_approver uuid; v_old boolean; v_new boolean; v_moved boolean;
begin
  -- only inside an act: a statement outside one does not read god_acts, which the service role cannot read
  if coalesce(current_setting('cyberos.god_act', true), '') = '' then return case when tg_op = 'DELETE' then old else new end; end if;
  select a.operation, a.approved_by into v_op, v_approver from god_acts a
   where a.id = try_uuid(current_setting('cyberos.god_act', true)) and a.state = 'applying' and a.applying_txid = txid_current();
  if tg_op = 'DELETE' then
    if v_op = 'god_delete' and old.effective_to is null and old.god_revoked_at is null then
      perform god_holding_entry('revocation', 'god_delete', old.user_id, null, v_approver, 'org_admins', old.id);
    end if;
    return old;
  end if;
  if not god_applying_act_on('god_change', 'org_admins', old.id::text) then return new; end if;
  v_old := old.effective_to is null and old.god_revoked_at is null;
  v_new := new.effective_to is null and new.god_revoked_at is null;
  v_moved := new.user_id is distinct from old.user_id;
  if v_old and (not v_new or v_moved) then
    perform god_holding_entry('revocation', 'god_change', old.user_id, null, v_approver, 'org_admins', old.id);
  end if;
  if v_new and (not v_old or v_moved) then
    perform god_holding_entry('grant', 'god_change', new.user_id, null, v_approver, 'org_admins', new.id);
  end if;
  return new;
end $$;
revoke all on function org_admins_god_entries() from public, anon, authenticated, service_role;
create trigger org_admins_god_entries after update of user_id, effective_to, god_revoked_at or delete on org_admins
  for each row execute function org_admins_god_entries();

drop function migration_0192_patch(text, text, text);
