-- CyberOS SDD — schema v0, part 40: one current membership per user and project (REC-AUDIT-004 F-099, C-33 bug path; data
-- integrity under REQ-ACC-02, as the current approver has had since PRG-010). Adds a partial unique index on memberships and
-- redefines add_member (0002, as rewritten by 0036).
-- add_member checked is_current_member and inserted with no lock, and memberships had only a non-unique index on the current
-- rows, so two concurrent add_member calls (or add_member racing appoint_approver) could leave two open rows for one user.
-- add_member now locks the project row first, as appoint_approver and designate_evidence_reviewer do, so membership changes on a
-- project serialize; the index refuses a second open row whatever the writer. Any duplicate open rows already present are closed
-- first as zero-length ranges (effective_to = effective_from), keeping the earliest row current: they never granted anything the
-- earliest row did not. tests/audit4_locks.test.ts (F-099).

update memberships m set effective_to = m.effective_from
 where m.effective_to is null
   and exists (select 1 from memberships e where e.project_id = m.project_id and e.user_id = m.user_id and e.effective_to is null
                 and (e.effective_from, e.id) < (m.effective_from, m.id));
create unique index if not exists memberships_one_current on memberships (project_id, user_id) where effective_to is null;

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    ('add_member(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  if is_current_member(p_project, p_user) then$a$,
     $a$  perform 1 from projects where id = p_project for update;                       -- serializes membership changes on this project (F-099)
  if is_current_member(p_project, p_user) then$a$)) as t(fn, old, new)
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0040: anchor not found exactly once in %', p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function add_member(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function add_member(uuid, uuid, uuid, uuid) to service_role;
