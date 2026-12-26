-- CyberOS SDD - schema v0, part 273: a request for the approval of a GOD act is stale while nobody can approve the act (state audit of GOD,
-- M-2; revision v0.48 item H; REQ-INB-03; ADR-019 point 3; DEC-248 clause 2). It depends on 0253, 0263 and 0272. The number is provisional:
-- it is taken as the next free one at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- My work and the act's own guard ask god_act_approval_state. The inbox and the waiting count of the email asked only request_state,
-- which did not. request_state now asks the same function, for the act's approver, through request_act_blocked().
-- The state is derived at each read and no mark is stored, because it can end: a token is valid again after a change of the answerable
-- person. So a decline or a withdrawal of such a request changes nothing. Each other cause of a stale request is still stored then.
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops the new function.

-- the approver of the proposed act cannot approve it now, for a cause that is not the approver's own admission. An act that is not proposed is
-- in the state not_proposed
create function request_act_blocked(r approval_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select r.kind = 'god_act' and exists (select 1 from god_acts a where a.id = try_uuid(r.subject->>'act')
    and god_act_approval_state(a, coalesce(a.directing_user_id, a.holder)) in ('holding_changed', 'token_not_valid', 'secret_in_input'))
$$;
revoke all on function request_act_blocked(approval_requests) from public, anon, authenticated, service_role;

create function v0273_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0273: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v0273_patch(text, text, text) from public, anon, authenticated, service_role;

select v0273_patch('request_state(approval_requests)', 'request_superseded_code(r) is not null)', 'request_superseded_code(r) is not null or request_act_blocked(r))');
select v0273_patch('request_decide(uuid, text, uuid, uuid, text)',
  $a$    update approval_requests set state = 'stale', closed_at = now() where id = p_request returning * into r;$a$,
  $a$    if request_invalid(r) or request_superseded_code(r) is not null then   -- 0273: no mark for request_act_blocked, which can end
      update approval_requests set state = 'stale', closed_at = now() where id = p_request returning * into r;
    end if;$a$);
select v0273_patch('withdraw_request(uuid, uuid, uuid)', $a$    if r.state = 'pending' then update$a$,
  $a$    if r.state = 'pending' and (request_invalid(r) or request_superseded_code(r) is not null) then update$a$);   -- 0273: as in request_decide

drop function v0273_patch(text, text, text);
