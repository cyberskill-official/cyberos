-- T-PILOT01-13 (revision v0.37, DEC-548; spec REQ-UI-04): mark_ready refuses an out-of-date revision, with the refusal of
-- gate1_approve and by the same function revision_out_of_date. It reads it under the package lock: it takes the package row before
-- the revision row, as gate1_approve does. The membership is checked before the locks, as there. The rest of the body is as before.

CREATE OR REPLACE FUNCTION public.mark_ready(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_package uuid; v_status text; v_sha text; v_content jsonb; v_block jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'mark_ready', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, package_id into v_project, v_package from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from packages where id = v_package for update;   -- before the revision row, as gate1_approve does, so the two cannot deadlock
  select status, content_sha256, content into v_status, v_sha, v_content from package_revisions where id = p_revision for update;
  if p_subject_sha256 <> v_sha then if not god_set_aside('sdd:subject_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: subject digest does not match' using errcode = 'P0001'; end if; end if;
  if revision_out_of_date(p_revision) then   -- the label's own function, read under the package lock, as gate1_approve does
    if not god_set_aside('sdd:revision_superseded', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:revision_superseded] This is refused because a newer approved revision exists. Work from the current approved revision. Detail: a newer approved revision exists; this revision does not build on it' using errcode = 'P0001'; end if;
  end if;
  if v_status <> 'draft' then return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'unchanged', 'revision_status', v_status)); end if;
  v_block := readiness_blockers(v_content, p_revision);
  if jsonb_array_length(v_block) > 0 then
    return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'blocked', 'blockers', v_block));
  end if;
  update package_revisions set status = 'ready', ready_at = now(), ready_by = p_actor where id = p_revision;
  return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'ready', 'revision_id', p_revision, 'content_sha256', v_sha));
end $function$;
