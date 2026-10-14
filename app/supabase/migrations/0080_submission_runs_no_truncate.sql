-- CyberOS SDD — schema v0, part 80: no role truncates submission_runs (the staging run of 0079 at 0412c381; amends 0079).
-- 0079 created submission_runs with its BEFORE DELETE row guard and BEFORE TRUNCATE statement guard, but revoked privileges from
-- public, anon and authenticated only. On the hosted platform the migration role's default privileges give service_role every
-- privilege on a new table, TRUNCATE included, so tests/review4_truncate.test.ts failed on staging ("submission_runs"): every
-- table a BEFORE DELETE row trigger guards has TRUNCATE revoked from every client and the service role (0064), the statement
-- trigger being the second guard. PGlite has no such default, which is why the local suite passed.
revoke truncate on submission_runs from public, anon, authenticated, service_role;
