-- CyberOS SDD - schema v0, part 195: one row-level rule for "S holds GOD as S" (T-GOD03-03; revision v0.29; DEC-427, DEC-430;
-- spec SPEC v0.38 REQ-GOD-01, AC-GOD-01; ADR-016 point 4; plan §24a; the review of 2cb808ceb, finding L-6). The number is
-- provisional: it takes the next free number at merge. Security-sensitive (who holds GOD): reviewed at high effort.
--
-- The problem: god_owner_holds (0186) and org_admins_god_entries (0192) each write the rule "S holds GOD as S" for an org_admins
-- row. Two copies of one rule can become different (DEC-248).
--
-- god_owner_row_holds   a new function. It takes the effective_to and the god_revoked_at of one org_admins row. It answers true
--                       when both are null. Then the row is current, and no GOD act revoked S's holding as S.
-- god_owner_holds       calls it. Its answer does not change.
-- org_admins_god_entries  calls it for the old row and for the new row. Its entries do not change.
-- Privileges: god_owner_row_holds reads no table. It is granted to no role, as god_owner_holds is. A replaced or patched function
-- keeps its grants.

-- S holds GOD as S on this org_admins row: the row is current, and its holding as S is not revoked (REQ-GOD-01)
create function god_owner_row_holds(p_effective_to timestamptz, p_god_revoked_at timestamptz) returns boolean
language sql immutable set search_path = public as $$
  select p_effective_to is null and p_god_revoked_at is null
$$;
revoke all on function god_owner_row_holds(timestamptz, timestamptz) from public, anon, authenticated, service_role;

create or replace function god_owner_holds(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user is not null
     and exists (select 1 from org_admins o where o.user_id = p_user and god_owner_row_holds(o.effective_to, o.god_revoked_at))
$$;

create function migration_0195_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0195: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

select migration_0195_patch('org_admins_god_entries()',
$a$    if v_op = 'god_delete' and old.effective_to is null and old.god_revoked_at is null then$a$,
$a$    if v_op = 'god_delete' and god_owner_row_holds(old.effective_to, old.god_revoked_at) then$a$);
select migration_0195_patch('org_admins_god_entries()',
$a$  v_old := old.effective_to is null and old.god_revoked_at is null;
  v_new := new.effective_to is null and new.god_revoked_at is null;$a$,
$a$  v_old := god_owner_row_holds(old.effective_to, old.god_revoked_at);
  v_new := god_owner_row_holds(new.effective_to, new.god_revoked_at);$a$);

drop function migration_0195_patch(text, text, text);
