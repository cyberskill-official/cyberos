-- CyberOS SDD - schema v0, part 204: only the act that runs the handover adds a handover decision (T-GOD03-02; revision v0.30,
-- R23 part 2, Q23 A; DEC-512, DEC-517; spec REQ-GOD-05, REQ-GOD-01; ADR-016 point 2). The number is provisional: it takes the
-- next free number at merge. Security-sensitive (who is S): reviewed at high effort.
--
-- installation_decisions_owner_fixed  inside a GOD act, it refuses an INSERT of a handover row unless the applying act's operation
--                                 is hand_over_org_admin and new.god_act_id names that act. Before, any applying act could add a
--                                 handover row. R23 part 1 (the outgoing owner is the granter of the holding that a handover by
--                                 a GOD act makes) is as 0184 built it: no change here.
-- No data changes.

do $$
declare v_def text := pg_get_functiondef('installation_decisions_owner_fixed()'::regprocedure);
        v_old text := $o$     or (tg_op = 'UPDATE' and (new.method is distinct from old.method or new.decided_at is distinct from old.decided_at$o$;
        v_new text := $n$     -- a handover row only from the act that runs the handover, naming that act (revision v0.30, R23; REQ-GOD-05)
     or (tg_op = 'INSERT' and new.method = 'handover'
         and not exists (select 1 from god_acts a
                          where a.id = try_uuid(current_setting('cyberos.god_act', true)) and a.state = 'applying'
                            and a.applying_txid = txid_current() and a.operation = 'hand_over_org_admin'
                            and new.god_act_id is not distinct from a.id))
     or (tg_op = 'UPDATE' and (new.method is distinct from old.method or new.decided_at is distinct from old.decided_at$n$;
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0204: the anchor of installation_decisions_owner_fixed is not found exactly once';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;
