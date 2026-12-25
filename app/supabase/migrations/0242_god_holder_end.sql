-- T-GOD02-08 (the audit of SDD-GOD-02, findings GO-1, GO-2, GO-5 and GO-6; spec REQ-GOD-01, REQ-GOD-06, REQ-GOD-08, REQ-GOD-09;
-- DEC-248 clauses 3 and 4).
-- 1. end_god_holding ends the GOD holding of one person or identity and writes its revocation entry (GO-1). Three triggers call it: when a
--    GOD change ends an admission, when a GOD change retires an identity or gives its account to another user, and when a GOD delete
--    removes an identity. Before, the holding stayed live, and
--    a new admission gave GOD back with no grant.
-- 2. god_entry_project gives the project of an act's entry also when a GOD act deleted the act's row (GO-2). Before, the members of the
--    project did not read the entry any more.
-- 3. god_apply_act reads the granter before the operation runs (GO-5). Before, the entry of an agent that deleted its own holding named
--    no granter.
-- 4. propose_god_act refuses each act of an identity that runs unattended and is the organization owner, with the code
--    god:owner_identity_unattended (GO-6). Before, the act failed with an error of the database and no code. No GOD act sets the code aside.
-- 5. god_holders_service_statement refuses a GOD change that makes an ended holding live again for a person who is not admitted or for an
--    identity that is retired (the review of cf44f4e39, RG-4). Before, a later admission of that person gave GOD back.
-- Each body of items 2 to 5 is a copy of the body in the schema snapshot of migration 0241, with the change that the comment above it
-- names. No table changes and no stored row changes: a holding that is live now for a person who is not admitted stays as it is.

