-- CyberOS SDD - schema v0, part 223: the health probe compares the application's schema with the database's (drill-lows D2;
-- sdd/plan/ops/drill-run-2026-11-13.md D2: /api/v1/health stayed 200 with an application older than the schema). The number is
-- provisional: the merge gives it the next free number.
--
-- ops_schema_migration() returns text
--          the version of the newest migration that the database records as applied. The record is
--          supabase_migrations.schema_migrations, as the Supabase CLI and the installer write it. The answer is null when the
--          database keeps no such record (a local test database). The versions have four digits, as the migration files do,
--          because max() compares them as text. The function reads no other data. It is granted to service_role, as
--          ops_freshness, the probe's other database read.

create or replace function ops_schema_migration()
returns text language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if to_regclass('supabase_migrations.schema_migrations') is null then return null; end if;
  -- a static read, planned only when the table exists (plpgsql resolves a table when the statement first runs), so no dynamic SQL
  select max(version) into v from supabase_migrations.schema_migrations;
  return v;
end $$;
revoke execute on function ops_schema_migration() from public, anon, authenticated;
grant execute on function ops_schema_migration() to service_role;
