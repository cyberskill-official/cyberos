-- CyberOS SDD — schema v0, part 42: a gate's authority checks are ordered with approver reassignment, membership removal, review
-- recording and contribution declaration (REC-AUDIT-004 F-089, C-33 bug path; AC-18, C-14: a decision resolves by the authority
-- at decision time; C-11). Redefines gate1_approve (as of 0038), gate2_accept (as of 0037), record_review and
-- declare_contribution (0006, as rewritten by 0036).
-- The gates locked only the package row; appoint_approver, remove_member and add_member lock the project row, and record_review
-- and declare_contribution locked nothing, so any of them could commit between a gate's check and its decision insert.
--   gate1_approve, gate2_accept       lock the project row FOR NO KEY UPDATE, then the package row, before the approver check:
--                                     they wait for an appointment, removal or membership change in flight (FOR UPDATE) and such a
--                                     change waits for the gate. NO KEY UPDATE does not conflict with the KEY SHARE that foreign-key
--                                     inserts take on the project row, so a writer holding the package lock (create_revision,
--                                     record_handoff) and inserting rows that reference the project cannot deadlock with a gate.
--                                     Lock order is project then package everywhere; nothing locks a package then its project.
--   record_review,                    lock the revision's package row FOR SHARE, then re-read the revision status they check: a
--   declare_contribution              gate deciding the package (FOR UPDATE) and a review or declaration on it run one after the
--                                     other; two reviews still run side by side.
-- Each function is redefined from its current definition with the statements inserted at an anchor that must occur exactly once.
-- tests/audit4_locks.test.ts (F-089).

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'gate1_approve(uuid, text, uuid, uuid, uuid)'::regprocedure,
     $a$  perform 1 from packages where id = v_package for update;$a$,
     $a$  perform 1 from projects where id = v_project for no key update;              -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = v_package for update;$a$),
    (2, 'gate2_accept(uuid, text, uuid, uuid, uuid, jsonb)'::regprocedure,
     $a$  perform 1 from packages where id = s.package_id for update;$a$,
     $a$  perform 1 from projects where id = s.project_id for no key update;           -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = s.package_id for update;$a$),
    (3, 'record_review(uuid, text, text, jsonb, integer, uuid, uuid)'::regprocedure,
     $a$declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid;$a$,
     $a$declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid; v_package uuid;$a$),
    (4, 'record_review(uuid, text, text, jsonb, integer, uuid, uuid)'::regprocedure,
     $a$  select project_id, status, content_sha256 into v_project, v_status, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;$a$,
     $a$  select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = v_package for share;                         -- ordered with a gate deciding this package (F-089)
  select status into v_status from package_revisions where id = p_revision;      -- read under the lock$a$),
    (5, 'declare_contribution(uuid, uuid, text, text, uuid, uuid)'::regprocedure,
     $a$declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid;$a$,
     $a$declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid; v_package uuid;$a$),
    (6, 'declare_contribution(uuid, uuid, text, text, uuid, uuid)'::regprocedure,
     $a$  select project_id, status, content_sha256 into v_project, v_status, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;$a$,
     $a$  select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = v_package for share;                         -- ordered with a gate deciding this package (F-089)
  select status into v_status from package_revisions where id = p_revision;      -- read under the lock$a$)) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0042: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function gate1_approve(uuid, text, uuid, uuid, uuid), gate2_accept(uuid, text, uuid, uuid, uuid, jsonb),
  record_review(uuid, text, text, jsonb, integer, uuid, uuid), declare_contribution(uuid, uuid, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function gate1_approve(uuid, text, uuid, uuid, uuid), gate2_accept(uuid, text, uuid, uuid, uuid, jsonb),
  record_review(uuid, text, text, jsonb, integer, uuid, uuid), declare_contribution(uuid, uuid, text, text, uuid, uuid) to service_role;
