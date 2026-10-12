-- CyberOS SDD — schema v0, part 37: both gates check membership before they disclose an existing decision (REC-AUDIT-004 F-046,
-- C-33 bug path; AC-02: another project's member cannot read protected records through direct requests). Redefines
-- gate1_approve (0014, as rewritten by 0036) and gate2_accept (0026, as rewritten by 0036).
-- Both functions returned the existing decision (verdict, actor, time, override, generated scope) to any caller who knew the
-- revision or submission id, before any membership or approver check, and logged the call. Each now refuses a caller who is not
-- a current member of the subject's project (ERR_FORBIDDEN, 403, nothing logged) right after the subject lookup. The
-- already_decided branch stays ahead of the approver check, so a member who is no longer the approver still gets 409 on a retry.
-- Each function is redefined from its current definition with one statement inserted before its package lock; the block fails
-- the migration unless the anchor occurs exactly once. tests/audit4_gates.test.ts (F-046).

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    ('gate1_approve(uuid, text, uuid, uuid, uuid)'::regprocedure,
     $a$  perform 1 from packages where id = v_package for update;$a$,
     $a$  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- before anything is disclosed (F-046)
  perform 1 from packages where id = v_package for update;$a$),
    ('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb)'::regprocedure,
     $a$  perform 1 from packages where id = s.package_id for update;$a$,
     $a$  if not is_current_member(s.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- before anything is disclosed (F-046)
  perform 1 from packages where id = s.package_id for update;$a$)) as t(fn, old, new)
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0037: anchor not found exactly once in %', p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function gate1_approve(uuid, text, uuid, uuid, uuid), gate2_accept(uuid, text, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function gate1_approve(uuid, text, uuid, uuid, uuid), gate2_accept(uuid, text, uuid, uuid, uuid, jsonb) to service_role;
