-- CyberOS SDD — schema v0, part 45: the evidence reviewer is a member who is not the approver, enforced both ways (REC-AUDIT-004
-- F-047, C-33 bug path; spec section 2 actor E, REQ-ACC-07, AC-41, DEC-073). Redefines appoint_approver (0002, as rewritten by
-- 0036) and remove_member (as of 0041).
-- designate_evidence_reviewer refuses the approver (0027), but appoint_approver could appoint the current evidence reviewer, and
-- remove_member closed only memberships: the designation stayed current, evidence_reviewer_at() stayed non-null and every
-- assessment was refused, so Gate 2 was blocked with nothing saying why until S designated again.
--   appoint_approver  refuses the project's current evidence reviewer (ERR_UNPROCESSABLE, 422), under its project lock
--   remove_member     ends the removed member's current designation in the same transaction (effective_to, ended_by = the actor),
--                     which the history guard of 0027 allows once
-- The block fails the migration unless each anchor occurs exactly once. tests/audit4_evidence_reviewer.test.ts.

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'appoint_approver(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  select user_id into v_prev from approver_assignments where project_id = p_project and effective_to is null;$a$,
     $a$  if exists (select 1 from evidence_reviewer_designations where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the evidence reviewer cannot be the approver (REQ-ACC-07, DEC-073); designate another evidence reviewer first' using errcode = 'P0001';
  end if;
  select user_id into v_prev from approver_assignments where project_id = p_project and effective_to is null;$a$),
    (2, 'remove_member(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  get diagnostics v_n = row_count;$a$,
     $a$  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;$a$)) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0045: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function appoint_approver(uuid, uuid, uuid, uuid), remove_member(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function appoint_approver(uuid, uuid, uuid, uuid), remove_member(uuid, uuid, uuid, uuid) to service_role;
