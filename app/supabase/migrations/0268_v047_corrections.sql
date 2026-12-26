-- CyberOS SDD - schema v0, part 268: the corrections of revision v0.47, items A, C, D and G (T-V047-01; spec section 27 REQ-CH-06, REQ-AI-14,
-- REQ-KEY-06, REQ-GOD-04; REQ-INB-01; ADR-010 point 4; ADR-017 point 4; plan section 6 rows KEY-02 and CH-01; DEC-248 clauses 1 to 4). It depends on
-- 0253, 0261, 0262 and 0266. The number is provisional: it is taken as the next free one at merge. Security-sensitive (access rules): reviewed at
-- high effort.
--
-- A        The statement of a GOD act that sets aside C-06-membership for an AI request says that the check before the send reads the
--          membership again and refuses the request. The sentence is GOD_MEMBERSHIP_SEND_REFUSES in god.ts, and a test holds the two equal.
-- C        proof_person_refusal() says why the proof of a person does not count for a version in full separation. The four checks were in
--          generation_proof_assessor_ok, and delivery_view had a copy of three. Gate 2, the proof control and the home item (proof_offered)
--          and the two reasons of the delivery page (delivery_view) now read this one function. In full separation the control is offered
--          only to an evidence reviewer whose own proof can count (REQ-J05-08, REQ-TEAM-04, AC-61, AC-TEAM-03). reviewer_refusal of
--          delivery_view says why the proof of the present evidence reviewer cannot count. No outcome of Gate 2 changes.
-- D        raise_request() compares the file name of the constitution with full Unicode case folding, as the kit does. So a name such as
--          con(U+017F)titution.md, which is the same file on a disk that folds case, needs the mark that sends the request to S.
-- G, S     owner_act_of_shared() decides two more shared acts of the organization owner: the removal of a member, and the revocation of the
--          attestation of a device that the owner does not own. Each is done only in the signed-in browser session. The project's approver
--          who is not the owner, and the owner of the device, keep the present way.
-- G, GOD   god_act_has_rule_effect() says if a GOD act has the effect of an act of the rule of REQ-CH-06. propose_god_act refuses such an act
--          when it does not name channel:approval_needs_session. god_act_stale_reason asks again at the approval, because who the approver
--          is can change after the proposal. god_rule_records() lists the records and the fields that carry such an effect. channels.ts
--          (RULE_RECORDS) holds the same list, and tests/channels_declaration.test.ts holds the two equal.
-- patch    The bodies change by patch, so that a change of another part to the same function stays. Each anchor must be found exactly
--          one time, or the migration stops and changes nothing.
--
-- An act can wait for its approval when this migration runs. It is stale when its statement has a new sentence, or when it has an effect of
-- the rule and does not name its code. Its holder then proposes it again. No row changes.
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops the four new functions.

create function v047_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0268: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v047_patch(text, text, text) from public, anon, authenticated, service_role;

-- item A ----------------------------------------------------------------------------------------------------------------------------
select v047_patch('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
  $a$(select rt.undo from god_rule_texts() rt where rt.code = c) || E'\n';$a$,
  $a$(select rt.undo from god_rule_texts() rt where rt.code = c)
         || case when p_operation = 'create_inference_request' and c = 'C-06-membership' then ' The act lets the request be created. The check before the send reads the membership again. If the holder is not a member of the project then, it refuses the request with sdd:requester_not_member, and no GOD act sets that code aside.' else '' end || E'\n';$a$);

-- item C: the person whose proof can count -------------------------------------------------------------------------------------------
-- null when the person's proof can count, or when there is no person. team.ts REVIEWER_REFUSAL_TEXT has a sentence for each reason,
-- tested equal. A decided version does not ask who is the approver now (0102, REQ-ACC-07)
create function proof_person_refusal(p_run uuid, p_submission uuid, p_person uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p_person = s.submitter_id then 'submitter'
              when exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p_person) then 'declared'
              when not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                   and is_current_approver(s.project_id, p_person) then 'approver'
              when p_person = (select rm.created_by from run_manifests rm where rm.id = p_run) then 'creator' end
    from submissions s where s.id = p_submission
$$;
revoke execute on function proof_person_refusal(uuid, uuid, uuid) from public, anon, authenticated, service_role;

select v047_patch('generation_proof_assessor_ok(uuid, uuid)',
  $a$and p.project_id = s.project_id and p.assessed_by <> s.submitter_id
        and not exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p.assessed_by)
        and p.assessed_by = evidence$a$,
  $a$and p.project_id = s.project_id
        and p.assessed_by = evidence$a$);
