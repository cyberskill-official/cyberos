-- CyberOS SDD - schema v0, part 273: a request for the approval of a GOD act is stale while nobody can approve the act (state audit of GOD,
-- M-2; revision v0.48 item H; REQ-INB-03; ADR-019 point 3; DEC-248 clause 2). It depends on 0253, 0263 and 0272. The number is provisional:
-- it is taken as the next free one at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- My work and the act's own guard ask god_act_approval_state. The inbox and the waiting count of the email asked only request_state,
-- which did not. request_state now asks the same function, for the act's approver, through request_act_blocked().
-- The state is derived at each read and no mark is stored, because it can end: a token is valid again after a change of the answerable
-- person. So the request still takes an answer: its decline and the raiser's withdrawal are recorded as for a pending request, by the same
-- persons, and the request does not come back after one of them. request_takes_answer() says so for both. The state has its own reason,
-- agent:request_not_approvable_now, which no GOD act sets aside, so the screens and the runner tell it from the causes that stay. A request
-- that is stale for another cause too gives the code of that cause and takes no answer, as before.
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops the two new functions.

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

-- the request is pending, and no cause that stays has made it stale: it can be declined or withdrawn, also while request_act_blocked
create function request_takes_answer(r approval_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select r.state = 'pending' and not request_invalid(r) and request_superseded_code(r) is null
$$;
revoke all on function request_takes_answer(approval_requests) from public, anon, authenticated, service_role;

select v0273_patch('request_state(approval_requests)', '(request_invalid(r) or request_superseded_code(r) is not null)', '(not request_takes_answer(r) or request_act_blocked(r))');
-- a grant of a god_act request is refused before this line, so only a decline comes here in the blocked state
select v0273_patch('request_decide(uuid, text, uuid, uuid, text)', $a$  v_state := request_state(r);
  if v_state = 'stale' then$a$, $a$  if not request_takes_answer(r) then$a$);
select v0273_patch('request_decide(uuid, text, uuid, uuid, text)', 'r approval_requests; v_state text; v_grant uuid;', 'r approval_requests; v_grant uuid;');
select v0273_patch('withdraw_request(uuid, uuid, uuid)', $a$  if request_state(r) <> 'pending' then   -- the derived state$a$, $a$  if not request_takes_answer(r) then   -- the derived state$a$);
select v0273_patch('request_stale_code(approval_requests)', $a$then coalesce(case when not request_invalid(r) then request_superseded_code(r) end, 'agent:request_stale') end$a$,
  $a$then case when request_takes_answer(r) then 'agent:request_not_approvable_now'
                        else coalesce(case when not request_invalid(r) then request_superseded_code(r) end, 'agent:request_stale') end end$a$);
select v0273_patch('god_never_set_aside()', $a$    ('agent:request_stale'),$a$, $a$    ('agent:request_stale'),
    -- 0273: a request whose GOD act nobody can approve now is not granted, also not by a GOD act (REQ-INB-03)
    ('agent:request_not_approvable_now'),$a$);

drop function v0273_patch(text, text, text);
