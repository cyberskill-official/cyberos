-- CyberOS SDD — schema v0, part 67: membership is checked before the first lock (agent review 6130228167, low; the
-- membership-first order of 0037, REC-AUDIT-004).
-- record_review and declare_contribution took the package lock (FOR SHARE, 0042) and apply_proposal the proposal row lock
-- (FOR UPDATE OF p, 0043) before is_current_member, so a signed-in non-member could hold locks members wait on and time the
-- difference between a project it cannot see and one that exists. Now each refuses a non-member (ERR_FORBIDDEN, as before)
-- before it locks anything; the check under the lock stays, so a removal committed while it waited is still seen.
-- apply_proposal reads the proposal's project without a lock for the early check; a missing proposal still falls through to
-- the locked read and its ERR_NOT_FOUND, as before.
-- Each function is redefined from its current definition (0060's maintenance guard kept) with only the anchored text changed;
-- the block fails the migration unless each anchor occurs exactly once. tests/review4_member_first.test.ts.

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'record_review(uuid, text, text, jsonb, integer, uuid, uuid)'::regprocedure,
     $a$  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = v_package for share;$a$,
     $a$  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- before any lock (review4)
  perform 1 from packages where id = v_package for share;$a$),
    (2, 'declare_contribution(uuid, uuid, text, text, uuid, uuid)'::regprocedure,
     $a$  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = v_package for share;$a$,
     $a$  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- before any lock (review4)
  perform 1 from packages where id = v_package for share;$a$),
    (3, 'apply_proposal(uuid, jsonb, uuid, uuid)'::regprocedure,
     $a$  select p.project_id, c.draft_id, p.base_version, p.content, p.status into v_project, v_draft, v_base, v_content, v_status$a$,
     $a$  select p.project_id into v_project from proposals p where p.id = p_proposal;
  if found and not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- before any lock (review4)
  select p.project_id, c.draft_id, p.base_version, p.content, p.status into v_project, v_draft, v_base, v_content, v_status$a$)
  ) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0067: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function record_review(uuid, text, text, jsonb, integer, uuid, uuid), declare_contribution(uuid, uuid, text, text, uuid, uuid),
  apply_proposal(uuid, jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function record_review(uuid, text, text, jsonb, integer, uuid, uuid), declare_contribution(uuid, uuid, text, text, uuid, uuid),
  apply_proposal(uuid, jsonb, uuid, uuid) to service_role;