select v047_patch('generation_proof_assessor_ok(uuid, uuid)',
  $a$        -- 0102 (REC-AUDIT-005 H8, REQ-ACC-07): not the person who now holds the gate, asked while the version is undecided
        and (exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2) or not is_current_approver(s.project_id, p.assessed_by))
        -- 0131: not the run's creator; a creator's proof exists only when written under the one- or two-person case
        and p.assessed_by <> (select rm.created_by from run_manifests rm where rm.id = p.run_manifest_id)));$a$,
  $a$        -- 0268: not the submitter, a declared human, the person who now holds the gate (0102), or the run's creator (0131)
        and proof_person_refusal(p.run_manifest_id, s.id, p.assessed_by) is null));$a$);

select v047_patch('proof_offered(uuid, uuid, uuid)',
  $a$  select project_id, created_by into v_project, v_creator from run_manifests where id = p_run;$a$,
  $a$  -- 0268 (revision v0.47, AC-61): in full separation, nobody is offered a proof that Gate 2 does not count
  if (select team_case(s.package_id)->>'case' from submissions s where s.id = p_submission) = 'full'
     and proof_person_refusal(p_run, p_submission, p_actor) is not null then return false; end if;
  select project_id, created_by into v_project, v_creator from run_manifests where id = p_run;$a$);

select v047_patch('delivery_view(uuid, uuid, text)',
  $a$'reason', case when pf.assessed_by = s.submitter_id then 'submitter'
                                                         when exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = pf.assessed_by) then 'declared'
                                                         when not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                                              and is_current_approver(s.project_id, pf.assessed_by) then 'approver' end)$a$,
  $a$'reason', proof_person_refusal(rm.id, s.id, pf.assessed_by))$a$);
select v047_patch('delivery_view(uuid, uuid, text)',
  $a$                          'can_prove', proof_offered(rm.id, s.id, p_actor))$a$,
  $a$                          -- 0268 (revision v0.47): full separation, while the version awaits a proof of this run: why the proof of the
                          -- present evidence reviewer cannot count, so another evidence reviewer must record it; or null
                          'reviewer_refusal', case when v_case = 'full' and rp.proof_id is null and proof_contract_refusal(rm.contract_id, s.id) is null
                                                   then proof_person_refusal(rm.id, s.id, (current_evidence_reviewer(s.project_id)->>'user_id')::uuid) end,
                          'can_prove', proof_offered(rm.id, s.id, p_actor))$a$);

-- item D: the file name of the constitution --------------------------------------------------------------------------------------------
-- lower() with the collation "C" folds ASCII letters only. Three more characters fold to letters of this name: U+017F (long s) to "s",
-- and the ligatures U+FB05 and U+FB06 to "st". tests/v047_corrections.test.ts finds the same three over all characters.
select v047_patch('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)',
  $a$lower((p_subject->>'path') collate "C")$a$,
  $a$lower(replace(replace(replace(p_subject->>'path', chr(383), 's'), chr(64261), 'st'), chr(64262), 'st') collate "C")$a$);

-- item G: the acts of the organization owner of two more shared functions -------------------------------------------------------------
create or replace function owner_act_of_shared(p_fn text, p_actor uuid, p_args jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(case p_fn
    -- a kind or a cause that is null counts as the act of the owner, because the functions then ask for the owner's authority
    when 'save_provider_key' then p_args->>'p_owner_kind' is distinct from 'member'
    when 'remove_provider_key' then p_args->>'p_owner_kind' is distinct from 'member' or p_args->>'p_cause' is distinct from 'removed_by_owner'
    -- the owner's own path of add_member (ADR-019 point 1): an agent account, to any project. The owner adds a person only as the approver
    when 'add_member' then is_org_admin(p_actor)
      and exists (select 1 from service_identities i where i.user_id = try_uuid(p_args->>'p_user') and i.purpose = 'agent')
    -- the removal of a member is the owner's act also when the owner is the project's approver (revision v0.47)
    when 'remove_member' then is_org_admin(p_actor)
    -- the attestation of a device of another person; the owner of a device keeps the revocation of their own (revision v0.47, REQ-AI-14)
    when 'revoke_attestation' then is_org_admin(p_actor)
      and exists (select 1 from device_attestations a join devices d on d.id = a.device_id
                   where a.id = try_uuid(p_args->>'p_attestation') and d.user_id is distinct from p_actor)
  end, false)
$$;

-- the channel, as the last parameter: a new signature, so the old function goes and the grant is made again (the form of 0253)
do $patch$
declare v_def text; v_anchor constant text := E'\nbegin\n  perform maintenance_guard();\n'; v_head constant text := E'p_request_id uuid)\n RETURNS '; v_new regprocedure; p record;
begin
  for p in select * from (values
    ('remove_member(uuid, uuid, uuid, uuid)', $a$jsonb_build_object('p_user', p_user)$a$),
    ('revoke_attestation(uuid, uuid, uuid)', $a$jsonb_build_object('p_attestation', p_attestation)$a$)) x(fn, args) loop
    v_def := pg_get_functiondef(p.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, v_head, ''))) / length(v_head) <> 1 then raise exception '0268: the parameters of % are not in the form expected', p.fn; end if;
    if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then raise exception '0268: anchor not found exactly once in %', p.fn; end if;
    v_def := replace(v_def, v_head, E'p_request_id uuid, p_channel text DEFAULT ''session''::text)\n RETURNS ');
    v_def := replace(v_def, v_anchor, v_anchor || format($a$  if p_channel is distinct from 'session' and owner_act_of_shared(%L, p_actor, %s) then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
$a$, split_part(p.fn, '(', 1), p.args));
    execute format('drop function %s', p.fn::regprocedure);
    execute v_def;
    v_new := (left(p.fn, length(p.fn) - 1) || ', text)')::regprocedure;
    execute format('revoke execute on function %s from public, anon, authenticated', v_new);
    execute format('grant execute on function %s to service_role', v_new);
  end loop;
