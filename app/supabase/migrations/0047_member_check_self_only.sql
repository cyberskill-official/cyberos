-- CyberOS SDD — schema v0, part 47: the membership helper a session may call answers only for the caller (REC-AUDIT-004 F-037, C-33
-- bug path; C-07, AC-02 direct requests). Adds is_member_here(uuid), points every RLS policy at it and takes EXECUTE on
-- is_current_member(uuid, uuid) away from authenticated (0012, 0025).
-- authenticated held EXECUTE on is_current_member(project, user) because the member-read policies evaluate it as the calling role;
-- its second argument was the caller's choice, so a session could ask /rest/v1/rpc/is_current_member whether any user is a current
-- member of any project. is_member_here(project) = is_current_member(project, auth.uid()) binds the user to the session inside the
-- function (security definer, stable); every policy written is_current_member(<x>, auth.uid()) becomes is_member_here(<x>), which
-- is the same predicate. The block rewrites each such policy from pg_policies and fails the migration if any policy still calls the
-- two-argument form. The privilege catalog (tests/privilege-catalog.ts) and scripts/readonly-checks.mjs name is_member_here as the
-- one function authenticated may execute. tests/audit4_reads.test.ts (F-037).

create or replace function is_member_here(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_current_member(p_project, auth.uid());
$$;

do $$
declare p record; v_qual text; v_left integer;
begin
  for p in select schemaname, tablename, policyname, qual from pg_policies
           where schemaname = 'public' and qual ~ 'is_current_member\(' order by tablename, policyname
  loop
    v_qual := regexp_replace(p.qual, 'is_current_member\(([a-z_.]+), auth\.uid\(\)\)', 'is_member_here(\1)', 'g');
    if v_qual ~ 'is_current_member\(' then raise exception '0047: policy % on % calls is_current_member with another user', p.policyname, p.tablename; end if;
    execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, v_qual);
  end loop;
  select count(*) into v_left from pg_policies where schemaname = 'public' and (qual ~ 'is_current_member' or with_check ~ 'is_current_member');
  if v_left <> 0 then raise exception '0047: % policies still call is_current_member', v_left; end if;
end $$;

-- Privileges: is_member_here is the one function authenticated executes (RLS evaluates it as the caller); is_current_member is
-- service_role only, like every other function (0012).
revoke execute on function is_member_here(uuid) from public, anon;
grant execute on function is_member_here(uuid) to authenticated, service_role;
revoke execute on function is_current_member(uuid, uuid) from public, anon, authenticated;
grant execute on function is_current_member(uuid, uuid) to service_role;
