-- CyberOS SDD - schema v0, part 217: the act page does not offer Approve on an act that approval makes stale (sm2-god-batch
-- DB2-1, with C-9; audit-2026-12-06-state-machines.md DB2-1; DEC-248 clauses 2 and 4). It also states how to read the sentence
-- of migration 0148's header (god03-r13-lows L-d). The number is provisional: the merge gives it the next free number.
-- Security-sensitive (GOD acts, an access rule): review it at high effort.
--
-- god_act_stale_reason  new: the condition of approve_god_act (0151, 0177) that makes an act stale, in one function. It
--                       compares the holding, the subject's digest, the operation's input, who is S and the statement with the
--                       proposal. It answers 'statement_stale' when one differs, else null. It writes nothing. It is granted to
--                       no role.
-- approve_god_act       as before. It calls god_act_stale_reason under its locks, in place of its own condition. The behaviour
--                       does not change: the act becomes stale, and the answer is statement_stale (412 at the route).
-- god_act_view          as before, and it answers stale_reason (null, or statement_stale). It reads the reason only when the act
--                       waits for this actor's approval. Then can_approve is false when the reason is not null. The stored state
--                       stays proposed until an approval or a cancel, as the spec's state model says. The view takes none of
--                       the approval's locks. So a change between the view and the approval still ends in a 412.
--                       god_operation_input can read records that the viewer cannot read otherwise. Only the comparison leaves
--                       the function, so nothing is disclosed (the audit's break-check).
-- The header of 0148 says of approve_god_act: "A refusal raised by the operation rolls everything back: the act stays
-- proposed." That sentence is true for both forms of refusal. No correction is necessary (review 1a M-2 of batch D2). An operation can refuse by its answer
-- (a status refused, as end_admission or hand_over_org_admin can). god_run_operation then raises that refusal in its ERR_ form
-- (since 0150). So nothing that the operation did stays, no entry is written, and the act stays proposed (god03-r13-lows L-d).
-- Privileges: as before for approve_god_act and god_act_view; the signatures do not change.

-- whether a proposed act is stale for this approver now, and why (null when it is current): the holding, the subject, the
-- operation's input, who is S and the statement as they are now, against the proposal (spec section 6, REQ-GOD-05; DEC-385 S2;
-- DEC-370). approve_god_act calls it under its locks and writes stale; god_act_view calls it without them, to answer can_approve.
create function god_act_stale_reason(a god_acts, p_actor uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_input jsonb; v_sha text;
begin
  v_input := god_operation_input(a.operation, a.args, a.subject_id);
  v_sha := god_act_subject_sha256(a.operation, a.subject_kind, a.subject_id, v_input);
  if god_act_approval_state(a, p_actor) <> 'waits' or v_sha is null or v_sha is distinct from a.subject_sha256
     or v_input is distinct from a.operation_input
     or (god_not_owner_cause(a.operation, a.subject_kind, a.subject_id, a.args) is not null   -- came under who is S since the proposal (DEC-370)
         and not ('god:not_owner' = any(a.rule_codes)))                                    -- unless the act names it (0177)
     or god_statement(a.holder, a.operation, a.rule_codes, a.subject_kind, a.subject_id, v_sha, a.args,
                      a.directing_user_id, a.unattended, v_input) is distinct from a.statement then
    return 'statement_stale';
  end if;
  return null;
end $$;
revoke execute on function god_act_stale_reason(god_acts, uuid) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid, p_god_act uuid DEFAULT NULL::uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text; v_input jsonb; v_state text;
begin
  if p_channel is distinct from 'session' and p_god_act is null then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  -- The channel guard above comes first (REQ-CH-06; ADR-017 point 4). A channel that is not a browser session is refused at
  -- once when the call names no used GOD act. Only a used act named by the call sets the code aside, once (revision v0.30,
  -- R7; spec REQ-GOD-11).
  -- Then the owner lock and the GOD record's lock, in one place, on every path that goes on. The condition of the owner lock is
  -- read once. The use of a used act below takes the GOD record's lock in its shared form, so it comes after both locks. Thus
  -- no path takes the GOD record's lock and then the owner lock (reviews of 50bfeead3, M-1, and of 0693992d5, L-A).
  -- An act of hand_over_org_admin takes the owner lock before the GOD record's lock (0177). hand_over_org_admin and
  -- move_org_admin take the two locks in this order. Without this order, the act holds god:record and waits for
  -- installation_settings, and a handover holds installation_settings and waits for god:record (review of e10bed65c, M1).
  -- Only a party of a proposed act takes the owner lock (review of c5448bb62, low 1). The checks under the GOD record's lock
  -- below do not change.
  if exists (select 1 from god_acts g join god_operations() o on o.name = g.operation
              where g.id = p_act and o.fn = 'hand_over_org_admin' and g.state = 'proposed' and p_actor is not null
                and (p_actor = coalesce(g.directing_user_id, g.holder) or p_actor = g.holder or is_org_admin(p_actor))) then
    lock table installation_settings in exclusive mode;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
  if p_channel is distinct from 'session' then
    -- The used act: its holder is the caller, it names the code, and its subject is the act to approve. A replay of the same
    -- request answers as before and uses nothing.
    v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return v_resp; end if;
    perform use_god_act(p_god_act, 'approve_god_act', 'god_acts', p_act::text, p_actor);
    if not god_set_aside('channel:approval_needs_session', 'god_acts', p_act::text) then
      raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
    end if;
    perform set_config('cyberos.god_used_act', '', true);   -- the set-aside counts once
  end if;
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  -- the owner lock and the GOD record's lock are taken at the start of the body (revision v0.30)
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := coalesce(a.directing_user_id, a.holder);
  -- not the act's holder, approver or S: nothing disclosed (DEC-160), the code in the message only (revision v0.26.7, DEC-399)
  if p_actor is null or (p_actor is distinct from v_approver and p_actor is distinct from a.holder and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: [god:act_not_proposed] Only a proposed GOD act is approved or cancelled. Detail: this GOD act is %; only a proposed act is approved', a.state using errcode = 'P0001';
  end if;
  if p_actor is distinct from v_approver or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Its approver approves it, signed in themselves.' using errcode = 'P0001';
  end if;
  if p_statement_sha256 is distinct from a.statement_sha256 then
    raise exception 'ERR_UNPROCESSABLE: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. The fingerprint named is not this statement''s.' using errcode = 'P0001';
  end if;
  -- a directed act's token is valid at the approval too (revision v0.26.8): refused, the act stays proposed, and the organization owner
  -- may cancel it. The GOD record's lock, held here, serializes this check with a revocation, an end of admission and a change of
  -- the identity's answerable person
  if a.direction_token is not null then
    v_state := direction_token_state(a.direction_token);
    if v_state is distinct from 'valid' then
      raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
    end if;
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)
  -- An act that names core:maintenance still takes the ROW SHARE lock of maintenance_windows here, before its row locks.
  -- maintenance_guard takes the same lock. Without it, end_admission takes this lock after the users row. set_maintenance takes
  -- EXCLUSIVE on maintenance_windows, then FOR KEY SHARE on its actor's users row. Then the act and set_maintenance can wait
  -- for each other (review of 8b9dc7e84, L-1).
  if not ('core:maintenance' = any(a.rule_codes)) then perform maintenance_guard(); else lock table maintenance_windows in row share mode; end if;
  select * into op from god_act_operations() o where o.name = a.operation;   -- the used-act operations too (revision v0.30, R7)
  -- the subject's row, after the GOD record's lock and the act's (review round 1, M1), by the one function of the act path
  perform god_act_subject_lock(op.fn, op.change, case when a.subject_kind not in ('installation', 'job_route') then a.subject_kind end,
                               case when a.subject_kind not in ('installation', 'job_route') then a.subject_id end, true);
  -- the operation's input as it is now: a record it depends on changed since the proposal makes the act stale (DEC-385 S2)
  -- the holding, the subject, the operation's input and the statement as they are now (spec section 6, REQ-GOD-05): changed since
  -- the statement, the act is stale and nothing else changes (review rounds 3, M1 and M3, and 4, M-1)
  -- the holding from god_act_approval_state, the function that can_approve and My work use (review round 1, L-1). After the
  -- refusals above, its state is holding_changed or waits; any state but waits makes the act stale
  -- 0217: the one function that says if the act is stale, which god_act_view calls too (sm2-god-batch DB2-1)
  if god_act_stale_reason(a, p_actor) is not null then
    update god_acts set state = 'stale', decided_at = now() where id = p_act;
    return god_act_fn_done(god_log_and_return(p_request_id, 'approve_god_act', p_actor, jsonb_build_object('status', 'stale', 'act_id', p_act,
      'state', 'stale', 'reason', 'statement_stale')));
  end if;
  v_applied := god_apply_act(p_act, p_actor, null);
  perform god_log_and_return(p_request_id, 'approve_god_act', p_actor, v_applied - 'result');   -- the operation's result only in this answer
  return god_act_fn_done(v_applied);
end $function$;

CREATE OR REPLACE FUNCTION public.god_act_view(p_act uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a god_acts; v_approver uuid; v_seq bigint; v_state text; v_awaits boolean; v_stale text;
begin
  select * into a from god_acts where id = p_act;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := case when a.unattended then a.approved_by else coalesce(a.directing_user_id, a.holder) end;
  if p_actor is null or (p_actor is distinct from a.holder and p_actor is distinct from v_approver and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  select g.seq into v_seq from god_record g where g.entry_kind = 'act' and g.act_id = a.id;
  v_state := case when a.direction_token is not null then direction_token_state(a.direction_token) end;   -- revision v0.26.8
  -- 0217 (sm2-god-batch DB2-1): an act this actor could approve but that approval would make stale is not offered for approval
  v_awaits := god_act_awaits(a, p_actor);
  v_stale := case when v_awaits then god_act_stale_reason(a, p_actor) end;
  return jsonb_build_object('act_id', a.id, 'state', a.state, 'operation', a.operation, 'rule_codes', to_jsonb(a.rule_codes),
    'subject_kind', a.subject_kind, 'subject_id', a.subject_id, 'subject_sha256', a.subject_sha256,
    'statement', a.statement, 'statement_sha256', a.statement_sha256,
    'holder_id', a.holder, 'holder', god_actor_name(a.holder), 'holder_kind', (select kind from users where id = a.holder),
    'approver_id', v_approver, 'approver', god_actor_name(v_approver), 'directed', a.directing_user_id is not null,
    'session_id', a.session_id, 'unattended', a.unattended, 'approved_by', a.approved_by,
    'created_at', a.created_at, 'decided_at', a.decided_at, 'entry_seq', v_seq, 'direction_token_state', v_state,
    -- each a boolean, never null: an act with no directing person or no approver yet answers false (review round 6, L2)
    -- a directed act is approved only while its token is valid; the organization owner cancels it once the token is not valid
    -- the one function that says if the act waits for this actor's approval. My work uses it too (audit M-2)
    'can_approve', v_awaits and v_stale is null, 'stale_reason', v_stale, 'approval_state', god_act_approval_state(a, p_actor),
    'used_at', a.used_at, 'use_state', god_act_use_state(a),   -- audit M-1
    'can_cancel', coalesce(a.state = 'proposed' and (p_actor = a.holder or p_actor = a.directing_user_id
                           or (is_org_admin(p_actor) and v_state is distinct from 'valid' and v_state is not null)), false));
end $function$;

revoke execute on function approve_god_act(uuid, text, uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function approve_god_act(uuid, text, uuid, uuid, uuid, text) to service_role;
revoke execute on function god_act_view(uuid, uuid) from public, anon, authenticated;
grant execute on function god_act_view(uuid, uuid) to service_role;
