-- CyberOS SDD — schema v0, part 169: service_role gets no MAINTAIN, REFERENCES, TRIGGER or TRUNCATE on a public table
-- (open item service-role-extra-grants, PRG-3213; Stephen's answer of 2026-12-09 17:38 +07, batch 12 G1 A).
-- The application uses only SELECT, INSERT, UPDATE and DELETE as the service role (0011). Two sources gave more:
-- - the `grant all` of 0016, 0017, 0018, 0020, 0021, 0023, 0024, 0027 and 0029 on 17 tables;
-- - on Supabase, the default privileges of the migration role in schema public (51 tables on staging, probe-read-2.txt).
-- TRUNCATE skips the row guards, TRIGGER adds a trigger, REFERENCES adds a foreign key, and MAINTAIN locks, vacuums or
-- reindexes a table. The service key holds service_role, so a server defect or a leaked key got these rights too.
-- This migration:
-- 1. revokes the four privileges on every table in schema public from service_role;
-- 2. revokes them from the default privileges in schema public of each role that owns a public table and of the
--    migration role, when the migration role can act for that role, so a new table does not give them.
-- MAINTAIN exists from PostgreSQL 17 only, so the statements name it only there. Each statement is idempotent.
-- A role the migration role cannot act for (on Supabase: supabase_admin, a platform default) is not changed; it owns no
-- public table today, and scripts/readonly-checks.mjs shows its default. tests/service_role_grants.test.ts.

do $$
declare
  v_privs text := 'references, trigger, truncate'
    || case when current_setting('server_version_num')::int >= 170000 then ', maintain' else '' end;
  v_owner name;
begin
  execute format('revoke %s on all tables in schema public from service_role', v_privs);
  for v_owner in
    select distinct pg_get_userbyid(c.relowner) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
    union select current_user
    order by 1
  loop
    if pg_has_role(current_user, v_owner, 'USAGE') then
      execute format('alter default privileges for role %I in schema public revoke %s on tables from service_role', v_owner, v_privs);
    else
      raise notice 'default privileges of role % not changed: the migration role cannot act for it', v_owner;
    end if;
  end loop;
end $$;
