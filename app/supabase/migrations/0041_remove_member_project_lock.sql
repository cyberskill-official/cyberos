-- CyberOS SDD — schema v0, part 41: remove_member takes the project lock appoint_approver takes (REC-AUDIT-004 F-088, C-33 bug
-- path; REQ-ACC-02: reassignment and removal never leave a project without a valid active approver; AC-03, C-14). Redefines
-- remove_member (0002, as rewritten by 0036).
-- remove_member took no lock: running beside appoint_approver(P, U) it could miss the uncommitted appointment, while
-- appoint_approver saw U as a member and inserted no membership; both committed and U held the open approver row with no open
-- membership, so is_current_approver(P, U) was false for every gate. remove_member now locks the project row before its approver
-- check, so it waits for an appointment in flight and sees it (READ COMMITTED: the next statement takes a fresh snapshot), and an
-- appointment waits for a removal in flight. The block fails the migration unless the anchor occurs exactly once.
-- tests/audit4_locks.test.ts (F-088).

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    ('remove_member(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then$a$,
     $a$  perform 1 from projects where id = p_project for update;                       -- serializes with appoint_approver and add_member (F-088)
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then$a$)) as t(fn, old, new)
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0041: anchor not found exactly once in %', p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function remove_member(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function remove_member(uuid, uuid, uuid, uuid) to service_role;
