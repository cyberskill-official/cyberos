-- CyberOS SDD — schema v0, part 109: medium findings of the state-machine audit, each a C-33 bug-path repair
-- (REC-AUDIT-005 section 2, sdd/records/audit-2026-11-10-state-machines.md; sm-mediums batch B). A function changed by one or two
-- exact replacements is patched from its current definition (each anchor must occur exactly once, else the migration fails), as
-- 0102 does; a short one is restated whole. Same signatures, security and settings; execute stays with service_role only.
--
-- - db-gates-1#0 (current_authorization; spec.md:142): a package with no authorization row is active. bootstrap_load writes
--   packages and no authorization row (create_package writes 'active'), so the function returned NULL and its readers disagreed:
--   the handoff functions read active, while the package page printed an empty "Authorization:", offered Resume for a package never
--   paused and hid the handoff form, and a task bundle recorded authorization null. One default in the one function fixes every
--   reader; the coalesces already in handoff_source, record_handoff and verify_handoff stay, now redundant. Exports already written
--   keep their manifests. tests/bootstrap_loader.test.ts.
-- - db-gates-1#2 (report_progress; spec.md:143): progress names a revision of its own package. Any revision id was linked (only the
--   foreign key checked it), so a member of one project could put a row in another project's revision trace and task bundles, and
--   an unknown id was an untagged foreign-key error (500). Asked after the membership check, so a non-member still learns nothing
--   (DEC-160); null stays allowed. Rows already written are kept. tests/gate1.test.ts.
-- - db-gates-1#3, db-delivery-2#2 (revision_out_of_date, gate1_approve; spec.md:145, :252, section 13): "out of date" is the gate's
--   own predicate. The label read predecessor <> current approved revision, a null current included, while gate1_approve refused
--   only when a current approved revision exists; so with nothing approved, a revision built on a draft was labelled out of date and
--   left the approver's queue, yet the gate accepted it. The function now asks for a current approved revision, and gate1_approve
--   calls it in place of its own formula, at the same point of its checks (the order of refusals is unchanged; the package row is
--   locked before, so both read the same current revision): one derivation (DEC-248 (2)). The revision page no longer offers
--   Approve on an out-of-date revision. tests/audit4_out_of_date.test.ts, tests/ui/gate1_out_of_date.test.ts.
-- - db-delivery-2#11 (resume_view; spec.md:252): a reviewer's "Review needed" and a member's "Readiness blockers" leave out-of-date
--   revisions out, as the approver's items already did: a revision that can never pass Gate 1 is not work. Shipped with the
--   predicate above, so only revisions the gate refuses leave. tests/audit4_out_of_date.test.ts.
-- - db-gates-1#11 (appoint_org_admin, end_org_admin; REQ-DIST-07 "later owners are appointed only through the GUI by S"): the only
--   way to S was the first-owner step, which closes for good, so losing the one S left nobody to admit users, create projects or end
--   a recovery window. S appoints an admitted user as S ('unchanged' when already S) and ends a current S's role; the last current S
--   is never ended. Both take one lock on org_admins before their checks, so two S ending each other cannot leave none and two
--   appointments of one person cannot race. A person holds at most one current row: the index is now unique (it could fail to
--   build on a database where one person holds two current rows; none of our writers makes one). first_owner is unchanged and
--   stays closed. The routes /api/v1/admin/org-admins/{appointments,endings} and the administration page call them.
--   tests/api/org_admins.test.ts.
-- - db-gates-2#5 (create_inference_request; spec.md:247 "with reason"): a 'paused' refusal carries the pause's reason in force when
--   it was refused (paused_reason; null for any other answer), so a page opened before the pause shows that reason, not the
--   settings it read at load. Responses logged earlier lack the key and the screen falls back for them only.
--   tests/connector_availability.test.ts, tests/ui/ai_paused.test.ts.
-- Already fixed, not repeated here: db-delivery-2#0 (the proof item counts only a proof by the evidence reviewer of that time:
-- run_reviewer_proof in resume_view, 0107).

create or replace function current_authorization(p_package uuid) returns text
language sql stable security definer set search_path = public as $$
  -- a package with no authorization row is active, the state create_package writes: bootstrap_load inserts packages without one (0109)
  select coalesce((select state from authorizations where package_id = p_package order by seq desc limit 1), 'active');
$$;
revoke execute on function current_authorization(uuid) from public, anon, authenticated;
grant execute on function current_authorization(uuid) to service_role;

