-- CyberOS SDD — schema v0, part 86: a caller who is not a current member of the thing's project gets ERR_NOT_FOUND, never
-- ERR_FORBIDDEN (DEC-160 "1A", extended to the API by Stephen on 2026-10-20). Redefines every function that checks
-- is_current_member(<project>, p_actor), plus set_authorization (0006) and own_upload (0051).
-- The per-id functions (package, revision, delivery, submission, handoff, conversation, upload, ...) answered ERR_NOT_FOUND (404) for
-- a missing id and ERR_FORBIDDEN (403) for an existing id in a project the caller is not a member of, so a non-member could tell
-- one from the other. Now both are ERR_NOT_FOUND, as cancel_inference_job (0044) already did. ERR_FORBIDDEN is left for a member
-- whose role does not allow the action (not the approver, not S, not the evidence reviewer, not the owner) and stays 403.
-- 1. set_authorization checked only the approver, so a non-member got 403 for an existing package: a membership check now comes
--    first. own_upload refused a missing upload, a foreign one and a member's who did not stage it alike with ERR_FORBIDDEN: the
--    first two are now ERR_NOT_FOUND, the third stays ERR_FORBIDDEN. Each anchor must occur exactly once.
-- 2. Every "is_current_member(<x>, p_actor) then raise exception 'ERR_FORBIDDEN...' using errcode = 'P0001'" becomes
--    "... 'ERR_NOT_FOUND' using errcode = 'P0002'" (the caller's own membership; the connector's checks on the device owner,
--    p_user / v_dev.user_id, are not touched). The block fails the migration if any such check is left.
-- Each function is redefined from its current definition (as 0037); grants are unchanged by create or replace and restated.
-- tests/api/nonmember_404.test.ts.

do $$
declare p record; v_def text; v_new text; v_pat constant text := $r$(is_current_member\([^()]*, p_actor\)\s+then\s+raise exception )'ERR_FORBIDDEN[^']*' using errcode = 'P0001'$r$;
begin
  for p in select * from (values
    ('set_authorization(uuid, text, text, uuid, uuid)'::regprocedure,
     $a$  if not is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;$a$,
     $a$  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160)
  if not is_current_approver(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;$a$),
    ('own_upload(uuid, uuid, boolean)'::regprocedure,
     $a$  if not found or u.created_by is distinct from p_actor or not is_current_member(u.project_id, p_actor) then
    raise exception 'ERR_FORBIDDEN' using errcode = 'P0001';
  end if;$a$,
     $a$  if not found or not is_current_member(u.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160)
  if u.created_by is distinct from p_actor then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;$a$)) as t(fn, old, new)
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0086: anchor not found exactly once in %', p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
    execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', p.fn, p.fn);
  end loop;

  for p in select pr.oid::regprocedure as fn from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
           where n.nspname = 'public' and pr.prokind = 'f' and pg_get_functiondef(pr.oid) ~ v_pat order by 1::text
  loop
    v_def := pg_get_functiondef(p.fn);
    v_new := regexp_replace(v_def, v_pat, $r$\1'ERR_NOT_FOUND' using errcode = 'P0002'$r$, 'g');
    execute v_new;
    execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', p.fn, p.fn);
  end loop;

  for p in select pr.oid::regprocedure as fn from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
           where n.nspname = 'public' and pr.prokind = 'f' and pg_get_functiondef(pr.oid) ~ v_pat
  loop
    raise exception '0086: % still answers ERR_FORBIDDEN to a non-member', p.fn;
  end loop;
end $$;
