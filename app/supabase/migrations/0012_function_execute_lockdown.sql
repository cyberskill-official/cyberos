-- CyberOS SDD — schema v0, part 12: no function is callable by anon/authenticated/PUBLIC; only service_role (server side).
-- Found by probing main after 0011: helpers without a per-function revoke (e.g. allowance_status, is_current_member)
-- were still executable by anon through the default PUBLIC grant. Authority lives in server code only (architecture §1).
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public grant execute on functions to service_role;
-- Exception: RLS policies evaluate is_current_member() as the calling role, so authenticated keeps EXECUTE on it
-- (security definer, stable, membership-scoped; anon still has nothing).
grant execute on function is_current_member(uuid, uuid) to authenticated;