do $$
declare v_fn constant regprocedure := 'report_progress(uuid, uuid, text, text, text, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$  insert into progress_reports (package_id, revision_id$a$;
  v_new constant text := $a$  if p_revision is not null and not exists (select 1 from package_revisions where id = p_revision and package_id = p_package) then
    raise exception 'ERR_NOT_FOUND: revision is not a revision of this package' using errcode = 'P0002';   -- 0109: never another package's trace
  end if;
  insert into progress_reports (package_id, revision_id$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

-- The one derivation of "out of date" (DEC-248 (2)): gate1_approve calls it for its ERR_STALE refusal, and every view labels or
-- filters by it. A revision is out of date only when a current approved revision exists and it does not build on it.
create or replace function revision_out_of_date(p_revision uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select r.status in ('draft', 'ready') and p.current_approved_revision is not null and r.predecessor_id is distinct from p.current_approved_revision
    from package_revisions r join packages p on p.id = r.package_id where r.id = p_revision
$$;
revoke execute on function revision_out_of_date(uuid) from public, anon, authenticated;
grant execute on function revision_out_of_date(uuid) to service_role;

do $$
declare v_fn constant regprocedure := 'gate1_approve(uuid, text, uuid, uuid, uuid, text)'::regprocedure; v_def text;
  v_old constant text := $a$if v_current is not null and v_pred is distinct from v_current then$a$;
  v_new constant text := $a$if revision_out_of_date(p_revision) then   -- the label's own function, read under the package lock (0109)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'resume_view(uuid)'::regprocedure; v_def text; x record;
begin
  v_def := pg_get_functiondef(v_fn);
  for x in select * from (values
    ($a$where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor)$a$,
     $a$where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)   -- 0109$a$),
    ($a$where r.project_id = p.id and r.status = 'draft'$a$,
     $a$where r.project_id = p.id and r.status = 'draft' and not revision_out_of_date(r.id)   -- 0109$a$)) as t(anchor, replacement)
  loop
    if (length(v_def) - length(replace(v_def, x.anchor, ''))) / length(x.anchor) <> 1 then
      raise exception '0109: anchor not found exactly once in %: %', v_fn, x.anchor;
    end if;
    v_def := replace(v_def, x.anchor, x.replacement);
  end loop;
  execute v_def;
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'create_inference_request(uuid, uuid, text, text, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$'allowance', allowance_status());$a$;
  v_new constant text := $a$'allowance', allowance_status(),
    'paused_reason', case when v_reason = 'paused' then (select paused_reason from project_settings where project_id = v_project) end);   -- 0109$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

-- One current S row per person, as approver_current_uq and memberships_one_current do for their tables.
drop index org_admins_current_idx;
create unique index org_admins_current_uq on org_admins (user_id) where effective_to is null;

create or replace function appoint_org_admin(p_user uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'appoint_org_admin', p_actor); if v_resp is not null then return v_resp; end if;
  lock table org_admins in share row exclusive mode;   -- one appointment or ending at a time: the checks below stay true until commit
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S appoints S (REQ-DIST-07)' using errcode = 'P0001'; end if;
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: an organization admin must be an admitted human user' using errcode = 'P0001'; end if;
  if exists (select 1 from org_admins where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into org_admins (user_id, created_by) values (p_user, p_actor) returning id into v_id;
    v_resp := jsonb_build_object('status', 'appointed', 'user_id', p_user, 'org_admin_id', v_id);
  end if;
  return log_and_return(p_request_id, 'appoint_org_admin', p_actor, v_resp);
end $$;

create or replace function end_org_admin(p_user uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'end_org_admin', p_actor); if v_resp is not null then return v_resp; end if;
  lock table org_admins in share row exclusive mode;   -- two S ending each other wait in turn, so the count below cannot reach none
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S ends an organization admin role (REQ-DIST-07)' using errcode = 'P0001'; end if;
  if not exists (select 1 from org_admins where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  elsif (select count(*) from org_admins where effective_to is null) <= 1 then
    raise exception 'ERR_UNPROCESSABLE: the last organization admin cannot be ended; appoint another first' using errcode = 'P0001';
  else
    update org_admins set effective_to = now() where user_id = p_user and effective_to is null;   -- the range is ended, never deleted
    v_resp := jsonb_build_object('status', 'ended', 'user_id', p_user);
  end if;
  return log_and_return(p_request_id, 'end_org_admin', p_actor, v_resp);
end $$;

revoke execute on function appoint_org_admin(uuid, uuid, uuid), end_org_admin(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function appoint_org_admin(uuid, uuid, uuid), end_org_admin(uuid, uuid, uuid) to service_role;
