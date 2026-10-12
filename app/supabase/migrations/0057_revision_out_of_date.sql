-- CyberOS SDD — schema v0, part 57: a revision whose predecessor is no longer the current approved revision is out of date
-- (REC-AUDIT-004 F-048, C-33 bug path; spec section 5 Eligibility label "Out of date (superseded scope)", AC-36, AC-14).
-- gate1_approve refuses a revision whose predecessor is not the package's current approved revision (0014), and approving one
-- of two competing revisions moved nothing out of 'ready'; resume_view kept listing the other as "Ready for your Gate 1
-- decision" (and its reviews as recorded) although the approver could not decide it, and no view said why.
-- Now, derived and never stored (no schema change to package_revisions):
-- - revision_out_of_date(revision): status draft or ready and predecessor_id distinct from packages.current_approved_revision;
-- - revision_view's revision and each of package_view's revisions carry out_of_date;
-- - resume_view's approver items (decide, review_recorded) leave out-of-date revisions out.
-- Each function is redefined from its current definition with only the anchored text changed (the block fails the migration
-- unless each anchor occurs exactly the stated number of times). The pages show the label. tests/audit4_out_of_date.test.ts.

create or replace function revision_out_of_date(p_revision uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select r.status in ('draft', 'ready') and r.predecessor_id is distinct from p.current_approved_revision
    from package_revisions r join packages p on p.id = r.package_id where r.id = p_revision
$$;

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'revision_view(uuid, uuid)'::regprocedure, 1,
        $a$'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by) from package_revisions where id = p_revision)$a$,
        $a$'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by, 'out_of_date', revision_out_of_date(id)) from package_revisions where id = p_revision)$a$),
    (2, 'package_view(uuid, uuid)'::regprocedure, 1,
        $a$'created_at', r.created_at, 'created_by', r.created_by,$a$,
        $a$'created_at', r.created_at, 'created_by', r.created_by, 'out_of_date', revision_out_of_date(r.id),$a$),
    (3, 'resume_view(uuid)'::regprocedure, 2,
        $a$where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor)$a$,
        $a$where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)$a$)) as t(n, fn, times, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> p.times then
      raise exception '0057: anchor % not found exactly % times in %', p.n, p.times, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function revision_out_of_date(uuid), revision_view(uuid, uuid), package_view(uuid, uuid), resume_view(uuid)
  from public, anon, authenticated;
grant execute on function revision_out_of_date(uuid), revision_view(uuid, uuid), package_view(uuid, uuid), resume_view(uuid)
  to service_role;
