-- CyberOS SDD — schema v0, part 66: add_member and remove_member check the approver under the project lock (agent review
-- 6130228167, low; the order 0042 gave the gates, REC-AUDIT-004 F-089; C-14: authority at decision time).
-- Both checked is_current_approver before `perform 1 from projects ... for update`, so an approver replaced by an
-- appointment in flight could still add or remove a member after losing authority. Now each:
--   1. refuses a caller who is not a current member (ERR_FORBIDDEN, the same refusal as before), so an outsider takes no lock;
--   2. takes the project lock (as appoint_approver does);
--   3. checks is_current_approver under the lock.
-- Each function is redefined from its current definition (0060's maintenance guard kept) with only the anchored text changed;
-- the block fails the migration unless each anchor occurs exactly once. tests/review4_member_lock.test.ts.

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'add_member(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: user is not admitted' using errcode = 'P0001'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes membership changes on this project (F-099)$a$,
     $a$  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes membership changes on this project (F-099)
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- under the lock (review4)
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: user is not admitted' using errcode = 'P0001'; end if;$a$),
    (2, 'remove_member(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes with appoint_approver and add_member (F-088)$a$,
     $a$  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes with appoint_approver and add_member (F-088)
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- under the lock (review4)$a$)
  ) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0066: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function add_member(uuid, uuid, uuid, uuid), remove_member(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function add_member(uuid, uuid, uuid, uuid), remove_member(uuid, uuid, uuid, uuid) to service_role;
