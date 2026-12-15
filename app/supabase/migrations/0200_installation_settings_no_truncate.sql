-- CyberOS SDD - schema v0, part 200: a TRUNCATE of installation_settings inside a GOD act does not remove a pending owner recovery
-- (T-GOD03-03; revision v0.29; ADR-016 point 4; REQ-DIST-15; review4 M5 of 0064). The number is provisional: it takes the next
-- free number at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- The cause      0178 gave installation_settings a BEFORE DELETE row trigger (installation_settings_god_recovery_fixed): inside
--                a GOD act, the row is not deleted while the pending owner recovery's columns hold a value. A TRUNCATE fires no
--                row trigger, so it went past that rule. The M5 rule of 0064 (app/tests/review4_truncate.test.ts) asks each table
--                that a BEFORE DELETE row trigger guards for no TRUNCATE privilege of anon, authenticated and service_role, and for
--                a BEFORE TRUNCATE statement trigger.
-- The fix        installation_settings_no_truncate refuses a TRUNCATE inside a GOD act while a row has a pending owner
--                recovery, with the code and the sentence of the row trigger. It is the statement form of the row rule, so it
--                does not use forbid_truncate: installation_settings is not kept as written, and outside a GOD act a TRUNCATE by
--                the owner is the same as before. The revoke is the rule of 0064; these roles have no TRUNCATE on the table now.
-- No data changes. Privileges: installation_settings_no_truncate is granted to no role.

create function installation_settings_no_truncate() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('cyberos.god_act', true), '') <> ''
     and exists (select 1 from installation_settings s
                  where s.owner_recovery_email is not null or s.owner_recovery_started_at is not null
                     or s.owner_recovery_decision_id is not null) then
    raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] A GOD act does not change or delete the pending owner recovery in the installation settings.' using errcode = 'P0001';
  end if;
  return null;
end $$;
revoke execute on function installation_settings_no_truncate() from public, anon, authenticated, service_role;
revoke truncate on installation_settings from anon, authenticated, service_role;
create trigger installation_settings_no_truncate before truncate on installation_settings
  for each statement execute function installation_settings_no_truncate();
