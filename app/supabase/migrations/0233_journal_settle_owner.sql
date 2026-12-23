-- T-PLAN02-10 (revision v0.37, DEC-548; plan row "Detection and operators"; runbook section 3 "Settle a journal break"): only the
-- database owner writes an anchor of the decision journal, as for a restore (ADR-014 point 4).
-- settle_journal_break  no role of the API may run it any more. The operator runs it with the database password.
-- journal_anchor_writer refuses an anchor when the role of the session is not a member of the role that owns the journal. It reads
--                       the role as module_write_allowed does: the `role` setting, else the login role. A function that runs as its
--                       owner does not change that role, so no call with the server's key can write an anchor through one.

revoke execute on function settle_journal_break(text, bigint) from public, anon, authenticated, service_role;

create or replace function journal_anchor_writer() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.format = 'cyberos/anchor/v1'
     and not pg_has_role(coalesce(nullif(current_setting('role'), 'none'), session_user)::name, (select relowner from pg_class where oid = tg_relid), 'MEMBER') then
    raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: only the database owner writes an anchor of the journal' using errcode = 'P0001';
  end if;
  return new;
end $$;
