-- T-OWNER01-04 (revision v0.39, DEC-557; ADR-015 point 2, AC-64): propose_god_act refuses an agent identity that does not run unattended
-- and names no valid direction token before its first lock, right after the check of a current GOD holder. Such a proposal waited for
-- the owner lock, and the writes of other people waited behind it. The refusal has the words of the locked path, and nothing is stored
-- under the request id. The locked path moves its block of the direction token (the directed agent, the unattended identity and a
-- person) to the same place, so the two orders agree. The rest of the body is as before.

CREATE OR REPLACE FUNCTION public.propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text, p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; op record; v_codes text[]; c text; v_args jsonb := coalesce(p_args, '{}'::jsonb); k text;
        v_sha text; v_kind text; s service_identities; t god_direction_tokens; v_unattended boolean := false; v_statement text;
        v_id uuid; v_ref text; v_granter uuid; v_grant_seq bigint; v_applied jsonb; v_input jsonb; v_fixed jsonb;
        v_table boolean := coalesce(p_subject_kind, '') not in ('installation', 'job_route'); v_cause text; v_state text;
        v_owner boolean := god_changes_owner(p_operation); v_window boolean;
begin
  -- the checks with no lock (revisions v0.38 and v0.39): a caller who is not a current GOD holder is refused at once and stops no write
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_current_god(p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- the same for an agent identity that does not run unattended and names no valid direction token (revision v0.39)
  if (select u.kind from users u where u.id = p_actor) = 'service'
     and not coalesce((select i.unattended from service_identities i where i.user_id = p_actor), false) then
    select direction_token_state(d.id) into v_state from god_direction_tokens d
     where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id;
    if not found then
      raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
    elsif v_state is distinct from 'valid' then
      raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
    end if;
  end if;
  -- the locks in the order of ADR-015 point 2, for each proposal (T-OWNER01-03); the operation alone gives the mode of the owner
  -- lock. set_maintenance asks for EXCLUSIVE of the window's lock when it runs, so the path that applies an act of it at once (an
  -- identity that runs unattended) takes that mode here (revision v0.38). A proposal that waits for its approval runs nothing.
  v_window := coalesce(p_operation = 'set_maintenance', false) and exists (select 1 from service_identities i where i.user_id = p_actor and i.unattended);
  if v_window then lock table maintenance_windows in exclusive mode; else lock table maintenance_windows in row share mode; end if;
  perform owner_lock(v_owner);
  if v_owner then lock table installation_settings in exclusive mode; end if;
  perform set_config('cyberos.god_act_fn', 'propose_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  -- a record's id in its canonical form (lowercase, hyphenated), so the act, its entry and every comparison with an id read from a
  -- table agree (review round 2, H-b); a job route's path and the installation's id stay as named
  -- T-GOD03-04: a key of any type, in the form god_row_id gives (a key of more columns as one canonical JSON object); an id of
  -- another shape stays as named, and the digest below refuses it with core:input_shape
  if v_table then p_subject_id := coalesce(god_key_canonical(p_subject_kind, p_subject_id), try_uuid(p_subject_id)::text, p_subject_id); end if;
  if p_actor is null or not is_current_god(p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- directed or unattended (REQ-GOD-09): decided by facts the agent cannot set. Before each other check, as in the check with no lock
  select kind into v_kind from users where id = p_actor;
  if v_kind = 'service' then
    select * into s from service_identities where user_id = p_actor;
    v_unattended := s.unattended;
    if v_unattended then
      if p_direction_token_sha256 is not null or p_session_id is not null then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: this identity runs unattended, where no person directs the session; it carries no direction token' using errcode = 'P0001';
      end if;
    else
      select * into t from god_direction_tokens d
       where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id;
      if not found then
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
      end if;
      -- the token's state, from the one function that gives it (revision v0.26.8): the detail names the state
      v_state := direction_token_state(t.id);
      if v_state is distinct from 'valid' then
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
      end if;
    end if;
  elsif p_direction_token_sha256 is not null or p_session_id is not null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a direction token goes with an act of an agent; a person approves their own act' using errcode = 'P0001';
  end if;
  select * into op from god_act_operations() o where o.name = p_operation;   -- the used-act operations too (revision v0.30, R7)
  if not found then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is not one a GOD act runs', coalesce(p_operation, 'named none') using errcode = 'P0001'; end if;
  -- the rule codes: a set of declared codes, at least one; a code no act sets aside is refused with that code (U-60 A, D-066)
  if p_rule_codes is null or jsonb_typeof(p_rule_codes) <> 'array' or jsonb_array_length(p_rule_codes) = 0
     or exists (select 1 from jsonb_array_elements(p_rule_codes) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name every rule code the act sets aside, at least one' using errcode = 'P0001';
  end if;
  select array_agg(x order by n) into v_codes from (select x, min(n) as n from jsonb_array_elements_text(p_rule_codes) with ordinality e(x, n) group by x) d;
  if cardinality(v_codes) <> jsonb_array_length(p_rule_codes) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a rule code is named once' using errcode = 'P0001';
  end if;
  foreach c in array v_codes loop
    -- the two never-set-aside codes of the act and the record raised as literals with their own code, so the schema scan reads
    -- them (review round 7, M1); every other code of the never list (god_never_set_aside(): god.ts GOD_NEVER_SET_ASIDE and
    -- GOD_STATUS_NEVER_CODES; revision v0.26.7, DEC-403) refused below as one no act sets aside. god:not_owner is settable
    -- (0177, revision v0.29)
    if c = 'god:statement_not_approved' then
      raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint.' using errcode = 'P0001';
    elsif c = 'god:god_record_append_only' then
      raise exception 'ERR_FORBIDDEN: [god:god_record_append_only] A GOD record entry is never changed or deleted, also not by a GOD act.' using errcode = 'P0001';
    elsif exists (select 1 from god_never_set_aside() n where n.code = c) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule code % is never set aside by a GOD act', c using errcode = 'P0001';
    end if;
    -- the caller's value after a fixed phrase, so it never takes the error's place (review round 7, L4)
    if not exists (select 1 from god_rule_texts() rt where rt.code = c) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule code % is not declared', c using errcode = 'P0001';
    end if;
  end loop;
  -- the channel of the operation (ADR-017 point 4; revision v0.27.1): god_run_operation gives agent to a function that refuses
  -- with god:session_only (channels.ts SESSION_ONLY_GOD_FUNCTIONS), which then refuses unless the act names god:session_only (its
  -- guard asks god_set_aside), and to an approval function (APPROVAL_FUNCTIONS) when the act does not name
  -- channel:approval_needs_session. The function would refuse, so the act is refused here: nobody approves an act that cannot
  -- apply (0177, revision v0.29).
  if op.fn = any(array['grant_god', 'revoke_god', 'correct_god_entry', 'set_answerable_person'])
     and array_position(v_codes, 'god:session_only') is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is done only in the organization owner''s signed-in browser session (god:session_only); a GOD act runs it only when the act names that code', p_operation using errcode = 'P0001';
  end if;
  if op.fn = any(array['gate1_approve', 'gate2_accept', 'approve_god_act', 'create_direction_token', 'revoke_direction_token',
                     'approve_pairing', 'register_service_identity', 'retire_service_identity', 'rotate_service_credential',
                     'create_pairing_code', 'hand_over_org_admin', 'admit_user', 'end_admission', 'appoint_approver',
                     'set_module_state', 'cancel_owner_recovery', 'create_project', 'designate_evidence_reviewer',
                     'set_full_separation', 'grant_request', 'decline_request',
                     'set_entitlement_fetch', 'set_runner', 'clear_runner_stop'])
     and array_position(v_codes, 'channel:approval_needs_session') is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is an approval (channel:approval_needs_session); a GOD act runs it only when the act names that code', p_operation using errcode = 'P0001';
  end if;
  -- 0183 (T-GOD03-05; DEC-422 option 2, under DEC-427): a person may hold a queuing act, as an agent or service identity may
  -- the subject: of the operation's kind, its digest as the holder saw it
  if op.subject_kind is not null and p_subject_kind is distinct from op.subject_kind then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % acts on a record of kind %', p_operation, op.subject_kind using errcode = 'P0001';
  end if;
  -- a delete names a record: the installation and a job route are none (review round 1, L2)
  if op.change = 'delete' and p_subject_kind in ('installation', 'job_route') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % deletes a record; the installation and a scheduled job are no record', p_operation using errcode = 'P0001';
  end if;
  -- who is S (revision v0.26.3, DEC-370; DEC-402): a holding, the owner's record, the agents and credentials they name, the users
  -- row of S, of a holder or of an identity, and for god_change and god_delete the installation settings and the sign-in handovers,
  -- a users id and an address other than the account's own; a delete whose dependents include one. An act that names
  -- god:not_owner passes here, and the guards of its operation ask god_set_aside when it applies (0177, revision v0.29)
  v_cause := god_not_owner_cause(p_operation, p_subject_kind, p_subject_id, v_args);
  if v_cause is not null and array_position(v_codes, 'god:not_owner') is null then
    perform god_raise_not_owner(v_cause);
  end if;
  -- an operation on the actor's own record (no id argument on users): its subject is the holder (DEC-385 S2)
  if p_subject_kind = 'users' and op.id_arg is null and p_subject_id is distinct from p_actor::text then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % acts on its actor''s own record; name the holder as its subject', p_operation using errcode = 'P0001';
  end if;
  -- the arguments: the operation's own parameters, never its actor, its request, its subject, its kind or a fixed argument.
  -- Never its channel either: god_run_operation gives the channel (review of e10bed65c, L3).
  if jsonb_typeof(v_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
  select x.fixed into v_fixed from god_operation_extras() x where x.name = p_operation;
  for k in select jsonb_object_keys(v_args) loop
    -- a used act of create_direction_token takes its expiry only (revision v0.30, R7); any other operation with no function, none
    if k in ('p_actor', 'p_request_id', 'p_channel', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false)
       or (op.fn is null and not (p_operation = 'create_direction_token' and k = 'p_expires_at'))
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = coalesce(op.fn, p_operation) and k = any(p.proargnames)) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the argument % is not one of %', k, p_operation using errcode = 'P0001';
    end if;
  end loop;
  -- a used act of create_direction_token names the token's expiry, a time (revision v0.30, R7)
  if p_operation = 'create_direction_token' and op.fn is null
     and (not (v_args ? 'p_expires_at') or god_direction_token_subject_sha256(p_actor, v_args->>'p_expires_at') is null) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the direction token''s expiry (p_expires_at), a date and time' using errcode = 'P0001';
  end if;
  -- an override names the rule it records among the act's codes (review round 3, L3); record_override checks it again when applied
  if p_operation = 'record_override' and not coalesce(v_args->>'p_rule' = any(v_codes), false) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule an override records is among the act''s rule codes' using errcode = 'P0001';
  end if;
  -- the operation's input: its arguments, and each record its effect depends on with its content digest (DEC-385 S2)
  v_input := god_operation_input(p_operation, v_args, p_subject_id);
  -- a record of a declared kind is named by its id; the installation by its fixed id; a job route by its path
  v_sha := god_act_subject_sha256(p_operation, p_subject_kind, p_subject_id, v_input);
  if v_sha is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- the digest as the holder saw it, for every kind: the installation's that of the act's inputs, a job route's its path's (M1)
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
  end if;
  -- the identity did not run unattended when the mode of the window's lock was chosen: EXCLUSIVE is never asked for after ROW SHARE
  if v_unattended and p_operation = 'set_maintenance' and not v_window then
    raise exception 'ERR_CONFLICT: [core:owner_lock_busy] All other writes must stop while this runs, and they did not stop in time: nothing changed; try again in a moment' using errcode = 'P0001';
  end if;
  if v_unattended then perform pg_advisory_xact_lock(hashtextextended('god:record', 0)); end if;   -- the GOD record's lock
  -- the holding as it is now, under the lock for an act applied here (review round 1, L1)
  v_ref := god_holding_ref(p_actor);
  if v_ref is null then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- an act applied at once is applied only if it names core:maintenance during an open window: maintenance_guard's own refusal,
  -- before any write (DEC-387)
  -- with core:maintenance, the ROW SHARE lock of maintenance_windows before the row locks, as in approve_god_act (review of
  -- 8b9dc7e84, L-1)
  if v_unattended then
    if not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); else lock table maintenance_windows in row share mode; end if;
  end if;
  if v_unattended then
    -- the subject's row next, then its digest read again: what the standing statement covers is the record as it is now (M1).
    -- The lock is the one function of the act path, as in approve_god_act (review of 736ca8df8, L-c).
    perform god_act_subject_lock(op.fn, op.change, case when v_table then p_subject_kind end, case when v_table then p_subject_id end, false);
    v_input := god_operation_input(p_operation, v_args, p_subject_id);
    v_sha := god_act_subject_sha256(p_operation, p_subject_kind, p_subject_id, v_input);
    if v_sha is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;   -- deleted between the reads (L-d)
    if v_sha is distinct from p_subject_sha256 then
      raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
    end if;
  end if;
  v_statement := god_statement(p_actor, p_operation, v_codes, p_subject_kind, p_subject_id, v_sha, v_args, t.person, v_unattended, v_input);
  insert into god_acts (holder, holder_ref, operation, args, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                        direction_token, session_id, directing_user_id, unattended, request_id, operation_input)
    values (p_actor, v_ref, p_operation, v_args, v_codes, p_subject_kind, p_subject_id, v_sha, v_statement,
            encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'), t.id, t.session_id, t.person, v_unattended, p_request_id, v_input)
    returning id into v_id;
  v_resp := jsonb_build_object('status', 'proposed', 'act_id', v_id, 'state', 'proposed', 'operation', p_operation, 'rule_codes', to_jsonb(v_codes),
    'subject_kind', p_subject_kind, 'subject_id', p_subject_id, 'subject_sha256', v_sha, 'statement', v_statement,
    'statement_sha256', encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'),
    'approver_id', case when v_unattended then null else coalesce(t.person, p_actor) end);
  if v_unattended then
    -- applied at once under the standing statement; the approver of record is the granter named in the grant's entry, who approved
    -- that statement, also after a handover or a recovery of the owner role or the end of the granter's admission (revision v0.26.8,
    -- REQ-GOD-09). The entry cites the grant's entry, which carries the standing statement and its digest (REQ-GOD-03, REQ-GOD-04)
    select max(g.seq) into v_grant_seq from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.subject_id::text = v_ref;
    select g.granter_id into v_granter from god_record g where g.seq = v_grant_seq;
    if v_granter is null then select h.granted_by into v_granter from god_holders h where h.id::text = v_ref; end if;   -- a holding with no grant entry of its own
    v_applied := god_apply_act(v_id, v_granter, v_grant_seq);
    v_resp := v_resp || (v_applied - 'result');
    perform god_log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp);   -- the operation's result only in this call's answer
    return god_act_fn_done(v_resp || jsonb_build_object('result', v_applied->'result'));
  end if;
  return god_act_fn_done(god_log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp));
end $function$;
