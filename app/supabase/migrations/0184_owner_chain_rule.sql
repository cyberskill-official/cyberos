-- CyberOS SDD - schema v0, part 184: the cancel's chain rule reads the GOD record (T-GOD03-02; revision v0.29; DEC-427, DEC-429;
-- ADR-016 point 2; plan §24a; baseline v0.11 D-082; AC-65, AC-GOD-06). The number is provisional: it takes the next free number
-- at merge. Security-sensitive (who is S, the owner recovery): reviewed at high effort.
--
-- The drill of T-GOD03-08 found that owner_role_by_god_act missed a GOD change of the current org_admins row that also moved the
-- row's effective_from to before the cut or gave the row a new id: the GOD record's entry then joined no row of the chain, and an
-- S whom a holder's act made S cancelled the pending recovery. A GOD act can change every column of org_admins (it is a subject),
-- so the rule now reads the time of the GOD record's entry, which no act changes, and counts the entry unless its row is still
-- there and lived only before the cut.
--
-- ADR-016 point 2: S got the role by a GOD act when the current S's own org_admins row came from a GOD act, or from a handover by
-- an S whose row came from a GOD act, counting only the rows since the last decision with the method owner-recovery-sign-in or
-- first-owner. The reading here: an act entry on org_admins since the cut counts when its row is gone, is live, began after the
-- cut or ended after it. So the chain counts a handover with no act by an S whom an act made S. An act entry on a row that began
-- and ended before the cut does not count. A GOD act on an ended row of the chain since the cut also counts, also when it changed
-- no column that says who is S: the rule cannot tell which column an act changed, so it refuses the cancel; the operator's owner
-- recovery is the way out (reading recorded in the lane report).
create or replace function owner_role_by_god_act() returns boolean
language sql stable security definer set search_path = public as $$
  with r as (select max(d.decided_at) as since from installation_decisions d where d.method in ('owner-recovery-sign-in', 'first-owner'))
  select exists (select 1 from installation_decisions d, r where d.method = 'handover' and d.god_act_id is not null
                   and (r.since is null or d.decided_at >= r.since))
      or exists (select 1 from god_record g, r
                  where g.entry_kind = 'act' and g.subject_kind = 'org_admins'
                    and (r.since is null or g.occurred_at >= r.since)
                    and not exists (select 1 from org_admins o
                                     where o.id::text = g.subject_id and r.since is not null
                                       and o.effective_to is not null and o.effective_to <= r.since and o.effective_from < r.since));
$$;
