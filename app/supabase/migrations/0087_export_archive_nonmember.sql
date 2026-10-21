-- CyberOS SDD — schema v0, part 87: export_project_archive answers a non-member ERR_NOT_FOUND for an existing project, as for a
-- missing one (DEC-160/DEC-163; post-merge review of #324, M-1). It answered ERR_NOT_FOUND (404) for an unknown project and then
-- ERR_FORBIDDEN (403) from the approver check for an existing one, with no membership check, so POST /api/v1/exports with kind
-- project-archive told a non-member which project ids exist. A current-membership check now comes before the approver check;
-- a member who is not the approver still gets ERR_FORBIDDEN (403). Redefined from its current definition (0007, 0059) with one
-- anchor that must occur exactly once (as 0086); security definer, search_path and owner are kept by create or replace, and
-- the grants are restated. tests/api/nonmember_404.test.ts.

do $$
declare v_fn constant regprocedure := 'export_project_archive(uuid, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: complete archive$a$;
  v_new constant text := $a$  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160)
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: complete archive$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0087: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
