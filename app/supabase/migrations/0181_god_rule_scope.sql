-- CyberOS SDD - schema v0, part 181: the scope of a rule (T-GOD03-05; revision v0.29; DEC-422 option 2 under DEC-427; spec
-- SPEC v0.38 REQ-GOD-02, REQ-GOD-05, REQ-GOD-11, AC-GOD-04, AC-89; ADR-016 points 1a and 4; plan §24a and rows GOD-04 and 89).
-- Security-sensitive (access rules): reviewed at high effort. The number is provisional: it takes the next free number at merge.
--
-- (a) a person may hold a queuing act. propose_god_act and queue_inference no longer refuse a person with
--     god:queue_holder_not_identity, and the code leaves god_never_set_aside(). queue_inference sets the act's fields on the job
--     (queue_act_id, material_sha256) only for an agent or service identity. A person's job is a job like any other of theirs: a
--     paired workstation of that person claims it, and expire_jobs queues it again when its lease lapses (DEC-422 option 2).
--     The effect text of queue_inference in god_operations() and the statement's sentence for an unattested job name the holder
--     in place of "this agent".
-- (b) the set-aside counts in every project that the act names. god_set_aside_record no longer refuses a record because its
--     project is not the project of the act's subject. The record must still be the act's subject, or a row that the act's own
--     operation wrote and that the allow list binds to the subject. A record of another project that an operation names stays a
--     fact, answered as a missing one (DEC-436, spec REQ-GOD-05). So this migration does not change gate_override_rule: an
--     override of another project stays a fact that no act sets aside, because the task row and the specification do not agree
--     on it.
-- (c) the claim filter of an attested local job is a rule with a declared code, inference:identity_unattested, the code that
--     create_inference_request raises for the same rule (identity_job_unattested). The identity's claim takes such a job only
--     when the act that queued it names the code: the claim uses that act once, as a run_job act sets job:scheduler_only aside,
--     and it reads the code again from the used act. The statement of such an act says that the agent's own connector may claim
--     the job (god.ts GOD_STATEMENT_TEXT.queueUnattested).
-- (d) the remaining codes that are rules ask god_set_aside: with god:queue_holder_not_identity gone, the never list keeps only
--     the codes of the act's own mechanism, god_record_append_only, credential_expired, token_created_fixed, the cancel's code and
--     the status-form codes, which do not change.
-- Privileges: no grant changes. A patched function keeps its grants.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- a patch of one function: the anchor is found exactly p_count times, or the migration stops. Dropped at the end of this migration.
create function migration_0181_patch(p_fn text, p_old text, p_new text, p_count int default 1) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> p_count then
    raise exception '0181: anchor not found exactly % times in %: %', p_count, p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the never list, declared once (god.ts GOD_NEVER_SET_ASIDE and GOD_STATUS_NEVER_CODES): god:queue_holder_not_identity goes
create or replace function god_never_set_aside() returns table (code text)
language sql immutable set search_path = public as $$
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
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member'),
    -- T-AGT01-02: a stale request is never granted (REQ-INB-03)
    ('agent:request_stale')
$$;
revoke execute on function god_never_set_aside() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- (a) propose_god_act: a person may hold a queuing act
select migration_0181_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
$a$  -- only an agent or service identity queues its job by a GOD act (DEC-422). propose_god_act refuses the act of a person here.
  -- No act stays proposed.
  if p_operation = 'queue_inference' and not is_service_user(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:queue_holder_not_identity] Only an agent or service identity queues an AI job by a GOD act.' using errcode = 'P0001';
  end if;
$a$,
$a$  -- 0181 (T-GOD03-05; DEC-422 option 2, under DEC-427): a person may hold a queuing act, as an agent or service identity may
$a$);

-- (a) queue_inference: a person's job, with no act fields on it
select migration_0181_patch('queue_inference(uuid, uuid, text, text, uuid, uuid, uuid)',
$a$  -- only an agent or service identity queues its job by this act (DEC-422). A person makes the request as a member, with no act
  if not is_service_user(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:queue_holder_not_identity] Only an agent or service identity queues an AI job by a GOD act.' using errcode = 'P0001';
  end if;
$a$,
$a$  -- 0181 (T-GOD03-05; DEC-422 option 2, under DEC-427): a person may hold the act. Only the job of an agent or service identity
  -- gets the act's fields below. A person's job is a job like any other of theirs: a paired workstation of that person claims
  -- it, and expire_jobs queues it again when its lease lapses.
$a$);
select migration_0181_patch('queue_inference(uuid, uuid, text, text, uuid, uuid, uuid)',
$a$  if v_resp->>'status' = 'queued'
     and not exists$a$,
$a$  if v_resp->>'status' = 'queued' and is_service_user(p_actor)
     and not exists$a$);

