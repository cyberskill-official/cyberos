-- CyberOS SDD - schema v0, part 150: setting rules aside, the path (T-GOD02-04a; revision v0.26.5, DEC-385, DEC-386, DEC-387 and
-- DEC-388; spec section 26 REQ-GOD-05, REQ-GOD-09, AC-GOD-05 (the job routes' and the pairing act's cases), AC-88 overrides part and
-- AC-89 declaration, operations and scan part; ADR-016 points 1a, 3 and 4; plan section 6 rows GOD-05, 88 and 89; DEC-370 B1;
-- DEC-368). The number is provisional: it is taken as the next free one at merge (tasks section 34). It depends on 0146 to 0149, on
-- maintenance_guard as 0061 left it, on create_project, create_pairing_code and pair_device as the snapshot holds them (0135 and
-- 0147), on record_export_run (0092) and record_mirror_parity (0089), and on owner_never_service (0147).
--
-- god_rule_texts        every rule code a GOD act names, with its sentence and undo note (god.ts godRuleCodes, tested equal): the
--                       codes of 0148, `core:maintenance` (a fixed text: a restore may be in progress, and a write during a window
--                       can be lost or overwritten by it, so a window opening or ending does not change a statement; DEC-386), and
--                       the route codes `connector:pair_person_only`, `job:scheduler_only` and `inference:identity_unattested`.
-- god_not_a_rule_codes  the raises declared not a rule (god.ts GOD_NOT_A_RULE_CODES): a record that does not exist, an input of the
--                       wrong shape, the internal invariants. One code per kind, qualified by the module that owns the raising
--                       function or table (REQ-GOD-11; review round 3, Stephen's answer): core: for the core's, sdd: for SDD's.
--                       No act names one; god_set_aside answers no for each.
-- god_set_aside         yes only for the act applying in the current transaction (cyberos.god_act, state applying, applying_txid
--                       txid_current()) whose rule codes contain the code and whose subject is the one named; no for the codes
--                       never set aside and the not-a-rule codes (REQ-GOD-05). Granted to no role: the guards call it.
-- maintenance_guard     refuses `ERR_MAINTENANCE: [core:maintenance] <sentence> Recovery in progress since ...` (503) under its ROW
--                       SHARE lock on maintenance_windows, unless god_set_aside('core:maintenance') answers yes for the applying
--                       act's own subject (DEC-386).
-- god_log_and_return    the act functions' request log, written without maintenance_guard (log_and_return calls it): an act naming
--                       core:maintenance applied during a window logs its answer; granted to no role.
-- the act functions     propose_god_act, approve_god_act, cancel_god_act and use_god_act, and create_direction_token, call no
--                       maintenance_guard on entry and log through god_log_and_return. During an open window approve_god_act,
--                       propose_god_act for an unattended identity's act (applied at once) and use_god_act refuse an act that does
--                       not name core:maintenance with maintenance_guard's own refusal, writing nothing and leaving the act as it
--                       was: after any replay, for approval after the approver check and the fingerprint check (both
--                       god:statement_not_approved), for an unattended proposal after the holder check, for use after the act is
--                       matched by a select ... for update with the conditional update's conditions, and before any write, the
--                       stale update included. Proposing an act not applied at once, cancelling and making a direction token stay
--                       open (DEC-387).
-- god_operations        every function granted to service_role that a route calls, but those declared outside (god.ts
--                       GOD_OPERATIONS and GOD_OUTSIDE_OPERATIONS, tested by the route scan), with the subject kind each names
--                       (DEC-385 S2). Its columns are 0148's; an operation's fn and id_arg may be null (run_job runs no function;
--                       create_project and the other operations on the installation or on the actor's own record take no id).
--                       grant_god and revoke_god leave it.
-- god_operation_extras  per operation, the records its effect depends on (`reads`, parameter to kind) and the arguments it always
--                       passes (`fixed`, a per-kind operation of one function).
-- operation_input       an act's inputs (its arguments) and each read record named with its content digest, computed at proposal
--                       and again at approval: a difference makes the act stale.
-- installation          the subject of an operation that creates a record in no other record: kind `installation`, id
--                       00000000-0000-0000-0000-000000000000, looked up in no table, its digest that of operation_input, named "the
--                       installation" in god_kind_names() (the one kind that names no table) and in the statement with no id
--                       printed, recorded with no subject id in the entry.
-- job_route             run_job's subject: the route's path, its digest sha256(path), its effect from god_job_routes(); the entry
--                       records the path as its subject id, god_record.subject_id being text from here (questions batch 5
--                       clarification A1; the entry digest unchanged: a uuid and its text are the same JSON string).
-- god_delete            refused on the installation and a job route, which are no record.
-- god_run_operation     passes no id argument for an operation that takes none, the fixed arguments, and p_request_id only to a
--                       function that has it; run_job runs nothing. An operation answering {status: 'refused'} is raised in its
--                       ERR_ form before any entry, so the act stays proposed and the record gains nothing (spec section 6).
-- lock order            approve_god_act and use_god_act take the GOD record's lock and then, through maintenance_guard, ROW SHARE on
--                       maintenance_windows; connector_claim's p_actor overload takes ROW SHARE first (its guard is its first
--                       statement) and the GOD record's lock later, through use_god_act. The approved order forces both: the
--                       GOD record's lock comes first wherever an act's state is read (ADR-016 point 3), and the window check
--                       comes after the approver's checks (DEC-387), while connector_claim keeps its guard first (DEC-126).
--                       ROW SHARE conflicts only with set_maintenance's EXCLUSIVE lock, which takes no GOD record lock; a cycle
--                       needs set_maintenance queued between the two, and Postgres then ends one transaction with a deadlock
--                       error, rolling it back whole: nothing is written, and the caller retries.
-- pairing               pairing_codes.god_act_id, recorded by create_pairing_code inside an act on it; pair_device uses that act
--                       once at redemption (use_god_act, its holder the caller, the code's owner the subject), skipping
--                       maintenance_guard when the act names core:maintenance, checking pair_person_only before the owner's
--                       admission (now `[core:not_admitted]`) and skipping only the refusals whose codes the act names. It and the
--                       job gate are the two declared exceptions: neither calls god_set_aside.
-- started_by            export_runs and mirror_parity_runs record the identity that started a run under a run_job act (null for the
--                       scheduler), read from the run's report and checked to be an identity's user.
-- owner_never_service   raises `[god:not_owner]` (DEC-370 B1), a code never set aside: no GOD act makes an identity S.
-- create_project        its owner guard and its approver's admission (`[core:not_admitted]`) pass the installation to god_set_aside;
--                       an approver that does not exist is `[core:record_missing]`, not a rule; both keep the answer 422.
-- Privileges: every new function revoked from PUBLIC, anon, authenticated and service_role, but those the routes call as before.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the rule codes, the raises declared not a rule, and the one question a guard asks
create or replace function god_rule_texts() returns table (code text, sentence text, undo text)
language sql immutable set search_path = public as $$
  values
    ('C-10', 'Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-11', 'When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-12', 'Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-26', 'A consequential action needs an authorization for that action.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-06-membership', 'This needs an admitted member of the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_missing', 'No independent review of this exact subject is recorded.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_subject', 'The independent review does not name this subject''s current fingerprint.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_incomplete', 'Every field of an independent review must be filled, with its report uploaded and verified for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_names_actor', 'The independent reviewer''s identity names you; an independent review is by someone else.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:not_one_person_case', 'This is only for a package whose case is one person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:other_person_not_member', 'The other counted person must review this subject, and they are not a current member.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:no_evidence_reviewer', 'No evidence reviewer is designated for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:assessor_not_allowed', 'The case of this package does not allow this person to record its assessments.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:proof_not_allowed', 'The case of this package does not allow this person to record the regeneration proof.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:removal_lowers_case', 'This removal would lower the case the project''s current members make.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:not_owner', 'Only the organization owner may do this: turn "Require full separation" on or off, or remove a member on the organization screen.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:module_off', 'This module is off on this installation.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:not_owner', 'Only the organization owner switches a module on or off.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:stream_not_permitted', 'The module declaration permits this reader to read no module''s events.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_owner', 'Only the organization owner does this.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_admitted', 'Only an admitted person does this.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:maintenance', 'A write is refused while a maintenance window is open: a restore may be in progress, and a write made during the window can be lost or overwritten by it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('connector:pair_person_only', 'Only a person pairs a workstation; an agent or service identity is its own connector.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('job:scheduler_only', 'Only the scheduler runs a scheduled job.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('inference:identity_unattested', 'A job that needs an attested workstation never runs on an agent or service identity.', 'What the act lets through stays recorded; this act does not undo it.')
$$;
revoke execute on function god_rule_texts() from public, anon, authenticated, service_role;

create or replace function god_not_a_rule_codes() returns table (code text, sentence text)
language sql immutable set search_path = public as $$
  values
    ('core:record_missing', 'The record named does not exist.'),
    ('core:input_shape', 'An input is not of the shape the operation takes.'),
    ('core:invariant', 'This would break an internal invariant of the records, which no act changes.'),
    ('sdd:record_missing', 'The record named does not exist.'),
    ('sdd:input_shape', 'An input is not of the shape the operation takes.'),
    ('sdd:invariant', 'This would break an internal invariant of the records, which no act changes.')
$$;
revoke execute on function god_not_a_rule_codes() from public, anon, authenticated, service_role;

create or replace function god_set_aside(p_code text, p_kind text, p_id text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_act uuid := try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
begin
  if v_act is null or p_code is null or p_kind is null or p_id is null
     or p_code in ('god:not_owner', 'god:statement_not_approved', 'god:god_record_append_only')
     or exists (select 1 from god_not_a_rule_codes() n where n.code = p_code) then
    return false;
  end if;
  return exists (select 1 from god_acts a
                  where a.id = v_act and a.state = 'applying' and a.applying_txid = txid_current()
                    and p_code = any(a.rule_codes) and a.subject_kind = p_kind and a.subject_id = p_id);
end $$;
revoke execute on function god_set_aside(text, text, text) from public, anon, authenticated, service_role;

create or replace function god_set_aside(p_code text, p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select god_set_aside(p_code, p_kind, p_id::text)
$$;
revoke execute on function god_set_aside(text, text, uuid) from public, anon, authenticated, service_role;

-- the maintenance window's refusal, a rule refusal with its code; an act applying in this transaction that names core:maintenance
-- for its own subject passes it (DEC-386)
create or replace function maintenance_guard() returns void
language plpgsql security definer set search_path = public as $$
declare w record; a god_acts;
begin
  -- ROW SHARE until the caller's transaction ends: set_maintenance's EXCLUSIVE lock waits for this write to finish.
  lock table maintenance_windows in row share mode;
  select started_at into w from maintenance_windows where ended_at is null;
  if found then
    select * into a from god_acts where id = try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
    if found and god_set_aside('core:maintenance', a.subject_kind, a.subject_id) then return; end if;
    raise exception 'ERR_MAINTENANCE: [core:maintenance] A write is refused while a maintenance window is open: a restore may be in progress, and a write made during the window can be lost or overwritten by it. Recovery in progress since %. The system is read-only until the organization owner ends it.',
      to_char(w.started_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') using errcode = 'P0001';
  end if;
end $$;
revoke execute on function maintenance_guard() from public, anon, authenticated;
grant execute on function maintenance_guard() to service_role;

create or replace function god_log_and_return(p_request_id uuid, p_op text, p_actor uuid, p_resp jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, p_op, p_actor, p_resp);
  return p_resp;
end $$;
revoke execute on function god_log_and_return(uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the operations, their extras and the job routes (god.ts GOD_OPERATIONS and GOD_JOB_ROUTES, tested equal)
create or replace function god_operations()
returns table (name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
language sql immutable set search_path = public as $$
  values
    ('add_catalog_profile', 'add_catalog_profile', 'installation', null, null, 'none',
     'Adds an AI profile to the installation''s catalog, with the inputs below, not yet enabled.',
     'It is not undone by this act: the organization owner disables the profile, as a new record; this one stays.'),
    ('add_member', 'add_member', 'projects', 'p_project', null, 'none',
     'Adds the person named in the inputs as a member of the project named as the subject.',
     'It is not undone by this act: the member is removed later, as a new record; this one stays.'),
    ('admit_user', 'admit_user', 'users', 'p_user', null, 'change',
     'Admits the person named as the subject, under the address given in the inputs.',
     'The record changes in place: the admission is ended by ending it on the Organization screen; the GOD record keeps the fingerprint of what was there before.'),
    ('answer_question', 'answer_question', 'questions', 'p_question', null, 'none',
     'Records the answer below to the clarification question named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('apply_adapter_migration', 'apply_adapter_migration', 'projects', 'p_project', null, 'none',
     'Upgrades the project''s toolkit export, named in the inputs, to the version given, in the project named as the subject.',
     'It is not undone by this act: the upgrade is rolled back, as a new record; this one stays.'),
    ('apply_proposal', 'apply_proposal', 'proposals', 'p_proposal', null, 'change',
     'Applies the proposal named as the subject to its draft, with the content below, as a new draft version.',
     'The record changes in place: the draft keeps every earlier version, and a later save puts other content back; the GOD record keeps the fingerprint of what was there before.'),
    ('appoint_approver', 'appoint_approver', 'projects', 'p_project', null, 'none',
     'Makes the person named in the inputs the approver of the project named as the subject, ending the current approver''s assignment.',
     'It is not undone by this act: another approver is appointed, as a new record; this one stays.'),
    ('ask_question', 'ask_question', 'conversations', 'p_conversation', null, 'none',
     'Adds the question below to the clarification conversation named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('authorize_object_access', 'authorize_object_access', 'projects', 'p_project', null, 'none',
     'Lets the stored file named in the inputs, of the project named as the subject, be read, and records the read.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('bind_attachment', 'bind_attachment', 'object_uploads', 'p_upload', null, 'change',
     'Attaches the stored file of the upload named as the subject, after its size and fingerprint are verified.',
     'The record changes in place: the upload stays bound; the GOD record keeps the fingerprint of what was there before.'),
    ('cancel_inference_job', 'cancel_inference_job', 'inference_jobs', 'p_job', null, 'change',
     'Cancels the AI job named as the subject.',
     'The record changes in place: a cancelled job does not run again; a new request queues a new job; the GOD record keeps the fingerprint of what was there before.'),
    ('cancel_owner_recovery', 'cancel_owner_recovery', 'installation', null, null, 'none',
     'Cancels the pending recovery of the organization owner, named in the inputs by its decision.',
     'It is not undone by this act: a new recovery is started, as a new record; this one stays.'),
    ('create_draft', 'create_draft', 'projects', 'p_project', null, 'none',
     'Creates a draft with the title below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_generation_contract', 'create_generation_contract', 'projects', 'p_project', null, 'none',
     'Freezes a generation contract with the inputs below for the revision named in them, in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_inference_request', 'create_inference_request', 'conversations', 'p_conversation', null, 'none',
     'Queues an AI job for the clarification conversation named as the subject, on the AI profile named in the inputs.',
     'It is not undone by this act: the job is cancelled before it runs, as a new record; this one stays.'),
    ('create_package', 'create_package', 'projects', 'p_project', null, 'none',
     'Creates a package with the title below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_pairing_code', 'create_pairing_code', 'users', null, null, 'none',
     'Issues a pairing code for a workstation of the person or identity named as the subject, valid for ten minutes and redeemed once.',
     'It is not undone by this act: an unused code expires after ten minutes, and a workstation paired with it is revoked on its own.'),
    ('create_project', 'create_project', 'installation', null, null, 'none',
     'Creates a project with the name below on the installation, its approver the person named in the inputs.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_revision', 'create_revision', 'packages', 'p_package', null, 'none',
     'Creates a revision with the content below in the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('declare_contribution', 'declare_contribution', 'package_revisions', 'p_revision', null, 'none',
     'Declares the contribution below to the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('deselect_context', 'deselect_context', 'context_selections', 'p_selection', null, 'change',
     'Removes the selected context named as the subject from its conversation.',
     'The record changes in place: the context is selected again by a new selection; the GOD record keeps the fingerprint of what was there before.'),
    ('designate_evidence_reviewer', 'designate_evidence_reviewer', 'projects', 'p_project', null, 'none',
     'Designates the person named in the inputs as the evidence reviewer of the project named as the subject.',
     'It is not undone by this act: another evidence reviewer is designated, as a new record; this one stays.'),
    ('discard_proposal', 'discard_proposal', 'proposals', 'p_proposal', null, 'change',
     'Discards the proposal named as the subject, so it is never applied.',
     'The record changes in place: a discarded proposal is not applied again; the GOD record keeps the fingerprint of what was there before.'),
    ('end_admission', 'end_admission', 'users', 'p_user', null, 'change',
     'Ends the admission of the person named as the subject, with the reason below, and ends their memberships and roles.',
     'The record changes in place: the person is admitted again on the Organization screen; the GOD record keeps the fingerprint of what was there before.'),
    ('export_project_archive', 'export_project_archive', 'projects', 'p_project', null, 'none',
     'Exports the complete archive of the project named as the subject.',
     'It cannot be undone: the archive made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_review_bundle_delivery', 'export_review_bundle', 'submissions', 'p_subject', null, 'none',
     'Exports the review bundle of the delivered version named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_review_bundle_revision', 'export_review_bundle', 'package_revisions', 'p_subject', null, 'none',
     'Exports the review bundle of the revision named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_task_bundle', 'export_task_bundle', 'package_revisions', 'p_revision', null, 'none',
     'Exports the task bundle of the tasks named below, of the revision named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('gate1_approve', 'gate1_approve', 'package_revisions', 'p_revision', null, 'none',
     'Records the Gate 1 approval of the revision named as the subject.',
     'A recorded verdict is never changed; it is not undone, and only a later act can add to the record.'),
    ('gate2_accept', 'gate2_accept', 'submissions', 'p_submission', null, 'none',
     'Records the delivery acceptance of the delivered version named as the subject.',
     'A recorded verdict is never changed; it is not undone, and only a later act can add to the record.'),
    ('god_delete', 'god_delete', null, 'p_id', 'p_kind', 'delete',
     'Deletes the subject record and every record listed below that depends on it.',
     'It cannot be undone in the application: the GOD record keeps only fingerprints, so the content comes back only by restoring a backup made before the act.'),
    ('import_project_archive', 'import_project_archive', 'projects', 'p_project', null, 'none',
     'Imports the archive below into the project named as the subject, mapping the people as given.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('mark_ready', 'mark_ready', 'package_revisions', 'p_revision', null, 'change',
     'Marks the revision named as the subject ready for Gate 1.',
     'The record changes in place: a ready revision is superseded only by a new revision; the GOD record keeps the fingerprint of what was there before.'),
    ('propose', 'propose', 'conversations', 'p_conversation', null, 'none',
     'Stores the content below as a proposal in the clarification conversation named as the subject, never applied by this act.',
     'It is not undone by this act: the proposal is discarded, as a new record; this one stays.'),
    ('raise_finding', 'raise_finding', 'submissions', 'p_submission', null, 'none',
     'Raises the finding below against the delivered version named as the subject.',
     'It is not undone by this act: the finding is resolved, as a new record; this one stays.'),
    ('reconcile_capability', 'reconcile_capability', 'projects', 'p_project', null, 'none',
     'Records the capability reconciliation below in the project named as the subject, naming the accepted delivered version given.',
     'It is not undone by this act: a later reconciliation of the capability is recorded, as a new record; this one stays.'),
    ('record_assessment', 'record_assessment', 'submissions', 'p_submission', null, 'none',
     'Records the evidence assessment below of the delivered version named as the subject.',
     'It is not undone by this act: a later assessment of the criterion is recorded, as a new record; this one stays.'),
    ('record_assumption', 'record_assumption', 'conversations', 'p_conversation', null, 'none',
     'Records the assumption below in the clarification conversation named as the subject.',
     'It is not undone by this act: its status is set, as a new record; this one stays.'),
    ('record_attestation', 'record_attestation', 'devices', 'p_device', null, 'none',
     'Records the confirmation below of the workstation named as the subject.',
     'It is not undone by this act: the confirmation is revoked, as a new record; this one stays.'),
    ('record_coverage_unit', 'record_coverage_unit', 'projects', 'p_project', null, 'none',
     'Records the source coverage unit below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_handoff', 'record_handoff', 'package_revisions', 'p_revision', null, 'none',
     'Records a handoff for a coding agent of the tasks below, of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_independent_review_delivery', 'record_independent_review', 'submissions', 'p_subject', null, 'none',
     'Records the independent review below of the delivered version named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_independent_review_revision', 'record_independent_review', 'package_revisions', 'p_subject', null, 'none',
     'Records the independent review below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_lesson', 'record_lesson', 'projects', 'p_project', null, 'none',
     'Records the lesson below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_migration_dry_run', 'record_migration_dry_run', 'projects', 'p_project', null, 'none',
     'Records the trial run below of a toolkit export upgrade in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_override', 'record_override', 'projects', 'p_project', null, 'none',
     'Records an override of the rule named below on the revision or delivered version named in the inputs, in the project named as the subject.',
     'A recorded override is never changed or deleted; it cannot be undone, and the record keeps it with its rationale.'),
    ('record_projection', 'record_projection', 'package_revisions', 'p_revision', null, 'none',
     'Records the toolkit export below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_proof', 'record_proof', 'run_manifests', 'p_run', null, 'none',
     'Records the regeneration proof below for the run named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_release', 'record_release', 'projects', 'p_project', null, 'none',
     'Records the release below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_review', 'record_review', 'package_revisions', 'p_revision', null, 'none',
     'Records the review below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_run_manifest', 'record_run_manifest', 'generation_contracts', 'p_contract', null, 'none',
     'Records the run manifest below under the generation contract named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_submission_review', 'record_submission_review', 'submissions', 'p_submission', null, 'none',
     'Records the review below of the delivered version named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('register_service_identity', 'register_service_identity', 'installation', null, null, 'none',
     'Registers the agent identity below on the installation and issues its credential.',
     'It is not undone by this act: the identity is retired, as a new record; this one stays.'),
    ('remove_member', 'remove_member', 'projects', 'p_project', null, 'none',
     'Ends the membership of the person named in the inputs in the project named as the subject.',
     'It is not undone by this act: the person is added again, as a new record; this one stays.'),
    ('remove_member_by_owner', 'remove_member_by_owner', 'projects', 'p_project', null, 'none',
     'Ends, as the organization owner, the membership of the person named in the inputs in the project named as the subject.',
     'It is not undone by this act: the person is added again, as a new record; this one stays.'),
    ('remove_provider_key', 'remove_provider_key', 'profiles', 'p_profile', null, 'none',
     'Removes the AI key named in the inputs from the AI profile named as the subject.',
     'It is not undone by this act: a key is saved again, as a new record; this one stays.'),
    ('report_progress', 'report_progress', 'packages', 'p_package', null, 'none',
     'Records the progress report below in the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('resolve_finding', 'resolve_finding', 'findings', 'p_finding', null, 'none',
     'Records the resolution below of the finding named as the subject.',
     'It is not undone by this act: the finding is reopened, as a new record; this one stays.'),
    ('resolve_review_finding', 'resolve_review_finding', 'reviews', 'p_review', null, 'none',
     'Records the resolution below of a finding of the review named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('retire_service_identity', 'retire_service_identity', 'service_identities', 'p_identity', null, 'change',
     'Retires the agent identity named as the subject, ending its credential and any GOD holding.',
     'The record changes in place: a retired identity is not brought back; a new identity is registered; the GOD record keeps the fingerprint of what was there before.'),
    ('revoke_attestation', 'revoke_attestation', 'device_attestations', 'p_attestation', null, 'change',
     'Revokes the workstation confirmation named as the subject.',
     'The record changes in place: the workstation is confirmed again by a new confirmation; the GOD record keeps the fingerprint of what was there before.'),
    ('revoke_device', 'revoke_device', 'devices', 'p_device', null, 'change',
     'Revokes the workstation named as the subject, so its token is refused.',
     'The record changes in place: the workstation is paired again as a new one; the GOD record keeps the fingerprint of what was there before.'),
    ('rollback_adapter_migration', 'rollback_adapter_migration', 'projects', 'p_project', null, 'none',
     'Rolls back the latest toolkit export upgrade named in the inputs, in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('rotate_service_credential', 'rotate_service_credential', 'service_identities', 'p_identity', null, 'change',
     'Ends the credential of the agent identity named as the subject and issues a new one.',
     'The record changes in place: the ended credential is never accepted again; the GOD record keeps the fingerprint of what was there before.'),
    ('run_job', null, 'job_route', null, null, 'none',
     'Lets the agent run the scheduled job named as the subject once, within fifteen minutes of the approval.',
     'A run cannot be undone: what the job sends or writes stays sent or written.'),
    ('save_draft', 'save_draft', 'drafts', 'p_draft', null, 'change',
     'Saves the content below as a new version of the draft named as the subject.',
     'The record changes in place: the draft keeps every earlier version, and a later save puts other content back; the GOD record keeps the fingerprint of what was there before.'),
    ('save_provider_key', 'save_provider_key', 'profiles', 'p_profile', null, 'none',
     'Saves the AI key below for the AI profile named as the subject.',
     'It is not undone by this act: the key is removed, as a new record; this one stays.'),
    ('select_context', 'select_context', 'conversations', 'p_conversation', null, 'none',
     'Selects the context named below for the clarification conversation named as the subject.',
     'It is not undone by this act: the context is removed, as a new record; this one stays.'),
    ('select_project_profile', 'select_project_profile', 'projects', 'p_project', null, 'none',
     'Selects or deselects, as given, the AI profile named in the inputs for the project named as the subject.',
     'It is not undone by this act: the selection is changed again, as a new record; this one stays.'),
    ('set_adapter_config', 'set_adapter_config', 'projects', 'p_project', null, 'none',
     'Sets the toolkit export settings below for the project named as the subject.',
     'It is not undone by this act: the settings are set again, as a new record; this one stays.'),
    ('set_ai_pause', 'set_ai_pause', 'projects', 'p_project', null, 'none',
     'Pauses or resumes, as given, AI work in the project named as the subject.',
     'It is not undone by this act: it is paused or resumed again, as a new record; this one stays.'),
    ('set_assumption_status', 'set_assumption_status', 'assumptions', 'p_assumption', null, 'change',
     'Sets the status below on the assumption named as the subject.',
     'The record changes in place: the status is set again; the GOD record keeps the fingerprint of what was there before.'),
    ('set_authorization', 'set_authorization', 'packages', 'p_package', null, 'none',
     'Sets the external work setting of the package named as the subject to the state below.',
     'It is not undone by this act: the setting is changed again, as a new record; this one stays.'),
    ('set_full_separation', 'set_full_separation', 'installation', null, null, 'none',
     'Turns "Require full separation" on or off for the installation, as given.',
     'It is not undone by this act: it is turned the other way, as a new record; this one stays.'),
    ('set_maintenance', 'set_maintenance', 'installation', null, null, 'none',
     'Starts or ends the installation''s maintenance window, as given, with the reason below.',
     'It is not undone by this act: the window is ended or started again, as a new record; this one stays.'),
    ('set_member_keys', 'set_member_keys', 'profiles', 'p_profile', null, 'none',
     'Allows or stops members'' own AI keys for the AI profile named as the subject, as given.',
     'It is not undone by this act: it is changed again, as a new record; this one stays.'),
    ('set_module_state', 'set_module_state', 'installation', null, null, 'none',
     'Switches the module named below on or off on the installation, as given.',
     'It is not undone by this act: it is switched the other way, as a new record; this one stays.'),
    ('set_notice_setting', 'set_notice_setting', 'users', null, null, 'none',
     'Turns the email notices of the person or identity named as the subject on or off, as given.',
     'It is not undone by this act: it is turned the other way, as a new record; this one stays.'),
    ('set_profile_enabled', 'set_profile_enabled', 'profiles', 'p_profile', null, 'none',
     'Enables or disables, as given, the AI profile named as the subject.',
     'It is not undone by this act: it is enabled or disabled again, as a new record; this one stays.'),
    ('stage_attachment', 'stage_attachment', 'projects', 'p_project', null, 'none',
     'Stages an upload of the stored file described below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('start_conversation', 'start_conversation', 'projects', 'p_project', null, 'none',
     'Starts a clarification conversation with the intent below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('submit_delivery', 'submit_delivery', 'packages', 'p_package', null, 'none',
     'Submits the delivered version below for the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.')
$$;
revoke execute on function god_operations() from public, anon, authenticated, service_role;

create or replace function god_operation_extras() returns table (name text, reads jsonb, fixed jsonb)
language sql immutable set search_path = public as $$
  values
    ('create_generation_contract', '{"p_revision":"package_revisions"}'::jsonb, '{}'::jsonb),
    ('create_inference_request', '{"p_profile":"profiles"}'::jsonb, '{}'::jsonb),
    ('export_review_bundle_delivery', '{}'::jsonb, '{"p_kind":"delivery"}'::jsonb),
    ('export_review_bundle_revision', '{}'::jsonb, '{"p_kind":"revision"}'::jsonb),
    ('reconcile_capability', '{"p_accepted_submission":"submissions"}'::jsonb, '{}'::jsonb),
    ('record_independent_review_delivery', '{}'::jsonb, '{"p_kind":"delivery"}'::jsonb),
    ('record_independent_review_revision', '{}'::jsonb, '{"p_kind":"revision"}'::jsonb)
$$;
revoke execute on function god_operation_extras() from public, anon, authenticated, service_role;

create or replace function god_job_routes() returns table (path text, maintenance boolean, effect text)
language sql immutable set search_path = public as $$
  values
    ('/api/v1/cron/export', true, 'Writes the installation''s scheduled logical export to the export store, kept as an export run; nothing in the records changes but the run''s row.'),
    ('/api/v1/cron/inference', true, 'Sends the queued cloud AI requests that are due to their providers, at the providers'' cost to the installation, and stores their results.'),
    ('/api/v1/cron/mirror', true, 'Copies the stored files not yet mirrored to the mirror store and compares the two, kept as a mirror comparison run.'),
    ('/api/v1/cron/notices', true, 'Sends the email notices that are due to the people they name.'),
    ('/api/v1/ops/health-check', false, 'Checks the installation''s health and sends an alert for each check that fails or a window left open.'),
    ('/api/v1/ops/journal-check', false, 'Checks the decision journal''s chain against its kept heads and sends an alert if it is broken.'),
    ('/api/v1/ops/god-check', false, 'Checks the GOD record''s chain and its kept exports and sends an alert if either is broken.')
$$;
revoke execute on function god_job_routes() from public, anon, authenticated, service_role;

create or replace function god_kind_names() returns jsonb
language sql immutable set search_path = public as $$
  select '{
    "adapter_configs": "toolkit export settings",
    "adapter_migrations": "toolkit export upgrades",
    "allowance_reservations": "AI allowance reservations",
    "answers": "answers to clarification questions",
    "approver_assignments": "approver assignments",
    "assessments": "evidence assessments",
    "assumptions": "assumptions",
    "authorizations": "external work settings",
    "bootstrap_loads": "starting record imports",
    "bootstrap_provenance": "origins of imported starting records",
    "capability_reconciliations": "capability reconciliations",
    "context_selections": "selected context",
    "contributions": "contributions",
    "conversations": "clarification conversations",
    "coverage_units": "source coverage units",
    "decisions": "decisions",
    "deliveries": "deliveries",
    "device_attestations": "workstation confirmations",
    "devices": "workstations",
    "draft_versions": "draft versions",
    "drafts": "drafts",
    "evidence_items": "evidence items",
    "evidence_reviewer_designations": "evidence reviewer designations",
    "export_files": "kept export files",
    "export_runs": "export runs",
    "exports": "exports",
    "finding_resolutions": "finding resolutions",
    "findings": "findings",
    "generation_contracts": "generation contracts",
    "god_holders": "GOD holdings",
    "handoffs": "handoffs for a coding agent",
    "independent_reviews": "independent reviews",
    "inference_jobs": "AI jobs",
    "installation": "the installation",
    "installation_decisions": "installation decisions",
    "installation_settings": "installation settings",
    "lessons": "lessons",
    "maintenance_windows": "maintenance windows",
    "memberships": "project memberships",
    "mirror_parity_runs": "mirror comparison runs",
    "module_switches": "module switches",
    "notice_observations": "notice observations",
    "object_access_log": "the access log of stored files",
    "object_bindings": "attachments",
    "object_mirror_log": "the mirror log of stored files",
    "object_uploads": "stored file uploads",
    "objects": "stored files",
    "org_admins": "organization owner records",
    "org_policy": "organization policy",
    "overrides": "rule overrides",
    "package_revisions": "revisions",
    "packages": "packages",
    "pairing_codes": "workstation pairing codes",
    "person_notice_settings": "notice settings of people",
    "profile_enablements": "AI profile enablements",
    "profiles": "AI profiles",
    "progress_reports": "progress reports",
    "project_profiles": "AI profiles of projects",
    "project_settings": "project settings",
    "projections": "toolkit exports",
    "projects": "projects",
    "proofs": "proofs",
    "proposals": "proposals",
    "provider_key_events": "AI key events",
    "provider_keys": "AI keys",
    "questions": "clarification questions",
    "recovery_claims": "recovery claims",
    "recovery_imports": "recovery imports",
    "release_items": "release items",
    "releases": "releases",
    "request_log": "the request log",
    "review_finding_resolutions": "review finding resolutions",
    "reviews": "reviews",
    "run_manifests": "run manifests",
    "sent_notices": "sent notices",
    "separation_settings": "separation settings",
    "service_credentials": "agent credentials",
    "service_identities": "agent identities",
    "shell_handovers": "sign-in handovers",
    "submission_declarations": "delivered version declarations",
    "submission_reviews": "delivered version reviews",
    "submission_runs": "runs named by delivered versions",
    "submissions": "delivered versions",
    "users": "people and agents"
  }'::jsonb
$$;
revoke execute on function god_kind_names() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the subject and the operation's input
create or replace function god_installation_id() returns text
language sql immutable set search_path = public as $$ select '00000000-0000-0000-0000-000000000000'::text $$;
revoke execute on function god_installation_id() from public, anon, authenticated, service_role;

-- each record the operation's effect depends on, named with its content digest, in parameter order (null when it does not exist)
create or replace function god_operation_input(p_operation text, p_args jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_reads jsonb := '[]'::jsonb; r record;
begin
  for r in select e.key as arg, e.value #>> '{}' as kind
             from god_operation_extras() x, jsonb_each(x.reads) e where x.name = p_operation order by e.key loop
    v_reads := v_reads || jsonb_build_array(jsonb_build_object('arg', r.arg, 'kind', r.kind, 'id', p_args->>r.arg,
      'sha256', case when try_uuid(p_args->>r.arg) is null then null else god_subject_sha256(r.kind, try_uuid(p_args->>r.arg)) end));
  end loop;
  return jsonb_build_object('inputs', coalesce(p_args, '{}'::jsonb), 'reads', v_reads);
end $$;
revoke execute on function god_operation_input(text, jsonb) from public, anon, authenticated, service_role;

-- an act's subject digest: a record's content; the installation's, that of the operation's input; a job route's, its path's
create or replace function god_act_subject_sha256(p_kind text, p_id text, p_input jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if p_kind = 'installation' then
    return case when p_id = god_installation_id() then encode(sha256(convert_to(god_canonical_json(p_input), 'UTF8')), 'hex') end;
  elsif p_kind = 'job_route' then
    return case when exists (select 1 from god_job_routes() r where r.path = p_id) then encode(sha256(convert_to(p_id, 'UTF8')), 'hex') end;
  end if;
  if try_uuid(p_id) is null then
    raise exception 'ERR_UNPROCESSABLE: a GOD act names a record of a declared kind by its id' using errcode = 'P0001';
  end if;
  return god_subject_sha256(p_kind, try_uuid(p_id));
end $$;
revoke execute on function god_act_subject_sha256(text, text, jsonb) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the statement of the risks: the subject named by its text id (a record's uuid, the installation's fixed id, a job route's path),
-- the installation and a job route read from no table and the installation's id never printed, and the records the operation's
-- effect depends on, each with its fingerprint (DEC-385 S2; ADR-016 point 1a)
drop function god_statement(uuid, text, text[], text, uuid, text, jsonb, uuid, boolean);
create or replace function god_statement(p_holder uuid, p_operation text, p_rule_codes text[], p_kind text, p_id text, p_sha256 text,
                                         p_args jsonb, p_directing uuid, p_unattended boolean, p_input jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare op record; v text; c text; d jsonb; v_deps jsonb; v_row jsonb; v_project uuid; v_people text; v_kinds text[]; v_standing text;
        v_route text; v_sid uuid := try_uuid(p_id);
begin
  select * into op from god_operations() o where o.name = p_operation;
  v := 'GOD act: ' || p_operation || ' on '
       || case p_kind when 'installation' then 'the installation' else p_kind || ' ' || p_id end
       || ', proposed by ' || god_statement_label(p_holder) || '.' || E'\n';
  if p_unattended then
    select h.standing_statement_sha256 into v_standing from god_holders h where h.user_id = p_holder and h.effective_to is null;
    v := v || 'Approver: No person directs this session: the organization owner approves it through the standing statement approved at the grant, and it applies at once.'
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
  if op.change = 'delete' then
    v_deps := god_dependents(p_kind, v_sid);
    if jsonb_array_length(v_deps) = 0 then
      v := v || 'No other record depends on it.' || E'\n';
    else
      v := v || 'Also deleted, each named with its fingerprint:' || E'\n';
      for d in select x from jsonb_array_elements(v_deps) x loop
        v := v || '- ' || (d->>'kind') || ' ' || god_one_line(d->>'key') || ': ' || (d->>'sha256') || E'\n';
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
    execute format('select to_jsonb(t) from public.%I t where t.id = $1', p_kind) into v_row using v_sid;
    v_project := case when p_kind = 'projects' then v_sid else try_uuid(v_row->>'project_id') end;
    v_kinds := array[p_kind] || coalesce((select array_agg(distinct x->>'kind' order by x->>'kind') from jsonb_array_elements(coalesce(v_deps, '[]'::jsonb)) x), '{}');
  end if;
  -- each kind in plain words (god.ts GOD_RECORD_KIND_NAMES); a kind without one is refused, never written by its table name
  select k into c from unnest(v_kinds) k where not (god_kind_names() ? k) limit 1;
  if c is not null then raise exception 'the record kind % has no plain name in god_kind_names() (god.ts GOD_RECORD_KIND_NAMES)', c; end if;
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
end $$;
revoke execute on function god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- running an act: the operation as the holder, with no id argument for an operation that takes none (create_project and the other
-- operations on the installation or the actor's own record; DEC-385 S2), the fixed arguments, and nothing for run_job, whose
-- operation is the act's entry alone (ADR-016 point 1a)
-- the GOD record's subject is text (questions batch 5 clarification A1, standing per DEC-370 and revision v0.26.3): a record's uuid as
-- its text, a job route's path. No entry's digest changes: jsonb_build_object writes a uuid and its text as the same JSON string
alter table god_record alter column subject_id type text using subject_id::text;

create or replace function god_run_operation(a god_acts) returns jsonb
language plpgsql security definer set search_path = public as $$
declare op record; v_args jsonb; v_list text; v_result jsonb; v_fixed jsonb;
begin
  select * into op from god_operations() o where o.name = a.operation;
  if op.fn is null then return '{}'::jsonb; end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = op.fn) then
    raise exception 'ERR_UNPROCESSABLE: the operation % is not available on this installation yet; nothing changed', a.operation using errcode = 'P0001';
  end if;
  -- the operation's request id: the act's own, drawn at random at proposal and in no answer or view, so nobody spends it first (L4)
  -- an operation already sent under that id (the id is in the logical exports' request log) is refused, not replayed as the act's
  -- result: the act's operation runs once, fresh, or not at all (review round 2, L-b)
  if exists (select 1 from request_log where request_id = a.run_request_id) then
    raise exception 'ERR_CONFLICT: the request id of this GOD act''s operation was already used; nothing changed. Propose the act again.' using errcode = 'P0001';
  end if;
  select x.fixed into v_fixed from god_operation_extras() x where x.name = a.operation;
  v_args := a.args || coalesce(v_fixed, '{}'::jsonb) || jsonb_build_object('p_actor', a.holder);
  if op.id_arg is not null then v_args := v_args || jsonb_build_object(op.id_arg, a.subject_id); end if;
  if op.kind_arg is not null then v_args := v_args || jsonb_build_object(op.kind_arg, a.subject_kind); end if;
  -- the request id to a function that takes one (authorize_object_access takes none)
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = op.fn and 'p_request_id' = any(p.proargnames)) then
    v_args := v_args || jsonb_build_object('p_request_id', a.run_request_id);
  end if;
  select string_agg(format('%I => %L', k, case jsonb_typeof(v) when 'null' then null when 'string' then v #>> '{}' else v::text end), ', ' order by k)
    into v_list from jsonb_each(v_args) e(k, v);
  execute format('select to_jsonb(%I(%s))', op.fn, v_list) into v_result;
  -- a refusal answered in the status form is the operation's refusal: raised in its ERR_ form, so nothing it did stays, no entry is
  -- written and the act stays proposed (spec section 6: applied is the effect and one entry; review round 1, H4). A core or GOD
  -- code is raised as the database raises it, with its declared sentence; any other reason as a conflict naming it
  if jsonb_typeof(v_result) = 'object' and v_result->>'status' = 'refused' then
    if v_result->>'reason' ~ '^(core|god|connector|job|inference):[a-z_]+$'
       and exists (select 1 from god_rule_texts() rt where rt.code = v_result->>'reason') then
      raise exception 'ERR_FORBIDDEN: [%] %', v_result->>'reason', (select rt.sentence from god_rule_texts() rt where rt.code = v_result->>'reason')
        using errcode = 'P0001';
    end if;
    raise exception 'ERR_CONFLICT: the operation % refused: %; nothing changed', a.operation, coalesce(v_result->>'reason', 'no reason given')
      using errcode = 'P0001';
  end if;
  return v_result;
end $$;
revoke execute on function god_run_operation(god_acts) from public, anon, authenticated, service_role;

create or replace function god_apply_act(p_act uuid, p_approver uuid, p_cites_seq bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a god_acts; op record; v_result jsonb; v_seq bigint; v_granter uuid;
begin
  update god_acts set state = 'applying', applying_txid = txid_current(), approved_by = p_approver where id = p_act returning * into a;
  perform set_config('cyberos.god_act', p_act::text, true);    -- the act applying in this transaction (god_set_aside reads it)
  v_result := god_run_operation(a);
  select * into op from god_operations() o where o.name = a.operation;
  select h.granted_by into v_granter from god_holders h where h.id::text = a.holder_ref;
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
end $$;
revoke execute on function god_apply_act(uuid, uuid, bigint) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the direction token (REQ-GOD-09): no maintenance_guard on entry, its log through god_log_and_return (DEC-386)
create or replace function create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamptz, p_token_sha256 text,
                                                  p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s service_identities; v_id uuid;
begin
  v_resp := replay(p_request_id, 'create_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
  end if;
  select * into s from service_identities where user_id = p_identity for share;
  if not found or s.retired_at is not null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  -- the person who answers for the identity, or S (review round 1, M4). Interim and fail-closed, pending an analyst decision on who
  -- may direct an identity's session (REQ-GOD-09 says only "a signed-in person")
  if p_actor is distinct from s.answerable_user_id and not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this: the owner, or the person who answers for the identity, makes its direction tokens.' using errcode = 'P0001';
  end if;
  if s.unattended then
    raise exception 'ERR_UNPROCESSABLE: this identity runs unattended; no person directs its sessions' using errcode = 'P0001';
  end if;
  if p_session_id is null or p_session_id !~ '^[A-Za-z0-9._:-]{1,200}$' then
    raise exception 'ERR_UNPROCESSABLE: name the session: 1 to 200 letters, digits, dots, colons, underscores or hyphens' using errcode = 'P0001';
  end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: the direction token needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_token_sha256 is null or p_token_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the token fingerprint must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id)
    values (p_token_sha256, p_identity, p_actor, p_session_id, p_expires_at, p_request_id) returning id into v_id;
  v_resp := jsonb_build_object('status', 'created', 'token_id', v_id, 'identity_id', p_identity, 'session_id', p_session_id, 'expires_at', p_expires_at);
  perform god_log_and_return(p_request_id, 'create_direction_token', p_actor, v_resp);   -- the digest only in this call's answer
  return v_resp || jsonb_build_object('token_sha256', p_token_sha256);
end $$;
revoke execute on function create_direction_token(uuid, text, timestamptz, text, uuid, uuid) from public, anon, authenticated;
grant execute on function create_direction_token(uuid, text, timestamptz, text, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- propose (REQ-GOD-04, REQ-GOD-05, REQ-GOD-09): no maintenance_guard on entry; an unattended identity's act, applied at once, is
-- refused during an open window unless it names core:maintenance, after the holder check and before any write (DEC-386, DEC-387)
create or replace function propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text,
                                           p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text,
                                           p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; op record; v_codes text[]; c text; v_args jsonb := coalesce(p_args, '{}'::jsonb); k text;
        v_sha text; v_kind text; s service_identities; t god_direction_tokens; v_unattended boolean := false; v_statement text;
        v_id uuid; v_ref text; v_owner uuid; v_grant_seq bigint; v_applied jsonb; v_input jsonb; v_fixed jsonb;
        v_table boolean := coalesce(p_subject_kind, '') not in ('installation', 'job_route');
begin
  perform set_config('cyberos.god_act_fn', 'propose_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  -- a record's id in its canonical form (lowercase, hyphenated), so the act, its entry and every comparison with an id read from a
  -- table agree (review round 2, H-b); a job route's path and the installation's id stay as named
  if v_table then p_subject_id := coalesce(try_uuid(p_subject_id)::text, p_subject_id); end if;
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  select * into op from god_operations() o where o.name = p_operation;
  if not found then raise exception 'ERR_UNPROCESSABLE: the operation % is not one a GOD act runs', coalesce(p_operation, 'named none') using errcode = 'P0001'; end if;
  -- the rule codes: a set of declared codes, at least one; a code no act sets aside is refused with that code (U-60 A, D-066)
  if p_rule_codes is null or jsonb_typeof(p_rule_codes) <> 'array' or jsonb_array_length(p_rule_codes) = 0
     or exists (select 1 from jsonb_array_elements(p_rule_codes) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: name every rule code the act sets aside, at least one' using errcode = 'P0001';
  end if;
  select array_agg(x order by n) into v_codes from (select x, min(n) as n from jsonb_array_elements_text(p_rule_codes) with ordinality e(x, n) group by x) d;
  if cardinality(v_codes) <> jsonb_array_length(p_rule_codes) then
    raise exception 'ERR_UNPROCESSABLE: a rule code is named once' using errcode = 'P0001';
  end if;
  foreach c in array v_codes loop
    -- each never-set-aside code raised as a literal, so the schema scan reads its code (review round 7, M1)
    if c = 'god:not_owner' then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
    elsif c = 'god:statement_not_approved' then
      raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint.' using errcode = 'P0001';
    elsif c = 'god:god_record_append_only' then
      raise exception 'ERR_FORBIDDEN: [god:god_record_append_only] A GOD record entry is never changed or deleted, also not by a GOD act.' using errcode = 'P0001';
    end if;
    -- the caller's value after a fixed phrase, so it never takes the error's place (review round 7, L4)
    if not exists (select 1 from god_rule_texts() rt where rt.code = c) then
      raise exception 'ERR_UNPROCESSABLE: the rule code % is not declared', c using errcode = 'P0001';
    end if;
  end loop;
  -- the subject: of the operation's kind, its digest as the holder saw it
  if op.subject_kind is not null and p_subject_kind is distinct from op.subject_kind then
    raise exception 'ERR_UNPROCESSABLE: the operation % acts on a record of kind %', p_operation, op.subject_kind using errcode = 'P0001';
  end if;
  -- a delete names a record: the installation and a job route are none (review round 1, L2)
  if op.change = 'delete' and p_subject_kind in ('installation', 'job_route') then
    raise exception 'ERR_UNPROCESSABLE: the operation % deletes a record; the installation and a scheduled job are no record', p_operation using errcode = 'P0001';
  end if;
  -- no act changes or deletes a holding's or the owner's record, or the people and agents they name (review round 1, M2). Interim
  -- and fail-closed, pending an analyst decision between REQ-GOD-05 and REQ-GOD-01 (god_owner_record_kinds)
  if op.change in ('change', 'delete') and p_subject_kind = any(god_owner_record_kinds()) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act. Holdings and owner records change only through a grant, a revocation, a retirement or the end of an admission.' using errcode = 'P0001';
  end if;
  -- an operation on the actor's own record (no id argument on users): its subject is the holder (DEC-385 S2)
  if p_subject_kind = 'users' and op.id_arg is null and p_subject_id is distinct from p_actor::text then
    raise exception 'ERR_UNPROCESSABLE: the operation % acts on its actor''s own record; name the holder as its subject', p_operation using errcode = 'P0001';
  end if;
  -- the arguments: the operation's own parameters, never its actor, its request, its subject, its kind or a fixed argument
  if jsonb_typeof(v_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: the arguments are an object' using errcode = 'P0001'; end if;
  select x.fixed into v_fixed from god_operation_extras() x where x.name = p_operation;
  for k in select jsonb_object_keys(v_args) loop
    if k in ('p_actor', 'p_request_id', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false) or op.fn is null
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = op.fn and k = any(p.proargnames)) then
      raise exception 'ERR_UNPROCESSABLE: the argument % is not one of %', k, p_operation using errcode = 'P0001';
    end if;
  end loop;
  -- an override names the rule it records among the act's codes (review round 3, L3); record_override checks it again when applied
  if p_operation = 'record_override' and not coalesce(v_args->>'p_rule' = any(v_codes), false) then
    raise exception 'ERR_UNPROCESSABLE: the rule an override records is among the act''s rule codes' using errcode = 'P0001';
  end if;
  -- the operation's input: its arguments, and each record its effect depends on with its content digest (DEC-385 S2)
  v_input := god_operation_input(p_operation, v_args);
  -- a record of a declared kind is named by its id; the installation by its fixed id; a job route by its path
  v_sha := god_act_subject_sha256(p_subject_kind, p_subject_id, v_input);
  if v_sha is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  -- the digest as the holder saw it, for every kind: the installation's that of the act's inputs, a job route's its path's (M1)
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_STALE: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
  end if;
  -- directed or unattended (REQ-GOD-09): decided by facts the agent cannot set
  select kind into v_kind from users where id = p_actor;
  if v_kind = 'service' then
    select * into s from service_identities where user_id = p_actor;
    v_unattended := s.unattended;
    if v_unattended then
      if p_direction_token_sha256 is not null or p_session_id is not null then
        raise exception 'ERR_UNPROCESSABLE: this identity runs unattended, where no person directs the session; it carries no direction token' using errcode = 'P0001';
      end if;
    else
      select * into t from god_direction_tokens d
       where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id and d.expires_at > now()
         and is_admitted(d.person);
      if not found then
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
      end if;
    end if;
  elsif p_direction_token_sha256 is not null or p_session_id is not null then
    raise exception 'ERR_UNPROCESSABLE: a direction token goes with an act of an agent; a person approves their own act' using errcode = 'P0001';
  end if;
  if v_unattended then perform pg_advisory_xact_lock(hashtextextended('god:record', 0)); end if;   -- the GOD record's lock first
  -- the holding as it is now, under the lock for an act applied here (review round 1, L1)
  v_ref := god_holding_ref(p_actor);
  if v_ref is null then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- an act applied at once is applied only if it names core:maintenance during an open window: maintenance_guard's own refusal,
  -- before any write (DEC-387)
  if v_unattended and not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); end if;
  if v_unattended then
    -- the subject's row next, then its digest read again: what the standing statement covers is the record as it is now (M1).
    -- FOR NO KEY UPDATE for any operation but a delete, FOR UPDATE for a delete (review rounds 2, M-A, and 3, L1 and M3)
    if v_table then
      execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                     p_subject_kind) using try_uuid(p_subject_id);
    end if;
    v_input := god_operation_input(p_operation, v_args);
    v_sha := god_act_subject_sha256(p_subject_kind, p_subject_id, v_input);
    if v_sha is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- deleted between the reads (L-d)
    if v_sha is distinct from p_subject_sha256 then
      raise exception 'ERR_STALE: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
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
    -- applied at once under the standing statement, the organization owner approver of record; the entry cites the grant's entry,
    -- which carries the standing statement and its digest (REQ-GOD-03, REQ-GOD-04)
    select o.user_id into v_owner from org_admins o where o.effective_to is null;
    select max(g.seq) into v_grant_seq from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.subject_id::text = v_ref;
    v_applied := god_apply_act(v_id, v_owner, v_grant_seq);
    v_resp := v_resp || (v_applied - 'result');
    perform god_log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp);   -- the operation's result only in this call's answer
    return god_act_fn_done(v_resp || jsonb_build_object('result', v_applied->'result'));
  end if;
  return god_act_fn_done(god_log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp));
end $$;
revoke execute on function propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- approve (REQ-GOD-04): the GOD record's lock first; approver and fingerprint checked; then the window check unless the act names
-- core:maintenance (DEC-387); then holding, subject, operation input and statement checked again, else stale
create or replace function approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text; v_input jsonb;
begin
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_approver := coalesce(a.directing_user_id, a.holder);
  if p_actor is null or (p_actor is distinct from v_approver and p_actor is distinct from a.holder and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND' using errcode = 'P0002';   -- not the act's holder, approver or S: nothing disclosed (DEC-160)
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: this GOD act is %; only a proposed act is approved', a.state using errcode = 'P0001';
  end if;
  if p_actor is distinct from v_approver or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Its approver approves it, signed in themselves.' using errcode = 'P0001';
  end if;
  if p_statement_sha256 is distinct from a.statement_sha256 then
    raise exception 'ERR_UNPROCESSABLE: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. The fingerprint named is not this statement''s.' using errcode = 'P0001';
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)
  if not ('core:maintenance' = any(a.rule_codes)) then perform maintenance_guard(); end if;
  select * into op from god_operations() o where o.name = a.operation;
  -- the subject's row, after the GOD record's lock and the act's (review round 1, M1): FOR UPDATE for a delete, FOR NO KEY UPDATE
  -- for any other operation (review rounds 2, M-A, and 3, L1 and M3); the installation and a job route are no row
  if a.subject_kind not in ('installation', 'job_route') then
    execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                   a.subject_kind) using a.subject_id::uuid;
  end if;
  -- the operation's input as it is now: a record it depends on changed since the proposal makes the act stale (DEC-385 S2)
  v_input := god_operation_input(a.operation, a.args);
  v_sha := god_act_subject_sha256(a.subject_kind, a.subject_id, v_input);
  -- the holding, the subject, the operation's input and the statement as they are now (spec section 6, REQ-GOD-05): changed since
  -- the statement, the act is stale and nothing else changes (review rounds 3, M1 and M3, and 4, M-1)
  if god_holding_ref(a.holder) is distinct from a.holder_ref or v_sha is null or v_sha is distinct from a.subject_sha256
     or v_input is distinct from a.operation_input
     or god_statement(a.holder, a.operation, a.rule_codes, a.subject_kind, a.subject_id, v_sha, a.args,
                      a.directing_user_id, a.unattended, v_input) is distinct from a.statement then
    update god_acts set state = 'stale', decided_at = now() where id = p_act;
    return god_act_fn_done(god_log_and_return(p_request_id, 'approve_god_act', p_actor, jsonb_build_object('status', 'stale', 'act_id', p_act,
      'state', 'stale', 'reason', 'statement_stale')));
  end if;
  v_applied := god_apply_act(p_act, p_actor, null);
  perform god_log_and_return(p_request_id, 'approve_god_act', p_actor, v_applied - 'result');   -- the operation's result only in this answer
  return god_act_fn_done(v_applied);
end $$;
revoke execute on function approve_god_act(uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function approve_god_act(uuid, text, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- cancel: changes nothing else and adds no entry (REQ-GOD-04); open during a window (DEC-387)
create or replace function cancel_god_act(p_act uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; a god_acts;
begin
  perform set_config('cyberos.god_act_fn', 'cancel_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'cancel_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  select * into a from god_acts where id = p_act for update;
  if not found or p_actor is null or (p_actor is distinct from a.holder and p_actor is distinct from a.directing_user_id) then
    raise exception 'ERR_NOT_FOUND' using errcode = 'P0002';
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: this GOD act is %; only a proposed act is cancelled', a.state using errcode = 'P0001';
  end if;
  update god_acts set state = 'cancelled', decided_at = now() where id = p_act;
  return god_act_fn_done(god_log_and_return(p_request_id, 'cancel_god_act', p_actor, jsonb_build_object('status', 'cancelled', 'act_id', p_act, 'state', 'cancelled')));
end $$;
revoke execute on function cancel_god_act(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function cancel_god_act(uuid, uuid, uuid) to service_role;

create or replace function god_act_use_window() returns interval
language sql immutable set search_path = public as $$
  select interval '15 minutes'   -- god.ts's GOD_ACT_USE_WINDOW_MINUTES, compared by the declaration test (T-GOD02-04a)
$$;
revoke execute on function god_act_use_window() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- use (revision v0.26.2; ADR-016 points 1a, 3 and 4; DEC-368): the act matched by a select ... for update with the conditional
-- update's conditions, then the window check unless it names core:maintenance (DEC-387), then the one conditional update
create or replace function use_god_act(p_act uuid, p_operation text, p_subject_kind text, p_subject_id text, p_actor uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare v_codes text[];
begin
  -- never inside another act function's work: a flag already set on entry is refused (review round 8, A-L4)
  if coalesce(current_setting('cyberos.god_act_fn', true), '') <> '' then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is used inside another GOD act''s work.'
      using errcode = 'P0001';
  end if;
  -- the GOD record's lock in its shared form, so a use and a grant, a revocation or an approval, which take it whole, follow one
  -- another (review round 8, A-L6)
  perform pg_advisory_xact_lock_shared(hashtextextended('god:record', 0));
  select a.rule_codes into v_codes from god_acts a
   where a.id = p_act and a.state = 'applied' and a.used_at is null
     -- each operation with its own subject kind (ADR-016 point 1a; review round 8, A-L5)
     and (p_operation, p_subject_kind) in (('run_job', 'job_route'), ('queue_inference', 'conversations'), ('create_pairing_code', 'users'))
     and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
     -- the rule-code condition: job:scheduler_only for run_job; none for the other two, whose codes are what the use sets aside
     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
     and a.decided_at > now() - god_act_use_window() and is_current_god(a.holder)
     -- the holding the act was approved under, still the holder's (a handover and back, or a revocation and a new grant, ends it)
     and god_holding_ref(a.holder) is not distinct from a.holder_ref
   for update;
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it unused (DEC-387)
  if not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); end if;
  perform set_config('cyberos.god_act_fn', 'use_god_act', true);   -- the act function of this transaction (N6, P3)
  update god_acts a set used_at = now(), used_txid = txid_current()
   where a.id = p_act and a.state = 'applied' and a.used_at is null and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
     and a.decided_at > now() - god_act_use_window() and is_current_god(a.holder)
     and god_holding_ref(a.holder) is not distinct from a.holder_ref
  returning a.rule_codes into v_codes;
  perform set_config('cyberos.god_act_fn', '', true);
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- a queuing act's use names the act for the transaction, so god_read finds it (ADR-016 points 1a and 4; review round 8, A-L1)
  if p_operation = 'queue_inference' then perform set_config('cyberos.god_act', p_act::text, true); end if;
  return v_codes;
end $$;
revoke execute on function use_god_act(uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function use_god_act(uuid, text, text, text, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the digest a holder names (spec section 6, REQ-GOD-04; T-GOD02-04d, revision v0.26.6, DEC-394 to DEC-396): a record's, by its id; the installation's, that of the operation's
-- input as the act would name it (the operation and its arguments given); a job route's, that of its path. Replaces 0148's form,
-- whose id was a uuid; p_operation and p_args default to null, so a three-argument call stays as it was; a record's id is answered
-- in its canonical form
drop function if exists god_subject_digest(text, uuid, uuid);
create or replace function god_subject_digest(p_kind text, p_id text, p_actor uuid, p_operation text default null, p_args jsonb default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v text; v_id text := p_id; op record;
begin
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  if p_kind = 'installation' then
    select * into op from god_operations() o where o.name = p_operation and o.subject_kind = 'installation';
    if not found then
      raise exception 'ERR_UNPROCESSABLE: the installation''s digest is that of an operation''s input: name an operation on the installation' using errcode = 'P0001';
    end if;
    if p_args is not null and jsonb_typeof(p_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: the arguments are an object' using errcode = 'P0001'; end if;
    v := god_act_subject_sha256(p_kind, p_id, god_operation_input(p_operation, coalesce(p_args, '{}'::jsonb)));
  elsif p_kind = 'job_route' then
    v := god_act_subject_sha256(p_kind, p_id, null);
  elsif not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: a GOD act does not name a record of kind %', p_kind using errcode = 'P0001';
  else
    v_id := try_uuid(p_id)::text;
    v := case when v_id is null then null else god_subject_sha256(p_kind, v_id::uuid) end;
  end if;
  if v is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('subject_kind', p_kind, 'subject_id', v_id, 'subject_sha256', v);
end $$;
revoke execute on function god_subject_digest(text, text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function god_subject_digest(text, text, uuid, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- pairing (ADR-016 point 1a, DEC-368): the code names the act it was issued inside; the redemption uses that act once
alter table pairing_codes add column god_act_id uuid;   -- the act; no foreign key, so god_acts stays a table nothing references (its truncate guard)

create or replace function create_pairing_code(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_code text; v_act uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_pairing_code', p_actor); if v_resp is not null then return v_resp; end if;
  if is_service_user(p_actor) and not god_set_aside('connector:pair_person_only', 'users', p_actor) then
    raise exception 'ERR_FORBIDDEN: [connector:pair_person_only] Only a person pairs a workstation; an agent or service identity is its own connector.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_actor) and not god_set_aside('core:not_admitted', 'users', p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
  end if;
  -- inside an act on it: the act applying in this transaction, a pairing act on the actor's own record
  select a.id into v_act from god_acts a
   where a.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and a.state = 'applying' and a.applying_txid = txid_current()
     and a.operation = 'create_pairing_code' and a.subject_kind = 'users' and a.subject_id = p_actor::text;
  v_code := upper(substr(encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'), 1, 20));
  insert into pairing_codes (code, user_id, expires_at, god_act_id) values (v_code, p_actor, now() + interval '10 minutes', v_act);
  return log_and_return(p_request_id, 'create_pairing_code', p_actor, jsonb_build_object('status', 'issued', 'code', v_code, 'expires_in_seconds', 600));
end $$;
revoke execute on function create_pairing_code(uuid, uuid) from public, anon, authenticated;
grant execute on function create_pairing_code(uuid, uuid) to service_role;

-- one of the two declared exceptions (the other is the job gate): it uses its code's act by use_god_act and never calls
-- god_set_aside. A code read without a lock first; only a code with an act takes the GOD record's lock, through use_god_act, which
-- takes it shared before its first row lock or write (ADR-015 point 2), so the act is used once (its holder the caller, the code's
-- owner the subject) before the code's row is locked. A wrong guess or a code with no act takes no global lock (review5 low 5,
-- 0072). Then maintenance_guard unless the act names core:maintenance, so its refusal during a window with no act is kept;
-- pair_person_only before the owner's admission; each skipped only when the act names its code
create or replace function pair_device(p_code text, p_device_name text, p_token_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g')); v_user uuid; v_id uuid; v_fail integer; v_free timestamptz;
        v_minute timestamptz := date_trunc('minute', now()); v_act uuid; v_codes text[] := '{}'; v_found boolean;
        c_ceiling constant integer := 1000; c_window constant interval := interval '10 minutes';
begin
  select user_id, god_act_id into v_user, v_act from pairing_codes where code = v_code and used_at is null and expires_at > now();
  if v_act is not null then                                                     -- the act first: use_god_act takes the lock shared
    begin
      v_codes := use_god_act(v_act, 'create_pairing_code', 'users', v_user::text, (select a.holder from god_acts a where a.id = v_act));
    exception when others then
      if sqlerrm not like '%[god:act_not_usable]%' then raise; end if;
      v_codes := '{}';   -- an act no longer usable sets nothing aside: the redemption meets every rule
    end;
  end if;
  select user_id into v_user from pairing_codes where code = v_code and used_at is null and expires_at > now() for update;
  v_found := found;
  if not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: token hash must be a sha256 hex digest' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p_device_name)), 0) = 0 or length(p_device_name) > 100 then raise exception 'ERR_UNPROCESSABLE: device name' using errcode = 'P0001'; end if;
  if v_code !~ '^[0-9A-F]{20}$' then
    return jsonb_build_object('status', 'refused', 'reason', 'invalid_or_expired');   -- not a code: not looked up as one, not counted
  end if;
  if v_found then                                                               -- a valid code always redeems (review4 M7)
    perform 1 from users where id = v_user for share;                          -- waits for an admission end in flight (0135)
    if is_service_user(v_user) and not ('connector:pair_person_only' = any(v_codes)) then   -- before the owner's admission (v0.26.2)
      raise exception 'ERR_FORBIDDEN: [connector:pair_person_only] Only a person pairs a workstation; an agent or service identity is its own connector.' using errcode = 'P0001';
    end if;
    if not is_admitted(v_user) and not ('core:not_admitted' = any(v_codes)) then
      raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
    end if;
    update pairing_codes set used_at = now() where code = v_code;
    insert into devices (user_id, name, token_hash) values (v_user, btrim(p_device_name), p_token_hash) returning id into v_id;
    return jsonb_build_object('status', 'paired', 'device_id', v_id, 'user_id', v_user);
  end if;
  delete from pairing_failures where at <= now() - c_window;                    -- the table never outgrows the window (failure path only, 0072)
  select coalesce(sum(n), 0) into v_fail from pairing_failures where at > now() - c_window;
  insert into pairing_failures (at, n) values (v_minute, 1)                     -- every wrong guess is counted; no code is expired
    on conflict (at) do update set n = pairing_failures.n + 1;                  -- one row a minute without a lock (0072)
  if v_fail >= c_ceiling then
    -- the ceiling clears when the oldest minute whose later failures are below it leaves the window
    select at into v_free from (
      select at, coalesce(sum(n) over (order by at desc rows between unbounded preceding and 1 preceding), 0) as later
        from pairing_failures where at > now() - c_window) b
     where later < c_ceiling order by at limit 1;
    return jsonb_build_object('status', 'refused', 'reason', 'locked',
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (coalesce(v_free, v_minute) + c_window - now()))))::integer);
  end if;
  return jsonb_build_object('status', 'refused', 'reason', 'invalid_or_expired');
end $$;
revoke execute on function pair_device(text, text, text) from public, anon, authenticated;
grant execute on function pair_device(text, text, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- who started a run (ADR-016 point 1a): null for the scheduler, else the identity whose run_job act the job gate used
alter table export_runs add column started_by uuid references users(id);
alter table mirror_parity_runs add column started_by uuid references users(id);

create or replace function god_run_started_by(p_report jsonb) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := try_uuid(p_report->>'started_by');
begin
  if p_report ? 'started_by' and jsonb_typeof(p_report->'started_by') <> 'null' and (v is null or not is_service_user(v)) then
    raise exception 'ERR_UNPROCESSABLE: started_by names the agent identity that started the run, or is left out for the scheduler' using errcode = 'P0001';
  end if;
  return v;
end $$;
revoke execute on function god_run_started_by(jsonb) from public, anon, authenticated, service_role;

create or replace function record_export_run(p_run jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_by uuid;
begin
  perform maintenance_guard();
  if p_run is null or jsonb_typeof(p_run) <> 'object' or coalesce(p_run->>'export_id', '') !~ '^\d{8}T\d{9}Z$'
     or coalesce(p_run->>'manifest_sha256', '') !~ '^[0-9a-f]{64}$' or p_run->>'snapshot_at' is null or p_run->>'finished_at' is null
     or jsonb_typeof(p_run->'tables') <> 'number' or jsonb_typeof(p_run->'rows') <> 'number' or jsonb_typeof(p_run->'bytes') <> 'number' then
    raise exception 'ERR_UNPROCESSABLE: an export run has export_id, manifest_sha256, snapshot_at, finished_at, tables, rows and bytes'
      using errcode = 'P0001';
  end if;
  v_by := god_run_started_by(p_run);
  insert into export_runs (export_id, manifest_sha256, snapshot_at, finished_at, tables, rows, bytes, started_by)
    values (p_run->>'export_id', p_run->>'manifest_sha256', (p_run->>'snapshot_at')::timestamptz, (p_run->>'finished_at')::timestamptz,
            (p_run->>'tables')::integer, (p_run->>'rows')::bigint, (p_run->>'bytes')::bigint, v_by)
    on conflict (export_id) do nothing
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'recorded', v_id is not null);
end $$;
revoke execute on function record_export_run(jsonb) from public, anon, authenticated;
grant execute on function record_export_run(jsonb) to service_role;

create or replace function record_mirror_parity(p_report jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_by uuid;
begin
  perform maintenance_guard();
  if p_report is null or jsonb_typeof(p_report) <> 'object' or p_report->>'schema' is distinct from 'mirror-parity/1'
     or jsonb_typeof(p_report->'parity') <> 'boolean' or jsonb_typeof(p_report->'unresolved') <> 'number'
     or p_report->>'started_at' is null or p_report->>'finished_at' is null then
    raise exception 'ERR_UNPROCESSABLE: a parity report is a mirror-parity/1 object with started_at, finished_at, parity and unresolved'
      using errcode = 'P0001';
  end if;
  v_by := god_run_started_by(p_report);
  insert into mirror_parity_runs (started_at, finished_at, parity, unresolved, hash_cursor, report, started_by)
    values ((p_report->>'started_at')::timestamptz, (p_report->>'finished_at')::timestamptz, (p_report->>'parity')::boolean,
            (p_report->>'unresolved')::integer, p_report->>'hash_cursor', p_report, v_by)
    returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;
revoke execute on function record_mirror_parity(jsonb) from public, anon, authenticated;
grant execute on function record_mirror_parity(jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- an identity is never S (DEC-370 B1): god:not_owner, never set aside; this trigger calls no god_set_aside
create or replace function owner_never_service() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from users where id = new.user_id and kind = 'service') then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] An agent or service identity is never the organization owner, also not by a GOD act.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function owner_never_service() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- create_project: on the installation (DEC-385 S2), its owner guard set aside only by an act applying on the installation
create or replace function create_project(p_name text, p_approver uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_project', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) and not god_set_aside('core:not_owner', 'installation', god_installation_id()) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  perform 1 from users where id = p_approver for share;                        -- waits for an admission end in flight (0135)
  -- a missing user is not a rule; a user not admitted is the admission rule, set aside like the owner guard (DEC-385 S1, S3; review
  -- round 1, M2), both keeping the answer 422
  if not found then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_approver) and not god_set_aside('core:not_admitted', 'installation', god_installation_id()) then
    raise exception 'ERR_UNPROCESSABLE: [core:not_admitted] Only an admitted person does this: the approver named is not admitted.' using errcode = 'P0001';
  end if;
  insert into projects (name, created_by) values (p_name, p_actor) returning id into v_id;
  insert into memberships (project_id, user_id, created_by) values (v_id, p_approver, p_actor);
  insert into approver_assignments (project_id, user_id, created_by) values (v_id, p_approver, p_actor);
  v_resp := jsonb_build_object('status', 'created', 'project_id', v_id, 'approver_id', p_approver);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_project', p_actor, v_resp);
  return v_resp;
end $$;
revoke execute on function create_project(text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function create_project(text, uuid, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- who is S, never set aside (revision v0.26.3, DEC-370 B1 and B3; review round 1, H3): the refusals T-GOD02-02's row names raise
-- god:not_owner, each with its own declared sentence (god.ts GOD_CODES.not_owner.also): a handover and a recovery cancel by anyone
-- but S, ending S's or a holder's admission by anyone but S, ending S's own admission, registering an identity or rotating its
-- credential by anyone but S, and retiring a holding identity by anyone but S. hand_over_org_admin leaves god_operations()
-- (review round 3, Stephen's answer: DEC-370 B3 read as covering any change of who is S): no act runs it; god.ts declares it
-- outside, in the category `owner`.
-- record_override (review round 1, H1): a GOD act with the statement, refused outside the act applying on its project.
CREATE OR REPLACE FUNCTION public.end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_admitted timestamptz; v_refusal text; v_decision uuid;
        v_members integer; v_god integer := 0; v_devices integer; v_jobs integer; v_keys integer; h god_holders;
begin
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'end_admission', true);   -- a declared core writer (0144, ADR-014 point 4)
  v_resp := replay(p_request_id, 'end_admission', p_actor); if v_resp is not null then return v_resp; end if;
  -- who is S, never set aside (revision v0.26.3, DEC-370 B1): ending S's or a holder's admission is S's alone, god:not_owner; any
  -- other person's, the uncoded status-form core:not_owner as before (0147, M3)
  if p_actor is null or not is_org_admin(p_actor) then
    if is_org_admin(p_user) or is_current_god(p_user) then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner ends the admission of the organization owner or of a GOD holder, also not by a GOD act.' using errcode = 'P0001';
    end if;
    return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner');
  end if;
  if p_reason is null or btrim(p_reason) = '' or length(p_reason) > 1000 then
    raise exception 'ERR_UNPROCESSABLE: give the reason for ending this admission (1 to 1000 characters)' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- before the first lock of a row and the first write (0147)
  perform 1 from org_admins where effective_to is null for update;   -- serializes with the owner moves (0110)
  select email, admitted_at into v_email, v_admitted from users where id = p_user for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such person' using errcode = 'P0001'; end if;
  -- S holds GOD while S (REQ-GOD-01), so no other holder is ever the only one: that refusal no longer arises (SPEC v0.18)
  if v_admitted is not null and is_org_admin(p_user) then   -- S's own admission (DEC-370 B1): hand over the role first
    raise exception 'ERR_FORBIDDEN: [god:not_owner] The organization owner''s own admission is not ended, also not by a GOD act.' using errcode = 'P0001';
  end if;
  v_refusal := case
    when v_admitted is null then 'not-admitted'
    when exists (select 1 from approver_assignments a where a.user_id = p_user and a.effective_to is null and is_current_member(a.project_id, p_user)) then 'approver'
    when exists (select 1 from evidence_reviewer_designations e where e.user_id = p_user and e.effective_to is null) then 'evidence-reviewer'
  end;
  if v_refusal is not null then return jsonb_build_object('status', 'refused', 'reason', v_refusal); end if;

  insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)
    values ('admission-ended', p_actor, v_email, p_request_id, btrim(p_reason), p_user) returning id into v_decision;
  update users set admitted_at = null, admitted_by = null where id = p_user;
  update memberships set effective_to = now(), ended_by = p_actor where user_id = p_user and effective_to is null;
  get diagnostics v_members = row_count;
  for h in update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null returning * loop
    perform god_holding_entry('revocation', 'end_admission', h.user_id, h.granted_by, p_actor, 'god_holders', h.id);   -- REQ-GOD-01
    v_god := v_god + 1;
  end loop;
  update devices set revoked_at = now() where user_id = p_user and revoked_at is null;
  get diagnostics v_devices = row_count;
  perform 1 from inference_jobs where created_by = p_user and status in ('queued', 'claimed') order by id for update;   -- job rows first, as cloud_fail
  update allowance_reservations r set status = 'settled'   -- DEC-323: the server's sends in flight may be at the provider
    from inference_jobs j where r.job_id = j.id and j.created_by = p_user and j.status = 'claimed' and j.device_id is null
     and r.status = 'reserved' and r.amount_usd > 0;
  update inference_jobs set status = 'refused', refusal_reason = 'requester_not_member', expires_at = null, lease_until = null, claim_id = null, completed_at = now()
   where created_by = p_user and status in ('queued', 'claimed');
  get diagnostics v_jobs = row_count;
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.created_by = p_user and j.status = 'refused' and r.status = 'reserved';
  v_keys := drop_provider_keys(array(select id from provider_keys where owner_kind = 'member' and owner_user = p_user order by id for update),
                               'admission_ended', p_actor, p_request_id);
  v_resp := jsonb_build_object('status', 'ended', 'user_id', p_user, 'decision_id', v_decision, 'memberships_ended', v_members, 'god_revoked', v_god > 0,
                               'devices_revoked', v_devices, 'requests_ended', v_jobs, 'keys_removed', v_keys);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'end_admission', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'hand_over_org_admin', true);   -- a declared core writer (0144, ADR-014 point 4)
  -- the owner lock before any state is read: of two handovers by the same S at once, the second waits here, then finds it is no
  -- longer S and is refused
  lock table installation_settings in exclusive mode;
  -- the GOD record's lock next, before the rows locked below: end_admission takes it before the same rows (0147)
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  v_resp := replay(p_request_id, 'hand_over_org_admin', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner hands over the organization owner''s role, also not by a GOD act.' using errcode = 'P0001';
  end if;
  if p_to = p_actor then return jsonb_build_object('status', 'refused', 'reason', 'self'); end if;
  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first row lock: waits for an end in flight (0135)
  if not is_admitted(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'not-admitted'); end if;
  v_resp := move_org_admin(p_to, 'handover', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_resp; end if;
  return log_and_return(p_request_id, 'hand_over_org_admin', p_actor, v_resp);
end $function$;

CREATE OR REPLACE FUNCTION public.cancel_owner_recovery(p_actor uuid, p_decision_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_pending uuid; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'cancel_owner_recovery', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner cancels an owner recovery, also not by a GOD act.' using errcode = 'P0001';
  end if;
  select email, decision_id into v_email, v_pending from owner_recovery_pending();
  if v_email is null then
    return jsonb_build_object('status', 'refused', 'reason',
      case when exists (select 1 from installation_settings where owner_recovery_email is not null) then 'lapsed' else 'none' end);
  end if;
  -- the one the screen showed, or none: a cancel never ends an owner recovery its sender has not seen
  if v_pending is distinct from p_decision_id then return jsonb_build_object('status', 'refused', 'reason', 'replaced'); end if;
  insert into installation_decisions (method, actor_id, email, request_id) values ('owner-recovery-cancelled', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now() where id = 1;
  return log_and_return(p_request_id, 'cancel_owner_recovery', p_actor, jsonb_build_object('status', 'cancelled',
    'method', 'owner-recovery-cancelled', 'decision_id', v_id, 'decided_at', v_at));
end $function$;

CREATE OR REPLACE FUNCTION public.register_service_identity(p_name text, p_answerable uuid, p_unattended boolean, p_expires_at timestamp with time zone, p_credential_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid := gen_random_uuid(); v_cred uuid; v_name text := btrim(coalesce(p_name, ''));
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'register_service_identity', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner registers an agent or service identity, also not by a GOD act.' using errcode = 'P0001';
  end if;
  if length(v_name) not between 1 and 200 then raise exception 'ERR_UNPROCESSABLE: name the identity (1 to 200 characters)' using errcode = 'P0001'; end if;
  if p_unattended is null then raise exception 'ERR_UNPROCESSABLE: say whether the identity runs unattended, as a scheduled job' using errcode = 'P0001'; end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: the credential needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the credential digest must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  perform 1 from users where id = p_answerable for share;
  if not exists (select 1 from users where id = p_answerable and kind = 'person' and admitted_at is not null) then
    raise exception 'ERR_UNPROCESSABLE: the person who answers for the identity must be an admitted person' using errcode = 'P0001';
  end if;
  insert into users (id, email, display_name, kind) values (v_id, v_id || '@service.invalid', v_name, 'service');
  insert into service_identities (user_id, name, answerable_user_id, unattended, created_by) values (v_id, v_name, p_answerable, p_unattended, p_actor);
  insert into service_credentials (identity, credential_sha256, expires_at, created_by) values (v_id, p_credential_sha256, p_expires_at, p_actor)
    returning id into v_cred;
  v_resp := jsonb_build_object('status', 'registered', 'identity_id', v_id, 'name', v_name, 'unattended', p_unattended,
                               'credential_id', v_cred, 'expires_at', p_expires_at);
  -- the digest only in this call's answer, never in request_log: a replay returns the logged answer, so the route shows no credential
  perform log_and_return(p_request_id, 'register_service_identity', p_actor, v_resp);
  return v_resp || jsonb_build_object('credential_sha256', p_credential_sha256);
end $function$;

CREATE OR REPLACE FUNCTION public.retire_service_identity(p_identity uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; h god_holders; v_god boolean := false;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'retire_service_identity', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    -- a holding identity's retirement ends a holding: who is S, never set aside (DEC-370 B1); any other, the core rule as before
    if is_current_god(p_identity) then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner retires an agent or service identity that holds GOD, also not by a GOD act.' using errcode = 'P0001';
    end if;
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if s.retired_at is not null then
    return log_and_return(p_request_id, 'retire_service_identity', p_actor, jsonb_build_object('status', 'unchanged', 'identity_id', p_identity));
  end if;
  update service_identities set retired_at = now(), retired_by = p_actor where user_id = p_identity;
  update service_credentials set ended_at = now() where identity = p_identity and ended_at is null;
  for h in update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_identity and effective_to is null returning * loop
    perform god_holding_entry('revocation', 'retire_service_identity', h.user_id, h.granted_by, p_actor, 'god_holders', h.id);
    v_god := true;
  end loop;
  v_resp := jsonb_build_object('status', 'retired', 'identity_id', p_identity, 'god_revoked', v_god);
  return log_and_return(p_request_id, 'retire_service_identity', p_actor, v_resp);
end $function$;

CREATE OR REPLACE FUNCTION public.rotate_service_credential(p_identity uuid, p_expires_at timestamp with time zone, p_credential_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_cred uuid; h god_holders;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'rotate_service_credential', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner rotates the credential of an agent or service identity, also not by a GOD act.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));           -- before the first write: a holder's rotation is an entry
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if s.retired_at is not null then raise exception 'ERR_UNPROCESSABLE: this service identity is retired' using errcode = 'P0001'; end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: the credential needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the credential digest must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  update service_credentials set ended_at = now() where identity = p_identity and ended_at is null;   -- the old one ends at once
  insert into service_credentials (identity, credential_sha256, expires_at, created_by) values (p_identity, p_credential_sha256, p_expires_at, p_actor)
    returning id into v_cred;
  -- a holder's rotation is a `credential` entry; the holding stays as it is (review round 2, N4)
  select * into h from god_holders where user_id = p_identity and effective_to is null;
  if found then perform god_holding_entry('credential', 'rotate_service_credential', p_identity, h.granted_by, p_actor, 'service_credentials', v_cred); end if;
  v_resp := jsonb_build_object('status', 'rotated', 'identity_id', p_identity, 'credential_id', v_cred, 'expires_at', p_expires_at);
  perform log_and_return(p_request_id, 'rotate_service_credential', p_actor, v_resp);   -- the digest never in request_log (L1)
  return v_resp || jsonb_build_object('credential_sha256', p_credential_sha256);
end $function$;

CREATE OR REPLACE FUNCTION public.record_override(p_project uuid, p_rule text, p_subject_kind text, p_subject_id uuid, p_subject_sha256 text, p_rationale text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_sha text; v_proj uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_override', p_actor); if v_resp is not null then return v_resp; end if;
  -- an override is a GOD act with the statement (REQ-J05-04; revision v0.26.5): only inside the act applying in this transaction
  -- that runs record_override on this project, never called on its own, and that names the rule overridden among its rule codes, so
  -- an act stated for one rule records no override of another (review round 2, M-a)
  if not exists (select 1 from god_acts a where a.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and a.state = 'applying'
                    and a.applying_txid = txid_current() and a.operation = 'record_override' and a.subject_kind = 'projects'
                    and a.subject_id = p_project::text and p_rule = any(a.rule_codes)) then
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. An override is recorded only by a GOD act on its project.' using errcode = 'P0001';
  end if;
  if not is_current_god(p_actor) then raise exception 'ERR_FORBIDDEN: not a current GOD holder' using errcode = 'P0001'; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not (p_rule = any (override_rules())) then
    raise exception 'ERR_UNPROCESSABLE: rule % is not an overridable process rule (C-32); integrity rules can never be overridden', p_rule using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_rationale), '') = '' then raise exception 'ERR_UNPROCESSABLE: rationale is required' using errcode = 'P0001'; end if;
  if p_subject_kind = 'revision' then
    select content_sha256, project_id into v_sha, v_proj from package_revisions where id = p_subject_id;
    if not found or v_proj <> p_project then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
    if v_sha <> p_subject_sha256 then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  elsif p_subject_kind = 'delivery' then                                          -- one exact delivered version (a submission)
    select content_sha256, project_id into v_sha, v_proj from submissions where id = p_subject_id;
    if not found or v_proj <> p_project then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
    if v_sha <> p_subject_sha256 then raise exception 'ERR_STALE: subject digest does not match' using errcode = 'P0001'; end if;
  else
    raise exception 'ERR_UNPROCESSABLE: subject_kind must be revision or delivery' using errcode = 'P0001';
  end if;
  insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
    values (p_project, p_rule, p_subject_kind, p_subject_id, p_subject_sha256, p_actor, btrim(p_rationale), p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_override', p_actor,
    jsonb_build_object('status', 'recorded', 'override_id', v_id, 'rule_id', p_rule, 'subject_kind', p_subject_kind, 'subject_id', p_subject_id, 'subject_sha256', p_subject_sha256, 'actor_id', p_actor));
end $function$;
