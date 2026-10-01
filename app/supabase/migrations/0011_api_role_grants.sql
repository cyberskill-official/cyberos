-- CyberOS SDD — schema v0, part 11: explicit privileges for the Data API roles.
-- The project keeps "automatically expose new tables" OFF (environment.md), so nothing is reachable through the API
-- unless granted here. Model (architecture §1): privileged writes only inside the domain transition layer invoked with
-- the service role from server code; member-scoped reads under RLS with the user's session; anonymous access none.
grant usage on schema public to service_role, authenticated;

-- service_role: full table access (bypasses RLS by design; never reaches the browser) and the transition functions.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- authenticated: read only, governed by the RLS policies on each table; no functions (authority lives server-side).
grant select on all tables in schema public to authenticated;
alter default privileges in schema public grant select on tables to authenticated;
revoke execute on all functions in schema public from authenticated;
-- no direct access to the request log or audit tables even for authenticated (they have no policies, but be explicit)
revoke all on request_log, object_access_log, allowance_reservations, pairing_codes from authenticated;

-- anon: nothing.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;
