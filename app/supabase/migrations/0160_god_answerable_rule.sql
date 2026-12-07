-- CyberOS SDD - schema v0, part 160: one rule for the answerable person (T-GOD02-08; state audit M-4, answered by Stephen on
-- 2026-12-07: "GOD gạt được cả hai"; DEC-248 clause 3). It depends on 0147, 0151, 0156, 0157 and 0158. The functions it redefines keep their
-- signatures, attributes and grants. It does not change god_acts_guard.
--
-- fact           register_service_identity and set_answerable_person first check that the answerable person exists and is a
--                person. That is a fact of the data, not a rule. Both raise core:answerable_not_person, a not-a-rule code that
--                no act sets aside.
-- rule           Both then check that the person is admitted, with the one rule code core:answerable_not_admitted. A GOD act
--                that names the code sets it aside: on the installation for register_service_identity, and on the identity
--                for set_answerable_person.
-- operation      set_answerable_person is now a declared operation. Its subject is the identity. It reads the person, so a
--                change of that person's row makes the act stale. Only the organization owner runs it, also as an act.
--                Not reachable yet: god_kind_named() needs an id column, and service_identities is keyed by user_id. Thus
--                propose_god_act refuses each act on an identity with core:input_shape (review of ca021dd0a, H-2). The
--                set-aside in set_answerable_person runs only when that gap is closed.
-- removed code   god:new_answerable_not_admitted is no longer raised. It leaves the list of codes never set aside.