end $patch$;

-- item G: the effect of a GOD act -----------------------------------------------------------------------------------------------------
-- The records that hold the result of an act of the rule. fields: a change of one of them has the effect. cleared: a change has the effect
-- only when it empties the field, because that gives an access back or ends a stop. on_delete: a delete of the record has the effect.
create function god_rule_records() returns table(kind text, fields text[], cleared text[], on_delete boolean)
language sql immutable set search_path = public as $$
  values
    ('users', array['admitted_at', 'kind'], array[]::text[], true),
    ('memberships', array['project_id', 'user_id', 'effective_from', 'effective_to'], array[]::text[], true),
    ('approver_assignments', array['project_id', 'user_id', 'effective_from', 'effective_to'], array[]::text[], true),
    ('evidence_reviewer_designations', array['project_id', 'user_id', 'effective_from', 'effective_to'], array[]::text[], true),
    ('separation_settings', array['required', 'effective_from'], array[]::text[], true),
    ('org_admins', array['user_id', 'effective_from', 'effective_to', 'god_revoked_at'], array[]::text[], true),
    ('god_holders', array['user_id', 'effective_from', 'effective_to', 'granted_by'], array[]::text[], true),
    ('god_direction_tokens', array['token_sha256', 'identity', 'person', 'session_id', 'expires_at', 'revoked_at'], array[]::text[], true),
    ('service_identities', array['user_id', 'answerable_user_id', 'unattended', 'purpose', 'retired_at'], array[]::text[], true),
    ('service_credentials', array['identity', 'credential_sha256', 'expires_at', 'ended_at'], array[]::text[], true),
    ('pairing_codes', array['code_sha256', 'user_id', 'expires_at', 'god_act_id'], array['used_at'], false),
    ('pairing_authorizations', array['code_sha256', 'user_id', 'expires_at', 'client', 'source', 'code_challenge', 'redirect_uri'], array['used_at'], false),
    ('paired_credentials', array['user_id', 'hash', 'expires_at', 'source'], array['revoked_at'], false),
    ('devices', array['user_id', 'token_hash'], array['revoked_at'], false),
    ('device_attestations', array['revoked_at', 'superseded_at', 'attested_at', 'expires_at', 'device_id', 'runtime', 'config_sha256'], array[]::text[], true),
    ('provider_keys', array['profile_id', 'owner_kind', 'owner_user', 'provider', 'ciphertext', 'nonce', 'kek_version', 'state'], array[]::text[], true),
    ('installation_decisions', array['method', 'profile_id', 'decided_at', 'god_act_id', 'holder_id'], array[]::text[], true),
    ('profiles', array['enabled', 'runtime', 'route_class', 'model_id', 'adapter', 'endpoint', 'paid', 'tier'], array[]::text[], true),
    ('installation_settings', array['owner_recovery_email', 'owner_recovery_started_at', 'owner_recovery_decision_id', 'remote_mcp_on'], array[]::text[], true),
    ('update_check_switches', array['state', 'seq'], array[]::text[], true),
    ('module_switches', array['module', 'state', 'seq'], array[]::text[], true),
    ('maintenance_windows', array['started_at', 'ended_at'], array[]::text[], true),
    ('runners', array['agent_account', 'profile_id', 'daily_cap_usd', 'monthly_cap_usd'], array['stop_set_at'], false),
    ('runner_allowances', array['runner_id', 'usd', 'applies_to_day', 'applies_to_month'], array[]::text[], false),
    ('releases', array['project_id', 'version_label', 'deployed_ref', 'schema_version', 'config_sha256'], array[]::text[], false),
    ('release_items', array['release_id', 'submission_id'], array[]::text[], false)
$$;
revoke all on function god_rule_records() from public, anon, authenticated, service_role;

