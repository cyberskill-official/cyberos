-- CyberOS SDD - schema v0, part 199: god_acts_guard reads the applying act by exists(), not by select ... into (T-GOD03-03;
-- revision v0.29; DEC-430; spec REQ-KEY-08; DEC-521, Stephen's choice of 2026-12-15, option A). The number is provisional: it takes the
-- next free number at merge. Security-sensitive (key handling): reviewed at high effort.
--
-- The cause      0178 added a GOD change or delete of another act's row to god_acts_guard with `select * into v_act`. The walk of
--                app/tests/keys_export_denylist.test.ts skips the literals of god_acts_guard only while its text has the pinned
--                hash, and then runs guardCode() on its code. guardCode() refuses the word into: a guard that reads into a
--                variable can copy a literal to a place where it runs.
-- god_acts_guard The same act is found by exists() with the same conditions. The act's id is the value of try_uuid() of the
--                setting cyberos.god_act, because the condition g.id = that value holds, so "the act's own row" is
--                try_uuid(setting) = old.id. The variable v_act goes. The guard refuses and allows the same writes as before.
-- No data changes. Privileges: CREATE OR REPLACE keeps the grants (no EXECUTE beyond the owner).

-- a patch of one function: the anchor is found exactly once, or the migration stops. Dropped at the end of this migration. The body
-- changes first, because a declaration that the body still reads cannot go.
create function migration_0199_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0199: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

select migration_0199_patch('god_acts_guard()',
$a$    select * into v_act from god_acts g
     where g.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and g.state = 'applying'
       and g.applying_txid = txid_current() and g.subject_kind = 'god_acts' and g.subject_id = old.id::text
       and g.operation = case tg_op when 'UPDATE' then 'god_change' else 'god_delete' end;
    if found then
      if v_act.id = old.id then
$a$,
$a$    if exists (select 1 from god_acts g
                where g.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and g.state = 'applying'
                  and g.applying_txid = txid_current() and g.subject_kind = 'god_acts' and g.subject_id = old.id::text
                  and g.operation = case tg_op when 'UPDATE' then 'god_change' else 'god_delete' end) then
      if try_uuid(nullif(current_setting('cyberos.god_act', true), '')) = old.id then
$a$);

select migration_0199_patch('god_acts_guard()',
$a$        v_fixed text[] := array['state', 'applying_txid', 'approved_by', 'decided_at', 'used_at', 'used_txid'];
        v_act god_acts;
begin
$a$,
$a$        v_fixed text[] := array['state', 'applying_txid', 'approved_by', 'decided_at', 'used_at', 'used_txid'];
begin
$a$);

drop function migration_0199_patch(text, text, text);