-- Only a GOD change and a GOD delete come here. The functions that end a holder themselves (end_admission, retire_service_identity,
-- revoke_god and move_org_admin) end the holding and write the entry in their own order, also when a GOD act runs them. An update outside
-- an act writes nothing here. The holding of the organization owner as owner has no row in god_holders and stays (REQ-GOD-01).
-- The act holds the lock of the GOD record at this time (approve_god_act, propose_god_act).
create function end_god_holding(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a record; h god_holders;
begin
  if coalesce(current_setting('cyberos.god_act', true), '') = '' then return; end if;
  select g.operation, g.holder, g.approved_by into a from god_acts g
   where g.id = try_uuid(current_setting('cyberos.god_act', true)) and g.state = 'applying' and g.applying_txid = txid_current()
     and (g.operation = 'god_change' or g.operation = 'god_delete');
  if not found then return; end if;
  for h in update god_holders set effective_to = now(), revoked_by = a.holder where user_id = p_user and effective_to is null returning * loop
    perform god_holding_entry('revocation', a.operation, h.user_id, h.granted_by, a.approved_by, 'god_holders', h.id);
  end loop;
end $$;
revoke all on function end_god_holding(uuid) from public, anon, authenticated, service_role;

create function god_holder_ended() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform end_god_holding(case when tg_table_name = 'users' then (to_jsonb(old)->>'id')::uuid else (to_jsonb(old)->>'user_id')::uuid end);
  return null;
end $$;
revoke all on function god_holder_ended() from public, anon, authenticated, service_role;

create trigger users_god_holding_ended after update of admitted_at on users for each row
  when (old.admitted_at is not null and new.admitted_at is null) execute function god_holder_ended();
create trigger service_identities_god_holding_ended after update of retired_at, user_id on service_identities for each row
  when (old.retired_at is null and (new.retired_at is not null or new.user_id is distinct from old.user_id)) execute function god_holder_ended();
create trigger service_identities_god_holding_gone after delete on service_identities for each row
  when (old.retired_at is null) execute function god_holder_ended();

-- The change: the check when an ended holding becomes live again.
CREATE OR REPLACE FUNCTION public.god_holders_service_statement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_act boolean := false; v_approver uuid; v_old_live boolean; v_new_live boolean; v_moved boolean; v_op text;
begin
  -- the delete of a live holding inside a GOD delete, as the act's subject or as a dependent of the holder's users row, is one
  -- revocation entry (REQ-GOD-01, AC-GOD-01; 0192, the review of ea4d103c1, M-2). This branch runs after the delete.
  if tg_op = 'DELETE' then
    -- only inside an act: a statement outside one does not read god_acts, which the service role cannot read
    if coalesce(current_setting('cyberos.god_act', true), '') <> '' then
      select a.operation, god_entry_approver(null) into v_op, v_approver from god_acts a
       where a.id = try_uuid(current_setting('cyberos.god_act', true)) and a.state = 'applying' and a.applying_txid = txid_current();
    end if;
    -- only a GOD delete deletes a holding, so the applying act is one (0197, the review of d3dad9ea0, M-1)
    if v_op is not null and old.effective_to is null then
      perform god_holding_entry('revocation', v_op, old.user_id, old.granted_by, v_approver, 'god_holders', old.id);
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    -- the applying act whose subject is this holding. No declared operation names a holding as its subject. A GOD delete does
    -- not change its subject, and a GOD read writes nothing. Thus the act is a GOD change (0197, the review of d3dad9ea0, M-1).
    -- Only inside an act: a statement outside one does not read god_acts.
    if coalesce(current_setting('cyberos.god_act', true), '') <> '' then
      select a.operation, god_entry_approver(null) into v_op, v_approver from god_acts a
       where a.id = try_uuid(current_setting('cyberos.god_act', true)) and a.state = 'applying' and a.applying_txid = txid_current()
         and a.subject_kind = 'god_holders' and a.subject_id = old.id::text;
    end if;
    v_act := v_op is not null;
    v_moved := new.user_id is distinct from old.user_id;
    -- a move, a new granter, and under a GOD change a start, an end or a moved start of the holding: each is a grant or a revocation
    -- (reading 2; 0187, the review of fc59262e5, M-1)
    if v_moved or new.granted_by is distinct from old.granted_by
       or (v_act and (new.effective_to is distinct from old.effective_to or new.effective_from is distinct from old.effective_from)) then
      if not god_set_aside('god:not_owner', 'god_holders', old.id) then
        raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
      end if;
    end if;
    if v_moved and (select kind from users where id = new.user_id) = 'person' and not is_admitted(new.user_id) then
      raise exception 'ERR_UNPROCESSABLE: [god:holder_not_admitted] Only an admitted person is granted GOD. Detail: holder must be an admitted human user' using errcode = 'P0001';
    end if;
    -- an ended holding becomes live again only for a holder to whom grant_god can grant GOD (0242; REQ-GOD-01). No act sets the two codes aside
    if old.effective_to is not null and new.effective_to is null then
      if (select kind from users where id = new.user_id) = 'service' then
        if not exists (select 1 from service_identities i where i.user_id = new.user_id and i.retired_at is null) then
          raise exception 'ERR_UNPROCESSABLE: [god:identity_retired] This agent or service identity is retired: it is not granted GOD, and no direction token is made for it. Detail: this service identity is retired' using errcode = 'P0001';
        end if;
      elsif not is_admitted(new.user_id) then
        raise exception 'ERR_UNPROCESSABLE: [god:holder_not_admitted] Only an admitted person is granted GOD. Detail: holder must be an admitted human user' using errcode = 'P0001';
      end if;
    end if;
    -- the granter of an identity's holding approved its standing statement (plan §24a, AC-GOD-04; 0187, the review of fc59262e5, M-2)
    if new.granted_by is distinct from old.granted_by and (select kind from users where id = new.user_id) = 'service' then
      raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it. Detail: the granter of an identity''s holding is the person who approved its statement, and it does not change' using errcode = 'P0001';
    end if;
  end if;
  if (select kind from users where id = new.user_id) = 'service'
     and (new.standing_statement is null
          or (tg_op = 'UPDATE' and (new.user_id is distinct from old.user_id or new.standing_statement is distinct from old.standing_statement
                                    or new.standing_statement_sha256 is distinct from old.standing_statement_sha256))) then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  -- the grant and the revocation that a GOD change makes, each one entry (REQ-GOD-01, AC-GOD-01; M-1)
  if v_act then
    v_old_live := old.effective_to is null; v_new_live := new.effective_to is null;
    if v_old_live and (not v_new_live or v_moved) then
      perform god_holding_entry('revocation', v_op, old.user_id, old.granted_by, v_approver, 'god_holders', old.id);
    end if;
    if v_new_live and (not v_old_live or v_moved) then
      perform god_holding_entry('grant', v_op, new.user_id, new.granted_by, v_approver, 'god_holders', new.id);
    end if;
  end if;
  return new;
end $function$;

-- The change: the project of an entry whose act's row is gone.
CREATE OR REPLACE FUNCTION public.god_entry_project(r god_record)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e god_record := r; n integer := 0; v_project uuid;
begin
  -- a correction is in the project of the entry it corrects (followed back through corrections, each citing an earlier entry)
  while e.entry_kind = 'correction' and e.cites_seq is not null and n < 1000 loop
    select * into e from god_record g where g.seq = e.cites_seq;
    if not found then return null; end if;
    n := n + 1;
  end loop;
  if e.act_id is not null then
    -- the act names its project. When a GOD act deleted the act's row, the entry's own subject gives the project (0242)
    select a.subject_project into v_project from god_acts a where a.id = e.act_id;
    if not found then v_project := god_subject_project(e.subject_kind, e.subject_id); end if;
    return v_project;
  end if;
  if e.entry_kind = 'carried' and e.carried ->> 'table' = 'overrides' then return try_uuid(e.carried -> 'row' ->> 'project_id'); end if;
  return null;
end $function$;

-- The change: the granter is read before the operation runs.
CREATE OR REPLACE FUNCTION public.god_apply_act(p_act uuid, p_approver uuid, p_cites_seq bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a god_acts; op record; v_result jsonb; v_seq bigint; v_granter uuid;
begin
  update god_acts set state = 'applying', applying_txid = txid_current(), approved_by = p_approver where id = p_act returning * into a;
  perform set_config('cyberos.god_act', p_act::text, true);    -- the act applying in this transaction (god_set_aside reads it)
  -- the granter first: the operation can delete the holder's own holding (0242)
  select h.granted_by into v_granter from god_holders h where h.id::text = a.holder_ref;
  v_result := god_run_operation(a);
  select * into op from god_operations() o where o.name = a.operation;
  -- the entry names a record's id or a job route's path (god_record.subject_id is text; questions batch 5 clarification A1); the
  -- installation is no record and has no id of its own, so it records none (review round 1, H2)
  v_seq := append_god_entry('act', jsonb_strip_nulls(jsonb_build_object(
    'act_id', a.id, 'operation', a.operation, 'rule_codes', to_jsonb(a.rule_codes), 'approver_id', p_approver,
    'holder_id', a.holder, 'holder_kind', (select kind from users where id = a.holder), 'granter_id', v_granter,
    'subject_kind', a.subject_kind,
    'subject_id', case when a.subject_kind = 'installation' then null else a.subject_id end,
    'subject_sha256', a.subject_sha256,
    'statement', a.statement, 'statement_sha256', a.statement_sha256,
    'before_sha256', case when op.change in ('change', 'delete') then a.subject_sha256 end,
    'content_gone', op.change = 'delete', 'cites_seq', p_cites_seq)));
  update god_acts set state = 'applied', decided_at = now() where id = p_act;
  perform set_config('cyberos.god_act', '', true);
  return jsonb_build_object('status', 'applied', 'act_id', p_act, 'state', 'applied', 'entry_seq', v_seq, 'approved_by', p_approver,
                            'result', v_result);
end $function$;

-- The change: one more code.
CREATE OR REPLACE FUNCTION public.god_never_set_aside()
 RETURNS TABLE(code text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('god:statement_not_approved'),
    ('god:god_record_append_only'),
    ('god:standing_statement_missing'),
    ('god:statement_stale'),
    ('god:not_god_holder'),
    ('god:direction_missing'),
    ('god:act_not_usable'),
    ('god:not_act_party'),
    ('god:act_not_proposed'),
    ('god:subject_stale'),
    ('god:holder_not_admitted'),
    ('god:statement_not_for_person'),
    ('god:identity_retired'),
    ('god:direction_not_admitted'),
    ('god:not_direction_maker'),
    ('god:identity_unattended'),
    ('god:credential_expired'),
    -- T-GOD03-01 (revision v0.29, DEC-429): the fixed time of a direction token, and the cancel of a pending owner recovery
    ('god:token_created_fixed'),
    ('god:recovery_cancel_not_owner'),
    -- the audit of SDD-GOD-02, GO-6 (0242): no standing statement covers the role of an unattended owner
    ('god:owner_identity_unattended'),
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member'),
    ('sdd:holding_revoked'),   -- T-GOD03-11: a fact, not a rule
    -- T-AGT01-02: a stale request is never granted (REQ-INB-03)
    ('agent:request_stale'),
    -- T-GOD03-10 (D-083, ADR-019 point 4): an agent account that has a runner does none of the acts of S, also not by a GOD act
    ('agent:runner_owner_act'),
    -- T-ENT01-01 (0175): the entitlement is the entitlement issuer's licence term, not a rule of the installation (REQ-ENT-04)
    ('entitlement:entitlement_missing'),
    ('entitlement:append_only'),
    ('entitlement:file_malformed'),
    ('entitlement:no_installation'),
    ('entitlement:wrong_installation'),
    ('entitlement:key_not_current'),
    ('entitlement:serial_not_newer')
$function$;

-- The change: the refusal god:owner_identity_unattended.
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
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have changed this state
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- the same for an agent identity that does not run unattended and names no valid direction token (revision v0.39)
  if (select u.kind from users u where u.id = p_actor) = 'service'
     and not coalesce((select i.unattended from service_identities i where i.user_id = p_actor), false) then
    select direction_token_state(d.id) into v_state from god_direction_tokens d
     where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id;
    if not found then
      v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have changed this state
      raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
    elsif v_state is distinct from 'valid' then
      v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return v_resp; end if;   -- the first copy can have changed this state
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
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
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
        v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
      end if;
      -- the token's state, from the one function that gives it (revision v0.26.8): the detail names the state
      v_state := direction_token_state(t.id);
      if v_state is distinct from 'valid' then
        v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
      end if;
    end if;
  elsif p_direction_token_sha256 is not null or p_session_id is not null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a direction token goes with an act of an agent; a person approves their own act' using errcode = 'P0001';
  end if;
  -- the owner's holding has no standing statement, so nobody approved this act (0242). Also when the identity has a grant of its
  -- own: it holds GOD as the owner then (god_holding_ref)
  if v_unattended and god_owner_holds(p_actor) then
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
    raise exception 'ERR_FORBIDDEN: [god:owner_identity_unattended] An agent or service identity that runs unattended proposes no GOD act while it is the organization owner: no person approved a standing statement for that.' using errcode = 'P0001';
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
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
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
  if v_sha is null then
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- the digest as the holder saw it, for every kind: the installation's that of the act's inputs, a job route's its path's (M1)
  if p_subject_sha256 is distinct from v_sha then
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
    raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
  end if;
  -- the identity did not run unattended when the mode of the window's lock was chosen: EXCLUSIVE is never asked for after ROW SHARE
  if v_unattended and p_operation = 'set_maintenance' and not v_window then
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- the first copy can have changed this state
    raise exception 'ERR_CONFLICT: [core:owner_lock_busy] All other writes must stop while this runs, and they did not stop in time: nothing changed; try again in a moment' using errcode = 'P0001';
  end if;
  if v_unattended then
    perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- the GOD record's lock
    v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;   -- a second copy of this request that waited here gets the first answer
  end if;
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