-- True when the change or the delete of this record has the effect of an act of the rule. p_fields is null for a delete.
create function god_record_has_rule_effect(p_kind text, p_id text, p_fields jsonb, p_holder uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare r record; v_row jsonb;
begin
  select * into r from god_rule_records() g where g.kind = p_kind;
  if not found then return false; end if;
  -- a new id moves the record to another person or key, for each kind of the list
  if p_fields ? 'id' then return true; end if;
  if p_fields is null then
    if not r.on_delete then return false; end if;
  elsif not (p_fields ?| r.fields) and not exists (select 1 from unnest(r.cleared) f where jsonb_typeof(p_fields->f) = 'null') then
    return false;
  end if;
  v_row := god_subject_row(p_kind, p_id);
  -- the delete of a record that ended before gives nobody access and takes none away
  if p_fields is null and (coalesce(v_row->>'effective_to', v_row->>'ended_at', v_row->>'retired_at', v_row->>'revoked_at') is not null
                           or (p_kind = 'users' and v_row->>'admitted_at' is null)) then
    return false;
  end if;
  -- the acts of another role, which keep the present way: the project's approver who is not the organization owner adds and removes a
  -- member, a person removes their own AI key, and the owner of a device revokes its attestation. A change that moves the record to
  -- another project, person or device is none of them.
  return not coalesce(case p_kind
    when 'memberships' then not is_org_admin(p_holder) and is_current_approver(try_uuid(v_row->>'project_id'), p_holder) and not coalesce(p_fields ? 'project_id', false)
    when 'provider_keys' then p_fields is null and v_row->>'owner_kind' = 'member' and v_row->>'owner_user' = p_holder::text
    when 'device_attestations' then not coalesce(p_fields ? 'device_id', false)
      and exists (select 1 from devices d where d.id = try_uuid(v_row->>'device_id') and d.user_id = p_holder)
  end, false);
end $$;
revoke all on function god_record_has_rule_effect(text, text, jsonb, uuid) from public, anon, authenticated, service_role;

-- True when a GOD act has the effect of an act of the rule of REQ-CH-06, whatever its operation is (revision v0.47). The operations whose
-- function is in APPROVAL_FUNCTIONS and the owner's acts of the shared functions are checked by name in propose_god_act.
create function god_act_has_rule_effect(p_operation text, p_kind text, p_id text, p_args jsonb, p_holder uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if p_operation = 'god_change' then
    return god_record_has_rule_effect(p_kind, p_id, coalesce(p_args->'p_fields', '{}'::jsonb), p_holder);
  elsif p_operation = 'god_delete' then
    return god_record_has_rule_effect(p_kind, p_id, null, p_holder)
      or exists (select 1 from jsonb_array_elements(coalesce(god_dependents(p_kind, p_id), '[]'::jsonb)) d where god_record_has_rule_effect(d->>'kind', d->>'key', null, p_holder));
  end if;
  return coalesce(case p_operation
    when 'add_member' then not is_current_approver(try_uuid(p_id), p_holder)
      and exists (select 1 from service_identities i where i.user_id = try_uuid(p_args->>'p_user') and i.purpose = 'agent')
    when 'remove_member' then not is_current_approver(try_uuid(p_id), p_holder)
    when 'revoke_attestation' then exists (select 1 from device_attestations a join devices d on d.id = a.device_id
                                            where a.id = try_uuid(p_id) and d.user_id is distinct from p_holder)
  end, false);
end $$;
revoke all on function god_act_has_rule_effect(text, text, text, jsonb, uuid) from public, anon, authenticated, service_role;

-- after the record's check, so an act on a record that does not exist gets that answer
select v047_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
  E'  -- no person of the record approves this act: the grant''s approver',
  $a$  -- the effect decides, not the operation (REQ-CH-06, revision v0.47)
  if array_position(v_codes, 'channel:approval_needs_session') is null and god_act_has_rule_effect(p_operation, p_subject_kind, p_subject_id, v_args, p_actor) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: this act has the effect of an act that is done only in the signed-in browser session (channel:approval_needs_session); name that code' using errcode = 'P0001';
  end if;
  -- no person of the record approves this act: the grant's approver$a$);
-- the act is stale when it has such an effect at the approval and does not name the code: the project's approver, or the owner of a device,
-- can change after the proposal, and an act can wait since before this migration. The statement page, My work and approve_god_act read this
select v047_patch('god_act_stale_reason(god_acts, uuid)',
  $a$     or god_statement(a.holder, a.operation,$a$,
  $a$     or (array_position(a.rule_codes, 'channel:approval_needs_session') is null and god_act_has_rule_effect(a.operation, a.subject_kind, a.subject_id, a.args, a.holder))   -- 0268
     or god_statement(a.holder, a.operation,$a$);

drop function v047_patch(text, text, text);
