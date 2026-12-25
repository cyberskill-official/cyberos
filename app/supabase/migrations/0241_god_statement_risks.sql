-- T-GOD03-06 (REQ-GOD-03, REQ-GOD-04; AC-GOD-06, the statement part; baseline v0.11 R-78; SPEC v0.38, DEC-427, DEC-429).
-- 1. god_act_risks decides, from the act itself, if the act can lock the organization owner out and if it deletes a part of the audit
--    trail. god_statement writes the warning of each risk with its way back. Before, no statement carried a warning.
-- 2. god_standing_statement adds the same two risks to the standing statement of a grant to an agent or service identity. grant_god keeps
--    the full text with its fingerprint, and its answer gives the full text. Before, only the words of the granter were kept.
-- No table changes and no stored row changes. A standing statement that was approved before this migration stays as it was approved, and
-- does not name the two risks. An act that waits for its approval when this migration runs, and that has a risk, is stale: its holder
-- proposes it again.

-- For each operation of an act, when it can lock the owner out (god.ts GOD_LOCK_OUT; tests/god_risks.test.ts compares the two):
--   always        the operation moves the owner's role;
--   ownerSubject  the operation ends a part of what the owner acts with, and it does so to its subject;
--   approvedAct   the operation lets an approval through, so the risks are the risks of the act that the approval applies;
--   rows          a raw row: god_not_owner_cause makes the act name god:not_owner, and god_act_risks looks at the row of a runner;
--   never         none of these.
-- No row for an operation: the operation is not decided. god_act_risks then gives the warning, and the test fails.
create function god_lock_out_decision(p_operation text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_operation = any(array['hand_over_org_admin']) then 'always'
    when p_operation = any(array['revoke_god', 'end_admission', 'retire_service_identity', 'rotate_service_credential', 'set_runner']) then 'ownerSubject'
    when p_operation = any(array['approve_god_act']) then 'approvedAct'
    when p_operation = any(array['god_change', 'god_delete']) then 'rows'
    when p_operation = any(array['add_catalog_profile', 'add_member', 'admit_user', 'answer_question', 'apply_adapter_migration',
          'apply_proposal', 'appoint_approver', 'approve_pairing', 'ask_question', 'authorize_object_access',
          'bind_attachment', 'cancel_inference_job', 'correct_god_entry', 'create_draft', 'create_generation_contract',
          'create_inference_request', 'create_package', 'create_pairing_code', 'create_project', 'create_revision',
          'declare_contribution', 'decline_request', 'deselect_context', 'designate_evidence_reviewer',
          'discard_proposal', 'export_project_archive', 'export_review_bundle_delivery',
          'export_review_bundle_revision', 'export_task_bundle', 'gate1_approve', 'gate2_accept', 'god_read',
          'grant_god', 'grant_request', 'import_project_archive', 'mark_ready', 'propose', 'queue_inference',
          'raise_finding', 'raise_request', 'reconcile_capability', 'record_assessment', 'record_assumption',
          'record_attestation', 'record_coverage_unit', 'record_handoff', 'record_independent_review_delivery',
          'record_independent_review_revision', 'record_lesson', 'record_migration_dry_run', 'record_override',
          'record_projection', 'record_proof', 'record_release', 'record_review', 'record_run_manifest',
          'record_submission_review', 'register_service_identity', 'remove_member', 'remove_member_by_owner',
          'remove_provider_key', 'report_progress', 'resolve_finding', 'resolve_review_finding', 'revoke_attestation',
          'revoke_device', 'revoke_direction_token', 'revoke_paired_credential', 'rollback_adapter_migration',
          'run_job', 'save_draft', 'save_provider_key', 'select_context', 'select_project_profile',
          'set_adapter_config', 'set_ai_pause', 'set_answerable_person', 'set_assumption_status', 'set_authorization',
          'set_full_separation', 'set_maintenance', 'set_member_keys', 'set_module_state', 'set_notice_setting',
          'turn_notices_off', 'set_profile_enabled', 'stage_attachment', 'start_conversation', 'submit_delivery',
          'set_runner_stop', 'clear_runner_stop', 'create_work_item', 'stop_work_item', 'claim_work_item',
          'heartbeat_runner', 'report_work_item', 'report_runner_spend', 'withdraw_request', 'create_direction_token']) then 'never'
  end
$$;
revoke all on function god_lock_out_decision(text) from public, anon, authenticated, service_role;

-- The kinds that REQ-GOD-04 names as the audit trail outside the GOD record (god.ts GOD_KIND_RISK).
create function god_audit_trail_kinds() returns text[]
language sql immutable set search_path = public as $$
  select array['god_acts', 'god_direction_tokens', 'request_log']
$$;
revoke all on function god_audit_trail_kinds() from public, anon, authenticated, service_role;

-- The risks of one act: 'lockOut' and 'auditLoss' (god.ts GOD_RISK_TEXT). p_removed is the list of the rows that a delete removes with
-- its subject, as god_delete_files gives it; null makes this function read the list.
create function god_act_risks(p_operation text, p_rule_codes text[], p_kind text, p_id text, p_args jsonb, p_removed jsonb default null)
returns text[]
language plpgsql stable security definer set search_path = public as $$
declare v_decision text := coalesce(god_lock_out_decision(p_operation), 'always'); v_change text; a god_acts; v_out text[] := '{}';
begin
  if v_decision = 'approvedAct' then
    select * into a from god_acts g where g.id = try_uuid(p_id);
    if found then v_out := god_act_risks(a.operation, a.rule_codes, a.subject_kind, a.subject_id, a.args); end if;
  end if;
  if not ('lockOut' = any(v_out))
     and ('god:not_owner' = any(p_rule_codes)
          or v_decision = 'always'
          or (v_decision = 'ownerSubject' and is_org_admin(try_uuid(p_id)))
          -- an agent account that has a runner does no act of the owner (owner_act_runner_guard)
          or (v_decision = 'rows' and p_kind = 'runners' and is_org_admin(try_uuid(p_args->'p_fields'->>'agent_account')))) then
    v_out := v_out || 'lockOut'::text;
  end if;
  select o.change into v_change from god_act_operations() o where o.name = p_operation;
  if v_change = 'delete' and not ('auditLoss' = any(v_out))
     and (p_kind = any(god_audit_trail_kinds())
          or exists (select 1 from jsonb_array_elements(coalesce(p_removed, god_dependents(p_kind, p_id))) x
                      where x->>'kind' = any(god_audit_trail_kinds()))) then
    v_out := v_out || 'auditLoss'::text;
  end if;
  return v_out;
end $$;
revoke all on function god_act_risks(text, text[], text, text, jsonb, jsonb) from public, anon, authenticated, service_role;

-- The two risks that each standing statement names (REQ-GOD-03; god.ts GOD_STANDING_RISKS), one on each line.
create function god_standing_risks() returns text
language sql immutable set search_path = public as $$
  select '- An act that the agent does with no person present can lock the organization owner out of the installation. The way back is the installer''s owner recovery, which the operator runs. It makes the person it names the only organization owner, and it ends every other holding of the override right.' || E'\n'
      || '- Such an act can delete override acts, direction tokens and entries of the request log. The override record keeps its own entries, but the deleted rows are gone. The way back is a restore from a backup made before the act.'
$$;
revoke all on function god_standing_risks() from public, anon, authenticated, service_role;

-- The words of the granter in a standing statement: no white space at the ends, and without the two risks, also when the text has them more
-- than one time at its end or has characters after them that nobody can see. Null when a person cannot see a word in them: only spaces of
-- any kind, tabs, line breaks, hidden characters, or the two characters U+2800 and U+1D159, which draw nothing. These two are not in
-- god_hidden_class, because that class changes the text of each statement and each entry. A line break of the form CR LF becomes LF, so
-- the risks are found in such a text too. A text of more than 40000 characters comes back as it is: the time of the loop grows with the
-- square of the length, grant_god builds the statement before it checks the caller, and it refuses each statement of more than 20000.
create function god_standing_words(p_text text) returns text
language plpgsql immutable set search_path = public as $$
declare v_space constant text := '[:space:]\u0001-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000';
        v_unseen constant text := v_space || '\u2800\U0001d159' || god_hidden_class();
        v text := replace(coalesce(p_text, ''), E'\r\n', E'\n'); v_end text;
begin
  if length(v) > 40000 then return v; end if;
  loop
    v := regexp_replace(regexp_replace(v, '^[' || v_space || ']+', ''), '[' || v_space || ']+$', '');
    v_end := regexp_replace(v, '[' || v_unseen || ']+$', '');
    exit when right(v_end, length(god_standing_risks())) <> god_standing_risks();
    v := left(v_end, length(v_end) - length(god_standing_risks()));
  end loop;
  if v !~ ('[^' || v_unseen || ']') then return null; end if;
  return v;
end $$;
revoke all on function god_standing_words(text) from public, anon, authenticated, service_role;

-- The full standing statement: the words of the granter, then the two risks one time. No words of the granter give null, and grant_god
-- refuses.
create function god_standing_statement(p_text text) returns text
language sql immutable set search_path = public as $$
  select god_standing_words(p_text) || E'\n\n' || god_standing_risks()
$$;
revoke all on function god_standing_statement(text) from public, anon, authenticated, service_role;

-- The body of the schema snapshot of migration 0240. The changes: the two warnings, and what a grant adds to the standing statement.
CREATE OR REPLACE FUNCTION public.god_statement(p_holder uuid, p_operation text, p_rule_codes text[], p_kind text, p_id text, p_sha256 text, p_args jsonb, p_directing uuid, p_unattended boolean, p_input jsonb)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare op record; v text; c text; d jsonb; v_deps jsonb; v_row jsonb; v_project uuid; v_people text; v_kinds text[]; v_standing text;
        v_route text; v_sid uuid := try_uuid(p_id); v_plan jsonb; v_risks text[];
begin
  select * into op from god_act_operations() o where o.name = p_operation;   -- the used-act operations too (revision v0.30, R7)
  v := 'GOD act: ' || p_operation || ' on '
       || case p_kind when 'installation' then 'the installation' else p_kind || ' ' || p_id end
       || ', proposed by ' || god_statement_label(p_holder) || '.' || E'\n';
  if p_unattended then
    select h.standing_statement_sha256 into v_standing from god_holders h where h.user_id = p_holder and h.effective_to is null;
    v := v || 'Approver: No person directs this session: the person who granted this agent the override right approves it through the standing statement approved at the grant, and it applies at once.'
           || E'\n' || 'Standing statement fingerprint: ' || coalesce(v_standing, 'none') || '.' || E'\n';
  elsif p_directing is not null then
    v := v || 'Approver: The person directing this agent''s session approves it, in their own signed-in session. That person: '
           || god_statement_label(p_directing) || '.' || E'\n';
  else
    v := v || 'Approver: The holder approves it, in their own session.' || E'\n';
  end if;

  v := v || E'\n' || '1. The rules set aside' || E'\n';
  foreach c in array p_rule_codes loop
    v := v || '- ' || c || ': ' || (select rt.sentence from god_rule_texts() rt where rt.code = c) || E'\n';
  end loop;

  v := v || E'\n' || '2. What will change' || E'\n' || op.effect || E'\n';
  -- the warnings (REQ-GOD-04; 0241): god_act_risks decides them from this act. The statement is built again at the approval, so an act
  -- whose risk changed after the proposal is stale
  if op.change = 'delete' then v_plan := god_delete_files(p_kind, p_id); v_deps := v_plan->'removed'; end if;
  v_risks := god_act_risks(p_operation, p_rule_codes, p_kind, p_id, p_args, v_deps);
  if p_operation = 'approve_god_act' and cardinality(v_risks) > 0 then
    v := v || 'The approval applies the act named as the subject. Each warning below is about that act.' || E'\n';
  end if;
  if 'lockOut' = any(v_risks) then
    v := v || 'Warning: this act can lock the organization owner out of the installation. The way back is the installer''s owner recovery, which the operator runs. It makes the person it names the only organization owner, and it ends every other holding of the override right.' || E'\n';
  end if;
  if 'auditLoss' = any(v_risks) then
    v := v || 'Warning: this act deletes a part of the audit trail: override acts, direction tokens or entries of the request log. The override record keeps its own entries, each with its statement and fingerprints, but the deleted rows are gone. The way back is a restore from a backup made before this act.' || E'\n';
  end if;
  -- the grant to an agent: the words of the inputs on one line, quoted as a name is, so that they cannot make a line of the statement;
  -- then what grant_god adds to them (REQ-GOD-03; 0241). A grant to a person has no standing statement, and an input with no words is
  -- refused by grant_god
  if p_operation = 'grant_god' and is_service_user(v_sid) and god_standing_words(p_args->>'p_standing_statement') is not null then
    v := v || 'The words of this grant''s standing statement: ' || god_quote(btrim(god_one_line(god_standing_words(p_args->>'p_standing_statement')))) || E'\n';
    v := v || 'The standing statement of this grant also names the two risks below.' || E'\n' || god_standing_risks() || E'\n';
  end if;
  if p_kind = 'job_route' then
    select r.effect into v_route from god_job_routes() r where r.path = p_id;
    v := v || v_route || E'\n' || 'Subject: the scheduled job ' || p_id || ', fingerprint ' || p_sha256 || '.' || E'\n';
  elsif p_kind = 'installation' then
    v := v || 'Subject: the installation, fingerprint ' || p_sha256 || '.' || E'\n';
  else
    v := v || 'Subject: ' || p_kind || ' ' || p_id || ', fingerprint ' || p_sha256 || '.' || E'\n';
  end if;
  if p_args <> '{}'::jsonb then v := v || 'With: ' || god_canonical_json(p_args) || E'\n'; end if;   -- the canonical form, on one line
  if jsonb_array_length(coalesce(p_input->'reads', '[]'::jsonb)) > 0 then
    v := v || 'What it depends on, each named with its fingerprint:' || E'\n';
    for d in select x from jsonb_array_elements(p_input->'reads') x loop
      v := v || '- ' || (d->>'kind') || ' ' || god_one_line(coalesce(d->>'id', 'none')) || ': ' || coalesce(d->>'sha256', 'none') || E'\n';
    end loop;
  end if;
  -- an identity's local job that needs an attestation: the act sets the refusal aside, and the agent's own connector may claim the
  -- job (0183, T-GOD03-05). The sentence is about an agent, so the act of a person does not carry it
  if p_operation = 'queue_inference' and 'inference:identity_unattested' = any(p_rule_codes) and is_service_user(p_holder) then
    v := v || 'The job needs an attested workstation. No attestation covers an agent. This act names inference:identity_unattested, so the agent''s own connector may claim the job. The job then runs with no attestation.' || E'\n';
  end if;
  if op.change = 'delete' then
    if jsonb_array_length(v_deps) = 0 then
      v := v || 'No other record depends on it.' || E'\n';
    else
      v := v || 'Also deleted, each named with its fingerprint:' || E'\n';
      for d in select x from jsonb_array_elements(v_deps) x loop
        v := v || '- ' || (d->>'kind') || ' ' || god_one_line(d->>'key') || ': ' || (d->>'sha256') || E'\n';
      end loop;
    end if;
    if jsonb_array_length(v_plan->'kept') > 0 then
      v := v || 'Kept, because another record still names it, each file with the records that keep it:' || E'\n';
      for d in select x from jsonb_array_elements(v_plan->'kept') x loop
        v := v || '- ' || (d->>'kind') || ' ' || god_one_line(d->>'key') || ': ' || (d->>'sha256') || ', kept by '
               || (select string_agg((k->>'kind') || ' ' || god_one_line(k->>'key'), ', ' order by e.n) from jsonb_array_elements(d->'kept_by') with ordinality e(k, n))
               || E'\n';
      end loop;
    end if;
  end if;

  v := v || E'\n' || '3. Can it be undone' || E'\n' || op.undo || E'\n';
  foreach c in array p_rule_codes loop
    v := v || '- ' || c || ': ' || (select rt.undo from god_rule_texts() rt where rt.code = c) || E'\n';
  end loop;

  -- who and what: the record kinds, and the people (the subject's project's current members, or the person the subject is); the
  -- installation and a job route are read from no table
  if p_kind in ('installation', 'job_route') then
    v_kinds := case when p_kind = 'installation' then array['installation'] else '{}'::text[] end;
  else
    v_row := god_subject_row(p_kind, p_id);
    v_project := case when p_kind = 'projects' then v_sid else try_uuid(v_row->>'project_id') end;
    v_kinds := array[p_kind] || coalesce((select array_agg(distinct x->>'kind' order by x->>'kind') from jsonb_array_elements(coalesce(v_deps, '[]'::jsonb)) x), '{}');
  end if;
  -- each kind in plain words (god.ts GOD_RECORD_KIND_NAMES); a kind without one is refused, never written by its table name
  select k into c from unnest(v_kinds) k where not (god_kind_names() ? k) limit 1;
  if c is not null then raise exception '[core:invariant] This would break an internal invariant of the records, which no act changes: the record kind % has no plain name in god_kind_names() (god.ts GOD_RECORD_KIND_NAMES)', c; end if;
  if v_project is not null then
    select 'the current members of the project ' || coalesce(god_quote(p.name), 'named') || ': '
           || coalesce((select string_agg(god_statement_label(m.user_id), ', ' order by god_statement_label(m.user_id))
                          from memberships m where m.project_id = v_project and m.effective_to is null), 'none') into v_people
      from projects p where p.id = v_project;
  elsif p_kind = 'users' then
    v_people := 'the person or identity named: ' || coalesce(god_statement_label(v_sid), 'unknown');
  end if;
  v := v || E'\n' || '4. Who and what it affects' || E'\n'
         || 'Records: ' || coalesce(nullif(array_to_string(array(select distinct god_kind_names()->>k collate "C" from unnest(v_kinds) k order by 1), ', '), ''),
                                    'those the scheduled job writes, as said above') || '.' || E'\n'
         || 'People: ' || coalesce(v_people, 'no project''s members; the installation as a whole') || '.' || E'\n';

  v := v || E'\n' || '5. What the record keeps' || E'\n'
         || 'One entry naming this act, the rules it sets aside, the approver, the holder (for an agent, also the person who granted it the role), the time, the subject by its fingerprint, and this statement with its fingerprint. It keeps no copy of the content.' || E'\n';
  if op.change in ('change', 'delete') then
    v := v || 'The entry also keeps the fingerprint of what was there before, and says that the act deleted the content.' || E'\n';
  end if;
  if op.change = 'delete' then
    v := v || 'What stays: copies already outside the database stay as they are, the backups made before, the mirror of stored files and the exports made before.' || E'\n';
    if p_kind = 'decisions' then v := v || 'The chained copy of this decision in the decision journal stays.' || E'\n'; end if;
  end if;
  return v;
end $function$;

-- The body of the schema snapshot of migration 0240. The change: the full standing statement is kept, and the answer gives it.
CREATE OR REPLACE FUNCTION public.grant_god(p_user uuid, p_standing_statement text, p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_statement text := god_standing_statement(p_standing_statement);
begin
  if p_channel is distinct from 'session' and not god_set_aside('god:session_only', 'users', p_user) then
    raise exception 'ERR_FORBIDDEN: [god:session_only] This act is done only in the organization owner''s signed-in browser session.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'grant_god', p_actor); if v_resp is not null then return v_resp; end if;
  if (p_actor is null or not is_org_admin(p_actor)) and not god_set_aside('god:not_owner', 'users', p_user) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  perform 1 from service_identities where user_id = p_user for share;         -- waits for a retirement in flight
  -- a user that does not exist is a fact; a person's grant with a statement and a retired identity are its own refusals, with god:
  -- codes never set aside (revision v0.26.7, DEC-399; DEC-385 S1)
  if not exists (select 1 from users where id = p_user) then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist: the standing statement goes with a grant to an agent or service identity' using errcode = 'P0001';
  end if;
  if not exists (select 1 from users where id = p_user and kind = 'service') then
    raise exception 'ERR_UNPROCESSABLE: [god:statement_not_for_person] A person is granted GOD without a standing statement; it goes with a grant to an agent or service identity. Detail: the standing statement goes with a grant to an agent or service identity; a person is granted GOD without it' using errcode = 'P0001';
  end if;
  if exists (select 1 from service_identities where user_id = p_user and retired_at is not null) then
    raise exception 'ERR_UNPROCESSABLE: [god:identity_retired] This agent or service identity is retired: it is not granted GOD, and no direction token is made for it. Detail: this service identity is retired' using errcode = 'P0001';
  end if;
  if v_statement is null then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  if length(v_statement) > 20000 then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the standing statement is at most 20000 characters, with the two risks that the application adds' using errcode = 'P0001'; end if;
  if exists (select 1 from god_holders where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into god_holders (user_id, granted_by, standing_statement, standing_statement_sha256)
      values (p_user, p_actor, v_statement, encode(sha256(convert_to(v_statement, 'UTF8')), 'hex')) returning id into v_id;
    perform god_holding_entry('grant', 'grant_god', p_user, p_actor, god_entry_approver(p_actor), 'god_holders', v_id, v_statement);
    v_resp := jsonb_build_object('status', 'granted', 'user_id', p_user, 'holder_id', v_id, 'standing_statement', v_statement,
                                 'standing_statement_sha256', encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'));
  end if;
  return log_and_return(p_request_id, 'grant_god', p_actor, v_resp);
end $function$;
