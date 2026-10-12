-- CyberOS SDD — schema v0, part 64: no role truncates an immutable table (agent review 6130228167, medium 5; REC-AUDIT-004
-- F-042, 0039 and 0056).
-- The immutability guards are row triggers on UPDATE and DELETE (forbid_change, range_end_guard, object_guard,
-- package_revision_guard and the others); TRUNCATE fires no row trigger, and `grant all` (0016, 0017 and later) left TRUNCATE
-- with service_role on 17 of these tables, so `truncate assessments cascade` as the service role emptied Gate 2 records. Now,
-- for every table in schema public that a BEFORE DELETE row trigger guards (the definition tests/review4_truncate.test.ts
-- shares, so a guarded table added later fails the test until it gets the same treatment):
-- - TRUNCATE is revoked from public, anon, authenticated and service_role;
-- - a BEFORE TRUNCATE statement trigger, forbid_truncate(), raises "rows are immutable" as a second guard, whatever the role.
-- The one exemption is the staging suite's reset (app/tests/db.ts, remote mode, synthetic data on the staging branch only):
-- it runs as the migration role, not as a client or the service role, inside one transaction with
-- `set local cyberos.staging_reset = 'on'`. The service role reaches the database only through PostgREST and the transition
-- functions, which set no such setting; a role that can run arbitrary SQL as the owner could drop the trigger anyway.

create or replace function forbid_truncate() returns trigger language plpgsql set search_path = public as $$
begin
  if current_setting('cyberos.staging_reset', true) = 'on' and current_user::text not in ('anon', 'authenticated', 'service_role') then
    return null;
  end if;
  raise exception 'ERR_UNPROCESSABLE: % rows are immutable; TRUNCATE is refused', tg_table_name using errcode = 'P0001';
end $$;
revoke execute on function forbid_truncate() from public, anon, authenticated;

do $$
declare t record;
begin
  for t in
    select distinct c.relname from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and not g.tgisinternal and (g.tgtype & 1) = 1 and (g.tgtype & 2) = 2 and (g.tgtype & 8) = 8
    order by 1
  loop
    execute format('revoke truncate on %I from public, anon, authenticated, service_role', t.relname);
    execute format('drop trigger if exists %I on %I', t.relname || '_no_truncate', t.relname);
    execute format('create trigger %I before truncate on %I for each statement execute function forbid_truncate()', t.relname || '_no_truncate', t.relname);
  end loop;
end $$;
