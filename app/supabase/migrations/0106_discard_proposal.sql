-- CyberOS SDD — schema v0, part 106: discarding a proposal (REQ-J02-07, AC-58; T-STATE01-04; DEC-252; REC-AUDIT-005
-- db-discovery-ai-1 #6 and its break-check). 'discarded' was a declared proposal status with no writer, so a conflicted proposal
-- (which apply_proposal refuses) had no exit and stayed in the resume view for good.
--
-- - discard_proposal(proposal, actor, request id), modelled on apply_proposal: maintenance guard first, replay by request id,
--   membership checked before the row lock (review4, 0067) and again under it; a non-member gets the same not-found as apply.
--   Only 'proposed' or 'conflicted' becomes 'discarded'; an applied or already discarded proposal is refused
--   'ERR_UNPROCESSABLE: proposal already <state>', as apply_proposal refuses one it cannot apply. Logged in request_log.
-- - Who and when are stored on the proposal (discarded_by, discarded_at); a check holds them set exactly when it is discarded.
--   Its content is kept and no draft changes. resume_view already lists only 'proposed' and 'conflicted', so it drops out.
-- Execute is service_role only. tests/discovery.test.ts, tests/api/proposal_discard.test.ts, tests/ui/context_loaded.test.ts,
-- tests/resume.test.ts, tests/audit4_maintenance.test.ts.

alter table proposals add column discarded_by uuid references users(id), add column discarded_at timestamptz;
alter table proposals add constraint proposals_discard_check
  check ((status = 'discarded') = (discarded_by is not null) and (discarded_by is null) = (discarded_at is null));

create or replace function discard_proposal(p_proposal uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_status text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'discard_proposal', p_actor); if v_resp is not null then return v_resp; end if;
  select p.project_id into v_project from proposals p where p.id = p_proposal;
  if found and not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- before any lock (review4)
  select p.project_id, p.status into v_project, v_status from proposals p where p.id = p_proposal for update of p;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_status not in ('proposed', 'conflicted') then raise exception 'ERR_UNPROCESSABLE: proposal already %', v_status using errcode = 'P0001'; end if;
  update proposals set status = 'discarded', discarded_by = p_actor, discarded_at = now() where id = p_proposal;
  return log_and_return(p_request_id, 'discard_proposal', p_actor, jsonb_build_object('status', 'discarded', 'proposal_id', p_proposal));
end $$;

revoke execute on function discard_proposal(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function discard_proposal(uuid, uuid, uuid) to service_role;