-- (a) the effect text of queue_inference names the holder (god.ts GOD_OPERATIONS.queue_inference.effect)
select migration_0181_patch('god_operations()',
$a$'Queues an AI job for this agent. The job is for the clarification conversation named as the subject. It runs on the AI profile named in the inputs. For a local job, the agent''s own workstation connector receives the content of the draft versions listed below when it claims the job. For a job on a cloud profile, the server sends that content to the profile''s provider. The project stores the result of the job as a proposal that names this agent. This act does not apply the proposal. The job lives ten minutes from the application of the act, as each job does.'$a$,
$a$'Queues an AI job for the holder of this act. The job is for the clarification conversation named as the subject. It runs on the AI profile named in the inputs. For a local job of an agent, the agent''s own workstation connector receives the content of the draft versions listed below when it claims the job. A local job of a person goes to a paired workstation of that person, as each job of theirs does. For a job on a cloud profile, the server sends that content to the profile''s provider. The project stores the result of the job as a proposal that names the holder. This act does not apply the proposal. The job lives ten minutes from the application of the act, as each job does.'$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- (b) god_set_aside_record: the set-aside counts in every project that the act names
-- the use of the project goes first, so each patched text compiles
select migration_0181_patch('god_set_aside_record(text, text, uuid)',
$a$  v_project := god_subject_project(p_kind, p_id::text);
  if v_project is not null and v_project is distinct from a.subject_project then return false; end if;
$a$,
$a$$a$);
select migration_0181_patch('god_set_aside_record(text, text, uuid)',
$a$-- binds it to the subject (review of 71a615c0f, M1). A record in a project must also be in the project of the subject.
declare a god_acts; v_project uuid; v_request text;$a$,
$a$-- binds it to the subject (review of 71a615c0f, M1). The project of the record does not matter: the set-aside counts in every
-- project that the act names (0181, T-GOD03-05; DEC-427), and the record is the subject or a row that the act's own operation wrote.
declare a god_acts; v_request text;$a$);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- (c) the identity's claim: the claim filter of an attested local job is the rule inference:identity_unattested
select migration_0181_patch('connector_claim(uuid)',
$a$declare v_job record; v_claim uuid := gen_random_uuid(); v_unusable boolean := false; v_text text;$a$,
$a$declare v_job record; v_claim uuid := gen_random_uuid(); v_unusable boolean := false; v_text text; v_codes text[];$a$);
select migration_0181_patch('connector_claim(uuid)',
$a$      and not identity_job_unattested(j.profile_id)                                         -- no attestation covers an identity (REQ-AI-14)
$a$,
$a$      -- no attestation covers an identity (REQ-AI-14). 0181 (T-GOD03-05): this is the rule inference:identity_unattested. The act
      -- that queued the job sets it aside when it names the code: the claim below uses that act once, as a run_job act sets
      -- job:scheduler_only aside, and reads the code again from the used act
      and (not identity_job_unattested(j.profile_id)
           or exists (select 1 from god_acts a where a.id = j.queue_act_id and 'inference:identity_unattested' = any(a.rule_codes)))
$a$);
select migration_0181_patch('connector_claim(uuid)',
$a$    perform use_god_act(v_job.queue_act_id, 'queue_inference', 'conversations', v_job.conversation_id::text, p_actor);
  exception when raise_exception then
    if position('[god:act_not_usable]' in sqlerrm) = 0 then raise; end if;
    v_unusable := true;
  end;
$a$,
$a$    v_codes := use_god_act(v_job.queue_act_id, 'queue_inference', 'conversations', v_job.conversation_id::text, p_actor);
  exception when raise_exception then
    if position('[god:act_not_usable]' in sqlerrm) = 0 then raise; end if;
    v_unusable := true;
  end;
  -- the claim filter's code, read from the act as it was used (0181): an act that does not name it hands out nothing, as an act
  -- that cannot be used
  if not v_unusable and identity_job_unattested(v_job.profile_id) and not coalesce('inference:identity_unattested' = any(v_codes), false) then
    perform set_config('cyberos.god_act', '', true);
    v_unusable := true;
  end if;
$a$);

-- (c) the statement of an identity's queuing act that names the code: the agent's own connector may claim the job
-- (god.ts GOD_STATEMENT_TEXT.queueUnattested)
select migration_0181_patch('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
$a$  -- an identity's local job that needs an attestation: the act sets the refusal aside, and no connector claims the job
  if p_operation = 'queue_inference' and 'inference:identity_unattested' = any(p_rule_codes) then
    v := v || 'The job needs an attested workstation, and no attestation covers an agent: no connector claims it, so it waits unclaimed and expires.' || E'\n';$a$,
$a$  -- an identity's local job that needs an attestation: the act sets the refusal aside, and the agent's own connector may claim the
  -- job (0181, T-GOD03-05). The sentence is about an agent, so the act of a person does not carry it
  if p_operation = 'queue_inference' and 'inference:identity_unattested' = any(p_rule_codes) and is_service_user(p_holder) then
    v := v || 'The job needs an attested workstation, and no attestation covers an agent. This act names inference:identity_unattested, so the agent''s own connector may claim the job. The job then runs with no attestation.' || E'\n';$a$);

drop function migration_0181_patch(text, text, text, int);