CREATE OR REPLACE FUNCTION public.god_operations()
 RETURNS TABLE(name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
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
    ('god_change', 'god_change', null, 'p_id', 'p_kind', 'change',
     'Changes the fields given in the inputs of the subject record, and nothing else of it.',
     'The record changes in place: a later act can change it back; the GOD record keeps the fingerprint of what was there before.'),
    ('god_delete', 'god_delete', null, 'p_id', 'p_kind', 'delete',
     'Deletes the subject record and every record listed below that depends on it.',
     'It cannot be undone in the application: the GOD record keeps only fingerprints, so the content comes back only by restoring a backup made before the act.'),
    ('god_read', 'god_read', null, 'p_id', 'p_kind', 'none',
     'Reads the subject record and returns it only in the answer to the holder and the approver; nothing of it is kept.',
     'Nothing changes: the record is only read, and the GOD record keeps only its fingerprint.'),
    ('import_project_archive', 'import_project_archive', 'projects', 'p_project', null, 'none',
     'Imports the archive below into the project named as the subject, mapping the people as given.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('mark_ready', 'mark_ready', 'package_revisions', 'p_revision', null, 'change',
     'Marks the revision named as the subject ready for Gate 1.',
     'The record changes in place: a ready revision is superseded only by a new revision; the GOD record keeps the fingerprint of what was there before.'),
    ('propose', 'propose', 'conversations', 'p_conversation', null, 'none',
     'Stores the content below as a proposal in the clarification conversation named as the subject, never applied by this act.',
     'It is not undone by this act: the proposal is discarded, as a new record; this one stays.'),
    ('queue_inference', 'queue_inference', 'conversations', 'p_conversation', null, 'none',
     'Queues an AI job for this agent. The job is for the clarification conversation named as the subject. It runs on the AI profile named in the inputs. For a local job, the agent''s own workstation connector receives the content of the draft versions listed below when it claims the job. For a job on a cloud profile, the server sends that content to the profile''s provider. The project stores the result of the job as a proposal that names this agent. This act does not apply the proposal. The job lives ten minutes from the application of the act, as each job does.',
     'It is not undone by this act: the job is cancelled before it runs, as a new record; this one stays.'),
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
    ('set_answerable_person', 'set_answerable_person', 'service_identities', 'p_identity', null, 'change',
     'Gives the agent identity named as the subject the answerable person named in the inputs.',
     'The record changes in place. The organization owner gives the identity another answerable person as a new change. The change record and the GOD record keep what was there before.'),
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
$function$;

CREATE OR REPLACE FUNCTION public.god_operation_extras()
 RETURNS TABLE(name text, reads jsonb, fixed jsonb)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('create_generation_contract', '{"p_revision":"package_revisions"}'::jsonb, '{}'::jsonb),
    ('create_inference_request', '{"p_profile":"profiles"}'::jsonb, '{}'::jsonb),
    ('export_review_bundle_delivery', '{}'::jsonb, '{"p_kind":"delivery"}'::jsonb),
    ('export_review_bundle_revision', '{}'::jsonb, '{"p_kind":"revision"}'::jsonb),
    ('queue_inference', '{"p_profile":"profiles"}'::jsonb, '{}'::jsonb),
    ('reconcile_capability', '{"p_accepted_submission":"submissions"}'::jsonb, '{}'::jsonb),
    ('record_independent_review_delivery', '{}'::jsonb, '{"p_kind":"delivery"}'::jsonb),
    ('record_independent_review_revision', '{}'::jsonb, '{"p_kind":"revision"}'::jsonb),
    ('set_answerable_person', '{"p_person":"users"}'::jsonb, '{}'::jsonb)
$function$;

CREATE OR REPLACE FUNCTION public.god_never_set_aside()
 RETURNS TABLE(code text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('god:not_owner'),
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
    ('god:queue_holder_not_identity'),
    -- revision v0.26.8 (T-GOD02-09): correct_god_entry, set_answerable_person, revoke_direction_token and create_direction_token
    ('god:not_corrector'),
    ('god:not_answerable_changer'),
    ('god:not_token_revoker'),
    ('god:direction_expiry_too_far'),
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member')
$function$;

CREATE OR REPLACE FUNCTION public.god_not_a_rule_codes()
 RETURNS TABLE(code text, sentence text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('core:record_missing', 'The record named does not exist.'),
    ('core:input_shape', 'An input is not of the shape the operation takes.'),
    ('core:invariant', 'This would break an internal invariant of the records, which no act changes.'),
    ('sdd:record_missing', 'The record named does not exist.'),
    ('sdd:input_shape', 'An input is not of the shape the operation takes.'),
    ('sdd:invariant', 'This would break an internal invariant of the records, which no act changes.'),
    -- T-GOD02-04c: the facts and configurations the status-form refusals answer (DEC-403)
    ('core:owner_email_not_configured', 'No first owner''s address is configured.'),
    ('core:owner_email_misconfigured', 'The configured first owner''s address differs from the stored one.'),
    ('core:user_row_missing', 'The account has no user record yet.'),
    ('core:never_owned', 'This installation has never had an organization owner.'),
    ('core:recovery_lapsed', 'The pending owner recovery lapsed.'),
    ('core:handover_unknown', 'The sign-in handover code is unknown.'),
    ('sdd:key_unavailable', 'No usable provider key is saved for this profile.'),
    ('core:key_unavailable', 'The operator has not configured key encryption in this installation.'),
    -- T-GOD02-08 (audit M-4): the answerable person exists and is a person
    ('core:answerable_not_person', 'The answerable person named is not a person of this installation.'),
    -- security review of the T-GOD02-08 fix round: a run of another project is a fact, as a missing run is; no act sets it aside
    ('sdd:run_not_of_project', 'The run named is not a run manifest of this project.')
$function$;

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
  if length(v_name) not between 1 and 200 then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the identity (1 to 200 characters)' using errcode = 'P0001'; end if;
  if p_unattended is null then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: say whether the identity runs unattended, as a scheduled job' using errcode = 'P0001'; end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the credential needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the credential digest must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  perform 1 from users where id = p_answerable for share;
  -- a fact first: the answerable person exists and is a person (no act sets it aside); then the rule: the person is admitted
  -- (T-GOD02-08, audit M-4: the same code and set-aside as set_answerable_person)
  if not exists (select 1 from users where id = p_answerable and kind = 'person') then
    raise exception 'ERR_UNPROCESSABLE: [core:answerable_not_person] The answerable person named is not a person of this installation.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_answerable) then
    if not god_set_aside('core:answerable_not_admitted', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:answerable_not_admitted] This is refused because the person who answers for an agent or service identity must be an admitted person. Name an admitted person. Detail: the person who answers for the identity must be an admitted person' using errcode = 'P0001'; end if;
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

CREATE OR REPLACE FUNCTION public.set_answerable_person(p_identity uuid, p_person uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_change uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_answerable_person', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_answerable_changer] Only the organization owner gives an agent or service identity another answerable person.' using errcode = 'P0001';
  end if;
  -- the GOD record's lock first: serializes with end_admission and with an approval that reads the token's state
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if s.retired_at is not null then
    raise exception 'ERR_UNPROCESSABLE: [god:identity_retired] This agent or service identity is retired: no other answerable person is given to it.' using errcode = 'P0001';
  end if;
  perform 1 from users where id = p_person for share;   -- serializes with the end of that person's admission
  -- a fact first, then the rule, as register_service_identity checks them (T-GOD02-08, audit M-4). A GOD act that names
  -- core:answerable_not_admitted on this identity sets the rule aside
  if p_person is null or not exists (select 1 from users u where u.id = p_person and u.kind = 'person') then
    raise exception 'ERR_UNPROCESSABLE: [core:answerable_not_person] The answerable person named is not a person of this installation.' using errcode = 'P0001';
  end if;
  if not is_admitted(p_person) then
    if not god_set_aside('core:answerable_not_admitted', 'service_identities', p_identity) then
      raise exception 'ERR_UNPROCESSABLE: [core:answerable_not_admitted] This is refused because the person who answers for an agent or service identity must be an admitted person. Name an admitted person. Detail: the person who answers for the identity must be an admitted person' using errcode = 'P0001';
    end if;
  end if;
  if s.answerable_user_id = p_person then
    v_resp := jsonb_build_object('status', 'unchanged', 'identity_id', p_identity, 'answerable_user_id', p_person);
  else
    update service_identities set answerable_user_id = p_person where user_id = p_identity;
    insert into service_identity_answerable_changes (identity, from_user, to_user, changed_by)
      values (p_identity, s.answerable_user_id, p_person, p_actor) returning id into v_change;
    v_resp := jsonb_build_object('status', 'changed', 'identity_id', p_identity, 'from_user_id', s.answerable_user_id,
                                 'to_user_id', p_person, 'change_id', v_change);
  end if;
  return log_and_return(p_request_id, 'set_answerable_person', p_actor, v_resp);
end $function$;
