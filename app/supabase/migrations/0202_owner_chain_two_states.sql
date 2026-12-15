-- CyberOS SDD - schema v0, part 202: the cancel's chain rule and the handover's keep are two states (T-GOD03-02; revision v0.30,
-- R18, Q18 A; DEC-512, DEC-517; ADR-016 point 2; spec section 2 row "Hand over the organization owner role; cancel a pending
-- owner recovery", AC-65, REQ-DIST-15; plan row 65). The number is provisional: it takes the next free number at merge.
-- Security-sensitive (who is S, the owner recovery): reviewed at high effort.
--
-- owner_role_by_god_act           "S got the role by a GOD act", for the cancel. Count from the last decision with the method
--                                 owner-recovery-sign-in or first-owner. Since then, a decision with the method handover names a
--                                 GOD act (the first branch, as 0184 has it), or the GOD record holds an act entry on org_admins
--                                 other than a god_read act. The second branch has no condition on the org_admins rows: an act can
--                                 change every column of a row, its dates included, so a condition on the rows lets two acts hide
--                                 their trace (the hole of PRG-3592). It reads only the GOD record and those decisions, which no act
--                                 changes or deletes.
-- handover_keeps_owner_recovery   new: "a handover keeps a pending recovery", for move_org_admin. The body of 0184 with
--                                 g.operation <> 'god_read' added to its second branch. The row exception stays (Q18 A, the
--                                 trade-off recorded there). Granted to no role, as owner_role_by_god_act is.
-- move_org_admin                  v_keep := p_method = 'handover' and (v_act is not null or handover_keeps_owner_recovery()).
-- No data changes.

create or replace function owner_role_by_god_act() returns boolean
language sql stable security definer set search_path = public as $$
  with r as (select max(d.decided_at) as since from installation_decisions d where d.method in ('owner-recovery-sign-in', 'first-owner'))
  select exists (select 1 from installation_decisions d, r where d.method = 'handover' and d.god_act_id is not null
                   and (r.since is null or d.decided_at >= r.since))
      or exists (select 1 from god_record g, r
                  where g.entry_kind = 'act' and g.subject_kind = 'org_admins' and g.operation <> 'god_read'
                    and (r.since is null or g.occurred_at >= r.since));
$$;
revoke all on function owner_role_by_god_act() from public;

create function handover_keeps_owner_recovery() returns boolean
language sql stable security definer set search_path = public as $$
  with r as (select max(d.decided_at) as since from installation_decisions d where d.method in ('owner-recovery-sign-in', 'first-owner'))
  select exists (select 1 from installation_decisions d, r where d.method = 'handover' and d.god_act_id is not null
                   and (r.since is null or d.decided_at >= r.since))
      or exists (select 1 from god_record g, r
                  where g.entry_kind = 'act' and g.subject_kind = 'org_admins' and g.operation <> 'god_read'
                    and (r.since is null or g.occurred_at >= r.since)
                    and not exists (select 1 from org_admins o
                                     where o.id::text = g.subject_id and r.since is not null
                                       and o.effective_to is not null and o.effective_to <= r.since and o.effective_from < r.since));
$$;
revoke execute on function handover_keeps_owner_recovery() from public, anon, authenticated, service_role;

do $$
declare v_def text := pg_get_functiondef('move_org_admin'::regproc);
        v_old text := $o$  -- a handover by a GOD act, or by an S who got the role by one, keeps a pending owner recovery: else it would end the recovery as
  -- the cancel does, which neither may do (ADR-016 point 2). Read before the move, of the outgoing S.
  v_keep := p_method = 'handover' and (v_act is not null or owner_role_by_god_act());$o$;
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0202: the keep of move_org_admin is not found exactly once';
  end if;
  execute replace(v_def, v_old, $n$  -- a handover keeps a pending owner recovery when it is a GOD act, or when handover_keeps_owner_recovery() holds (ADR-016
  -- point 2; REQ-DIST-15; revision v0.30, R18). Else it ends the recovery (AC-65). Read before the move, of the outgoing S.
  v_keep := p_method = 'handover' and (v_act is not null or handover_keeps_owner_recovery());$n$);
end $$;
