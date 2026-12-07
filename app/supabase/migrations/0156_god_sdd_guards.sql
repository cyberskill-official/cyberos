-- CyberOS SDD - schema v0, part 156: setting rules aside, SDD's guards (T-GOD02-04c; revision v0.26.5, DEC-385, and v0.26.7,
-- DEC-398, DEC-403, DEC-404; spec section 26 REQ-GOD-05 and REQ-GOD-11, AC-89; ADR-016 point 4; plan section 24 rows GOD-05 and
-- 89). This migration depends on 0151 and 0155. It redefines the functions below as the snapshot holds them after 0151, with
-- the change of 0155. Signatures, attributes and grants do not change. The base merge renumbered it from 0152. It runs after 0152
-- to 0155 of the app batch and keeps their changes. It keeps the sentence change of 0155 (REC-AUDIT-006 round 4 L-a). The
-- sentence of team:independent_review_incomplete names the cause "a report you uploaded", in the raise text and in
-- god_rule_texts. 0155 required the actor's own upload in the SELECT of record_independent_review. This migration moves that
-- condition into the refused condition. Thus a GOD act that sets the code aside covers an upload by another person (base-merge
-- review M-1). A blank field and a missing upload are facts of the data: no act sets them aside (review of 7977ca3a9, M-1).
-- One function is new: save_draft_write, the inner form of save_draft. It has no EXECUTE beyond the owner.
--
-- The functions are SDD's: the functions and tables on SDD's list of the module declaration (ADR-016 point 4). connector_replay
-- and record_mail_state are SDD's too (DEC-404). Each raise is sorted by what it checks, never by its error name (DEC-385 S1):
--
-- a rule refusal      keeps its answer and calls god_set_aside with its code and its subject. A new sdd: code's text is its
--                     declared sentence and remedy (god.ts GOD_SDD_CODES), then `Detail:` and the former words. A code declared
--                     before (C-06-membership, the override rules, core:, team:) keeps its text, now asked of god_set_aside.
-- not a rule          a record that does not exist, an input of the wrong shape, or an internal invariant. Its code is
--                     sdd:record_missing, sdd:input_shape or sdd:invariant (core: when the table is the core's), then its
--                     sentence, `:` and the former words. god_set_aside always answers no for these codes.
-- a split check       a check of a fact together with a rule is split (DEC-385 S1). The rule is asked of god_set_aside. A
--                     missing record gets the same raise as the rule, but no act sets it aside, so no act lets a missing
--                     record through. revoke_device and record_attestation raise sdd:not_device_owner so, the others
--                     C-06-membership.
-- not found           a missing record (sdd:record_missing) and a non-member (C-06-membership) both raise ERR_NOT_FOUND.
--                     The API removes the text of an ERR_NOT_FOUND (errors.ts fromPostgres), so both get 404 with the
--                     same body and no reason. The code in the raise does not get to the client, and the answer does not
--                     tell whether the record exists (DEC-160).
-- subjects            an operation's own subject (god.ts GOD_OPERATIONS). An operation with two entries asks for the entry
--                     that p_kind names. god_set_aside decides: the applying act names the code and that exact subject.
--                     gate_override_rule asks with the gate's own subject (the revision or the delivery), not the override,
--                     and only when the override is of the subject's project.
--                     apply_proposal calls save_draft_write, the form of save_draft without the membership check, because
--                     apply_proposal already checked the same actor in the same project.
-- records             a function that is no operation asks god_set_aside_record with the record it checks. That helper
--                     only maps the record to the act's subject, then asks god_set_aside with the subject. The record maps
--                     when it is the subject itself, or when an entry of the helper's allow list binds it to the subject:
--                     a row that the act's own operation wrote under its run request id (exports under a project, a
--                     revision or a delivery, inference_jobs under a conversation). No other row maps: a row that only
--                     refers to the subject, a parent of the subject, a successor revision and
--                     packages.current_approved_revision do not. A record in a project must also be in the project of the
--                     subject (god_acts.subject_project). A check of a person asks with that person's users row.
-- no record           maintenance_guard (ADR-016 point 4) and module_write_allowed (accepted with T-GOD02-04b) check no
--                     record of their own. They ask with the applying act's subject (god_act_subject_kind and
--                     god_act_subject_id). bootstrap_load creates its records where no record holds them, so it asks with
--                     the installation subject ('installation', god_installation_id()).
-- row triggers        a row trigger asks with its table and the row's id, and only when an act is set (cyberos.god_act), as
--                     0151's triggers do. The writer may not execute god_set_aside. So the trigger calls it in its own
--                     statement, which runs only when an act is set, and a labelled block skips the raise when the act sets
--                     the rule aside.
-- deciding checks     create_generation_contract: a value that is not a list is sdd:input_shape (not a rule). An empty
--                     list is the rule sdd:deciding_checks_missing: a contract names at least one approved deciding check.
-- status forms        every status-form refusal with no declared code now answers a code as its reason (DEC-398, DEC-403):
--                     who is S        a cause of god:not_owner, never set aside, with `cause` naming it (first_owner's
--                                     closed, start_owner_recovery's current-owner, hand_over_org_admin's self and
--                                     not-admitted, move_org_admin's already-owner, owner_identity_refusal's causes).
--                     not a rule      a fact, a configuration or a malformed input: core:owner_email_not_configured,
--                                     core:owner_email_misconfigured, core:user_row_missing, core:never_owned,
--                                     core:recovery_lapsed, core:handover_unknown, core:input_shape (with `cause`),
--                                     core:record_missing, sdd:record_missing and sdd:key_unavailable (no usable key
--                                     is saved: with no key there is nothing to send, so no act sets it aside).
--                                     core:key_unavailable is the key routes' answer when no
--                                     key-encryption key is configured (keys.ts, before the database).
--                     never list      a code that no declared operation answers: core:handover_used,
--                                     core:handover_expired, core:handover_verifier, sdd:pairing_invalid, sdd:pairing_locked
--                                     and sdd:requester_not_member. These functions do not call god_set_aside.
--                     settable        any other refusal, asked of god_set_aside: core:not_key_owner,
--                                     core:admission_not_current, core:person_is_approver, core:person_is_evidence_reviewer,
--                                     core:member_keys_not_allowed, core:recovery_replaced, C-06-membership,
--                                     sdd:allowance_cap, sdd:ai_paused, sdd:profile_unavailable and sdd:key_invalid.
--                     The stored inference_jobs.refusal_reason keeps its values (its check constraint). The answer maps it
--                     to its code with inference_refusal_code, also where the sender ends a job key_unavailable.
-- connector routes    the connector's result and fail routes keep the former words in `message` and give the code in
--                     `reason`, so a workstation installed before this migration reads the refusal as before.
-- the never list      god_never_set_aside() declares it once. god_set_aside and propose_god_act read it.
-- god_run_operation   passes on every declared reason an operation returns, with its code: a rule code with its sentence,
--                     a not-a-rule code with its own answer, a never-list code as one. A reason that no declaration holds
--                     is core:invariant. An answer of allowed false (authorize_object_access) is a refusal too.
-- god_rule_texts      every rule code a GOD act names, now with SDD's codes and the core's status-form codes.
-- Without an applying act every refusal stays as it is (REQ-GOD-11): god_set_aside answers no outside an act applying in this
-- transaction.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the declarations: the rule codes, the not-a-rule codes and the never list

CREATE OR REPLACE FUNCTION public.god_rule_texts()
 RETURNS TABLE(code text, sentence text, undo text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('C-10', 'Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-11', 'When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-12', 'Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-26', 'A consequential action needs an authorization for that action.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-06-membership', 'This needs an admitted member of the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_missing', 'No independent review of this exact subject is recorded.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_subject', 'The independent review does not name this subject''s current fingerprint.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_incomplete', 'Every field of an independent review must be filled, with a report you uploaded and verified for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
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
    ('core:record_immutable', 'This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:range_ended_once', 'This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:evaluation_missing', 'This is refused because a profile is added and enabled only with its evaluation record: the report path, its SHA-256 and the evaluation date. Add the catalog entry with its evaluation; a profile already in the catalog without one is added again under a new name.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:conditions_not_confirmed', 'This is refused because a profile is enabled only once the provider conditions are confirmed as currently shown. Reload the page and confirm them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:statement_not_confirmed', 'This is refused because members'' own keys are allowed only once the statement about their provider accounts is confirmed as currently shown. Reload the page and confirm it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:answerable_not_admitted', 'This is refused because the person who answers for an agent or service identity must be an admitted person. Name an admitted person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:identity_retired', 'This is refused because this agent or service identity is retired, and a retired identity is never used again. Register a new identity instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_project_reader', 'This is refused because only a current member of the project or a GOD holder reads the project''s entries in the GOD record. Ask the organization owner to add you to the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:catalog_entry_incomplete', 'This is refused because a catalog entry is added only with a name and a model id. Give both.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:workstation_runtime', 'This is refused because a workstation profile runs on lmstudio or ollama. Choose one of them, or name a cloud adapter and its endpoint.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:workstation_route_local', 'This is refused because a workstation profile''s route class is local. Choose the local route class.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:estimate_not_cloud', 'This is refused because only a cloud profile takes an estimated cost per request. Leave the estimate empty for a workstation profile.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:tier_not_allowed', 'This is refused because a profile''s tier is T1 or T2: T2 for protected content, T1 for synthetic fixtures. Choose T1 or T2.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:member_keys_cloud_only', 'This is refused because members'' own keys are allowed only for a cloud profile. Choose a cloud profile.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:removal_cause_member_only', 'This is refused because the cause removed_by_s is only for a member''s key; the organization''s key is removed by its owner. Remove it with the cause removed_by_owner.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:run_starter_not_identity', 'This is refused because a run is recorded as started by the scheduler or by an agent or service identity, never by a person. Leave started_by out, or name the agent or service identity that started the run.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('connector:pair_person_only', 'Only a person pairs a workstation; an agent or service identity is its own connector.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('job:scheduler_only', 'Only the scheduler runs a scheduled job.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('inference:identity_unattested', 'A job that needs an attested workstation never runs on an agent or service identity.', 'What the act lets through stays recorded; this act does not undo it.'),
    -- T-GOD02-04c: the SDD module's rule codes, then the core's status-form codes (DEC-398, DEC-403)
    ('sdd:not_approver', 'This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_evidence_reviewer', 'This is refused because only the project''s evidence reviewer records criterion assessments. Ask the evidence reviewer.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:separation_of_duties', 'This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_resolver', 'This is refused because only the approver or the member who raised a finding resolves it. Ask one of them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_requester', 'This is refused because only the person who made an AI request cancels it. Ask that person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_uploader', 'This is refused because only the member who staged an upload binds it. Ask that member, or stage the file again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_device_owner', 'This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_delivery_owner', 'This is refused because only the delivery''s creator, the submitters of its versions and the people they declared add a version to it. Start a new delivery instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:person_not_admitted', 'This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:person_not_member', 'This is refused because the person named must be a current member of the project. Add the person to the project first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:subject_changed', 'This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:revision_not_ready', 'This is refused because the revision is not ready. Mark it ready first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:deciding_checks_missing', 'This is refused because a generation contract names at least one approved deciding check. Name the approved deciding checks.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:revision_not_approved', 'This is refused because only a revision that passed Gate 1 is used here. Use the approved revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:revision_decided', 'This is refused because the revision is already decided and takes no new contribution. Declare it on a new revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:revision_superseded', 'This is refused because a newer approved revision exists. Work from the current approved revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:version_superseded', 'This is refused because a later version of this delivery exists. Use the latest version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attribution_missing', 'This is refused because no accountable contributor is declared. Declare the contribution first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:criterion_not_in_revision', 'This is refused because the criterion named is not in the revision this work implements. Name a criterion of that revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:task_not_in_revision', 'This is refused because the task named is not in the approved revision. Name a task of that revision.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_of_this_package', 'This is refused because the record named belongs to another package. Name a record of this package.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:run_not_of_project', 'This is refused because the run named is not a run manifest of this project. Name a run of this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:run_not_named', 'This is refused because the run cited is not one this delivered version names. Cite a run the version names.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:run_output_mismatch', 'This is refused because the run produced another output than the delivered version. Name the runs that produced this version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:runs_out_of_scope', 'This is refused because runs of the delivered output worked on tasks outside the approved revision and are not acknowledged. Acknowledge each such run.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:acknowledgement_not_needed', 'This is refused because the runs named need no acknowledgement: only uncounted out-of-scope runs of the delivered output are acknowledged. Leave them out.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:generated_scope_missing', 'This is refused because a Gate 2 decision states its generated scope. State the changed units and the coverage-inventory version checked.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:generated_scope_mismatch', 'This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:coverage_changed', 'This is refused because the coverage inventory changed after the version that was checked. Check the generated scope against the current version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:not_accepted', 'This is refused because the delivered version has not been accepted at Gate 2. Use an accepted delivered version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:nothing_to_reconcile', 'This is refused because the capability has no open overlap to reconcile. Reload the capability''s state.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:contract_mismatch', 'This is refused because the run''s proof names another generation contract. Record the run against its own contract.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:inputs_undeclared', 'This is refused because the run used inputs the generation contract does not declare, or changed them. Use only the declared inputs.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:checks_mismatch', 'This is refused because the results do not report exactly the approved deciding checks. Report each approved check.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:evidence_incomplete', 'This is refused because evidence that binds an attachment names its performer and observation time, and the version''s output digest. Give them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attachment_not_bound', 'This is refused because the attachment named is not bound to this project. Upload and bind it first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:upload_expired', 'This is refused because the upload intent expired. Stage the attachment again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:upload_limit', 'This is refused because a member has at most 20 open upload intents in a project. Bind some, or let them expire.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attachment_too_large', 'This is refused because an attachment is at most 100 MB. Use a smaller file.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attachment_type', 'This is refused because this attachment type is not allowed. Use an allowed type.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:object_tombstoned', 'This is refused because the stored file was tombstoned in this project. Upload a new file.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:device_revoked', 'This is refused because the workstation was revoked. Pair it again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:statement_not_affirmed', 'This is refused because a workstation confirmation affirms each of its statements. Affirm every statement.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attestation_too_long', 'This is refused because a workstation confirmation is valid for at most 30 days. Give an earlier expiry.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:assurance_below_required', 'This is refused because the result''s assurance is below what this job needs. Run the job on a workstation that meets it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:attestation_lapsed', 'This is refused because the workstation''s confirmation lapsed. Confirm the workstation again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_not_enabled', 'This is refused because this toolkit export is not enabled for the project. Ask the approver to enable it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_incompatible', 'This is refused because the toolkit export is not compatible with the declared configuration. Change the configuration or the version.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_pinned', 'This is refused because the project is pinned to another toolkit export version; a version changes only through a migration. Dry-run a migration first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_config_changed', 'This is refused because the toolkit export''s configuration changed. Save the configuration again and retry.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:adapter_not_configured', 'This is refused because this toolkit export was never configured for the project. Configure it first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:dry_run_missing', 'This is refused because no successful dry-run is recorded for this migration. Dry-run first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:dry_run_stale', 'This is refused because the configuration or the dry-run changed after the dry-run was recorded. Dry-run again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:no_migration', 'This is refused because there is no applied migration to roll back. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:projection_invalid', 'This is refused because the projection failed validation and nothing was published. Correct the projection and record it again.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:work_paused', 'This is refused because implementation of this package is paused. Ask the approver to resume it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:handoff_continued', 'This is refused because a later handoff already continues from this one. Continue from the latest handoff.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:approver_removal', 'This is refused because the current approver is not removed. Appoint another approver first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:proposal_decided', 'This is refused because the proposal is already applied or discarded. Ask for a new proposal.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:question_not_current', 'This is refused because this is not the conversation''s current question. Answer the current question.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:manual_source_only', 'This is refused because a person records only manual content here; AI output comes only from the connector. Record it as manual.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:finding_state', 'This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:override_other_subject', 'This is refused because the override was recorded on another subject. Record an override on this subject.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:override_not_for_gate', 'This is refused because the override''s rule does not apply to this gate. Use a rule this gate honours.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:profile_not_enabled', 'This is refused because only a profile the organization owner has enabled is selected. Ask the owner to enable it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:job_ended', 'This is refused because the AI job already ended. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:request_in_flight', 'This is refused because an AI request for this conversation is already waiting or running. Cancel it, or wait for it to finish.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:archive_imported', 'This is refused because this archive was already imported into this project. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:provenance_missing', 'This is refused because the archive''s export is not recorded here. State where the archive came from.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:record_immutable', 'This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:range_ended_once', 'This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:status_forward_only', 'This is refused because a revision''s status only moves forward. Create a new revision instead.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:ai_paused', 'This is refused because AI is paused for this project. Ask the approver to resume it.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:profile_unavailable', 'This is refused because the AI profile is not enabled or not selected for this project. Choose an enabled profile of the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:key_invalid', 'This is refused because the provider refused the stored key. Save a new key.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('sdd:allowance_cap', 'This is refused because the period''s AI allowance would be exceeded. Wait for the next period, or ask the owner for a larger allowance.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_key_owner', 'This is refused because only the key''s owner removes a member''s key, and only the organization owner removes the organization''s key. Ask that person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:admission_not_current', 'This is refused because the person named is not admitted, so there is no admission to end. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:person_is_approver', 'This is refused because the person is a project''s current approver. Appoint another approver first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:person_is_evidence_reviewer', 'This is refused because the person is a project''s evidence reviewer. Designate another evidence reviewer first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:member_keys_not_allowed', 'This is refused because members'' own keys are not allowed for this profile. Ask the organization owner to allow them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:recovery_replaced', 'This is refused because the pending owner recovery is not the one shown. Reload the page.', 'What the act lets through stays recorded; this act does not undo it.')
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
    ('core:key_unavailable', 'The operator has not configured key encryption in this installation.')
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
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member')
$function$;
revoke execute on function god_never_set_aside() from public, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.god_set_aside(p_code text, p_kind text, p_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_act uuid := try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
begin
  if v_act is null or p_code is null or p_kind is null or p_id is null
     or exists (select 1 from god_never_set_aside() n where n.code = p_code)
     or exists (select 1 from god_not_a_rule_codes() n where n.code = p_code) then
    return false;
  end if;
  return exists (select 1 from god_acts a
                  where a.id = v_act and a.state = 'applying' and a.applying_txid = txid_current()
                    and p_code = any(a.rule_codes) and a.subject_kind = p_kind and a.subject_id = p_id);
end $function$;
CREATE OR REPLACE FUNCTION public.propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text, p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    -- the three never-set-aside codes of U-60 A and the record raised as literals with their own code, so the schema scan reads
    -- them (review round 7, M1); every other code of the never list (god_never_set_aside(): god.ts GOD_NEVER_SET_ASIDE and
    -- GOD_STATUS_NEVER_CODES; revision v0.26.7, DEC-403) refused below as one no act sets aside
    if c = 'god:not_owner' then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
    elsif c = 'god:statement_not_approved' then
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
  -- the subject: of the operation's kind, its digest as the holder saw it
  if op.subject_kind is not null and p_subject_kind is distinct from op.subject_kind then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % acts on a record of kind %', p_operation, op.subject_kind using errcode = 'P0001';
  end if;
  -- a delete names a record: the installation and a job route are none (review round 1, L2)
  if op.change = 'delete' and p_subject_kind in ('installation', 'job_route') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % deletes a record; the installation and a scheduled job are no record', p_operation using errcode = 'P0001';
  end if;
  -- no act changes or deletes a holding's or the owner's record, or the people and agents they name (review round 1, M2). Interim
  -- and fail-closed, pending an analyst decision between REQ-GOD-05 and REQ-GOD-01 (god_owner_record_kinds)
  if op.change in ('change', 'delete') and p_subject_kind = any(god_owner_record_kinds()) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act. Holdings and owner records change only through a grant, a revocation, a retirement or the end of an admission.' using errcode = 'P0001';
  end if;
  -- an operation on the actor's own record (no id argument on users): its subject is the holder (DEC-385 S2)
  if p_subject_kind = 'users' and op.id_arg is null and p_subject_id is distinct from p_actor::text then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % acts on its actor''s own record; name the holder as its subject', p_operation using errcode = 'P0001';
  end if;
  -- the arguments: the operation's own parameters, never its actor, its request, its subject, its kind or a fixed argument
  if jsonb_typeof(v_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
  select x.fixed into v_fixed from god_operation_extras() x where x.name = p_operation;
  for k in select jsonb_object_keys(v_args) loop
    if k in ('p_actor', 'p_request_id', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false) or op.fn is null
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = op.fn and k = any(p.proargnames)) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the argument % is not one of %', k, p_operation using errcode = 'P0001';
    end if;
  end loop;
  -- an override names the rule it records among the act's codes (review round 3, L3); record_override checks it again when applied
  if p_operation = 'record_override' and not coalesce(v_args->>'p_rule' = any(v_codes), false) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule an override records is among the act''s rule codes' using errcode = 'P0001';
  end if;
  -- the operation's input: its arguments, and each record its effect depends on with its content digest (DEC-385 S2)
  v_input := god_operation_input(p_operation, v_args);
  -- a record of a declared kind is named by its id; the installation by its fixed id; a job route by its path
  v_sha := god_act_subject_sha256(p_subject_kind, p_subject_id, v_input);
  if v_sha is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- the digest as the holder saw it, for every kind: the installation's that of the act's inputs, a job route's its path's (M1)
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
  end if;
  -- directed or unattended (REQ-GOD-09): decided by facts the agent cannot set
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
       where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id and d.expires_at > now()
         and is_admitted(d.person);
      if not found then
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
      end if;
    end if;
  elsif p_direction_token_sha256 is not null or p_session_id is not null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a direction token goes with an act of an agent; a person approves their own act' using errcode = 'P0001';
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
end $function$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the helpers: the applying act's subject, and the code of an inference refusal

CREATE OR REPLACE FUNCTION public.god_act_subject_kind()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select a.subject_kind from god_acts a
   where a.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and a.state = 'applying' and a.applying_txid = txid_current()
$function$;
CREATE OR REPLACE FUNCTION public.god_act_subject_id()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select a.subject_id from god_acts a
   where a.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and a.state = 'applying' and a.applying_txid = txid_current()
$function$;
CREATE OR REPLACE FUNCTION public.god_set_aside_record(p_code text, p_kind text, p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- a check in a function that is no operation, of the record it checks (ADR-016 point 4). god_set_aside decides. This helper only
-- maps the record to the applying act's subject. The record maps when it is the subject, or when an entry of the allow list below
-- binds it to the subject (review of 71a615c0f, M1). A record in a project must also be in the project of the subject.
declare a god_acts; v_project uuid; v_request text;
begin
  if p_id is null or not god_set_aside(p_code, god_act_subject_kind(), god_act_subject_id()) then return false; end if;
  select * into a from god_acts where id = try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
  v_project := god_subject_project(p_kind, p_id::text);
  if v_project is not null and v_project is distinct from a.subject_project then return false; end if;
  if a.subject_kind = p_kind and a.subject_id = p_id::text then return true; end if;
  -- the allow list: (checked table, subject table). An entry binds a row of the checked table that the act's own operation wrote
  -- under its run request id (review of 0056662e4, L-1). A row that only refers to the subject is not bound. The entries come from
  -- the operations that reach this helper: export_project_archive (export_archive_response), export_task_bundle
  -- (export_bundle_response), export_review_bundle_revision and _delivery (export_review_bundle_response) and
  -- create_inference_request (reserve_allowance). tests/god_set_aside_sdd.test.ts walks the calls and checks this list.
  if a.run_request_id is null or not exists (select 1 from (values ('exports', 'projects'),
                                                                   ('exports', 'package_revisions'),
                                                                   ('exports', 'submissions'),
                                                                   ('inference_jobs', 'conversations')) l(kind, subject)
                                               where l.kind = p_kind and l.subject = a.subject_kind) then
    return false;
  end if;
  execute format('select t.request_id::text from public.%I t where t.id = $1', p_kind) into v_request using p_id;
  return coalesce(v_request = a.run_request_id::text, false);
end $function$;
CREATE OR REPLACE FUNCTION public.inference_refusal_code(p_reason text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case p_reason
    when 'cap' then 'sdd:allowance_cap'
    when 'paused' then 'sdd:ai_paused'
    when 'profile_unavailable' then 'sdd:profile_unavailable'
    when 'key_unavailable' then 'sdd:key_unavailable'
    when 'key_invalid' then 'sdd:key_invalid'
    when 'requester_not_member' then 'sdd:requester_not_member'
  end
$function$;
revoke execute on function god_act_subject_kind() from public, anon, authenticated, service_role;
revoke execute on function god_act_subject_id() from public, anon, authenticated, service_role;
revoke execute on function god_set_aside_record(text, text, uuid) from public, anon, authenticated, service_role;
revoke execute on function inference_refusal_code(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the status-form refusals (DEC-398, DEC-403)

CREATE OR REPLACE FUNCTION public.authorize_object_access(p_sha text, p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_path text; v_mime text; v_size bigint;
begin
  if not is_current_member(p_project, p_actor) and not god_set_aside('C-06-membership', 'projects', p_project) then
    insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, false, 'not a current member');
    return jsonb_build_object('allowed', false, 'reason', 'C-06-membership');
  end if;
  select o.storage_path, o.mime, o.size_bytes into v_path, v_mime, v_size
    from objects o join object_bindings b on b.sha256 = o.sha256
    where o.sha256 = p_sha and b.project_id = p_project and b.tombstoned_at is null;
  if not found then
    insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, false, 'no live binding in project');
    return jsonb_build_object('allowed', false, 'reason', 'sdd:record_missing');
  end if;
  insert into object_access_log (sha256, project_id, actor_id, allowed, reason) values (p_sha, p_project, p_actor, true, case when is_current_member(p_project, p_actor) then 'current member' else 'C-06-membership set aside by a GOD act' end);
  return jsonb_build_object('allowed', true, 'storage_path', v_path, 'mime', v_mime, 'size_bytes', v_size, 'expires_in_seconds', 60);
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
      case when exists (select 1 from installation_settings where owner_recovery_email is not null) then 'core:recovery_lapsed' else 'core:record_missing' end);
  end if;
  -- the one the screen showed, or none: a cancel never ends an owner recovery its sender has not seen
  if v_pending is distinct from p_decision_id and not god_set_aside('core:recovery_replaced', 'installation', god_installation_id()) then
    return jsonb_build_object('status', 'refused', 'reason', 'core:recovery_replaced');
  end if;
  insert into installation_decisions (method, actor_id, email, request_id) values ('owner-recovery-cancelled', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now() where id = 1;
  return log_and_return(p_request_id, 'cancel_owner_recovery', p_actor, jsonb_build_object('status', 'cancelled',
    'method', 'owner-recovery-cancelled', 'decision_id', v_id, 'decided_at', v_at));
end $function$;
CREATE OR REPLACE FUNCTION public.cloud_claim(p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_job inference_jobs; v_prof profiles; v_claim uuid := gen_random_uuid(); v_refusal text; v_resv jsonb;
begin
  perform maintenance_guard();
  perform expire_jobs();   -- a lapsed lease requeued, an expired job ended, a paused or unavailable one refused (0105)
  select j.* into v_job from inference_jobs j join profiles p on p.id = j.profile_id
    where j.id = p_job and j.status = 'queued' and j.expires_at > now() and p.route_class = 'cloud'
    for update of j skip locked;
  if not found then return jsonb_build_object('status', 'none', 'job_id', p_job); end if;
  v_refusal := cloud_job_refusal(v_job.id);   -- REQ-KEY-06 at the send, before any key is read (0117)
  if v_refusal is not null then
    perform end_cloud_job_refused(v_job.id, v_refusal);
    return jsonb_build_object('status', 'refused', 'job_id', v_job.id, 'reason', inference_refusal_code(v_refusal));
  end if;
  select * into v_prof from profiles where id = v_job.profile_id;
  -- DEC-323: sent before and its reservation settled when the lease lapsed: this send takes a new one, or is refused cap
  if v_job.attempts > 0 and v_job.key_source = 'organization'
     and not exists (select 1 from allowance_reservations where job_id = v_job.id and status = 'reserved') then
    v_resv := reserve_allowance(v_job.id, case when v_prof.paid then v_prof.est_cost_usd else 0 end, v_job.created_by, gen_random_uuid());
    if v_resv->>'status' = 'refused' then
      perform end_cloud_job_refused(v_job.id, 'cap');
      return jsonb_build_object('status', 'refused', 'job_id', v_job.id, 'reason', 'sdd:allowance_cap');
    end if;
  end if;
  update inference_jobs set status = 'claimed', device_id = null, lease_until = now() + interval '180 seconds', claim_id = v_claim, attempts = attempts + 1
   where id = v_job.id;
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'claim_id', v_claim, 'attempt', v_job.attempts + 1, 'lease_seconds', 180,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material', connector_material(v_job.id),
    'created_by', v_job.created_by, 'project_id', v_job.project_id,
    'key', jsonb_build_object('source', v_job.key_source, 'key_id', v_job.key_id),
    'profile', jsonb_build_object('id', v_prof.id, 'adapter', v_prof.adapter, 'endpoint', v_prof.endpoint, 'model_id', v_prof.model_id));
end $function$;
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
    if not god_set_aside('core:not_owner', 'users', p_user) then return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner'); end if;
  end if;
  if p_reason is null or btrim(p_reason) = '' or length(p_reason) > 1000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: give the reason for ending this admission (1 to 1000 characters)' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- before the first lock of a row and the first write (0147)
  perform 1 from org_admins where effective_to is null for update;   -- serializes with the owner moves (0110)
  select email, admitted_at into v_email, v_admitted from users where id = p_user for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such person' using errcode = 'P0001'; end if;
  -- S holds GOD while S (REQ-GOD-01), so no other holder is ever the only one: that refusal no longer arises (SPEC v0.18)
  if v_admitted is not null and is_org_admin(p_user) then   -- S's own admission (DEC-370 B1): hand over the role first
    raise exception 'ERR_FORBIDDEN: [god:not_owner] The organization owner''s own admission is not ended, also not by a GOD act.' using errcode = 'P0001';
  end if;
  v_refusal := case
    when v_admitted is null and not god_set_aside('core:admission_not_current', 'users', p_user) then 'core:admission_not_current'
    when exists (select 1 from approver_assignments a where a.user_id = p_user and a.effective_to is null and is_current_member(a.project_id, p_user))
         and not god_set_aside('core:person_is_approver', 'users', p_user) then 'core:person_is_approver'
    when exists (select 1 from evidence_reviewer_designations e where e.user_id = p_user and e.effective_to is null)
         and not god_set_aside('core:person_is_evidence_reviewer', 'users', p_user) then 'core:person_is_evidence_reviewer'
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
CREATE OR REPLACE FUNCTION public.first_owner(p_actor uuid, p_request_id uuid, p_configured_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_reason text; v_id uuid; v_at timestamptz;
        v_conf text := nullif(lower(btrim(coalesce(p_configured_email, ''))), '');
begin
  perform maintenance_guard();
  -- one first sign-in at a time: a concurrent one waits here, then reads the state the first committed
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'first_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'closed');   -- any S ever, not only a current one (review low 4)
  end if;
  select first_owner_email into v_email from installation_settings where id = 1;
  if v_email is not null and v_conf is not null and v_email <> v_conf then
    return jsonb_build_object('status', 'refused', 'reason', 'core:owner_email_misconfigured');   -- the settings table and the configuration disagree
  end if;
  v_email := coalesce(v_email, v_conf);
  if v_email is null then return jsonb_build_object('status', 'refused', 'reason', 'core:owner_email_not_configured'); end if;
  v_reason := owner_identity_refusal(p_actor, v_email);   -- 0110: the shared identity checks
  if v_reason is not null then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', v_reason); end if;
  if not exists (select 1 from users where id = p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'core:user_row_missing'); end if;

  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = coalesce(admitted_by, p_actor) where id = p_actor;
  insert into org_admins (user_id, created_by) values (p_actor, p_actor);
  insert into installation_decisions (method, actor_id, email, request_id) values ('first-owner', p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  return log_and_return(p_request_id, 'first_owner', p_actor, jsonb_build_object('status', 'admitted', 'user_id', p_actor,
    'decision_id', v_id, 'method', 'first-owner', 'decided_at', v_at));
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
  if p_to = p_actor then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'self'); end if;
  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first row lock: waits for an end in flight (0135)
  if not is_admitted(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'not-admitted'); end if;
  v_resp := move_org_admin(p_to, 'handover', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_resp; end if;
  return log_and_return(p_request_id, 'hand_over_org_admin', p_actor, v_resp);
end $function$;
CREATE OR REPLACE FUNCTION public.move_org_admin(p_to uuid, p_method text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_email text; v_reason text; v_from uuid; v_id uuid; v_at timestamptz; v_row uuid; v_op text := replace(p_method, '-', '_');
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock; the caller already holds it when it checked its actor
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));   -- after the owner lock, before any row lock or write
  select lower(btrim(coalesce(email, ''))) into v_email from auth.users where id = p_to;
  v_reason := owner_identity_refusal(p_to, v_email);
  if v_reason is not null then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', v_reason); end if;
  if is_org_admin(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'already-owner'); end if;
  update org_admins set effective_to = now() where effective_to is null returning user_id into v_from;
  insert into org_admins (user_id, created_by) values (p_to, p_actor);
  insert into installation_decisions (method, actor_id, email, request_id) values (p_method, p_actor, v_email, p_request_id)
    returning id, decided_at into v_id, v_at;
  update installation_settings set owner_recovery_email = null, owner_recovery_started_at = null, owner_recovery_decision_id = null, updated_at = now()
    where id = 1 and owner_recovery_email is not null;
  -- the outgoing owner's holding, on a handover and on an owner recovery alike (REQ-DIST-14, REQ-DIST-15: every GOD holding stays
  -- as it is until the new owner revokes it): they keep GOD as a holder, a row of their own when they held it only as S, its
  -- granter the outgoing S carrying their holding on in this act; a row they already had stays
  if v_from is not null and not exists (select 1 from god_holders where user_id = v_from and effective_to is null) then
    insert into god_holders (user_id, granted_by) values (v_from, v_from) returning id into v_row;
    perform god_holding_entry('grant', v_op, v_from, v_from, p_actor, 'god_holders', v_row);
  end if;
  -- the new S holds GOD as S, without a grant (D-065, proposal 1)
  perform god_holding_entry('grant', v_op, p_to, null, p_actor, 'installation_decisions', v_id);
  return jsonb_build_object('status', 'moved', 'method', p_method, 'from_user_id', v_from, 'to_user_id', p_to,
    'decision_id', v_id, 'decided_at', v_at);
end $function$;
CREATE OR REPLACE FUNCTION public.remove_provider_key(p_profile uuid, p_owner_kind text, p_owner_user uuid, p_cause text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_ok boolean; v_at timestamptz := now();
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_provider_key', p_actor); if v_resp is not null then return v_resp; end if;
  if p_owner_kind not in ('organization', 'member') or (p_owner_kind = 'organization') <> (p_owner_user is null)
     or p_cause not in ('removed_by_owner', 'removed_by_s') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a removal names an organization slot with cause removed_by_owner, or a member slot with removed_by_owner or removed_by_s' using errcode = 'P0001';
  end if;
  if p_cause = 'removed_by_s' and p_owner_kind <> 'member' then   -- a cause the key events could store (review round 2, M-1)
    if not god_set_aside('core:removal_cause_member_only', 'profiles', p_profile) then raise exception 'ERR_UNPROCESSABLE: [core:removal_cause_member_only] This is refused because the cause removed_by_s is only for a member''s key; the organization''s key is removed by its owner. Remove it with the cause removed_by_owner. Detail: a removal names an organization slot with cause removed_by_owner, or a member slot with removed_by_owner or removed_by_s' using errcode = 'P0001'; end if;
  end if;
  v_ok := p_actor is not null and is_admitted(p_actor) and case
    when p_owner_kind = 'organization' then is_org_admin(p_actor)
    when p_cause = 'removed_by_owner' then p_owner_user = p_actor
    else is_org_admin(p_actor) end;
  -- not admitted is core:not_admitted and not the key's owner core:not_key_owner (0147, M3; T-GOD02-04c, DEC-398): each is set aside
  -- only by an act naming it, and the owner check still applies after the first
  if not v_ok then
    if (p_actor is null or not is_admitted(p_actor)) and not god_set_aside('core:not_admitted', 'profiles', p_profile) then
      return jsonb_build_object('status', 'refused', 'reason', 'core:not_admitted');
    end if;
    if not coalesce(case when p_owner_kind = 'organization' then is_org_admin(p_actor) when p_cause = 'removed_by_owner' then p_owner_user = p_actor
                         else is_org_admin(p_actor) end, false) and not god_set_aside('core:not_key_owner', 'profiles', p_profile) then
      return jsonb_build_object('status', 'refused', 'reason', 'core:not_key_owner');
    end if;
  end if;
  perform provider_key_slot_lock(p_profile, p_owner_kind, p_owner_user);
  select id into v_id from provider_keys where profile_id = p_profile and owner_kind = p_owner_kind and owner_user is not distinct from p_owner_user;
  if v_id is null then
    v_resp := jsonb_build_object('status', 'none', 'state', 'none');
  else
    perform drop_provider_keys(array[v_id], p_cause, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', 'removed', 'state', 'removed', 'removed_at', v_at);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_provider_key', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.reserve_allowance(p_job uuid, p_amount numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_cap numeric; v_used numeric; v_id uuid; v_resp jsonb;
begin
  perform maintenance_guard();
  select r into v_resp from replay(p_request_id, 'reserve_allowance', p_actor) r where r is not null; if found then return v_resp; end if;  -- retry never double-reserves
  perform expire_jobs();                                                                             -- expired estimates released before the count (F-094)
  select cap_usd into v_cap from org_policy where id = 1 for update;                                                   -- concurrent reservations serialize here
  select coalesce(sum(amount_usd), 0) into v_used from allowance_reservations where period = current_period() and status in ('reserved', 'settled');
  if p_amount > 0 and v_used + p_amount > v_cap and not god_set_aside_record('sdd:allowance_cap', 'inference_jobs', p_job) then
    v_resp := jsonb_build_object('status', 'refused', 'reason', 'sdd:allowance_cap', 'cap_usd', v_cap, 'committed_usd', v_used, 'requested_usd', p_amount, 'period', current_period());
  else
    insert into allowance_reservations (job_id, period, amount_usd, status, request_id, created_by) values (p_job, current_period(), p_amount, 'reserved', p_request_id, p_actor) returning id into v_id;
    v_resp := jsonb_build_object('status', 'reserved', 'reservation_id', v_id, 'amount_usd', p_amount, 'cap_usd', v_cap, 'committed_usd', v_used + p_amount, 'period', current_period());
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'reserve_allowance', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.save_provider_key(p_key_id uuid, p_profile uuid, p_owner_kind text, p_ciphertext text, p_nonce text, p_kek_version integer, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_owner uuid; v_provider text; v_old uuid; v_at timestamptz := now();
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'save_provider_key', p_actor); if v_resp is not null then return v_resp; end if;
  if p_owner_kind not in ('organization', 'member') then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: owner kind must be organization or member' using errcode = 'P0001'; end if;
  -- review H1: the actor's row and, for a member key, the profile's row are locked (share) before they are read, so a save waits for
  -- an admission end (users for update) or a withdrawal (profiles for update) in flight and then sees it, and refuses (0119)
  perform 1 from users where id = p_actor for share;
  if p_owner_kind = 'member' then perform 1 from profiles where id = p_profile for share; end if;
  -- REQ-KEY-03, REQ-KEY-04: nothing stored (0147, M3); each refusal is its own rule, set aside only by an act naming its code
  if (p_actor is null or not is_admitted(p_actor)) and not god_set_aside('core:not_admitted', 'profiles', p_profile) then
    return jsonb_build_object('status', 'refused', 'reason', 'core:not_admitted');
  end if;
  if p_owner_kind = 'organization' and not coalesce(is_org_admin(p_actor), false) and not god_set_aside('core:not_owner', 'profiles', p_profile) then
    return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner');
  end if;
  if not exists (select 1 from profiles where id = p_profile) then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such profile' using errcode = 'P0001'; end if;
  v_provider := profile_key_provider(p_profile);
  if v_provider is null then raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a key belongs to a cloud profile of the catalog (REQ-KEY-01)' using errcode = 'P0001'; end if;
  v_owner := case when p_owner_kind = 'member' then p_actor end;
  perform provider_key_slot_lock(p_profile, p_owner_kind, v_owner);
  if p_owner_kind = 'member' and not member_keys_allowed(p_profile) and not god_set_aside('core:member_keys_not_allowed', 'profiles', p_profile) then
    return jsonb_build_object('status', 'refused', 'reason', 'core:member_keys_not_allowed');   -- REQ-KEY-02: nothing stored
  end if;
  select id into v_old from provider_keys where profile_id = p_profile and owner_kind = p_owner_kind and owner_user is not distinct from v_owner;
  delete from provider_keys where id = v_old;   -- a replacement: the old row goes in the same transaction (ADR-010 point 1)
  insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_at, saved_by)
    values (p_key_id, p_profile, p_owner_kind, v_owner, v_provider, 'saved', p_ciphertext, p_nonce, p_kek_version, v_at, p_actor);
  insert into provider_key_events (profile_id, owner_kind, owner_user, actor_id, event, request_id, at)
    values (p_profile, p_owner_kind, v_owner, p_actor, case when v_old is null then 'saved' else 'replaced' end, p_request_id, v_at);
  v_resp := jsonb_build_object('status', case when v_old is null then 'saved' else 'replaced' end, 'state', 'saved', 'saved_at', v_at);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'save_provider_key', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.shell_handover_issue(p_user uuid, p_challenge text, p_code_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_expires timestamptz;
begin
  perform maintenance_guard();
  if not exists (select 1 from users where id = p_user) then return jsonb_build_object('status', 'refused', 'reason', 'core:user_row_missing'); end if;
  delete from shell_handovers where expires_at < now() - interval '1 day';
  insert into shell_handovers (code_hash, challenge, user_id, expires_at)
    values (p_code_hash, p_challenge, p_user, now() + interval '60 seconds') returning expires_at into v_expires;
  return jsonb_build_object('status', 'issued', 'expires_at', v_expires);
end $function$;
CREATE OR REPLACE FUNCTION public.shell_handover_take(p_code_hash text, p_challenge text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_row shell_handovers; v_state text;
begin
  perform maintenance_guard();
  select * into v_row from shell_handovers where code_hash = p_code_hash for update;
  if not found then return jsonb_build_object('status', 'refused', 'reason', 'core:handover_unknown'); end if;
  v_state := shell_handover_state(v_row.used_at, v_row.expires_at);
  if v_state <> 'open' then
    return jsonb_build_object('status', 'refused', 'reason', case v_state when 'used' then 'core:handover_used' else 'core:handover_expired' end);
  end if;
  if p_challenge is null or p_challenge <> v_row.challenge then return jsonb_build_object('status', 'refused', 'reason', 'core:handover_verifier'); end if;
  update shell_handovers set used_at = now() where id = v_row.id;
  return jsonb_build_object('status', 'taken', 'user_id', v_row.user_id);
end $function$;
CREATE OR REPLACE FUNCTION public.start_owner_recovery(p_email text, p_operator text, p_reason text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_op text := btrim(coalesce(p_operator, '')); v_reason text := btrim(coalesce(p_reason, ''));
        v_replaced boolean; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard();
  lock table installation_settings in exclusive mode;   -- the owner lock, before any state is read
  if length(v_email) > 320 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape', 'cause', 'malformed-email');
  end if;
  if v_op = '' or length(v_op) > 200 then return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape', 'cause', 'malformed-operator'); end if;
  if v_reason = '' or length(v_reason) > 1000 then return jsonb_build_object('status', 'refused', 'reason', 'core:input_shape', 'cause', 'malformed-reason'); end if;
  if not exists (select 1 from org_admins) then return jsonb_build_object('status', 'refused', 'reason', 'core:never_owned'); end if;
  if exists (select 1 from org_admins a join users u on u.id = a.user_id left join auth.users au on au.id = a.user_id
             where a.effective_to is null and v_email in (lower(btrim(u.email)), lower(btrim(au.email)))) then
    return jsonb_build_object('status', 'refused', 'reason', 'god:not_owner', 'cause', 'current-owner');
  end if;
  v_replaced := exists (select 1 from owner_recovery_pending());
  insert into installation_decisions (method, actor_id, operator, reason, email, request_id)
    values ('owner-recovery-started', null, v_op, v_reason, v_email, p_request_id) returning id, decided_at into v_id, v_at;
  insert into installation_settings (id, owner_recovery_email, owner_recovery_started_at, owner_recovery_decision_id, updated_at)
    values (1, v_email, v_at, v_id, now())
    on conflict (id) do update set owner_recovery_email = excluded.owner_recovery_email, owner_recovery_started_at = excluded.owner_recovery_started_at,
      owner_recovery_decision_id = excluded.owner_recovery_decision_id, updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'started', 'method', 'owner-recovery-started', 'decision_id', v_id, 'started_at', v_at,
    'expires_at', v_at + interval '7 days', 'replaced', v_replaced);
end $function$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- SDD's guards, the immutability triggers, connector_replay and record_mail_state, and god_run_operation

CREATE OR REPLACE FUNCTION public.add_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_member', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes membership changes on this project (F-099)
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.' using errcode = 'P0001'; end if; end if;   -- under the lock (review4)
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: user is not admitted' using errcode = 'P0001'; end if; end if;
  if is_current_member(p_project, p_user) then
    v_resp := jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'user_id', p_user);
  else
    insert into memberships (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    v_resp := jsonb_build_object('status', 'added', 'project_id', p_project, 'user_id', p_user);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_member', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.answer_question(p_question uuid, p_text text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_conv uuid; v_current uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'answer_question', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, conversation_id into v_project, v_conv from questions where id = p_question;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'questions', p_question) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from conversations where id = v_conv for update;
  select id into v_current from questions where conversation_id = v_conv and status = 'open' order by seq limit 1;
  if v_current is distinct from p_question then
    if not god_set_aside('sdd:question_not_current', 'questions', p_question) then raise exception 'ERR_UNPROCESSABLE: [sdd:question_not_current] This is refused because this is not the conversation''s current question. Answer the current question. Detail: not the current question' using errcode = 'P0001'; end if;
  end if;
  insert into answers (question_id, project_id, text, created_by) values (p_question, v_project, p_text, p_actor);
  update questions set status = 'answered' where id = p_question;
  v_resp := jsonb_build_object('status', 'answered', 'question_id', p_question);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'answer_question', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.apply_adapter_migration(p_project uuid, p_adapter text, p_to text, p_report_sha256 text, p_probe jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_cfg jsonb; m adapter_migrations; v_gen integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'apply_adapter_migration', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver migrates project adapters' using errcode = 'P0001'; end if; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_cfg := adapter_config(p_project, p_adapter);
  select * into m from adapter_migrations where project_id = p_project and adapter = p_adapter order by seq desc limit 1;
  -- No migration record at all is a fact of the data. No act sets it aside. A record in another step is the rule (review of 7977ca3a9, M-1).
  if not found then raise exception 'ERR_UNPROCESSABLE: [sdd:dry_run_missing] This is refused because no successful dry-run is recorded for this migration. Dry-run first. Detail: no dry-run recorded for this migration; dry-run first (REQ-ADP-06)' using errcode = 'P0001'; end if;
  if m.step not in ('dry_run', 'failed') then if not god_set_aside('sdd:dry_run_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:dry_run_missing] This is refused because no successful dry-run is recorded for this migration. Dry-run first. Detail: no dry-run recorded for this migration; dry-run first (REQ-ADP-06)' using errcode = 'P0001'; end if; end if;
  if m.step = 'failed' then if not god_set_aside('sdd:dry_run_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:dry_run_missing] This is refused because no successful dry-run is recorded for this migration. Dry-run first. Detail: the latest dry-run failed; the current configuration stays (REQ-ADP-06)' using errcode = 'P0001'; end if; end if;
  if m.to_version is distinct from p_to or m.report_sha256 is distinct from p_report_sha256 then
    if not god_set_aside('sdd:dry_run_stale', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:dry_run_stale] This is refused because the configuration or the dry-run changed after the dry-run was recorded. Dry-run again. Detail: this is not the latest recorded dry-run (target or report digest differs)' using errcode = 'P0001'; end if;
  end if;
  if m.config_generation is distinct from (v_cfg->>'generation')::integer or m.from_version is distinct from v_cfg->>'adapter_version' then
    if not god_set_aside('sdd:dry_run_stale', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:dry_run_stale] This is refused because the configuration or the dry-run changed after the dry-run was recorded. Dry-run again. Detail: the configuration changed since the dry-run; dry-run again' using errcode = 'P0001'; end if;
  end if;
  if p_probe is null or jsonb_typeof(p_probe->'compatible') <> 'boolean' or not (p_probe->>'compatible')::boolean or (p_probe->>'adapterVersion') is distinct from p_to then
    if not god_set_aside('sdd:adapter_incompatible', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:adapter_incompatible] This is refused because the toolkit export is not compatible with the declared configuration. Change the configuration or the version. Detail: version % is not compatible with the declared configuration; the current configuration stays', p_to using errcode = 'P0001'; end if;
  end if;
  v_gen := (v_cfg->>'generation')::integer + 1;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, (v_cfg->>'enabled')::boolean, v_cfg->'declared', p_probe, p_to, p_actor, gen_random_uuid());
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, 'applied', m.from_version, p_to, v_gen, jsonb_build_object('dry_run', m.id), m.report_sha256, p_actor, p_request_id);
  return log_and_return(p_request_id, 'apply_adapter_migration', p_actor, jsonb_build_object('status', 'applied', 'adapter', p_adapter, 'from_version', m.from_version,
    'to_version', p_to, 'generation', v_gen, 'backup_generation', v_gen - 1));
end $function$;
CREATE OR REPLACE FUNCTION public.apply_proposal(p_proposal uuid, p_content jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_draft uuid; v_base integer; v_content jsonb; v_status text; v_save jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'apply_proposal', p_actor); if v_resp is not null then return v_resp; end if;
  select p.project_id into v_project from proposals p where p.id = p_proposal;
  if found and not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'proposals', p_proposal) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock (review4)
  select p.project_id, c.draft_id, p.base_version, p.content, p.status into v_project, v_draft, v_base, v_content, v_status
    from proposals p join conversations c on c.id = p.conversation_id where p.id = p_proposal for update of p;   -- F-090
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'proposals', p_proposal) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if v_status <> 'proposed' then if not god_set_aside('sdd:proposal_decided', 'proposals', p_proposal) then raise exception 'ERR_UNPROCESSABLE: [sdd:proposal_decided] This is refused because the proposal is already applied or discarded. Ask for a new proposal. Detail: proposal already %', v_status using errcode = 'P0001'; end if; end if;
  -- the inner form: this function checked the actor's membership of v_project above, so it does not ask a check of the draft
  -- again (review of 71a615c0f, H1). save_draft_write still checks that the draft is in v_project.
  v_save := save_draft_write(v_project, v_draft, v_base, coalesce(p_content, v_content), p_actor, gen_random_uuid());
  if v_save->>'status' = 'saved' then
    update proposals set status = 'applied', applied_version = (v_save->>'version')::integer where id = p_proposal;
  else
    update proposals set status = 'conflicted' where id = p_proposal;
  end if;
  v_resp := jsonb_build_object('proposal_id', p_proposal, 'proposal_status', case when v_save->>'status' = 'saved' then 'applied' else 'conflicted' end) || v_save;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'apply_proposal', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.appoint_approver(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'appoint_approver', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: approver must be an admitted user' using errcode = 'P0001'; end if; end if;
  perform 1 from projects where id = p_project for update;
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: approver must be an admitted user' using errcode = 'P0001'; end if; end if;
  if exists (select 1 from evidence_reviewer_designations where project_id = p_project and user_id = p_user and effective_to is null) then
    if not god_set_aside('sdd:separation_of_duties', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the evidence reviewer cannot be the approver (REQ-ACC-07, DEC-073); designate another evidence reviewer first' using errcode = 'P0001'; end if;
  end if;
  select user_id into v_prev from approver_assignments where project_id = p_project and effective_to is null;
  if v_prev = p_user then
    v_resp := jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'approver_id', p_user);
  else
    update approver_assignments set effective_to = now() where project_id = p_project and effective_to is null;
    if not is_current_member(p_project, p_user) then
      insert into memberships (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    end if;
    insert into approver_assignments (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    v_resp := jsonb_build_object('status', 'appointed', 'project_id', p_project, 'approver_id', p_user, 'previous_approver_id', v_prev);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'appoint_approver', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.ask_question(p_conversation uuid, p_text text, p_source text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_seq integer; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'ask_question', p_actor); if v_resp is not null then return v_resp; end if;
  if p_source is distinct from 'manual' then if not god_set_aside('sdd:manual_source_only', 'conversations', p_conversation) then raise exception 'ERR_UNPROCESSABLE: [sdd:manual_source_only] This is refused because a person records only manual content here; AI output comes only from the connector. Record it as manual. Detail: source must be manual; AI output comes only from the connector' using errcode = 'P0001'; end if; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from conversations where id = p_conversation for update;
  select coalesce(max(seq), 0) + 1 into v_seq from questions where conversation_id = p_conversation;
  insert into questions (conversation_id, project_id, seq, text, source, created_by) values (p_conversation, v_project, v_seq, p_text, p_source, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'queued', 'question_id', v_id, 'seq', v_seq);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'ask_question', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.bind_attachment(p_upload uuid, p_verified_size bigint, p_verified_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; u object_uploads; v_tomb timestamptz;
begin
  perform maintenance_guard();
  u := own_upload(p_upload, p_actor, true);
  v_resp := attachment_replay(p_request_id, p_actor, 'bind_attachment'); if v_resp is not null then return v_resp; end if;
  if u.status = 'bound' then
    return log_and_return(p_request_id, 'bind_attachment', p_actor, jsonb_build_object('status', 'bound', 'upload_id', u.id, 'project_id', u.project_id,
      'sha256', u.sha256, 'size_bytes', u.size_bytes, 'mime', u.mime));
  end if;
  if u.expires_at < now() then if not god_set_aside('sdd:upload_expired', 'object_uploads', p_upload) then raise exception 'ERR_UNPROCESSABLE: [sdd:upload_expired] This is refused because the upload intent expired. Stage the attachment again. Detail: the upload intent expired; stage the attachment again' using errcode = 'P0001'; end if; end if;
  if p_verified_sha256 is null or p_verified_size is null then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist: the staged object was not found in storage; upload the bytes before binding' using errcode = 'P0001';
  end if;
  if p_verified_sha256 <> u.sha256 or p_verified_size <> u.size_bytes then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the uploaded bytes do not match the staged length and SHA-256 (measured % bytes, %); nothing was bound',
      p_verified_size, left(p_verified_sha256, 12) using errcode = 'P0001';
  end if;
  select tombstoned_at into v_tomb from object_bindings where sha256 = u.sha256 and project_id = u.project_id;
  if v_tomb is not null then
    if not god_set_aside('sdd:object_tombstoned', 'object_uploads', p_upload) then raise exception 'ERR_CONFLICT: [sdd:object_tombstoned] This is refused because the stored file was tombstoned in this project. Upload a new file. Detail: this object was tombstoned in the project; a tombstone is not reversed during the pilot' using errcode = 'P0001'; end if;
  end if;
  insert into objects (sha256, size_bytes, mime, storage_path, created_by) values (u.sha256, u.size_bytes, u.mime, u.storage_path, p_actor)
    on conflict (sha256) do nothing;   -- content-addressed and write-once: the first stored copy stays the record
  insert into object_bindings (sha256, project_id, created_by) values (u.sha256, u.project_id, p_actor) on conflict (sha256, project_id) do nothing;
  update object_uploads set status = 'bound', bound_at = now() where id = u.id;
  return log_and_return(p_request_id, 'bind_attachment', p_actor, jsonb_build_object('status', 'bound', 'upload_id', u.id, 'project_id', u.project_id,
    'sha256', u.sha256, 'size_bytes', u.size_bytes, 'mime', u.mime));
end $function$;
CREATE OR REPLACE FUNCTION public.bootstrap_load(p_bundle jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sha text; v_prev bootstrap_loads; v_load uuid := gen_random_uuid(); v_now timestamptz := now();
  v_proj uuid; v_pkg uuid; v_rev uuid; v_prev_rev uuid; v_prev_status text; v_cur uuid; v_id uuid; v_del uuid; v_sub uuid;
  v_p jsonb; v_r jsonb; v_x jsonb; v_g jsonb; v_who uuid; v_at timestamptz; v_src text; v_where text;
  v_sha_c text; v_approver uuid; v_members uuid[] := '{}'; v_n jsonb; v_status text; v_crit text[]; v_ev text[];
  v_keys text[] := '{}'; v_g1 jsonb; v_pred uuid; v_evrev uuid; v_proj_at timestamptz; v_ev_from timestamptz; v_expect int; v_reviewer uuid; v_submitter uuid; v_blockers jsonb; v_rev_at timestamptz;
  v_email text; v_appr_from timestamptz; v_res jsonb; v_res_by uuid; v_res_at timestamptz; v_rsrc text;
begin
  perform maintenance_guard();
  lock table bootstrap_loads in exclusive mode;   -- one load at a time; a second waits and then sees the first
  if not is_org_admin(p_actor) then
    if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner loads the seed' using errcode = 'P0001'; end if;
  end if;
  if p_bundle is null or jsonb_typeof(p_bundle) <> 'object' or p_bundle->>'schema' is distinct from 'sdd-seed/1'
     or jsonb_typeof(p_bundle->'project') is distinct from 'object' or jsonb_typeof(p_bundle->'packages') is distinct from 'array'
     or coalesce(jsonb_typeof(p_bundle->'tasks'), 'array') <> 'array' or coalesce(btrim(p_bundle#>>'{project,name}'), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the seed bundle must be an object of schema sdd-seed/1 with a named project, a packages array and a tasks array' using errcode = 'P0001';
  end if;
  v_sha := canonical_sha256(p_bundle);
  select * into v_prev from bootstrap_loads limit 1;
  if v_prev.id is not null then
    if v_prev.bundle_sha256 = v_sha then return v_prev.result || jsonb_build_object('status', 'already-loaded'); end if;
    raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: the seed is already loaded (bundle %); a load happens once', left(v_prev.bundle_sha256, 12) using errcode = 'P0001';
  end if;

  -- the project, its members and its approver, as recorded; every person named below must be one of these members
  v_who := bootstrap_person(p_bundle#>>'{project,created_by}', 'project.created_by');
  v_at := bootstrap_at(p_bundle#>>'{project,created_at}', 'project');
  insert into projects (name, created_at, created_by) values (p_bundle#>>'{project,name}', v_at, v_who) returning id into v_proj;
  v_proj_at := v_at;
  perform bootstrap_prov(v_load, v_proj, 'projects', v_proj, coalesce(p_bundle->>'source_commit', 'seed'), v_who, v_at, p_actor, v_now);
  if coalesce(jsonb_typeof(p_bundle#>'{project,members}'), '') <> 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: project.members must list the members' using errcode = 'P0001';
  end if;
  -- a member is an email, or {email, from, source} with the time they joined (L3; default the project's creation, not before it)
  for v_x in select * from jsonb_array_elements(p_bundle#>'{project,members}') loop
    v_email := case when jsonb_typeof(v_x) = 'object' then v_x->>'email' else v_x #>> '{}' end;
    v_id := bootstrap_person(v_email, 'project.members');
    if v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: project.members names % twice', v_email using errcode = 'P0001'; end if;
    v_members := v_members || v_id;
    v_at := case when jsonb_typeof(v_x) = 'object' and v_x ? 'from' then bootstrap_at(v_x->>'from', 'project.members ' || v_email) else v_proj_at end;
    if v_at < v_proj_at then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: project.members % joined before the project was created', v_email using errcode = 'P0001'; end if;
    insert into memberships (project_id, user_id, effective_from, created_by) values (v_proj, v_id, v_at, v_who) returning id into v_id;
    perform bootstrap_prov(v_load, v_proj, 'memberships', v_id, coalesce(case when jsonb_typeof(v_x) = 'object' then v_x->>'source' end, 'project.members'), v_who, v_at, p_actor, v_now);
  end loop;
  if not (select created_by from projects where id = v_proj) = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the project was created by a non-member' using errcode = 'P0001'; end if;
  -- the approver: an email, or {email, from, source} with the time of the assignment (L3; as a member's)
  v_x := p_bundle#>'{project,approver}';
  v_email := case when jsonb_typeof(v_x) = 'object' then v_x->>'email' else v_x #>> '{}' end;
  v_approver := bootstrap_person(v_email, 'project.approver');
  if not v_approver = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the approver % is not a project member', v_email using errcode = 'P0001'; end if;
  v_appr_from := case when jsonb_typeof(v_x) = 'object' and v_x ? 'from' then bootstrap_at(v_x->>'from', 'project.approver') else v_proj_at end;
  if v_appr_from < v_proj_at then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the approver % is assigned before the project was created', v_email using errcode = 'P0001'; end if;
  if v_appr_from < (select effective_from from memberships where project_id = v_proj and user_id = v_approver) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the approver % is assigned before joining the project', v_email using errcode = 'P0001';
  end if;
  insert into approver_assignments (project_id, user_id, effective_from, created_by) values (v_proj, v_approver, v_appr_from, v_who) returning id into v_id;
  perform bootstrap_prov(v_load, v_proj, 'approver_assignments', v_id, coalesce(case when jsonb_typeof(v_x) = 'object' then v_x->>'source' end, 'project.approver'), v_who, v_appr_from, p_actor, v_now);
  -- the evidence reviewer as designated by S (DEC-067, DEC-073): who assesses Gate 2 evidence
  if p_bundle#>'{project,evidence_reviewer}' is not null then
    v_evrev := bootstrap_person(p_bundle#>>'{project,evidence_reviewer,email}', 'project.evidence_reviewer');
    v_ev_from := bootstrap_at(p_bundle#>>'{project,evidence_reviewer,at}', 'project.evidence_reviewer');
    v_who := bootstrap_person(p_bundle#>>'{project,evidence_reviewer,by}', 'project.evidence_reviewer.by');
    if not v_evrev = any(v_members) or v_evrev = v_approver or not is_org_admin(v_who) or v_ev_from < v_proj_at then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: project.evidence_reviewer must be a member other than the approver, designated by the organization owner after the project was created' using errcode = 'P0001';
    end if;
    if v_ev_from < (select effective_from from memberships where project_id = v_proj and user_id = v_evrev) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: project.evidence_reviewer is designated before joining the project' using errcode = 'P0001';
    end if;
    insert into evidence_reviewer_designations (project_id, user_id, effective_from, designated_by, request_id, created_at)
      values (v_proj, v_evrev, v_ev_from, v_who, gen_random_uuid(), v_ev_from) returning id into v_id;
    perform bootstrap_prov(v_load, v_proj, 'evidence_reviewer_designations', v_id, coalesce(p_bundle#>>'{project,evidence_reviewer,source}', 'project.evidence_reviewer'), v_who, v_ev_from, p_actor, v_now);
  end if;

  for v_p in select * from jsonb_array_elements(p_bundle->'packages') loop
    if coalesce(btrim(v_p->>'key'), '') = '' or v_p->>'key' = any(v_keys) or coalesce(btrim(v_p->>'title'), '') = ''
       or jsonb_typeof(v_p->'revisions') is distinct from 'array' or coalesce(jsonb_typeof(v_p->'gate2'), 'array') <> 'array' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a package needs a unique key, a title, a revisions array and a gate2 array (%)', coalesce(v_p->>'key', '(no key)') using errcode = 'P0001';
    end if;
    v_keys := v_keys || (v_p->>'key');
    v_who := bootstrap_person(v_p->>'created_by', 'package ' || (v_p->>'key'));
    if not v_who = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: package % was created by a non-member', v_p->>'key' using errcode = 'P0001'; end if;
    v_at := bootstrap_at(v_p->>'created_at', 'package ' || (v_p->>'key'));
    if v_at < v_proj_at then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: package % is dated before its project', v_p->>'key' using errcode = 'P0001'; end if;
    insert into packages (project_id, title, created_at, created_by) values (v_proj, v_p->>'title', v_at, v_who) returning id into v_pkg;
    perform bootstrap_prov(v_load, v_proj, 'packages', v_pkg, v_p->>'key', v_who, v_at, p_actor, v_now);
    v_prev_rev := null; v_prev_status := null; v_cur := null; v_g1 := '{}'::jsonb; v_expect := 1;
    for v_r in select * from jsonb_array_elements(v_p->'revisions') order by (value->>'rev')::int loop
      v_where := format('%s rev %s', v_p->>'key', v_r->>'rev');
      if (v_r->>'rev')::int is distinct from v_expect or jsonb_typeof(v_r->'content') is distinct from 'object' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % : revisions are numbered 1, 2, … without gaps and each has its content', v_where using errcode = 'P0001';
      end if;
      v_expect := v_expect + 1;
      v_who := bootstrap_person(v_r->>'created_by', v_where);
      if not v_who = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % was created by a non-member', v_where using errcode = 'P0001'; end if;
      v_rev_at := bootstrap_at(v_r->>'created_at', v_where);
      if v_rev_at < (select created_at from packages where id = v_pkg) then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % is dated before its package', v_where using errcode = 'P0001';
      end if;
      if v_prev_rev is not null and v_rev_at < (select created_at from package_revisions where id = v_prev_rev) then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % is dated before the revision it follows', v_where using errcode = 'P0001';
      end if;
      v_sha_c := canonical_sha256(v_r->'content');
      v_g := v_r->'gate1';
      if v_g is not null and jsonb_typeof(v_g) <> 'null' and v_g->>'verdict' is distinct from 'approve' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % : only Gate 1 approvals are loaded (verdict %)', v_where, v_g->>'verdict' using errcode = 'P0001';
      end if;
      v_status := case when v_g is not null and jsonb_typeof(v_g) = 'object' then 'approved' else 'draft' end;
      -- the revision it was edited from: by default the one before, or as recorded (a new revision built on the approved one after an
      -- abandoned draft); gate1_approve's own rule: an approval replaces the current approved revision directly (ERR_STALE there)
      v_pred := v_prev_rev;
      if v_r ? 'predecessor' and jsonb_typeof(v_r->'predecessor') <> 'null' then
        select id into v_pred from package_revisions where package_id = v_pkg and rev = (v_r->>'predecessor')::int;
        if v_pred is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % names an unknown predecessor rev %', v_where, v_r->>'predecessor' using errcode = 'P0001'; end if;
      end if;
      if v_status = 'approved' and v_cur is not null and v_pred is distinct from v_cur then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % is approved over a draft, not over the current approved revision', v_where using errcode = 'P0001';
      end if;
      insert into package_revisions (package_id, project_id, rev, predecessor_id, content, content_sha256, status, created_at, created_by)
        values (v_pkg, v_proj, (v_r->>'rev')::int, v_pred, v_r->'content', v_sha_c, 'draft', v_rev_at, v_who) returning id into v_rev;
      perform bootstrap_prov(v_load, v_proj, 'package_revisions', v_rev, v_where, v_who, v_rev_at, p_actor, v_now);
      for v_x in select * from jsonb_array_elements(coalesce(v_r->'contributions', '[]'::jsonb)) loop
        v_id := bootstrap_person(v_x->>'human', 'contribution ' || coalesce(v_x->>'source', v_where));
        if not v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: contribution % names a non-member', coalesce(v_x->>'source', v_where) using errcode = 'P0001'; end if;
        insert into contributions (revision_id, project_id, human_id, kind, agent_label, subject_sha256, created_at, created_by)
          values (v_rev, v_proj, v_id, v_x->>'kind', nullif(v_x->>'agent_label', ''), v_sha_c, v_rev_at, v_id) returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'contributions', v_del, coalesce(v_x->>'source', v_where), v_id, v_rev_at, p_actor, v_now);
      end loop;
      for v_x in select * from jsonb_array_elements(coalesce(v_r->'reviews', '[]'::jsonb)) loop
        v_src := coalesce(v_x->>'source', v_where || ' review');
        v_id := bootstrap_person(v_x->>'reviewer', 'review ' || v_src);
        if not v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: review % names a non-member', v_src using errcode = 'P0001'; end if;
        if coalesce(v_x->>'blocking', '0') !~ '^\d+$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: review % : blocking must be a count', v_src using errcode = 'P0001'; end if;
        v_at := bootstrap_at(v_x->>'at', 'review ' || v_src);
        if v_at < v_rev_at then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: review % is dated before its revision', v_src using errcode = 'P0001'; end if;
        insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined, created_at)
          values (v_rev, v_proj, v_id, v_sha_c, coalesce(v_x->'findings', '[]'::jsonb),
                  -- as record_review counts it (0083): at least the findings listed as blocking
                  greatest((coalesce(v_x->>'blocking', '0'))::int, (select count(*)::int from jsonb_array_elements(case when jsonb_typeof(v_x->'findings') = 'array' then v_x->'findings' else '[]'::jsonb end) e
                                                                  where jsonb_typeof(e) = 'object' and e->>'severity' = 'blocking')),
                  v_x->>'examined', v_at) returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'reviews', v_del, v_src, v_id, v_at, p_actor, v_now);
        -- L2: the recorded resolutions of its findings (numbered as review_findings_of numbers them), as resolve_review_finding
        -- records them (0083): by the member who raised the finding or the approver, once per finding, stating what resolved it
        if coalesce(jsonb_typeof(v_x->'resolutions'), 'array') <> 'array' then
          raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: review % : resolutions must be a list', v_src using errcode = 'P0001';
        end if;
        for v_res in select * from jsonb_array_elements(coalesce(v_x->'resolutions', '[]'::jsonb)) loop
          v_rsrc := coalesce(v_res->>'source', format('%s finding %s', v_src, v_res->>'seq'));
          if coalesce(v_res->>'seq', '') !~ '^\d{1,9}$' or not exists (select 1 from review_findings_of(v_del) f where f.seq = (v_res->>'seq')::int) then
            raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the resolution % names no finding of review %', v_rsrc, v_src using errcode = 'P0001';
          end if;
          if exists (select 1 from review_finding_resolutions where review_id = v_del and seq = (v_res->>'seq')::int) then
            raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: review % resolves finding % twice; a resolution is never changed', v_src, v_res->>'seq' using errcode = 'P0001';
          end if;
          v_res_by := bootstrap_person(v_res->>'by', 'resolution ' || v_rsrc);
          v_res_at := bootstrap_at(v_res->>'at', 'resolution ' || v_rsrc);
          if v_res_by <> v_id and (v_res_by <> v_approver or v_res_at < v_appr_from) then
            raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the resolution % is not by the member who raised the finding or the approver at its time (REQ-ACC-07)', v_rsrc using errcode = 'P0001';
          end if;
          if coalesce(btrim(v_res->>'resolution'), '') = '' then
            raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the resolution % states what resolved the finding', v_rsrc using errcode = 'P0001';
          end if;
          if v_res_at < v_at then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the resolution % is dated before its review', v_rsrc using errcode = 'P0001'; end if;
          insert into review_finding_resolutions (review_id, seq, project_id, resolution, actor_id, request_id, created_at)
            values (v_del, (v_res->>'seq')::int, v_proj, btrim(v_res->>'resolution'), v_res_by, gen_random_uuid(), v_res_at) returning id into v_sub;
          perform bootstrap_prov(v_load, v_proj, 'review_finding_resolutions', v_sub, v_rsrc, v_res_by, v_res_at, p_actor, v_now);
        end loop;
      end loop;
      if v_status = 'approved' then
        v_src := coalesce(v_g->>'source', v_where || ' gate 1');
        v_who := bootstrap_person(v_g->>'actor', 'Gate 1 ' || v_src);
        v_at := bootstrap_at(v_g->>'at', 'Gate 1 ' || v_src);
        -- the evidence of a Gate 1 approval, as gate1_approve requires it: the designated approver, ready content with a declared
        -- contribution, no review with a blocking finding, and another member's review when the approver contributed (C-09, C-11)
        if v_who <> v_approver then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 1 approval % is not by the designated approver', v_src using errcode = 'P0001'; end if;
        if v_at < v_rev_at or v_at <= coalesce((select max((value)::timestamptz) from jsonb_each_text(v_g1)), '-infinity') then
          raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 1 approval % is dated before its revision or before the package''s previous approval', v_src using errcode = 'P0001';
        end if;
        v_blockers := readiness_blockers(v_r->'content', v_rev);
        if jsonb_array_length(v_blockers) > 0 then
          raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 1 approval % is on content that was not ready: %', v_src, v_blockers using errcode = 'P0001';
        end if;
        -- L2: only an unresolved blocking finding blocks, as gate1_approve (0083); a blocking finding's resolution is dated by the
        -- approval (a non-blocking one may come later, as resolve_review_finding allows)
        if exists (select 1 from review_finding_resolutions x join reviews rv on rv.id = x.review_id join lateral review_findings_of(rv.id) f on f.seq = x.seq
                    where rv.revision_id = v_rev and f.severity = 'blocking' and x.created_at > v_at) then
          raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 1 approval % is dated before a resolution of a blocking finding on its revision', v_src using errcode = 'P0001';
        end if;
        if unresolved_blocking_findings(v_rev, v_sha_c) > 0 then
          raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 1 approval % has an unresolved blocking finding (%): an unevidenced verdict is not loaded', v_src, unresolved_blocking_findings(v_rev, v_sha_c) using errcode = 'P0001';
        end if;
        if exists (select 1 from contributions where revision_id = v_rev and human_id = v_who)
           and not exists (select 1 from reviews where revision_id = v_rev and reviewer_id <> v_who and created_at <= v_at) then
          raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 1 approval % has no review by another member dated by its time, and its approver contributed: an unevidenced verdict is not loaded', v_src using errcode = 'P0001';
        end if;
        update package_revisions set status = 'approved' where id = v_rev;
        insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, decided_at, request_id, rationale)
          values (v_proj, v_pkg, v_rev, 1, 'approve', v_sha_c, v_who, v_at, gen_random_uuid(), nullif(btrim(coalesce(v_g->>'rationale', '')), ''))
          returning id into v_id;
        perform bootstrap_prov(v_load, v_proj, 'decisions', v_id, v_src, v_who, v_at, p_actor, v_now);
        if v_cur is not null then update package_revisions set status = 'superseded' where id = v_cur; end if;
        v_cur := v_rev; v_g1 := v_g1 || jsonb_build_object(v_r->>'rev', v_at);
      end if;
      v_prev_rev := v_rev; v_prev_status := v_status;
    end loop;
    if v_cur is not null then update packages set current_approved_revision = v_cur where id = v_pkg; end if;

    -- Gate 2: the delivery, its submission with declarations, evidence and the evidence reviewer's review and assessments, then the
    -- decision; the product's own acceptance check (acceptance_blockers_unscoped) must pass on what was loaded
    for v_g in select * from jsonb_array_elements(coalesce(v_p->'gate2', '[]'::jsonb)) loop
      v_src := coalesce(v_g->>'source', v_p->>'key' || ' gate 2');
      v_at := bootstrap_at(v_g->>'at', 'Gate 2 ' || v_src);
      select id, content_sha256 into v_rev, v_sha_c from package_revisions where package_id = v_pkg and rev = (v_g->>'revision')::int and status in ('approved', 'superseded');
      -- current at the time of the verdict: approved before it, and no later revision approved by then (AC-14)
      if v_rev is null or (v_g1->>(v_g->>'revision'))::timestamptz >= v_at
         or exists (select 1 from jsonb_each_text(v_g1) e where e.key::int > (v_g->>'revision')::int and e.value::timestamptz <= v_at) then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 2 acceptance % names a revision of % that was not the current approved one at its time', v_src, v_p->>'key' using errcode = 'P0001';
      end if;
      v_who := bootstrap_person(v_g->>'actor', 'Gate 2 ' || v_src);
      v_submitter := bootstrap_person(v_g#>>'{delivery,submitter}', 'delivery of ' || v_src);
      v_reviewer := bootstrap_person(v_g#>>'{review,reviewer}', 'review of ' || v_src);
      v_crit := revision_criteria(v_rev);
      select coalesce(array_agg(distinct e->>'criterion_id'), '{}') into v_ev from jsonb_array_elements(coalesce(v_g->'evidence', '[]'::jsonb)) e;
      if v_who <> v_approver or not v_submitter = any(v_members) or not v_reviewer = any(v_members)
         or v_reviewer in (v_who, v_submitter) or coalesce(v_g#>>'{delivery,manifest_sha256}', '') !~ '^[0-9a-f]{64}$'
         or coalesce(btrim(v_g#>>'{review,examined}'), '') = '' or cardinality(v_crit) = 0
         or not (v_crit <@ v_ev and v_ev <@ v_crit)
         or exists (select 1 from jsonb_array_elements(v_g->'evidence') e where e->>'result' is distinct from 'pass' or coalesce(e->>'report_sha256', '') !~ '^[0-9a-f]{64}$')
         or v_g#>>'{generated_scope,condition}' is distinct from 'not_applicable' or coalesce(v_g#>>'{generated_scope,coverage_version}', '') !~ '^[0-9a-f]{64}$'
         or v_evrev is null or jsonb_typeof(v_g->'assessments') is distinct from 'array'
         or exists (select 1 from unnest(v_crit) c where coalesce((select a->>'verdict' from jsonb_array_elements(v_g->'assessments') a where a->>'criterion_id' = c
                                                                    order by bootstrap_at(a->>'at', 'assessment of ' || v_src) desc limit 1), '') <> 'satisfied')
         or exists (select 1 from jsonb_array_elements(v_g->'assessments') a where not a->>'criterion_id' = any(v_crit))
         or jsonb_typeof(v_g#>'{delivery,declarations}') is distinct from 'array' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 2 acceptance % lacks its evidence (by the designated approver; a delivery manifest digest; declarations; passing evidence with a report digest for exactly the revision''s criteria; a review by a member who is neither the approver nor the submitter; the designated evidence reviewer''s satisfied assessment of every criterion; generated scope not applicable against an inventory version): an unevidenced verdict is not loaded', v_src using errcode = 'P0001';
      end if;
      v_rev_at := bootstrap_at(v_g#>>'{delivery,submitted_at}', 'delivery of ' || v_src);
      insert into deliveries (project_id, package_id, title, created_at, created_by) values (v_proj, v_pkg, v_g#>>'{delivery,title}', v_rev_at, v_submitter) returning id into v_del;
      insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, tool_label, note, submitter_id, content_sha256, request_id, created_at)
        values (v_del, v_proj, v_pkg, 1, v_rev, v_sha_c, v_g#>>'{delivery,commit}', 'seed', 'manifest ' || (v_g#>>'{delivery,manifest_sha256}'), v_submitter,
                canonical_sha256(v_g->'delivery'), gen_random_uuid(), v_rev_at) returning id into v_sub;
      perform bootstrap_prov(v_load, v_proj, 'deliveries', v_del, v_src, v_submitter, v_rev_at, p_actor, v_now);
      perform bootstrap_prov(v_load, v_proj, 'submissions', v_sub, v_src, v_submitter, v_rev_at, p_actor, v_now);
      for v_x in select * from jsonb_array_elements(v_g#>'{delivery,declarations}') loop
        v_id := bootstrap_person(v_x->>'human', 'declaration of ' || v_src);
        if not v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a declaration of % names a non-member', v_src using errcode = 'P0001'; end if;
        insert into submission_declarations (submission_id, project_id, human_id, role, agent_label) values (v_sub, v_proj, v_id, v_x->>'role', nullif(v_x->>'agent_label', '')) returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'submission_declarations', v_del, v_src, v_id, v_rev_at, p_actor, v_now);
      end loop;
      if exists (select 1 from submission_declarations where submission_id = v_sub and human_id = v_reviewer) then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 2 acceptance % is reviewed by a declared contributor or operator (REQ-ACC-07)', v_src using errcode = 'P0001';
      end if;
      for v_x in select * from jsonb_array_elements(v_g->'evidence') loop
        insert into evidence_items (submission_id, project_id, criterion_id, result, summary, check_ref)
          values (v_sub, v_proj, v_x->>'criterion_id', v_x->>'result', v_x->>'summary', coalesce(v_x->>'check_ref', 'check') || ' report-sha256:' || (v_x->>'report_sha256')) returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'evidence_items', v_del, v_src, v_submitter, v_rev_at, p_actor, v_now);
      end loop;
      if v_rev_at < (v_g1->>(v_g->>'revision'))::timestamptz
         or bootstrap_at(v_g#>>'{review,at}', 'review of ' || v_src) < v_rev_at or bootstrap_at(v_g#>>'{review,at}', 'review of ' || v_src) > v_at then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 2 acceptance % : its revision''s approval, delivery, review and verdict are not in that order in time', v_src using errcode = 'P0001';
      end if;
      v_rev_at := bootstrap_at(v_g#>>'{review,at}', 'review of ' || v_src);
      insert into submission_reviews (submission_id, project_id, reviewer_id, subject_sha256, examined, request_id, created_at)
        values (v_sub, v_proj, v_reviewer, (select content_sha256 from submissions where id = v_sub), v_g#>>'{review,examined}', gen_random_uuid(), v_rev_at) returning id into v_del;
      perform bootstrap_prov(v_load, v_proj, 'submission_reviews', v_del, coalesce(v_g#>>'{review,source}', v_src), v_reviewer, v_rev_at, p_actor, v_now);
      if v_evrev in (v_who, v_submitter) or exists (select 1 from submission_declarations where submission_id = v_sub and human_id = v_evrev) then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 2 acceptance % : the evidence reviewer is the approver, the submitter or declared (REQ-ACC-07)', v_src using errcode = 'P0001';
      end if;
      if exists (select 1 from jsonb_array_elements(v_g->'assessments') a group by a->>'criterion_id', bootstrap_at(a->>'at', 'assessment of ' || v_src) having count(*) > 1) then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 2 acceptance % records two assessments of one criterion at one time', v_src using errcode = 'P0001';
      end if;
      for v_x in select value from jsonb_array_elements(v_g->'assessments') order by value->>'criterion_id', bootstrap_at(value->>'at', 'assessment of ' || v_src) loop
        v_at := bootstrap_at(v_x->>'at', 'assessment of ' || v_src);
        if v_at < (select created_at from submissions where id = v_sub) or v_at > bootstrap_at(v_g->>'at', 'Gate 2 ' || v_src) or v_at < v_ev_from then
          raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 2 acceptance % : an assessment is dated outside its delivery and verdict, or before the reviewer was designated', v_src using errcode = 'P0001';
        end if;
        insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id, created_at)
          values (v_sub, v_proj, v_x->>'criterion_id', 1 + (select count(*) from assessments where submission_id = v_sub and criterion_id = v_x->>'criterion_id'),
                  v_x->>'verdict', v_x->>'rationale', v_evrev, gen_random_uuid(), v_at)
          returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'assessments', v_del, coalesce(v_x->>'source', v_src), v_evrev, v_at, p_actor, v_now);
      end loop;
      v_at := bootstrap_at(v_g->>'at', 'Gate 2 ' || v_src);
      v_src := coalesce(v_g->>'source', v_p->>'key' || ' gate 2');
      update packages set current_approved_revision = v_rev where id = v_pkg;   -- the revision current at the verdict's time (checked above)
      v_blockers := acceptance_blockers_unscoped(v_sub);
      if jsonb_array_length(v_blockers) > 0 then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the Gate 2 acceptance % fails the acceptance check as loaded: %', v_src, v_blockers using errcode = 'P0001';
      end if;
      insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, decided_at, request_id, submission_id, generated_scope, rationale)
        values (v_proj, v_pkg, v_rev, 2, 'accept', (select content_sha256 from submissions where id = v_sub), v_who, v_at, gen_random_uuid(), v_sub, v_g->'generated_scope', nullif(btrim(coalesce(v_g->>'rationale', '')), ''))
        returning id into v_id;
      perform bootstrap_prov(v_load, v_proj, 'decisions', v_id, v_src, v_who, v_at, p_actor, v_now);
    end loop;
    if v_cur is not null then update packages set current_approved_revision = v_cur where id = v_pkg; end if;
  end loop;

  -- tasks: reported progress, never acceptance
  for v_x in select * from jsonb_array_elements(coalesce(p_bundle->'tasks', '[]'::jsonb)) loop
    select row_id into v_pkg from bootstrap_provenance where load_id = v_load and row_table = 'packages' and source_ref = v_x->>'package';
    if v_pkg is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: task % names an unknown package %', v_x->>'id', v_x->>'package' using errcode = 'P0001'; end if;
    v_who := bootstrap_person(v_x->>'by', 'task ' || coalesce(v_x->>'id', '?'));
    if not v_who = any(v_members) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: task % was reported by a non-member', v_x->>'id' using errcode = 'P0001'; end if;
    v_at := bootstrap_at(v_x->>'at', 'task ' || coalesce(v_x->>'id', '?'));
    insert into progress_reports (package_id, project_id, task_ref, status, note, created_at, created_by)
      values (v_pkg, v_proj, v_x->>'id', v_x->>'status', v_x->>'note', v_at, v_who) returning id into v_id;
    perform bootstrap_prov(v_load, v_proj, 'progress_reports', v_id, coalesce(v_x->>'source', v_x->>'id'), v_who, v_at, p_actor, v_now);
  end loop;

  -- L3: nobody acts before they joined the project, and no verdict is given before the approver was assigned; S designates the
  -- evidence reviewer as org admin, not as a member, so that row is left out
  select p.source_ref into v_src from bootstrap_provenance p join memberships m on m.project_id = v_proj and m.user_id = p.original_actor
   where p.load_id = v_load and p.row_table <> 'evidence_reviewer_designations' and p.original_at < m.effective_from order by p.original_at limit 1;
  if v_src is not null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % is dated before its actor joined the project', v_src using errcode = 'P0001'; end if;
  select p.source_ref into v_src from decisions d join bootstrap_provenance p on p.row_table = 'decisions' and p.row_id = d.id
   where d.project_id = v_proj and d.decided_at < v_appr_from order by d.decided_at limit 1;
  if v_src is not null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % is dated before its approver was assigned', v_src using errcode = 'P0001'; end if;

  select coalesce(jsonb_object_agg(row_table, n), '{}'::jsonb) into v_n
    from (select row_table, count(*) as n from bootstrap_provenance where load_id = v_load group by row_table) t;
  insert into bootstrap_loads (id, bundle_sha256, source_commit, project_id, loaded_by, loaded_at, result, request_id)
    values (v_load, v_sha, coalesce(p_bundle->>'source_commit', ''), v_proj, p_actor, v_now,
            jsonb_build_object('status', 'loaded', 'project_id', v_proj, 'bundle_sha256', v_sha, 'rows', v_n), p_request_id);
  return jsonb_build_object('status', 'loaded', 'project_id', v_proj, 'bundle_sha256', v_sha, 'rows', v_n);
end $function$;
CREATE OR REPLACE FUNCTION public.cancel_inference_job(p_job uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_job inference_jobs;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'cancel_inference_job', p_actor); if v_resp is not null then return v_resp; end if;
  select * into v_job from inference_jobs where id = p_job for update;
  if not found then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if not is_current_member(v_job.project_id, p_actor) then if not god_set_aside('C-06-membership', 'inference_jobs', p_job) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if v_job.created_by <> p_actor then if not god_set_aside('sdd:not_requester', 'inference_jobs', p_job) then raise exception 'ERR_FORBIDDEN: [sdd:not_requester] This is refused because only the person who made an AI request cancels it. Ask that person. Detail: only the requester cancels its request' using errcode = 'P0001'; end if; end if;
  if v_job.status not in ('queued', 'claimed') then if not god_set_aside('sdd:job_ended', 'inference_jobs', p_job) then raise exception 'ERR_STALE: [sdd:job_ended] This is refused because the AI job already ended. Nothing needs to be done. Detail: the job is already %', v_job.status using errcode = 'P0001'; end if; end if;
  update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where id = p_job;
  if v_job.status = 'claimed' and v_job.device_id is null and v_job.identity_id is null then perform settle_job_reservation(p_job, null); end if;   -- DEC-323: may be at the provider
  update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job and status = 'reserved';
  return log_and_return(p_request_id, 'cancel_inference_job', p_actor, jsonb_build_object('status', 'cancelled', 'job_id', p_job, 'was', v_job.status));
end $function$;
CREATE OR REPLACE FUNCTION public.capability_view(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = p_project),
    'is_approver', is_current_approver(p_project, p_actor),
    'is_release_authority', is_org_admin(p_actor),
    'capabilities', coalesce((select jsonb_agg(capability_state(p_project, c) order by c) from unnest(project_capabilities(p_project)) c), '[]'::jsonb),
    'accepted_submissions', coalesce((select jsonb_agg(jsonb_build_object('submission_id', a.submission_id, 'delivery_title', dl.title, 'version', s.version,
        'package_title', p.title, 'decided_at', a.decided_at, 'capabilities', to_jsonb(revision_capabilities(a.revision_id))) order by a.decided_at desc)
        from accepted_submissions(p_project) a join submissions s on s.id = a.submission_id join deliveries dl on dl.id = s.delivery_id join packages p on p.id = a.package_id), '[]'::jsonb),
    'releases', coalesce((select jsonb_agg(jsonb_build_object('id', rl.id, 'seq', rl.seq, 'version_label', rl.version_label, 'deployed_ref', rl.deployed_ref,
        'schema_version', rl.schema_version, 'config_sha256', rl.config_sha256, 'note', rl.note, 'by', (select email from users where id = rl.actor_id), 'at', rl.created_at,
        'content_sha256', rl.content_sha256,
        'items', coalesce((select jsonb_agg(jsonb_build_object('submission_id', s.id, 'delivery_title', dl.title, 'version', s.version) order by dl.title, s.version)
                   from release_items ri join submissions s on s.id = ri.submission_id join deliveries dl on dl.id = s.delivery_id where ri.release_id = rl.id), '[]'::jsonb))
        order by rl.seq desc) from releases rl where rl.project_id = p_project), '[]'::jsonb),
    'reconciliations', coalesce((select jsonb_agg(jsonb_build_object('id', cr.id, 'capability_id', cr.capability_id, 'version', cr.version, 'state_sha256', cr.state_sha256,
        'accepted_submission_id', cr.accepted_submission_id, 'rationale', cr.rationale, 'by', (select email from users where id = cr.actor_id), 'at', cr.created_at)
        order by cr.capability_id, cr.version desc) from capability_reconciliations cr where cr.project_id = p_project), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.check_result_assurance(p_job uuid, p_device uuid, p_observed jsonb)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_a jsonb := p_observed->'assurance'; v_tier text; v_required text := job_required_tier(p_job); v_att jsonb;
begin
  if v_a is null or jsonb_typeof(v_a) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: result carries no observed assurance' using errcode = 'P0001'; end if;
  v_tier := v_a->>'tier';
  if tier_rank(v_tier) is null or v_tier = 'T3' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown or reserved assurance tier' using errcode = 'P0001'; end if;
  if tier_rank(v_tier) < tier_rank(v_required) then
    if not god_set_aside_record('sdd:assurance_below_required', 'inference_jobs', p_job) then raise exception 'ERR_UNPROCESSABLE: [sdd:assurance_below_required] This is refused because the result''s assurance is below what this job needs. Run the job on a workstation that meets it. Detail: assurance % below the required %', v_tier, v_required using errcode = 'P0001'; end if;
  end if;
  if v_tier = 'T0' then if not god_set_aside_record('sdd:assurance_below_required', 'inference_jobs', p_job) then raise exception 'ERR_UNPROCESSABLE: [sdd:assurance_below_required] This is refused because the result''s assurance is below what this job needs. Run the job on a workstation that meets it. Detail: assurance T0 is never accepted' using errcode = 'P0001'; end if; end if;
  if v_tier = 'T2' then
    v_att := current_attestation(p_device);
    if v_att is null or v_att->>'id' is distinct from v_a->>'attestation_id' then
      if not god_set_aside_record('sdd:attestation_lapsed', 'inference_jobs', p_job) then raise exception 'ERR_UNPROCESSABLE: [sdd:attestation_lapsed] This is refused because the workstation''s confirmation lapsed. Confirm the workstation again. Detail: attestation lapsed (not the current attestation of this device)' using errcode = 'P0001'; end if;
    end if;
    if v_att->>'config_sha256' is distinct from v_a->>'config_sha256' then
      if not god_set_aside_record('sdd:attestation_lapsed', 'inference_jobs', p_job) then raise exception 'ERR_UNPROCESSABLE: [sdd:attestation_lapsed] This is refused because the workstation''s confirmation lapsed. Confirm the workstation again. Detail: attestation lapsed (configuration changed since attestation)' using errcode = 'P0001'; end if;
    end if;
  end if;
end $function$;
CREATE OR REPLACE FUNCTION public.check_result_envelope(p_result jsonb)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare v_key text;
begin
  if p_result is null or jsonb_typeof(p_result) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: result must be an object' using errcode = 'P0001'; end if;
  if jsonb_path_exists(p_result, 'lax $.**.tool_calls') or jsonb_path_exists(p_result, 'lax $.**.function_call')
     or jsonb_path_exists(p_result, 'lax $.** ? (@.type == "tool_use" || @.type == "tool_call" || @.type == "function_call")') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: tool-call outputs are rejected (inference only)' using errcode = 'P0001';
  end if;
  for v_key in select jsonb_object_keys(p_result) loop
    if v_key not in ('proposal', 'usage', 'observed', 'warnings') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown result field %', v_key using errcode = 'P0001'; end if;
  end loop;
  if jsonb_typeof(p_result->'proposal') is distinct from 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: proposal must be an object' using errcode = 'P0001'; end if;
end $function$;
CREATE OR REPLACE FUNCTION public.cloud_fail(p_job uuid, p_claim uuid, p_reason text, p_http_status integer, p_detail text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_user uuid; v_key uuid; v_refusal text;
begin
  perform maintenance_guard();
  select created_by, key_id into v_user, v_key from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: job not held by the server' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'cloud_fail', v_user, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason is null or p_reason not in ('key_unavailable', 'key_invalid', 'provider_forbidden', 'provider_rate_limited', 'provider_unavailable',
                      'provider_error', 'provider_timeout', 'provider_unreachable', 'provider_not_reached', 'invalid_request', 'invalid_output', 'tool_call_output') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown failure reason' using errcode = 'P0001';
  end if;
  if p_http_status is not null and (p_http_status < 100 or p_http_status > 599) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: http status out of range' using errcode = 'P0001';
  end if;
  -- review M1: REQ-KEY-06 at the result, as cloud_result reads it (0119): on the job the server holds under this claim, before the
  -- requester's membership raises; a change during the provider call ends the job refused with its reason, nothing marked
  perform 1 from inference_jobs where id = p_job and status = 'claimed' and device_id is null and identity_id is null and claim_id = p_claim for update;
  if found then
    if cloud_failure_charged(p_reason) then perform settle_job_reservation(p_job, null); end if;   -- DEC-323: sent, may be charged
    v_refusal := cloud_job_refusal(p_job);
    if v_refusal is not null then
      perform end_cloud_job_refused(p_job, v_refusal);
      v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', inference_refusal_code(v_refusal), 'proposed', false);
      insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'cloud_fail', v_user, v_resp);
      return v_resp;
    end if;
  end if;
  perform job_held(p_job, p_claim, null, v_user);
  if p_reason = 'key_unavailable' then   -- REQ-KEY-07: refused, the row left as it is; reported by the sender by slot and time (0117)
    perform end_cloud_job_refused(p_job, 'key_unavailable');
    v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', 'sdd:key_unavailable', 'proposed', false);
    insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'cloud_fail', v_user, v_resp);
    return v_resp;
  end if;
  if p_reason = 'key_invalid' then   -- REQ-KEY-06: the provider refused the chosen key: that row, and only it, through the one writer (0119, review L2)
    perform mark_provider_key_invalid(v_key, p_request_id);
  end if;
  -- ADR-010 point 6: a provider's failure is its code and HTTP status, never its text; a detail only from the application's own checks.
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'http_status', p_http_status,
    'detail', case when p_reason in ('invalid_request', 'invalid_output', 'tool_call_output') then left(coalesce(p_detail, ''), 500)
                   when p_http_status is not null then format('HTTP %s', p_http_status) else '' end),
    v_user, 'cloud_fail', p_request_id);
end $function$;
CREATE OR REPLACE FUNCTION public.cloud_result(p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_user uuid; v_job inference_jobs; v_refusal text;
begin
  perform maintenance_guard();
  select created_by into v_user from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: job not held by the server' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'cloud_result', v_user, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  -- REQ-KEY-06 at the result (0117): read on the job the server holds under this claim, before the requester's membership raises
  perform 1 from inference_jobs where id = p_job and status = 'claimed' and device_id is null and identity_id is null and claim_id = p_claim for update;
  if found then
    perform settle_job_reservation(p_job, p_result -> 'usage');   -- DEC-323: the provider answered, so it counts, stored or refused
    v_refusal := cloud_job_refusal(p_job);
    if v_refusal is not null then
      perform end_cloud_job_refused(p_job, v_refusal);
      v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job, 'reason', inference_refusal_code(v_refusal), 'proposed', false);
      insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'cloud_result', v_user, v_resp);
      return v_resp;
    end if;
  end if;
  v_job := job_held(p_job, p_claim, null, v_user);
  v_resp := store_job_result(v_job, p_result, v_user, 'cloud_result', p_request_id, null);
  if v_resp->>'status' = 'stored' and v_job.key_source = 'member' then   -- REQ-KEY-05: reported for reporting only
    update inference_jobs set reported_usage = p_result->'usage' where id = p_job;
  end if;
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.connector_claim(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_job record; v_claim uuid := gen_random_uuid();
begin
  perform maintenance_guard();
  -- T-GOD02-05: this claim takes pg_advisory_xact_lock_shared on god:record here, right after maintenance_guard and before
  -- connector_identity and expire_jobs (ADR-015 point 2); its later use_god_act takes the same shared lock again, re-entrant
  -- (review rounds 9 and 10 of T-GOD02-03, A-M1)
  perform connector_identity(p_actor);
  perform expire_jobs();
  if exists (select 1 from inference_jobs where identity_id = p_actor and status = 'claimed' and lease_until > now()) then
    return jsonb_build_object('status', 'busy');   -- one active job per claimant
  end if;
  select j.* into v_job from inference_jobs j
    where j.status = 'queued' and j.expires_at > now() and j.created_by = p_actor           -- only the jobs it queued itself
      and inference_request_refusal(j.project_id, j.profile_id) is null                     -- REQ-AI-13
      and not exists (select 1 from profiles p where p.id = j.profile_id and p.route_class = 'cloud')   -- REQ-KEY-11: the server's
      and tier_rank(job_required_tier(j.id)) < tier_rank('T2')                              -- no attestation covers an identity (REQ-AI-14)
    order by j.created_at limit 1 for update skip locked;
  if not found then return jsonb_build_object('status', 'none'); end if;
  update inference_jobs set status = 'claimed', device_id = null, identity_id = p_actor, lease_until = now() + interval '60 seconds',
         claim_id = v_claim, attempts = attempts + 1 where id = v_job.id;
  -- the material is read by using the queuing act once (T-GOD02-05); until then the claim carries its digest and no material
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'claim_id', v_claim, 'attempt', v_job.attempts + 1, 'lease_seconds', 60,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material_sha256', v_job.material_sha256,
    'assurance', jsonb_build_object('required_tier', job_required_tier(v_job.id), 'attestation', null));
end $function$;
CREATE OR REPLACE FUNCTION public.connector_claim(p_token_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_dev record; v_job record; v_claim uuid := gen_random_uuid();
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: [sdd:record_missing] The record named does not exist: unknown or revoked device' using errcode = 'P0001'; end if;
  if not inference_admitted(v_dev.user_id) then if not god_set_aside('core:not_admitted', 'users', v_dev.user_id::text) then raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001'; end if; end if;
  update devices set last_seen_at = now() where id = v_dev.id;
  perform expire_jobs();
  if exists (select 1 from inference_jobs where device_id = v_dev.id and status = 'claimed' and lease_until > now()) then
    return jsonb_build_object('status', 'busy');   -- one active job per device
  end if;
  select j.* into v_job from inference_jobs j
    where j.status = 'queued' and j.expires_at > now() and j.created_by = v_dev.user_id and inference_member(j.project_id, v_dev.user_id)
      and not is_service_user(j.created_by)                                      -- an identity's job only to its own connector (v0.26.2)
      and inference_request_refusal(j.project_id, j.profile_id) is null   -- REQ-AI-13 (0105; expire_jobs above has ended such jobs)
      and not exists (select 1 from profiles p where p.id = j.profile_id and p.route_class = 'cloud')   -- REQ-KEY-11: the server's (0114)
    order by j.created_at limit 1 for update skip locked;
  if not found then return jsonb_build_object('status', 'none'); end if;
  update inference_jobs set status = 'claimed', device_id = v_dev.id, lease_until = now() + interval '60 seconds', claim_id = v_claim, attempts = attempts + 1 where id = v_job.id;
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'claim_id', v_claim, 'attempt', v_job.attempts + 1, 'lease_seconds', 60,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material', connector_material(v_job.id),
    'assurance', jsonb_build_object('required_tier', job_required_tier(v_job.id), 'attestation', current_attestation(v_dev.id)));
end $function$;
CREATE OR REPLACE FUNCTION public.connector_fail(p_actor uuid, p_job uuid, p_claim uuid, p_reason text, p_detail text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  perform connector_identity(p_actor);
  v_resp := connector_replay(p_request_id, 'connector_fail', p_actor, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason is null or p_reason not in ('tool_call_output', 'invalid_request', 'invalid_output', 'endpoint_refused', 'runtime_error', 'runtime_unavailable',
                      'route_not_local', 'capability_missing', 'assurance_unmet') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown failure reason' using errcode = 'P0001';
  end if;
  perform job_held(p_job, p_claim, null::uuid, p_actor, p_actor);
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'detail', left(coalesce(p_detail, ''), 500)), p_actor, 'connector_fail', p_request_id);
end $function$;
CREATE OR REPLACE FUNCTION public.connector_fail(p_token_hash text, p_job uuid, p_claim uuid, p_reason text, p_detail text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_dev record;
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: [sdd:record_missing] The record named does not exist: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_fail', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_reason not in ('tool_call_output', 'invalid_request', 'invalid_output', 'endpoint_refused', 'runtime_error', 'runtime_unavailable',
                      'route_not_local', 'capability_missing', 'assurance_unmet') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown failure reason' using errcode = 'P0001';
  end if;
  perform connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  return fail_held_job(p_job, jsonb_build_object('reason', p_reason, 'detail', left(coalesce(p_detail, ''), 500)), v_dev.user_id, 'connector_fail', p_request_id);
end $function$;
CREATE OR REPLACE FUNCTION public.connector_renew(p_actor uuid, p_job uuid, p_claim uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform maintenance_guard();
  perform connector_identity(p_actor);
  perform job_renew(p_job, p_claim, null::uuid, p_actor, p_actor, 60);
  return jsonb_build_object('status', 'renewed', 'lease_seconds', 60);
end $function$;
CREATE OR REPLACE FUNCTION public.connector_renew(p_token_hash text, p_job uuid, p_claim uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_dev record;
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: [sdd:record_missing] The record named does not exist: unknown or revoked device' using errcode = 'P0001'; end if;
  if not inference_admitted(v_dev.user_id) then if not god_set_aside('core:not_admitted', 'users', v_dev.user_id::text) then raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001'; end if; end if;
  perform job_renew(p_job, p_claim, v_dev.id, v_dev.user_id, 60);
  update devices set last_seen_at = now() where id = v_dev.id;
  return jsonb_build_object('status', 'renewed', 'lease_seconds', 60);
end $function$;
CREATE OR REPLACE FUNCTION public.connector_replay(p_request_id uuid, p_op text, p_user uuid, p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_log record;
begin
  select * into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  if v_log.operation <> p_op or v_log.actor_id <> p_user or v_log.response->>'job_id' is distinct from p_job::text then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: request id already used for another operation' using errcode = 'P0001';
  end if;
  return v_log.response;
end $function$;
CREATE OR REPLACE FUNCTION public.connector_result(p_actor uuid, p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_job inference_jobs;
begin
  perform maintenance_guard();
  perform connector_identity(p_actor);
  v_resp := connector_replay(p_request_id, 'connector_result', p_actor, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  v_job := job_held(p_job, p_claim, null::uuid, p_actor, p_actor);
  return store_job_result(v_job, p_result, p_actor, 'connector_result', p_request_id, null);
end $function$;
CREATE OR REPLACE FUNCTION public.connector_result(p_token_hash text, p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_dev record; v_job inference_jobs;
begin
  perform maintenance_guard();
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: [sdd:record_missing] The record named does not exist: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_result', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  perform check_result_envelope(p_result);
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  return store_job_result(v_job, p_result, v_dev.user_id, 'connector_result', p_request_id, v_dev.id);
end $function$;
CREATE OR REPLACE FUNCTION public.coverage_inventory(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('unit', c.unit, 'classification', c.classification, 'rationale', c.rationale, 'provenance', c.provenance, 'eligibility', c.eligibility,
      'last_proof', (select jsonb_build_object('id', p.id, 'kind', p.kind, 'verdict', p.verdict, 'run_manifest_id', p.run_manifest_id, 'at', p.created_at) from proofs p where p.id = c.last_proof_id),
      'versions', (select count(*) from coverage_units x where x.project_id = c.project_id and x.unit = c.unit)) order by c.unit)
    from current_coverage_units(p_project) c), '[]'::jsonb);
end $function$;
CREATE OR REPLACE FUNCTION public.create_draft(p_project uuid, p_title text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid; v_resp jsonb;
begin
  perform maintenance_guard();
  select r into v_resp from replay(p_request_id, 'create_draft', p_actor) r where r is not null;
  if found then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  insert into drafts (project_id, title, created_by) values (p_project, p_title, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'created', 'draft_id', v_id, 'version', 0);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_draft', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.create_generation_contract(p_project uuid, p_revision uuid, p_name text, p_recipe_sha256 text, p_allowed_inputs jsonb, p_dependency_pins jsonb, p_profile_bounds jsonb, p_declared_network jsonb, p_deciding_checks jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_version integer; v_sha text; v_rev_status text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_generation_contract', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_revision is not null then
    select status into v_rev_status from package_revisions where id = p_revision and project_id = p_project;
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
    if not is_current_approver(p_project, p_actor) then   -- REQ-SRC-09: binding is the approval, whatever the revision's status (0104)
      if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the approver binds a generation contract to a revision' using errcode = 'P0001'; end if;
    end if;
  end if;
  if jsonb_typeof(p_deciding_checks) is distinct from 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: deciding checks must be approved before generation' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_deciding_checks) = 0 then if not god_set_aside('sdd:deciding_checks_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:deciding_checks_missing] This is refused because a generation contract names at least one approved deciding check. Name the approved deciding checks. Detail: deciding checks must be approved before generation' using errcode = 'P0001'; end if; end if;
  select coalesce(max(version), 0) + 1 into v_version from generation_contracts where project_id = p_project and name = p_name;
  v_sha := canonical_sha256(jsonb_build_object('name', p_name, 'version', v_version, 'recipe_sha256', p_recipe_sha256, 'allowed_inputs', p_allowed_inputs, 'dependency_pins', p_dependency_pins, 'profile_bounds', p_profile_bounds, 'declared_network', p_declared_network, 'deciding_checks', p_deciding_checks));
  insert into generation_contracts (project_id, revision_id, name, version, recipe_sha256, allowed_inputs, dependency_pins, profile_bounds, declared_network, deciding_checks, contract_sha256, frozen_at, created_by)
    values (p_project, p_revision, p_name, v_version, p_recipe_sha256, p_allowed_inputs, p_dependency_pins, p_profile_bounds, p_declared_network, p_deciding_checks, v_sha, now(), p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'create_generation_contract', p_actor, jsonb_build_object('status', 'frozen', 'contract_id', v_id, 'version', v_version, 'contract_sha256', v_sha));
end $function$;
CREATE OR REPLACE FUNCTION public.create_inference_request(p_conversation uuid, p_profile uuid, p_operation text, p_prompt_version text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_draft uuid; v_version integer; v_draft_sha text; v_ctx jsonb; v_req jsonb; v_req_sha text;
        v_pid uuid; v_pname text; v_pruntime text; v_proute text; v_pmodel text; v_ppaid boolean; v_pcost numeric; v_penabled boolean; v_peligible boolean;
        v_status text; v_reason text; v_paused_reason text; v_job uuid; v_reservation jsonb; v_amount numeric := 0; v_key jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_inference_request', p_actor); if v_resp is not null then return v_resp; end if;
  select c.project_id, c.draft_id into v_project, v_draft from conversations c where c.id = p_conversation and c.status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from conversations where id = p_conversation for no key update;      -- one request in flight, also under concurrency (F-091)

  select d.current_version, v.content_sha256 into v_version, v_draft_sha from drafts d
    left join draft_versions v on v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version where d.id = v_draft;
  -- context = this conversation's live selections only (REQ-AI-06); nothing unselected, nothing from other projects can be here
  select coalesce(jsonb_agg(jsonb_build_object('ref_type', ref_type, 'ref_id', ref_id, 'content_sha256', content_sha256) order by created_at), '[]'::jsonb)
    into v_ctx from context_selections where conversation_id = p_conversation and removed_at is null;

  if p_profile is null then   -- the approver's default for the project (0100, AC-06); none: refused below
    select profile_id into p_profile from project_profiles where project_id = v_project and is_default;
  end if;
  if p_profile is not null then
    select p.id, p.name, p.runtime, p.route_class, p.model_id, p.paid, p.est_cost_usd, p.enabled, (pp.project_id is not null)
      into v_pid, v_pname, v_pruntime, v_proute, v_pmodel, v_ppaid, v_pcost, v_penabled, v_peligible
      from profiles p left join project_profiles pp on pp.profile_id = p.id and pp.project_id = v_project where p.id = p_profile;
  end if;
  select inference_request_refusal(v_project, v_pid), (select paused_reason from project_settings where project_id = v_project)
    into v_reason, v_paused_reason;   -- the creation conditions, read again at hand-out and result (0105)
  -- T-GOD02-04c (DEC-403): each condition is a rule of its own, asked of god_set_aside in turn, so setting one aside never hides
  -- the next. A profile is set aside only when one is named: a job always names its profile
  if v_reason = 'paused' and god_set_aside('sdd:ai_paused', 'conversations', p_conversation) then
    v_reason := case when not exists (select 1 from profiles p join project_profiles pp on pp.profile_id = p.id and pp.project_id = v_project
                                       where p.id = v_pid and p.enabled) then 'profile_unavailable' end;
  end if;
  if v_reason = 'profile_unavailable' and v_pid is not null and god_set_aside('sdd:profile_unavailable', 'conversations', p_conversation) then
    v_reason := null;
  end if;
  if v_reason is null and v_proute = 'cloud' then   -- REQ-KEY-01: the source, chosen once, looked up from the profile (0117)
    v_key := cloud_key_choice(v_pid, p_actor);
    v_reason := case when v_key is null then 'key_unavailable' when v_key->>'state' = 'invalid' then 'key_invalid' end;
    -- a key marked invalid is tried again only by an act naming sdd:key_invalid; with no key there is nothing to send
    if v_reason = 'key_invalid' and god_set_aside('sdd:key_invalid', 'conversations', p_conversation) then v_reason := null; end if;
  end if;
  if v_reason is not null then
    v_status := 'refused';
  else
    v_amount := case when v_ppaid and coalesce(v_key->>'source', '') <> 'member' then v_pcost else 0 end;
  end if;

  v_req := jsonb_build_object(
    'schema', 'neutral-request/v1', 'operation', p_operation, 'actor_id', p_actor, 'project_id', v_project,
    'conversation_id', p_conversation, 'source_draft', jsonb_build_object('draft_id', v_draft, 'version', v_version, 'content_sha256', v_draft_sha),
    'selected_context', v_ctx, 'prompt_version', p_prompt_version,
    'profile', case when v_pid is null then null else jsonb_build_object('id', v_pid, 'name', v_pname, 'runtime', v_pruntime, 'route_class', v_proute, 'model_id', v_pmodel) end,
    'required_capabilities', jsonb_build_array('structured_output'), 'limits', jsonb_build_object('max_output_tokens', 4096), 'timeout_seconds', 600,
    'cost_reservation_usd', v_amount);
  v_req_sha := encode(sha256(convert_to(v_req::text, 'UTF8')), 'hex');

  insert into inference_jobs (project_id, conversation_id, profile_id, status, refusal_reason, request, request_sha256, expires_at, request_id, created_by,
                              key_source, key_owner, key_id)
    values (v_project, p_conversation, v_pid, coalesce(v_status, 'queued'), v_reason, v_req, v_req_sha,
            case when v_status is null then now() + interval '10 minutes' end, p_request_id, p_actor,
            case when v_status is null then v_key->>'source' end, case when v_status is null then (v_key->>'owner')::uuid end,
            case when v_status is null then (v_key->>'key_id')::uuid end) returning id into v_job;

  if v_status is null and coalesce(v_key->>'source', '') <> 'member' then   -- REQ-KEY-05: a member's key reserves nothing
    v_reservation := reserve_allowance(v_job, v_amount, p_actor, gen_random_uuid());
    if v_reservation->>'status' = 'refused' then
      update inference_jobs set status = 'refused', refusal_reason = 'cap', expires_at = null, key_source = null, key_owner = null, key_id = null where id = v_job;
      v_status := 'refused'; v_reason := 'cap';
    end if;
  end if;

  v_resp := jsonb_build_object('status', coalesce(v_status, 'queued'), 'reason', inference_refusal_code(v_reason), 'job_id', v_job, 'request', v_req, 'request_sha256', v_req_sha, 'allowance', allowance_status(),
    'paused_reason', case when v_reason = 'paused' then v_paused_reason end,   -- 0109
    'key_source', case when v_status is null then v_key->>'source' end);         -- 0117
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_inference_request', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.create_package(p_project uuid, p_title text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_package', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  insert into packages (project_id, title, created_by) values (p_project, p_title, p_actor) returning id into v_id;
  insert into authorizations (package_id, project_id, state, reason, created_by) values (v_id, p_project, 'active', 'created', p_actor);
  return log_and_return(p_request_id, 'create_package', p_actor, jsonb_build_object('status', 'created', 'package_id', v_id));
end $function$;
CREATE OR REPLACE FUNCTION public.create_revision(p_package uuid, p_predecessor uuid, p_content jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_rev integer; v_id uuid; v_sha text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_revision', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_predecessor is not null and not exists (select 1 from package_revisions where id = p_predecessor and package_id = p_package) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: predecessor is not a revision of this package' using errcode = 'P0001';
  end if;
  perform 1 from packages where id = p_package for update;
  select coalesce(max(rev), 0) + 1 into v_rev from package_revisions where package_id = p_package;
  v_sha := canonical_sha256(p_content);
  insert into package_revisions (package_id, project_id, rev, predecessor_id, content, content_sha256, created_by)
    values (p_package, v_project, v_rev, p_predecessor, p_content, v_sha, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'create_revision', p_actor, jsonb_build_object('status', 'created', 'revision_id', v_id, 'rev', v_rev, 'content_sha256', v_sha));
end $function$;
CREATE OR REPLACE FUNCTION public.current_question(p_conversation uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_q jsonb; v_open integer;
begin
  select project_id into v_project from conversations where id = p_conversation;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  select jsonb_build_object('question_id', id, 'seq', seq, 'text', text, 'source', source) into v_q
    from questions where conversation_id = p_conversation and status = 'open' order by seq limit 1;
  select count(*) into v_open from questions where conversation_id = p_conversation and status = 'open';
  return jsonb_build_object('question', v_q, 'remaining_open', v_open,
    'assumptions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'status', status, 'source', source) order by created_at)
                             from assumptions where conversation_id = p_conversation and status <> 'retracted'), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(h.item order by h.at nulls first, h.ord) from (   -- 0085: answered and retracted, oldest first
        select an.created_at as at, q.seq as ord, jsonb_build_object('kind', 'answered', 'question_id', q.id, 'seq', q.seq, 'question', q.text,
                 'answer', an.text, 'source', q.source, 'at', an.created_at) as item
          from questions q join answers an on an.question_id = q.id where q.conversation_id = p_conversation
        union all
        select a.retracted_at, extract(epoch from a.created_at), jsonb_build_object('kind', 'retracted', 'id', a.id, 'text', a.text,
                 'source', a.source, 'at', a.retracted_at)
          from assumptions a where a.conversation_id = p_conversation and a.status = 'retracted') h), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.declare_contribution(p_revision uuid, p_human uuid, p_kind text, p_agent_label text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid; v_package uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'declare_contribution', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock (review4)
  perform 1 from packages where id = v_package for share;                         -- ordered with a gate deciding this package (F-089)
  select status into v_status from package_revisions where id = p_revision;      -- read under the lock
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if v_status in ('approved', 'superseded') then if not god_set_aside('sdd:revision_decided', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:revision_decided] This is refused because the revision is already decided and takes no new contribution. Declare it on a new revision. Detail: revision already decided' using errcode = 'P0001'; end if; end if;
  if not is_admitted(p_human) then if not god_set_aside('sdd:person_not_admitted', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: contributor must be an admitted user (agent identity is not attribution)' using errcode = 'P0001'; end if; end if;
  insert into contributions (revision_id, project_id, human_id, kind, agent_label, subject_sha256, created_by) values (p_revision, v_project, p_human, p_kind, p_agent_label, v_sha, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'declare_contribution', p_actor, jsonb_build_object('status', 'declared', 'contribution_id', v_id));
end $function$;
CREATE OR REPLACE FUNCTION public.delivery_generated_scope(p_submission uuid, p_counted uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_ack uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_ack := runs_to_acknowledge(s.id, null, p_counted);   -- DEC-136
  return jsonb_build_object(
    'coverage_version', coverage_inventory_version(s.project_id),
    'generated_units', coalesce((select jsonb_agg(u order by u) from generated_scope_units(s.project_id) u), '[]'::jsonb),
    'contracts', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'version', k.version, 'contract_sha256', k.contract_sha256) order by k.name, k.version)
                  from generation_contracts k where k.project_id = s.project_id and k.revision_id = s.revision_id and k.frozen_at is not null and k.created_by = approver_at(s.project_id, k.created_at)), '[]'::jsonb),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'contract_id', r.contract_id, 'kind', r.kind, 'output_commit', r.output_commit, 'contract_sha256', r.contract_sha256,
                  'source_matches', coalesce(r.source_hashes->>'package', '') = s.revision_sha256,
                  'named', exists (select 1 from submission_runs sr where sr.submission_id = s.id and sr.run_manifest_id = r.id),
                  'to_acknowledge', r.id = any(v_ack),
                  'recorded_by', (select email from users where id = r.created_by),
                  'out_of_scope_tasks', run_out_of_scope_tasks(r.id, s.revision_id),
                  'outputs', (select coalesce(jsonb_agg(o order by o), '[]'::jsonb) from jsonb_object_keys(r.output_hashes) o),
                  'all_checks_passed', not exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass'),
                  'assessment', (select jsonb_build_object('verdict', p.verdict, 'assessor', (select email from users where id = p.assessed_by), 'at', p.created_at)
                                 from proofs p where p.run_manifest_id = r.id and generation_proof_assessor_ok(p.id, s.id) order by p.seq desc limit 1)) order by r.created_at)
                  from run_manifests r where r.project_id = s.project_id and same_commit(r.output_commit, s.output_ref)), '[]'::jsonb));   -- DEC-135
end $function$;
CREATE OR REPLACE FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v record; v_case text;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'deliveries', v.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_case := team_case(v.package_id)->>'case';   -- 0126: the proof shown and the proof control follow the package's case
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor),
    'team_case', team_case(v.package_id)->>'case',   -- 0123 (REQ-TEAM-05): the package's case
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', ei.id, 'criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'can_resolve', is_current_approver(fi.project_id, p_actor) or fi.raised_by = p_actor,
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)
        'review_condition_met', review_condition_met('delivery', s.id, p_actor, v_case),   -- 0132 (H-1): the gate's condition, by its case
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0123 (AC-81)
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope, 'rationale', d.rationale,
                          'team_label', team_label_view(d.id)) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'generated_scope', delivery_generated_scope(s.id, cr.counted),
        'assessment_refusal', assessment_refusal(s.id, p_actor),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers_unscoped(s.id) || sb.blockers,   -- 0081: scope_blockers once per version
        'scope_blockers', sb.blockers,
        'runs', coalesce((select jsonb_agg(sr.run_manifest_id order by sr.run_manifest_id) from submission_runs sr where sr.submission_id = s.id), '[]'::jsonb),
        -- 0107 (REQ-J05-08, AC-61): each run this version names, the proof that counts for it, and whether this actor is offered the
        -- proof control (0141: proof_offered, while the version has no proof that counts)
        'named_runs', coalesce((select jsonb_agg(jsonb_build_object('id', rm.id, 'kind', rm.kind, 'output_commit', rm.output_commit,
                          'recorded_by', (select email from users where id = rm.created_by),
                          'proof', (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at)
                                    from proofs pf where pf.id = rp.proof_id),
                          -- 0130 (state audit M-1): who may record is record_proof's rule (proof_write_rule), which proof_offered asks
                          -- 0133 (review R2-M-1): full separation, the evidence reviewer's newest proof when it is recorded but does not
                          -- count at Gate 2, with the reason generation_proof_assessor_ok refuses it where one of its checks names it
                          'uncounted_proof', case when rp.proof_id is null and rp.uncounted is not null then
                                       (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at,
                                          'reason', case when pf.assessed_by = s.submitter_id then 'submitter'
                                                         when exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = pf.assessed_by) then 'declared'
                                                         when not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                                              and is_current_approver(s.project_id, pf.assessed_by) then 'approver' end)
                                          from proofs pf where pf.id = rp.uncounted) end,
                          -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while this version has no proof that counts, by proof_offered
                          'can_prove', proof_offered(rm.id, s.id, p_actor)) order by rm.created_at, rm.id)
                          -- 0126 (REQ-TEAM-04): full separation, run_reviewer_proof (the creator's proof skipped); one and two people, counted_proof
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id
                          -- 0132 (review M-2): the proof shown is the one Gate 2 counts, in every case. 0141: run_reviewer_proof only names the
                          -- uncounted proof shown (full separation); it no longer decides the awaited proof or can_prove
                          cross join lateral (select counted_proof(rm.id, s.id) as proof_id,
                                                     case when v_case = 'full' then run_reviewer_proof(rm.id) end as uncounted) rp
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.deselect_context(p_selection uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'deselect_context', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from context_selections where id = p_selection;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'context_selections', p_selection) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  update context_selections set removed_at = now() where id = p_selection and removed_at is null;
  v_resp := jsonb_build_object('status', 'removed', 'selection_id', p_selection);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'deselect_context', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.designate_evidence_reviewer(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'designate_evidence_reviewer', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    if not god_set_aside('core:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner designates the evidence reviewer (DEC-073)' using errcode = 'P0001'; end if;
  end if;
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- No person named, or no such user, is a fact of the data. No act sets it aside. A user not admitted is the rule (review of 7977ca3a9, M-1).
  if p_user is null or not exists (select 1 from users where id = p_user) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if;
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes designations and approver appointments
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if; end if;
  if not is_current_member(p_project, p_user) then
    if not god_set_aside('sdd:person_not_member', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_member] This is refused because the person named must be a current member of the project. Add the person to the project first. Detail: the evidence reviewer must be a current member of the project' using errcode = 'P0001'; end if;
  end if;
  if is_current_approver(p_project, p_user) then
    if not god_set_aside('sdd:separation_of_duties', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the approver cannot be the evidence reviewer (REQ-ACC-07, DEC-073)' using errcode = 'P0001'; end if;
  end if;
  select user_id into v_prev from evidence_reviewer_designations where project_id = p_project and effective_to is null;
  if v_prev = p_user then
    return log_and_return(p_request_id, 'designate_evidence_reviewer', p_actor, jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'evidence_reviewer_id', p_user));
  end if;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor where project_id = p_project and effective_to is null;
  insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values (p_project, p_user, p_actor, p_request_id);
  return log_and_return(p_request_id, 'designate_evidence_reviewer', p_actor,
    jsonb_build_object('status', 'designated', 'project_id', p_project, 'evidence_reviewer_id', p_user, 'previous_evidence_reviewer_id', v_prev));
end $function$;
CREATE OR REPLACE FUNCTION public.discard_proposal(p_proposal uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_status text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'discard_proposal', p_actor); if v_resp is not null then return v_resp; end if;
  select p.project_id into v_project from proposals p where p.id = p_proposal;
  if found and not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'proposals', p_proposal) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock (review4)
  select p.project_id, p.status into v_project, v_status from proposals p where p.id = p_proposal for update of p;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'proposals', p_proposal) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if v_status not in ('proposed', 'conflicted') then if not god_set_aside('sdd:proposal_decided', 'proposals', p_proposal) then raise exception 'ERR_UNPROCESSABLE: [sdd:proposal_decided] This is refused because the proposal is already applied or discarded. Ask for a new proposal. Detail: proposal already %', v_status using errcode = 'P0001'; end if; end if;
  update proposals set status = 'discarded', discarded_by = p_actor, discarded_at = now() where id = p_proposal;
  return log_and_return(p_request_id, 'discard_proposal', p_actor, jsonb_build_object('status', 'discarded', 'proposal_id', p_proposal));
end $function$;
CREATE OR REPLACE FUNCTION public.evidence_bind_record_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.object_sha256 is null then return new; end if;
  if nullif(btrim(coalesce(new.performer, '')), '') is null then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:evidence_incomplete', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:evidence_incomplete] This is refused because evidence that binds an attachment names its performer and observation time, and the version''s output digest. Give them. Detail: evidence for % binds attachment %: name the performer of the observation (spec section 7 step 2)',
      new.criterion_id, left(new.object_sha256, 12) using errcode = 'P0001'; end;
  end if;
  if new.observed_at is null then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:evidence_incomplete', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:evidence_incomplete] This is refused because evidence that binds an attachment names its performer and observation time, and the version''s output digest. Give them. Detail: evidence for % binds attachment %: give the observation time (spec section 7 step 2)',
      new.criterion_id, left(new.object_sha256, 12) using errcode = 'P0001'; end;
  end if;
  if (select output_sha256 from submissions where id = new.submission_id) is null then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:evidence_incomplete', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:evidence_incomplete] This is refused because evidence that binds an attachment names its performer and observation time, and the version''s output digest. Give them. Detail: a submission that binds attachments identifies the delivered version by its output digest (outputSha256)'
      using errcode = 'P0001'; end;
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.evidence_reviewer_history(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object('current', current_evidence_reviewer(p_project),
    'history', coalesce((select jsonb_agg(jsonb_build_object('user_id', d.user_id, 'email', u.email, 'effective_from', d.effective_from, 'effective_to', d.effective_to,
                 'designated_by', (select email from users where id = d.designated_by), 'ended_by', (select email from users where id = d.ended_by)) order by d.effective_from desc, d.created_at desc)
               from evidence_reviewer_designations d join users u on u.id = d.user_id where d.project_id = p_project), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.evidence_reviewer_history_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if tg_op = 'DELETE' then <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:record_immutable', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: evidence-reviewer designations are history and are never deleted' using errcode = 'P0001'; end; end if;
  if old.effective_to is not null or new.id <> old.id or new.project_id <> old.project_id or new.user_id <> old.user_id or new.effective_from <> old.effective_from
     or new.designated_by <> old.designated_by or new.request_id <> old.request_id or new.created_at <> old.created_at then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:range_ended_once', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:range_ended_once] This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead. Detail: an evidence-reviewer designation is only ever ended, once' using errcode = 'P0001'; end;
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.export_archive_response(p_export uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare e exports; v_history jsonb; v_files jsonb := '{}'::jsonb; v_kept jsonb; r jsonb; v_id uuid; v_body jsonb;
begin
  select * into e from exports where id = p_export and kind = 'project-archive';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_approver(e.project_id, p_actor) then
    if not god_set_aside_record('sdd:not_approver', 'exports', e.id) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: complete archive is exported only by the current approver (U-04)' using errcode = 'P0001'; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'operation', operation, 'actor_id', actor_id, 'request_id', request_id) order by created_at), '[]'::jsonb)
    into v_history from request_log
   where (request_id in (select request_id from draft_versions where project_id = e.project_id)
       or request_id in (select request_id from decisions where project_id = e.project_id))
     and created_at <= e.created_at;
  select files into v_kept from export_files where export_id = e.id;   -- kept at export time; null for an export made before 0093
  for r in select x from jsonb_array_elements(e.manifest -> 'records') x loop
    v_id := (r ->> 'id')::uuid;
    v_body := case when v_kept is not null then v_kept -> (r ->> 'path') else case r ->> 'type'
      when 'package_revision' then (select content from package_revisions where id = v_id and project_id = e.project_id)
      when 'decision' then (select to_jsonb(d) from decisions d where d.id = v_id and d.project_id = e.project_id)
      when 'review' then (select to_jsonb(rv) from reviews rv where rv.id = v_id and rv.project_id = e.project_id)
      when 'draft_version' then (select content from draft_versions where id = v_id and project_id = e.project_id) end end;
    if v_body is null or canonical_sha256(v_body) is distinct from r ->> 'sha256' then
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: export % no longer matches its manifest (%)', p_export, r ->> 'path' using errcode = 'P0001';
    end if;
    v_files := v_files || jsonb_build_object(r ->> 'path', v_body);
  end loop;
  return jsonb_build_object('status', 'exported', 'export_id', e.id, 'manifest', e.manifest, 'manifest_sha256', e.manifest_sha256,
                            'files', v_files, 'history', v_history);
end $function$;
CREATE OR REPLACE FUNCTION public.export_bundle_response(p_export uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e exports; v_rev uuid; v_ids jsonb; v_content jsonb; v_tasks jsonb; v_auth jsonb; v_tasks_sha text;
begin
  select * into e from exports where id = p_export and kind = 'task-bundle';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(e.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'exports', e.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_rev := (e.scope ->> 'revision_id')::uuid; v_ids := e.scope -> 'task_ids';
  select content into v_content from package_revisions where id = v_rev;
  select coalesce(jsonb_agg(t), '[]'::jsonb) into v_tasks from jsonb_array_elements(coalesce(v_content -> 'tasks', '[]'::jsonb)) t
    where v_ids is null or jsonb_array_length(v_ids) = 0 or v_ids ? (t ->> 'id');
  select r -> 'version' into v_auth from jsonb_array_elements(e.manifest -> 'records') r where r ->> 'type' = 'authorization';
  select r ->> 'sha256' into v_tasks_sha from jsonb_array_elements(e.manifest -> 'records') r where r ->> 'type' = 'tasks';
  if v_tasks_sha is distinct from canonical_sha256(v_tasks) then
    raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: export % no longer matches its manifest', p_export using errcode = 'P0001';
  end if;
  return jsonb_build_object('status', 'exported', 'export_id', e.id, 'manifest', e.manifest, 'manifest_sha256', e.manifest_sha256,
    'files', jsonb_build_object('records/package_revision.json', v_content, 'records/tasks.json', v_tasks,
                                'records/authorization.json', v_auth, 'trace.json', trace_revision(v_rev, p_actor)));
end $function$;
CREATE OR REPLACE FUNCTION public.export_project_archive(p_project uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare v_resp jsonb; v_digest text; v_pname text; v_id uuid; v_manifest jsonb; v_records jsonb; v_att jsonb; v_missing jsonb; v_history jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'export_project_archive', p_actor); if v_resp is not null then return export_archive_response((v_resp ->> 'export_id')::uuid, p_actor); end if;
  select name into v_pname from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- no existence probe (DEC-160)
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: complete archive is exported only by the current approver (U-04)' using errcode = 'P0001'; end if; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_records from (
    select jsonb_build_object('type', 'package_revision', 'id', id, 'version', content_sha256, 'path', 'records/package_revisions/' || id || '.json', 'sha256', content_sha256) x from package_revisions where project_id = p_project
    union all select jsonb_build_object('type', 'decision', 'id', id, 'version', subject_sha256, 'path', 'records/decisions/' || id || '.json', 'sha256', canonical_sha256(to_jsonb(d))) from decisions d where project_id = p_project
    union all select jsonb_build_object('type', 'review', 'id', id, 'version', subject_sha256, 'path', 'records/reviews/' || id || '.json', 'sha256', canonical_sha256(to_jsonb(rv))) from reviews rv where project_id = p_project
    union all select jsonb_build_object('type', 'independent_review', 'id', id, 'version', subject_sha256, 'path', 'records/independent_reviews/' || id || '.json', 'sha256', canonical_sha256(to_jsonb(ir))) from independent_reviews ir where project_id = p_project   -- 0127
    union all select jsonb_build_object('type', 'draft_version', 'id', id, 'version', coalesce(version::text, 'conflict'), 'path', 'records/draft_versions/' || id || '.json', 'sha256', content_sha256) from draft_versions where project_id = p_project
  ) s;
  select coalesce(jsonb_agg(jsonb_build_object('sha256', b.sha256, 'path', 'objects/' || b.sha256, 'size', o.size_bytes, 'present', false /* the archive carries no object bytes, so each live binding is listed as missing (0102) */)), '[]'::jsonb)
    into v_att from (select b.sha256 from object_bindings b where b.project_id = p_project and b.tombstoned_at is null
                     union select ir.report_sha256 from independent_reviews ir where ir.project_id = p_project) b   -- 0127: each independent review's report
    left join objects o on o.sha256 = b.sha256;
  select coalesce(jsonb_agg(a->>'sha256'), '[]'::jsonb) into v_missing from jsonb_array_elements(v_att) a where not (a->>'present')::boolean;
  select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'operation', operation, 'actor_id', actor_id, 'request_id', request_id) order by created_at), '[]'::jsonb)
    into v_history from request_log where request_id in (select request_id from draft_versions where project_id = p_project) or request_id in (select request_id from decisions where project_id = p_project);
  v_id := gen_random_uuid();
  v_manifest := jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where project_id = p_project and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where project_id = p_project and team_label->>'case' = 'two')),   -- 0127 (REQ-TEAM-06, REQ-EXP-03)
    'schemaVersion', '1.0.0', 'kind', 'project-archive',
    'project', jsonb_build_object('id', p_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('project_id', p_project, 'complete', true)),
    'records', v_records, 'attachments', v_att, 'history', 'history.ndjson', 'trace', 'trace.json',
    'completeness', jsonb_build_object('complete', jsonb_array_length(v_missing) = 0, 'missing', v_missing, 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb, 'note', 'External copies cannot be recalled. Imported assertions remain claims and grant no permissions (REQ-EXP-04).');
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, p_project, 'project-archive', v_manifest->'export'->'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning manifest_sha256 into v_digest;   -- 0149: the digest the trigger stored
  perform log_and_return(p_request_id, 'export_project_archive', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', v_digest));
  return export_archive_response(v_id, p_actor);                                    -- built from the export row, as a retry is (F-033)
end $function$;
CREATE OR REPLACE FUNCTION public.export_project_archive(p_project uuid, p_actor uuid, p_request_id uuid, p_god_anchor jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform set_config('cyberos.god_anchor', coalesce(p_god_anchor, '{"source": "none"}'::jsonb)::text, true);
  return export_project_archive(p_project, p_actor, p_request_id);
end $function$;
CREATE OR REPLACE FUNCTION public.export_review_bundle(p_kind text, p_subject uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_digest text; v_project uuid; v_pname text; v_package uuid; v_sha text; v_id uuid; v_subject jsonb; v_file jsonb; v_att jsonb;
        v_type text; v_path text; v_manifest jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'export_review_bundle', p_actor); if v_resp is not null then return export_review_bundle_response((v_resp ->> 'export_id')::uuid, p_actor); end if;
  if p_kind = 'revision' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_subject;
  elsif p_kind = 'delivery' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from submissions where id = p_subject;
  end if;
  if v_project is null then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if not is_current_member(v_project, p_actor) then if not ((p_kind = 'delivery' and god_set_aside('C-06-membership', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('C-06-membership', 'package_revisions', p_subject))) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if not is_current_approver(v_project, p_actor) then
    if not ((p_kind = 'delivery' and god_set_aside('sdd:not_approver', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('sdd:not_approver', 'package_revisions', p_subject))) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the project approver exports a review bundle' using errcode = 'P0001'; end if;
  end if;
  if team_case(v_package)->>'case' <> 'one' then
    if not ((p_kind = 'delivery' and god_set_aside('team:not_one_person_case', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('team:not_one_person_case', 'package_revisions', p_subject))) then raise exception 'ERR_UNPROCESSABLE: [team:not_one_person_case] This is only for a package whose case is one person.' using errcode = 'P0001'; end if;
  end if;
  select name into v_pname from projects where id = v_project;
  v_file := review_bundle_file(p_kind, p_subject);
  if p_kind = 'revision' then
    v_type := 'package_revision'; v_path := 'records/package_revision.json'; v_att := revision_attachments(p_subject);
    -- the users a revision names: its contributors (status, rev and contributors may change later, so they are kept in the manifest)
    select jsonb_build_object('kind', 'revision', 'id', r.id, 'package_id', r.package_id, 'rev', r.rev, 'status', r.status, 'content_sha256', r.content_sha256,
             'contributors', coalesce((select jsonb_agg(jsonb_build_object('human_id', c.human_id, 'kind', c.kind, 'agent_label', c.agent_label) order by c.human_id, c.kind)
                                         from contributions c where c.revision_id = r.id), '[]'::jsonb))
      into v_subject from package_revisions r where r.id = p_subject;
  else
    v_type := 'delivery_version'; v_path := 'records/delivery_version.json';
    select coalesce(jsonb_agg(jsonb_build_object('sha256', x.sha, 'path', 'objects/' || x.sha, 'size', o.size_bytes, 'present', false) order by x.sha), '[]'::jsonb)
      into v_att from (select distinct e.object_sha256 as sha from evidence_items e where e.submission_id = p_subject and e.object_sha256 is not null) x
      left join objects o on o.sha256 = x.sha;
    v_subject := jsonb_build_object('kind', 'delivery', 'id', p_subject, 'package_id', v_package, 'delivery_id', v_file ->> 'delivery_id',
                                    'revision_id', v_file ->> 'revision_id', 'content_sha256', v_sha);
  end if;
  v_id := gen_random_uuid();
  v_manifest := jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where package_id = v_package and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where package_id = v_package and team_label->>'case' = 'two')),   -- 0127's rule
    'schemaVersion', '1.0.0', 'kind', 'review-bundle',
    'project', jsonb_build_object('id', v_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('subject_kind', p_kind, 'subject_id', p_subject)),
    'subject', v_subject,
    'records', jsonb_build_array(jsonb_build_object('type', v_type, 'id', p_subject, 'version', v_sha, 'path', v_path, 'sha256', canonical_sha256(v_file))),
    'attachments', v_att,
    'completeness', jsonb_build_object('complete', jsonb_array_length(v_att) = 0, 'missing', (select coalesce(jsonb_agg(a->'sha256'), '[]'::jsonb) from jsonb_array_elements(v_att) a), 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb);
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, v_project, 'review-bundle', v_manifest->'export'->'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning manifest_sha256 into v_digest;   -- 0149: the digest the trigger stored
  perform log_and_return(p_request_id, 'export_review_bundle', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', v_digest));
  return export_review_bundle_response(v_id, p_actor);                               -- built from the export row, as a retry is (F-033)
end $function$;
CREATE OR REPLACE FUNCTION public.export_review_bundle_response(p_export uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e exports; v_rec jsonb; v_file jsonb;
begin
  select * into e from exports where id = p_export and kind = 'review-bundle';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(e.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'exports', e.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if not is_current_approver(e.project_id, p_actor) then
    if not god_set_aside_record('sdd:not_approver', 'exports', e.id) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the project approver exports a review bundle' using errcode = 'P0001'; end if;
  end if;
  v_rec := e.manifest -> 'records' -> 0;
  v_file := review_bundle_file(e.scope ->> 'subject_kind', (e.scope ->> 'subject_id')::uuid);
  if v_file is null or canonical_sha256(v_file) is distinct from v_rec ->> 'sha256' then
    raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: export % no longer matches its manifest', p_export using errcode = 'P0001';
  end if;
  return jsonb_build_object('status', 'exported', 'export_id', e.id, 'manifest', e.manifest, 'manifest_sha256', e.manifest_sha256,
                            'files', jsonb_build_object(v_rec ->> 'path', v_file));
end $function$;
CREATE OR REPLACE FUNCTION public.export_task_bundle(p_revision uuid, p_task_ids jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_digest text; v_project uuid; v_pname text; v_status text; v_sha text; v_content jsonb; v_package uuid; v_id uuid; v_manifest jsonb; v_att jsonb; v_missing jsonb; v_tasks jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'export_task_bundle', p_actor); if v_resp is not null then return export_bundle_response((v_resp ->> 'export_id')::uuid, p_actor); end if;
  select r.project_id, p.name, r.status, r.content_sha256, r.content, r.package_id into v_project, v_pname, v_status, v_sha, v_content, v_package
    from package_revisions r join projects p on p.id = r.project_id where r.id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if v_status <> 'approved' then if not god_set_aside('sdd:revision_not_approved', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:revision_not_approved] This is refused because only a revision that passed Gate 1 is used here. Use the approved revision. Detail: only an approved revision is exported as a task bundle' using errcode = 'P0001'; end if; end if;
  select coalesce(jsonb_agg(t), '[]'::jsonb) into v_tasks from jsonb_array_elements(coalesce(v_content->'tasks', '[]'::jsonb)) t
    where p_task_ids is null or jsonb_array_length(p_task_ids) = 0 or p_task_ids ? (t->>'id');
  v_att := revision_attachments(p_revision);
  select coalesce(jsonb_agg(a->>'sha256'), '[]'::jsonb) into v_missing from jsonb_array_elements(v_att) a where not (a->>'present')::boolean;
  v_id := gen_random_uuid();
  v_manifest := jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where package_id = v_package and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where package_id = v_package and team_label->>'case' = 'two')),   -- 0127 (REQ-TEAM-06, REQ-EXP-03)
    'schemaVersion', '1.0.0', 'kind', 'task-bundle',
    'project', jsonb_build_object('id', v_project, 'name', v_pname),
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-sdd', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('revision_id', p_revision, 'task_ids', coalesce(p_task_ids, '[]'::jsonb))),
    'records', jsonb_build_array(
      jsonb_build_object('type', 'package_revision', 'id', p_revision, 'version', v_sha, 'path', 'records/package_revision.json', 'sha256', v_sha),
      jsonb_build_object('type', 'tasks', 'id', p_revision, 'version', v_sha, 'path', 'records/tasks.json', 'sha256', canonical_sha256(v_tasks)),
      jsonb_build_object('type', 'authorization', 'id', v_package, 'version', current_authorization(v_package), 'path', 'records/authorization.json', 'sha256', canonical_sha256(to_jsonb(current_authorization(v_package))))),
    'attachments', v_att, 'history', 'history.ndjson', 'trace', 'trace.json',
    'completeness', jsonb_build_object('complete', jsonb_array_length(v_missing) = 0, 'missing', v_missing, 'externalOnly', '[]'::jsonb),
    'extensions', '{}'::jsonb);
  insert into exports (id, project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (v_id, v_project, 'task-bundle', v_manifest->'export'->'scope', v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning manifest_sha256 into v_digest;   -- 0149: the digest the trigger stored
  perform log_and_return(p_request_id, 'export_task_bundle', p_actor, jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest_sha256', v_digest));
  return export_bundle_response(v_id, p_actor);                                     -- built from the export row, as a retry is (F-033)
end $function$;
CREATE OR REPLACE FUNCTION public.gate1_approve(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_rationale text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_package uuid; v_status text; v_sha text; v_pred uuid; v_current uuid; v_dec uuid; v_existing record; v_rule text;
  v_case jsonb; v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate1_approve', p_actor); if v_resp is not null then return v_resp; end if;
  select r.project_id, r.package_id, r.status, r.content_sha256, r.predecessor_id into v_project, v_package, v_status, v_sha, v_pred from package_revisions r where r.id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = v_project for no key update;              -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = v_package for update;                       -- serializes concurrent decisions on this package
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0122)
  v_case := team_case(v_package);                                                -- the case, read under the locks (REQ-TEAM-02, 0125)
  select current_approved_revision into v_current from packages where id = v_package;
  select status into v_status from package_revisions where id = p_revision;      -- re-read under lock

  select * into v_existing from decisions where revision_id = p_revision and gate = 1;
  if found then                                                                   -- idempotent replay returns the existing decision (409 at the API)
    return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id, 'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'override_id', v_existing.override_id));
  end if;
  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-32): actor identity, subject digest, ordering, immutability of decided revisions.
  if not is_current_approver(v_project, p_actor) then if not god_set_aside('sdd:not_approver', 'package_revisions', p_revision) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: not the current designated approver' using errcode = 'P0001'; end if; end if;
  if p_subject_sha256 <> v_sha then if not god_set_aside('sdd:subject_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: subject digest does not match' using errcode = 'P0001'; end if; end if;
  if v_status in ('approved', 'superseded') then if not god_set_aside('C-10', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-10] Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved. Detail: revision is not ready (status %)', v_status using errcode = 'P0001'; end if; end if;
  -- The cited override, if any, must sit on this exact subject and name a rule Gate 1 checks (C-10 readiness, C-11 review).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'revision', p_revision, v_sha, array['C-10', 'C-11']); end if;
  -- Overridable process condition 1 (C-32): readiness (C-10, AC-09). Same check order as 0006 when nothing is cited.
  if v_status <> 'ready' and v_rule is distinct from 'C-10' then
    if not god_set_aside('C-10', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-10] Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved. Detail: revision is not ready (status %)', v_status using errcode = 'P0001'; end if;
  end if;
  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-09, C-32): an accountable human is declared on the revision; a C-10 override above covers readiness
  -- only, never this (F-043). A ready revision always has one (readiness_blockers), so only a cited C-10 reaches it on a draft.
  if not exists (select 1 from contributions where revision_id = p_revision) then
    if not god_set_aside('sdd:attribution_missing', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:attribution_missing] This is refused because no accountable contributor is declared. Declare the contribution first. Detail: no contribution declared (U-06, C-09); the override control does not set attribution aside' using errcode = 'P0001'; end if;
  end if;
  if revision_out_of_date(p_revision) then   -- the label's own function, read under the package lock (0109)
    if not god_set_aside('sdd:revision_superseded', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:revision_superseded] This is refused because a newer approved revision exists. Work from the current approved revision. Detail: a newer approved revision exists; this revision does not build on it' using errcode = 'P0001'; end if;
  end if;
  -- Overridable process condition 2: the own-contribution review (C-11, AC-10), by the package's case (REQ-TEAM-03, 0125).
  -- One person: the only counted person is the approver, so the only contributor; the independent review of the exact digest
  -- takes the other member's review's place, or a cited C-11 override stands in.
  -- 0132 (review H-1, M-1): the condition is review_condition_met, the function revision_view shows.
  if v_case->>'case' = 'one' then v_ir := independent_review_ok('revision', p_revision, v_sha); end if;
  if v_rule is distinct from 'C-11' and not review_condition_met('revision', p_revision, p_actor, v_case->>'case') then
    if v_case->>'case' = 'one' then
      if not god_set_aside('team:independent_review_missing', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001'; end if;
    end if;
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it.
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(v_project, v_other) then
        if not is_admitted(v_other) then
          if not god_set_aside('team:other_person_not_member', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
        end if;
        if not god_set_aside('team:other_person_not_member', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
      end if;
    end if;
    if not god_set_aside('C-11', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-11] When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first. Detail: review required — the approver contributed to this subject (C-11)' using errcode = 'P0001'; end if;
  end if;
  -- 0083 (REQ-J03-06): only an unresolved blocking finding blocks; a resolved one no longer does
  if unresolved_blocking_findings(p_revision, v_sha) > 0 then
    if not god_set_aside('C-10', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-10] Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved. Detail: unresolved blocking findings recorded on this subject (%); the raiser or the approver resolves each', unresolved_blocking_findings(p_revision, v_sha) using errcode = 'P0001'; end if;   -- not stood in for at Gate 1
  end if;

  -- The label (REQ-TEAM-06): who reviewed, in the two-person case, are the reviewers of the exact digest the gate counted.
  if v_case->>'case' = 'two' and exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor) then
    v_reviewed := to_jsonb(array(select distinct rv.reviewer_id from reviews rv where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor order by 1));
  end if;
  insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, rationale, team_label)
    values (v_project, v_package, p_revision, 1, 'approve', v_sha, p_actor, p_request_id, p_override, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', '[]'::jsonb, 'reviewed_by', v_reviewed)) returning id into v_dec;
  if v_current is not null then update package_revisions set status = 'superseded' where id = v_current; end if;
  update package_revisions set status = 'approved' where id = p_revision;
  update packages set current_approved_revision = p_revision where id = v_package;
  return log_and_return(p_request_id, 'gate1_approve', p_actor, jsonb_build_object('status', 'approved', 'decision_id', v_dec, 'revision_id', p_revision, 'subject_sha256', v_sha, 'superseded_revision_id', v_current, 'override_id', p_override, 'override_rule', v_rule, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;
CREATE OR REPLACE FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_generated_scope jsonb DEFAULT NULL::jsonb, p_rationale text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
        v_changed text[]; v_version text; v_units text[]; v_applies boolean; v_contract uuid; v_run uuid; v_proof jsonb := '{}'::jsonb; v_gs_block jsonb := '[]'::jsonb; v_gs jsonb;
        v_ack_need uuid[]; v_ack uuid[]; v_missing text;
        v_case jsonb; v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb; v_assessed jsonb := '[]'::jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate2_accept', p_actor); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(s.project_id, p_actor) then if not god_set_aside('C-06-membership', 'submissions', p_submission) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = s.project_id for no key update;           -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
  perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));   -- one setting for the verdict (set_full_separation, 0122)
  v_case := team_case(s.package_id);                                             -- the case, read under the locks (REQ-TEAM-02, 0126)
  select current_approved_revision into v_current from packages where id = s.package_id;

  select * into v_existing from decisions where submission_id = p_submission and gate = 2;
  if found then                                                                    -- the decision stands; a retry returns it (409 at the API)
    return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id,
      'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'package_id', s.package_id, 'override_id', v_existing.override_id,
      'generated_scope', v_existing.generated_scope));
  end if;
  if not is_current_approver(s.project_id, p_actor) then if not god_set_aside('sdd:not_approver', 'submissions', p_submission) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: not the current designated approver' using errcode = 'P0001'; end if; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then if not god_set_aside('sdd:subject_changed', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: submission digest does not match' using errcode = 'P0001'; end if; end if;
  if v_current is distinct from s.revision_id then
    if not god_set_aside('sdd:revision_superseded', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:revision_superseded] This is refused because a newer approved revision exists. Work from the current approved revision. Detail: the package''s approved revision has changed; this submission implements a superseded revision (AC-14)' using errcode = 'P0001'; end if;
  end if;
  select max(version) into v_latest from submissions where delivery_id = s.delivery_id;
  if v_latest <> s.version then
    if not god_set_aside('sdd:version_superseded', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:version_superseded] This is refused because a later version of this delivery exists. Use the latest version. Detail: version % of this delivery exists; only the latest version can be accepted (AC-17)', v_latest using errcode = 'P0001'; end if;
  end if;
  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-32): actor, digest, superseded scope (C-14 ordering), latest version (AC-17), attribution (C-09),
  -- and work outside the approved revision's tasks (AC-29; scope is no process rule C-32 lets an override bypass; 0076).
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    if not god_set_aside('sdd:attribution_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:attribution_missing] This is refused because no accountable contributor is declared. Declare the contribution first. Detail: no accountable contributor declared (U-06, C-09); the override control does not set attribution aside' using errcode = 'P0001'; end if;
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from run_manifests r where r.id = try_uuid(p_generated_scope->>'run_manifest_id') and r.project_id = s.project_id) then
    -- a run of another project is a fact, as a missing run is: one answer, and no act sets it aside, so an act never binds a run
    -- of another tenant (security review of the fix round, existence across projects)
    raise exception 'ERR_UNPROCESSABLE: [sdd:run_not_of_project] The run named is not a run manifest of this project. Detail: the cited run is not a run manifest of this project; a run of another project is never cited (0078)' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from submission_runs sr where sr.submission_id = p_submission and sr.run_manifest_id = try_uuid(p_generated_scope->>'run_manifest_id')) then
    if not god_set_aside('sdd:run_not_named', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:run_not_named] This is refused because the run cited is not one this delivered version names. Cite a run the version names. Detail: the cited run is not one this version names; a delivery names the runs that produced it when it is submitted, and an acceptance cites one of them (DEC-133)' using errcode = 'P0001'; end if;
  end if;
  v_block := scope_blockers(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));   -- the run this acceptance cites, too (0077)
  if jsonb_array_length(v_block) > 0 then
    if not god_set_aside('C-12', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-12] Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review. Detail: not acceptable: %; the override control does not set scope aside', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001'; end if;
  end if;
  -- DEC-136: a run of the delivered commit Gate 2 does not count, recorded by the submission, that worked out of scope never blocks,
  -- but the approver acknowledges each one; acknowledging is not an override (no override stands in for it) and does not count it
  v_ack_need := runs_to_acknowledge(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));
  if jsonb_typeof(p_generated_scope) = 'object' and p_generated_scope ? 'acknowledged_runs'
     and (jsonb_typeof(p_generated_scope->'acknowledged_runs') <> 'array'
          or exists (select 1 from jsonb_array_elements(p_generated_scope->'acknowledged_runs') x where jsonb_typeof(x) <> 'string' or try_uuid(x #>> '{}') is null)) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: acknowledged_runs is a list of run manifest ids (DEC-136)' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                                      then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x group by try_uuid(x) having count(*) > 1) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a run is acknowledged once (DEC-136)' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct try_uuid(x)), '{}') into v_ack
    from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                        then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack_need) x where not x = any(v_ack);
  if v_missing is not null then
    if not god_set_aside('sdd:runs_out_of_scope', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:runs_out_of_scope] This is refused because runs of the delivered output worked on tasks outside the approved revision and are not acknowledged. Acknowledge each such run. Detail: run(s) % of the delivered output worked on tasks outside the approved revision and are not counted (neither named nor recorded by the submitter or a declared human); the approver acknowledges each to accept (DEC-136)', v_missing using errcode = 'P0001'; end if;
  end if;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack) x where not x = any(v_ack_need);
  if v_missing is not null then
    if not god_set_aside('sdd:acknowledgement_not_needed', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:acknowledgement_not_needed] This is refused because the runs named need no acknowledgement: only uncounted out-of-scope runs of the delivered output are acknowledged. Leave them out. Detail: run(s) % need no acknowledgement; only uncounted out-of-scope runs of the delivered output are acknowledged (DEC-136)', v_missing using errcode = 'P0001'; end if;
  end if;
  -- The cited override, if any, must sit on this exact delivered version and name a rule Gate 2 checks (C-11 review, C-12 evidence).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'delivery', p_submission, s.content_sha256, array['C-11', 'C-12']); end if;
  -- The own-contribution review (C-11), by the package's case (REQ-TEAM-03, ADR-013 point 4; 0126). One person: the independent
  -- review of the exact version, or a cited C-11 override, in place of approver_contributed_to/own_review_present.
  -- 0132 (review H-1): the condition is review_condition_met, the function delivery_view shows.
  if v_case->>'case' = 'one' then v_ir := independent_review_ok('delivery', p_submission, s.content_sha256); end if;
  if v_rule is distinct from 'C-11' and not review_condition_met('delivery', p_submission, p_actor, v_case->>'case') then   -- 0109: the acting approver is the current approver here
    if v_case->>'case' = 'one' then
      if not god_set_aside('team:independent_review_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:independent_review_missing] No independent review of this exact subject is recorded.' using errcode = 'P0001'; end if;
    end if;
    -- Two people (DEC-314 Q6): the other counted person reviews; when they are no longer a member, say who clears it (as at Gate 1).
    if v_case->>'case' = 'two' then
      select x::uuid into v_other from jsonb_array_elements_text(v_case->'counted') x where x::uuid <> p_actor limit 1;
      if v_other is not null and not is_current_member(s.project_id, v_other) then
        if not is_admitted(v_other) then
          if not god_set_aside('team:other_person_not_member', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The organization owner admits them again first, then the approver adds them as a member, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
        end if;
        if not god_set_aside('team:other_person_not_member', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:other_person_not_member] The other counted person must review this subject, and they are not a current member. The approver adds them as a member again, or a rule-override holder records an override of the review by another member.' using errcode = 'P0001'; end if;
      end if;
    end if;
    if not god_set_aside('C-11', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-11] When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first. Detail: review required — the approver contributed to this delivery (C-11, U-06 A)' using errcode = 'P0001'; end if;
  end if;
  -- AC-42: the decision states generated scope. Silence, a missing coverage-inventory version, a stale version (the inventory was
  -- reclassified since it was checked) and a statement that contradicts the inventory are refused whatever override is cited.
  if p_generated_scope is null or jsonb_typeof(p_generated_scope) <> 'object' then
    if not god_set_aside('sdd:generated_scope_missing', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_missing] This is refused because a Gate 2 decision states its generated scope. State the changed units and the coverage-inventory version checked. Detail: a Gate 2 decision states generated scope (AC-42) — the units the delivery changes and the coverage-inventory version checked; a decision silent on generated scope cannot be recorded' using errcode = 'P0001'; end if;
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'changed_units'), '') <> 'array' or jsonb_array_length(p_generated_scope->'changed_units') = 0
     or exists (select 1 from jsonb_array_elements(p_generated_scope->'changed_units') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope names the units the delivery changes (a non-empty list of paths or components)' using errcode = 'P0001';
  end if;
  -- W4 (DEC-202; 0101): a machine path would put the approver's file system into a permanent record and match no inventory unit;
  -- the same pattern as parseGeneratedScope (MACHINE_PATH), so the service role cannot record what the API refuses
  select x into v_missing from jsonb_array_elements_text(p_generated_scope->'changed_units') x
   where x ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)' limit 1;
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope names repository-relative paths (no leading /) or component names, not "%"%', left(v_missing, 80),
      case when v_missing ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*~' then ' (a leading ~/ or ~user/ reads as a home directory, so a ~/ import alias is refused too: name the repository path it stands for)' else '' end
      using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'applies'), '') <> 'boolean' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: generated scope states whether it applies (applies: true or false)' using errcode = 'P0001';
  end if;
  if coalesce(p_generated_scope->>'coverage_version', '') !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the generated-scope record names the coverage-inventory version it was checked against' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || s.project_id, 0));   -- serializes with recording/reclassifying a unit
  v_version := coverage_inventory_version(s.project_id);
  if p_generated_scope->>'coverage_version' <> v_version then
    if not god_set_aside('sdd:coverage_changed', 'submissions', p_submission) then raise exception 'ERR_STALE: [sdd:coverage_changed] This is refused because the coverage inventory changed after the version that was checked. Check the generated scope against the current version. Detail: the coverage inventory changed since version % was checked (a unit was recorded or reclassified); check generated scope against version %',
      p_generated_scope->>'coverage_version', v_version using errcode = 'P0001'; end if;
  end if;
  select array_agg(distinct btrim(x)) into v_changed from jsonb_array_elements_text(p_generated_scope->'changed_units') x;
  v_units := generated_units_changed(s.project_id, v_changed);
  v_applies := cardinality(v_units) > 0;
  if (p_generated_scope->>'applies')::boolean and not v_applies then
    if not god_set_aside('sdd:generated_scope_mismatch', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_mismatch] This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows. Detail: generated scope does not apply — none of the changed units is generated scope in coverage inventory %; record it as not applicable', v_version using errcode = 'P0001'; end if;
  elsif not (p_generated_scope->>'applies')::boolean and v_applies then
    if not god_set_aside('sdd:generated_scope_mismatch', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:generated_scope_mismatch] This is refused because the generated scope stated does not match the coverage inventory. State it as the inventory shows. Detail: generated scope applies — the delivery changes generated unit(s) % of coverage inventory %; non-applicability cannot be recorded',
      array_to_string(v_units, ', '), v_version using errcode = 'P0001'; end if;
  end if;
  v_contract := try_uuid(p_generated_scope->>'contract_id'); v_run := try_uuid(p_generated_scope->>'run_manifest_id');
  if v_applies then
    v_proof := generated_scope_proof(p_submission, generated_changes(s.project_id, v_changed), v_contract, v_run); v_gs_block := v_proof->'blockers';
  end if;

  -- Evidence sufficiency (AC-16) and the generated-scope proof (AC-42) are what a GOD override of C-12 on this exact version stands in for.
  v_block := acceptance_blockers(p_submission) || v_gs_block;
  if jsonb_array_length(v_block) > 0 and v_rule is distinct from 'C-12' then
    if not god_set_aside('C-12', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-12] Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review. Detail: not acceptable: %', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001'; end if;
  end if;
  v_gs := jsonb_build_object('applies', v_applies,
    'condition', case when not v_applies then 'not_applicable' when jsonb_array_length(v_gs_block) = 0 then 'proof' else 'overridden' end,
    'coverage_version', v_version, 'changed_units', to_jsonb(v_changed), 'generated_units', to_jsonb(v_units), 'generated_changes', to_jsonb(generated_changes(s.project_id, v_changed)),
    'contract_id', case when v_applies then v_contract end, 'run_manifest_id', v_run, 'proof_id', v_proof->'proof_id',
    'override_id', case when jsonb_array_length(v_gs_block) > 0 then p_override end, 'overridden_conditions', v_gs_block,
    'acknowledged_runs', to_jsonb(v_ack_need));   -- DEC-136

  -- The label (REQ-TEAM-06, 0126): two people, who assessed (the latest assessment of each criterion) and, when the approver
  -- contributed, who reviewed the exact version (the reviews the gate counted); one person, the independent review counted.
  if v_case->>'case' = 'two' then
    v_assessed := to_jsonb(array(select distinct a.assessor_id from assessments a
      where a.submission_id = p_submission and a.criterion_id = any (revision_criteria(s.revision_id))
        and a.version = (select max(m.version) from assessments m where m.submission_id = p_submission and m.criterion_id = a.criterion_id) order by 1));
    if approver_contributed_to(p_submission) then
      v_reviewed := to_jsonb(array(select distinct r.reviewer_id from submission_reviews r
        where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and not is_current_approver(s.project_id, r.reviewer_id) order by 1));
    end if;
  end if;
  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale, team_label)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', v_assessed, 'reviewed_by', v_reviewed)) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end, 'generated_scope', v_gs, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;
CREATE OR REPLACE FUNCTION public.gate_override_rule(p_override uuid, p_kind text, p_subject uuid, p_sha text, p_allowed text[])
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- the gate's own subject decides (review of 71a615c0f, H1): p_kind 'revision' is gate1_approve's package_revisions, 'delivery' is
-- gate2_accept's submissions. An act on the override row is no act on the gate's subject, so it sets nothing aside here. An override
-- of another project is never set aside (review of 0056662e4, M-1): the gate would then show that project's rationale and actor.
-- The CASEs on p_kind below map p_kind to the subject's table. Each code has its own literal call, so the static scans read it.
-- An override of another project answers as a missing one, a fact that no act sets aside, so the answer does not disclose that
-- the id exists in a project the actor cannot read (security review of the T-GOD02-08 fix round, M-D).
declare o record; v_code text;
begin
  select * into o from overrides where id = p_override;
  if not found or o.project_id is distinct from (case p_kind when 'revision' then (select r.project_id from package_revisions r where r.id = p_subject)
                                                            when 'delivery' then (select s.project_id from submissions s where s.id = p_subject) end) then
    raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: override not found' using errcode = 'P0002';
  end if;
  foreach v_code in array array['sdd:override_other_subject', 'sdd:subject_changed', 'sdd:override_not_for_gate'] loop
    -- the three checks, in their former order: each refuses only when its former condition is true
    if not coalesce(case v_code when 'sdd:override_other_subject' then o.subject_kind <> p_kind or o.subject_id <> p_subject
                                when 'sdd:subject_changed' then o.subject_sha256 <> p_sha
                                else not (o.rule_id = any (p_allowed)) end, false) then continue; end if;
    -- the set-aside: the override must be of the subject's project, and the act must name the code and the gate's subject
    if coalesce(case p_kind
         when 'revision' then o.project_id = (select r.project_id from package_revisions r where r.id = p_subject)
                              and case v_code when 'sdd:override_other_subject' then god_set_aside('sdd:override_other_subject', 'package_revisions', p_subject::text)
                                              when 'sdd:subject_changed' then god_set_aside('sdd:subject_changed', 'package_revisions', p_subject::text)
                                              else god_set_aside('sdd:override_not_for_gate', 'package_revisions', p_subject::text) end
         when 'delivery' then o.project_id = (select s.project_id from submissions s where s.id = p_subject)
                              and case v_code when 'sdd:override_other_subject' then god_set_aside('sdd:override_other_subject', 'submissions', p_subject::text)
                                              when 'sdd:subject_changed' then god_set_aside('sdd:subject_changed', 'submissions', p_subject::text)
                                              else god_set_aside('sdd:override_not_for_gate', 'submissions', p_subject::text) end
       end, false) then continue; end if;
    if v_code = 'sdd:override_other_subject' then raise exception 'ERR_UNPROCESSABLE: [sdd:override_other_subject] This is refused because the override was recorded on another subject. Record an override on this subject. Detail: override % was recorded on a different subject', p_override using errcode = 'P0001'; end if;
    if v_code = 'sdd:subject_changed' then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: override digest does not match the subject' using errcode = 'P0001'; end if;
    raise exception 'ERR_UNPROCESSABLE: [sdd:override_not_for_gate] This is refused because the override''s rule does not apply to this gate. Use a rule this gate honours. Detail: override of % does not apply to this gate (accepted: %)', o.rule_id, array_to_string(p_allowed, ', ') using errcode = 'P0001';
  end loop;
  return o.rule_id;
end $function$;
CREATE OR REPLACE FUNCTION public.generated_scope_proof(p_submission uuid, p_units text[], p_contract uuid, p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; k generation_contracts; r run_manifests; p proofs; u text; v_out jsonb := '[]'::jsonb; v_units text := array_to_string(p_units, ', ');
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if p_contract is null then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array(format('generated scope (AC-42): the delivery changes generated unit(s) %s and no generation manifest is attached', v_units)));
  end if;
  select * into k from generation_contracts where id = p_contract and project_id = s.project_id and frozen_at is not null;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array('generated scope (AC-42): the attached generation manifest is not a frozen generation contract of this project'));
  end if;
  if k.revision_id is distinct from s.revision_id then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s does not match the approved generation contract — it does not belong to the approved revision this delivery implements', k.name, k.version));
  elsif k.created_by is distinct from approver_at(s.project_id, k.created_at) then   -- REQ-SRC-09 (0104)
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s was not bound to the approved revision by the approver of that time (REQ-SRC-09)', k.name, k.version));
  end if;
  if p_run is null then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb(format('generated scope (AC-42): no regeneration/check evidence attached for the exact delivered output %s', s.output_ref)));
  end if;
  select * into r from run_manifests where id = p_run and project_id = s.project_id;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb('generated scope (AC-42): the attached regeneration run is not a run manifest of this project'::text));
  end if;
  if r.contract_id <> k.id or r.contract_sha256 <> k.contract_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another configuration — run %s used another generation contract than the attached manifest %s v%s', r.id, k.name, k.version));
  end if;
  if coalesce(r.source_hashes->>'package', '') <> s.revision_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration ran from another source — package digest %s is not the approved revision %s', coalesce(r.source_hashes->>'package', 'none'), s.revision_sha256));
  end if;
  if coalesce(norm_commit(r.output_commit), '') <> norm_commit(s.output_ref) then   -- DEC-135 (0081: any whitespace)
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another output (%s), not the delivered output %s', coalesce(r.output_commit, 'none'), s.output_ref));
  else
    foreach u in array p_units loop
      if not exists (select 1 from jsonb_object_keys(r.output_hashes) o where units_overlap(o, u)) then
        v_out := v_out || to_jsonb(format('generated scope (AC-42): code-only patch — generated unit %s changed but the regeneration did not produce it', u));
      end if;
    end loop;
  end if;
  if exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass') then
    v_out := v_out || to_jsonb('generated scope (AC-42): not every approved deciding check of the regeneration passed'::text);
  end if;
  select * into p from proofs x where x.run_manifest_id = r.id and generation_proof_assessor_ok(x.id, p_submission) order by x.seq desc limit 1;
  if not found then
    v_out := v_out || to_jsonb('generated scope (AC-42): the regeneration checks lack an independent assessment (by the project''s evidence reviewer, who is neither a declared contributor nor the submitter)'::text);
  elsif p.verdict <> 'pass' then
    v_out := v_out || to_jsonb('generated scope (AC-42): the independent assessment of the regeneration failed'::text);
  end if;
  return jsonb_build_object('proof_id', case when jsonb_array_length(v_out) = 0 then p.id end, 'blockers', v_out);
end $function$;
CREATE OR REPLACE FUNCTION public.god_run_operation(a god_acts)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare op record; v_args jsonb; v_list text; v_result jsonb; v_fixed jsonb; v_reason text; v_sentence text;
begin
  select * into op from god_operations() o where o.name = a.operation;
  if op.fn is null then return '{}'::jsonb; end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = op.fn) then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: the operation % is not available on this installation yet; nothing changed', a.operation using errcode = 'P0001';
  end if;
  -- the operation's request id: the act's own, drawn at random at proposal and in no answer or view, so nobody spends it first (L4)
  -- an operation already sent under that id (the id is in the logical exports' request log) is refused, not replayed as the act's
  -- result: the act's operation runs once, fresh, or not at all (review round 2, L-b)
  if exists (select 1 from request_log where request_id = a.run_request_id) then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the request id of this GOD act''s operation was already used; nothing changed. Propose the act again.' using errcode = 'P0001';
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
  -- written and the act stays proposed (spec section 6: applied is the effect and one entry; review round 1, H4). A reason the
  -- declarations hold is passed on with its code, whatever its qualifier (T-GOD02-04c, DEC-403): a rule code with its declared
  -- sentence, a not-a-rule code with its sentence and its own answer, a code never set aside as one. Any other reason is
  -- core:invariant. authorize_object_access answers its refusal as allowed false.
  if jsonb_typeof(v_result) = 'object' and (v_result->>'status' = 'refused' or v_result->>'allowed' = 'false') then
    v_reason := coalesce(v_result->>'reason', '');
    select rt.sentence into v_sentence from god_rule_texts() rt where rt.code = v_reason;
    if v_sentence is not null then
      raise exception 'ERR_FORBIDDEN: [%] %', v_reason, v_sentence using errcode = 'P0001';
    end if;
    select n.sentence into v_sentence from god_not_a_rule_codes() n where n.code = v_reason;
    if v_sentence is not null and v_reason like '%:record_missing' then
      raise exception 'ERR_NOT_FOUND: [%] %', v_reason, v_sentence using errcode = 'P0002';
    elsif v_sentence is not null and v_reason like '%:input_shape' then
      raise exception 'ERR_UNPROCESSABLE: [%] %', v_reason, v_sentence using errcode = 'P0001';
    elsif v_sentence is not null then
      raise exception 'ERR_CONFLICT: [%] %', v_reason, v_sentence using errcode = 'P0001';
    end if;
    if exists (select 1 from god_never_set_aside() n where n.code = v_reason) then
      raise exception 'ERR_FORBIDDEN: [%] The operation refused this, and no GOD act sets it aside.', v_reason using errcode = 'P0001';
    end if;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the operation % refused: %; nothing changed', a.operation, coalesce(nullif(v_reason, ''), 'no reason given')
      using errcode = 'P0001';
  end if;
  return v_result;
end $function$;
CREATE OR REPLACE FUNCTION public.handoff_files(p_handoff uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h handoffs;
begin
  select * into h from handoffs where id = p_handoff;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(h.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'handoffs', h.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object('handoff_id', h.id, 'manifest', (select manifest from exports where id = h.export_id), 'manifest_sha256', h.manifest_sha256, 'files', h.files);
end $function$;
CREATE OR REPLACE FUNCTION public.handoff_source(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r package_revisions; p packages;
begin
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'package_revisions', r.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  select * into p from packages where id = r.package_id;
  return jsonb_build_object(
    'revision', jsonb_build_object('id', r.id, 'rev', r.rev, 'status', r.status, 'content', r.content, 'content_sha256', r.content_sha256, 'created_at', r.created_at),
    'is_current', p.current_approved_revision = r.id,
    'package', jsonb_build_object('id', p.id, 'title', p.title, 'project_id', p.project_id),
    'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = r.project_id),
    'authorization', coalesce(current_authorization(p.id), 'active'),
    'gate1', (select jsonb_build_object('decision_id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                'subject_sha256', d.subject_sha256, 'override', decision_override(d.id)) from decisions d where d.revision_id = r.id and d.gate = 1),
    'handoffs', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'revision_id', h.revision_id, 'task_ids', to_jsonb(h.task_ids), 'base_ref', h.base_ref, 'patch_ref', h.patch_ref,
                'from_agent', h.from_agent, 'to_agent', h.to_agent, 'by', (select email from users where id = h.created_by), 'at', h.created_at) order by h.created_at)
                from handoffs h where h.package_id = p.id), '[]'::jsonb),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object('submission_id', s.id, 'delivery_id', s.delivery_id, 'delivery_title', dl.title, 'version', s.version,
                'revision_id', s.revision_id, 'output_ref', s.output_ref, 'tool_label', s.tool_label, 'content_sha256', s.content_sha256, 'at', s.created_at,
                'accepted', exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2 and d.verdict = 'accept')) order by s.created_at)
                from submissions s join deliveries dl on dl.id = s.delivery_id where s.package_id = p.id), '[]'::jsonb),
    'open_findings', coalesce((select jsonb_agg(jsonb_build_object('finding_id', f.id, 'code', 'F-' || f.seq, 'severity', f.severity, 'criterion_id', f.criterion_id, 'text', f.text,
                'submission_id', f.submission_id, 'version', s.version, 'delivery_title', dl.title,
                'accepted', exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2 and d.verdict = 'accept'),   -- 0109
                'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)) order by f.created_at)
                from findings f join submissions s on s.id = f.submission_id join deliveries dl on dl.id = s.delivery_id
                where s.package_id = p.id and finding_status(f.id) = 'open'), '[]'::jsonb),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', pr.task_ref, 'status', pr.status, 'note', pr.note, 'by', (select email from users where id = pr.created_by), 'at', pr.created_at) order by pr.created_at)
                from progress_reports pr where pr.package_id = p.id), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.import_project_archive(p_project uuid, p_archive jsonb, p_identity_map jsonb, p_origin text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare
  -- lower case only, as every export writes ids: an upper-case spelling of a listed id is refused, not taken as a new record (review medium 2)
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_sha  constant text := '^[0-9a-f]{64}$';
  v_resp jsonb; m jsonb; v_files jsonb; v_hist jsonb; v_objs jsonb; v_map jsonb := coalesce(p_identity_map, '{}'::jsonb);
  v_origin text := nullif(btrim(coalesce(p_origin, '')), ''); v_export uuid; v_msha text; ex exports; v_prov text;
  v_missing jsonb; r jsonb; k text; v jsonb; v_body jsonb; v_here text; v_status text; v_actor text; v_seq integer := 0;
  v_claims jsonb := '[]'::jsonb; v_paths text[] := '{}'; v_atts text[] := '{}'; v_rids uuid[] := '{}'; v_rid uuid; v_at timestamptz;
  v_log record; v_prior record; v_import uuid := gen_random_uuid(); v_complete boolean;
  v_actors jsonb := '{}'::jsonb;   -- archive actor id -> mapped user id (json null when unmapped)
  n_rec jsonb := jsonb_build_object('held', 0, 'differs', 0, 'claim', 0, 'claimed_before', 0, 'missing', 0);
  n_ev  jsonb := jsonb_build_object('present', 0, 'claimed_before', 0, 'claim', 0);
  n_att jsonb := jsonb_build_object('held', 0, 'bytes_verified', 0, 'missing', 0);
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'import_project_archive', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    if not god_set_aside('core:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner runs a recovery import' using errcode = 'P0001'; end if;
  end if;
  perform 1 from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;

  -- the archive: a project archive, manifest v1, of this project
  if p_archive is null or jsonb_typeof(p_archive) <> 'object' or jsonb_typeof(p_archive -> 'manifest') is distinct from 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the archive has no manifest' using errcode = 'P0001';
  end if;
  m := p_archive -> 'manifest';
  v_files := coalesce(p_archive -> 'files', '{}'::jsonb); v_hist := coalesce(p_archive -> 'history', '[]'::jsonb); v_objs := coalesce(p_archive -> 'objects', '{}'::jsonb);
  if jsonb_typeof(v_files) <> 'object' or jsonb_typeof(v_hist) <> 'array' or jsonb_typeof(v_objs) <> 'object' or jsonb_typeof(v_map) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: files and objects are objects by path, history is a list, the identity map is an object' using errcode = 'P0001';
  end if;
  if m ->> 'kind' is distinct from 'project-archive' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: only a project archive is recovered here (not a general importer); this is a %', coalesce(m ->> 'kind', 'file of no kind') using errcode = 'P0001';
  end if;
  if m ->> 'schemaVersion' is distinct from '1.0.0' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest schema version % is not supported here (1.0.0)', coalesce(m ->> 'schemaVersion', '(none)') using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(m -> 'extensions', '{}'::jsonb)) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest extensions are an object' using errcode = 'P0001';
  end if;
  for k, v in select key, value from jsonb_each(coalesce(m -> 'extensions', '{}'::jsonb)) loop
    if jsonb_typeof(v) = 'object' and v -> 'required' = 'true'::jsonb then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: required extension % is unknown to this installation; the archive can be read but not imported', k using errcode = 'P0001';
    end if;
  end loop;
  if coalesce(m #>> '{project,id}', '') !~ c_uuid or coalesce(m #>> '{export,id}', '') !~ c_uuid then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest names its project and its export by id' using errcode = 'P0001';
  end if;
  if (m #>> '{project,id}')::uuid <> p_project then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the archive is of another project (%); a recovery import restores an archive into its own project only', m #>> '{project,id}' using errcode = 'P0001';
  end if;
  v_export := (m #>> '{export,id}')::uuid; v_msha := canonical_sha256(m);

  -- duplicates: one import per archive and project (serialized per project)
  perform pg_advisory_xact_lock(hashtextextended('recovery-import:' || p_project, 0));
  if exists (select 1 from recovery_imports where project_id = p_project and (export_id = v_export or manifest_sha256 = v_msha)) then
    if not god_set_aside('sdd:archive_imported', 'projects', p_project) then raise exception 'ERR_CONFLICT: [sdd:archive_imported] This is refused because this archive was already imported into this project. Nothing needs to be done. Detail: this archive (export %) was already imported into this project', v_export using errcode = 'P0001'; end if;
  end if;

  -- provenance: the export recorded here with this manifest, or an origin S states
  select * into ex from exports where id = v_export;
  if found then
    if ex.kind <> 'project-archive' or ex.project_id <> p_project or ex.manifest_sha256 <> v_msha then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest differs from the export recorded here under its id %; it is not that export', v_export using errcode = 'P0001';
    end if;
    v_prov := 'recorded-export';
  elsif v_origin is null then
    if not god_set_aside('sdd:provenance_missing', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:provenance_missing] This is refused because the archive''s export is not recorded here. State where the archive came from. Detail: no trusted provenance: export % is not recorded in this installation; state where the archive came from', v_export using errcode = 'P0001'; end if;
  else
    v_prov := 'operator-confirmed';
  end if;
  if v_origin is not null and (length(v_origin) > 500 or v_origin ~ '[\r\n]') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the origin is one line of at most 500 characters' using errcode = 'P0001';
  end if;

  -- completeness report
  v_missing := m #> '{completeness,missing}';
  if jsonb_typeof(v_missing) is distinct from 'array' or jsonb_typeof(m #> '{completeness,complete}') is distinct from 'boolean'
     or exists (select 1 from jsonb_array_elements(v_missing) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest has no completeness report (complete, missing)' using errcode = 'P0001';
  end if;
  v_complete := jsonb_array_length(v_missing) = 0;
  if (m #>> '{completeness,complete}')::boolean <> v_complete then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the completeness flag contradicts the list of missing objects' using errcode = 'P0001';
  end if;

  -- identity map: archive actor id -> an admitted user here
  for k, v in select key, value from jsonb_each(v_map) loop
    if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ c_uuid or not is_admitted((v #>> '{}')::uuid) then
      if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: identity map: % is not an admitted user here', coalesce(v #>> '{}', 'null') using errcode = 'P0001'; end if;
    end if;
  end loop;

  -- records: each file against its manifest digest, or declared missing
  if jsonb_typeof(m -> 'records') is distinct from 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the manifest lists no records' using errcode = 'P0001';
  end if;
  for r in select x from jsonb_array_elements(m -> 'records') x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'type', '') not in ('package_revision', 'decision', 'review', 'draft_version', 'independent_review')
       or coalesce(r ->> 'id', '') !~ c_uuid or coalesce(r ->> 'sha256', '') !~ c_sha
       or r ->> 'path' is distinct from 'records/' || (r ->> 'type') || 's/' || (r ->> 'id') || '.json' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a manifest record is not a package revision, decision, review, independent review or draft version with id, path and digest: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    if (r ->> 'path') = any(v_paths) then
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: record % is listed twice', r ->> 'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (r ->> 'path'); v_seq := v_seq + 1; v_body := null; v_actor := null;
    if v_files ? (r ->> 'path') then
      v_body := v_files -> (r ->> 'path');
      -- a record file is a JSON object: a scalar or an array is a named refusal, never an internal error (PR #363 review 6446637307 low 3)
      if jsonb_typeof(v_body) <> 'object' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record file % is not a JSON object', r ->> 'path' using errcode = 'P0001';
      end if;
      if canonical_sha256(v_body) <> r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record file % does not match its manifest digest', r ->> 'path' using errcode = 'P0001';
      end if;
      v_here := case r ->> 'type'
        when 'package_revision' then (select content_sha256 from package_revisions where id = (r ->> 'id')::uuid and project_id = p_project)
        -- a decision or review row is compared on the fields the archived file carries: a column added after the export does not make it differ
        when 'decision' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(d)) where v_body ? key))
                                from decisions d where d.id = (r ->> 'id')::uuid and d.project_id = p_project
                                 and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(d) ? f))
        when 'review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(rv)) where v_body ? key))
                              from reviews rv where rv.id = (r ->> 'id')::uuid and rv.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(rv) ? f))
        -- 0127 (REQ-TEAM-06): an independent review is compared as a review is
        when 'independent_review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(ir)) where v_body ? key))
                              from independent_reviews ir where ir.id = (r ->> 'id')::uuid and ir.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(ir) ? f))
        when 'draft_version' then (select content_sha256 from draft_versions where id = (r ->> 'id')::uuid and project_id = p_project) end;
      if v_here = r ->> 'sha256' then v_status := 'held';
      elsif v_here is not null then v_status := 'differs';
      else
        select c.sha256 into v_prior from recovery_claims c
         where c.project_id = p_project and c.kind = 'record' and c.record_type = r ->> 'type' and c.record_id = r ->> 'id' and c.body is not null limit 1;
        if not found then v_status := 'claim';
        elsif v_prior.sha256 = r ->> 'sha256' then v_status := 'claimed-before';
        else raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: record % was imported before with other content', r ->> 'path' using errcode = 'P0001';
        end if;
      end if;
      v_actor := case r ->> 'type' when 'decision' then v_body ->> 'actor_id' when 'review' then v_body ->> 'reviewer_id' when 'independent_review' then v_body ->> 'recorded_by' end;
    elsif v_missing ? (r ->> 'id') or v_missing ? (r ->> 'path') then
      v_status := 'missing';
    else
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: record % is missing and not declared missing', r ->> 'path' using errcode = 'P0001';
    end if;
    n_rec := jsonb_set(n_rec, array[replace(v_status, '-', '_')], to_jsonb((n_rec ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'record', 'record_type', r ->> 'type', 'record_id', r ->> 'id', 'path', r ->> 'path',
                                               'sha256', r ->> 'sha256', 'body', v_body, 'claimed_actor', v_actor, 'status', v_status);
  end loop;
  for k in select jsonb_object_keys(v_files) loop
    if not (k = any(v_paths)) and k is distinct from m ->> 'trace' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: file % is not listed in the manifest', k using errcode = 'P0001';
    end if;
  end loop;

  -- attachments: held here by hash, or carried with matching bytes, or declared missing
  if jsonb_typeof(coalesce(m -> 'attachments', '[]'::jsonb)) <> 'array' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: manifest attachments are a list' using errcode = 'P0001';
  end if;
  for r in select x from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'sha256', '') !~ c_sha or r ->> 'path' is distinct from 'objects/' || (r ->> 'sha256')
       or jsonb_typeof(r -> 'present') is distinct from 'boolean' or (r ->> 'sha256') = any(v_atts) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a manifest attachment is not an object digest with its path and presence, listed once: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_atts := v_atts || (r ->> 'sha256'); v_seq := v_seq + 1;
    if (r ->> 'present')::boolean then
      if v_objs ? (r ->> 'path') and v_objs ->> (r ->> 'path') is distinct from r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % does not match the digest of its bytes in the archive', r ->> 'sha256' using errcode = 'P0001';
      end if;
      if exists (select 1 from objects where sha256 = r ->> 'sha256') then v_status := 'held';
      elsif v_objs ? (r ->> 'path') then v_status := 'bytes-verified';
      else raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % is marked present but its bytes are missing and not declared missing', r ->> 'sha256' using errcode = 'P0001';
      end if;
    elsif v_missing ? (r ->> 'sha256') then v_status := 'missing';
    else raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: attachment % is marked absent but not declared missing', r ->> 'sha256' using errcode = 'P0001';
    end if;
    n_att := jsonb_set(n_att, array[replace(v_status, '-', '_')], to_jsonb((n_att ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'attachment', 'path', r ->> 'path', 'sha256', r ->> 'sha256', 'status', v_status);
  end loop;
  for k in select x from jsonb_array_elements_text(v_missing) x loop
    if not (k = any(v_atts) or k = any(v_paths) or exists (select 1 from jsonb_array_elements(m -> 'records') x where x ->> 'id' = k)) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the completeness report lists % as missing, which the manifest does not list', k using errcode = 'P0001';
    end if;
  end loop;

  -- history: each event once, agreeing with this installation's log and with earlier imports
  for r in select x from jsonb_array_elements(v_hist) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'request_id', '') !~ c_uuid or coalesce(btrim(r ->> 'operation'), '') = ''
       or length(r ->> 'operation') > 100 or (r ->> 'actor_id' is not null and r ->> 'actor_id' !~ c_uuid)
       or coalesce(r ->> 'at', '') !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}(:?\d{2})?|Z)$' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a history event is not {at, operation, actor_id, request_id}: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_rid := (r ->> 'request_id')::uuid;
    -- a time the pattern admits but the calendar does not (2026-02-30, 25:00) is a named refusal, not an internal error
    -- (PR #363 review 6446387074 low 6)
    begin v_at := (r ->> 'at')::timestamptz;
    exception when data_exception then   -- 22008 out of range, 22009 an offset such as +99:00, 22007 a format the pattern let through
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a history event''s time is not a real time: %', left(r ->> 'at', 40) using errcode = 'P0001';
    end;
    if v_rid = any(v_rids) then
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % is listed twice in the history (duplicate event)', v_rid using errcode = 'P0001';
    end if;
    v_rids := v_rids || v_rid; v_seq := v_seq + 1;
    select operation, actor_id into v_log from request_log where request_id = v_rid;
    if found then
      if v_log.operation is distinct from r ->> 'operation' or v_log.actor_id::text is distinct from r ->> 'actor_id' then
        raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % contradicts this installation''s log', v_rid using errcode = 'P0001';
      end if;
      v_status := 'present';
    else
      select operation, claimed_actor into v_prior from recovery_claims where project_id = p_project and kind = 'event' and request_id = v_rid limit 1;
      if not found then v_status := 'claim';
      elsif v_prior.operation = r ->> 'operation' and v_prior.claimed_actor is not distinct from r ->> 'actor_id' then v_status := 'claimed-before';
      else raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: event % was imported before as another operation or actor', v_rid using errcode = 'P0001';
      end if;
    end if;
    n_ev := jsonb_set(n_ev, array[replace(v_status, '-', '_')], to_jsonb((n_ev ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'event', 'operation', r ->> 'operation', 'request_id', v_rid, 'claimed_at', v_at,
                                               'claimed_actor', r ->> 'actor_id', 'status', v_status);
  end loop;

  -- identity mapping: the identity map, else the same id when the export is recorded here and the id is an admitted user.
  -- The map names only actors of this archive; an actor this installation knows maps to itself or not at all, and any other maps to
  -- a different admitted user who is not also an actor of the archive, so no claim is relabelled onto someone else (review medium 1).
  for v_actor in select distinct a from (
      select x ->> 'claimed_actor' a from jsonb_array_elements(v_claims) x union all select m #>> '{export,actor}') s where a is not null loop
    v_actors := v_actors || jsonb_build_object(v_actor, 'null'::jsonb);
  end loop;
  for k, v in select key, value from jsonb_each(v_map) loop
    if not v_actors ? k then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is not an actor of this archive', left(k, 100) using errcode = 'P0001';
    end if;
    if v #>> '{}' = k then continue; end if;   -- confirming an id as itself relabels nobody
    if exists (select 1 from users where id::text = k) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is a user of this installation and keeps its own id', k using errcode = 'P0001';
    end if;
    if v_actors ? (v #>> '{}') then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: % is itself an actor of this archive; two actors cannot become one user', v #>> '{}' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(distinct value) from jsonb_each(v_map)) <> (select count(*) from jsonb_each(v_map)) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: identity map: two archive actors map to the same user' using errcode = 'P0001';
  end if;
  for v_actor in select key from jsonb_each(v_actors) loop
    v_actors := v_actors || jsonb_build_object(v_actor, case
      when v_map ? v_actor then v_map -> v_actor
      when v_prov = 'recorded-export' and v_actor ~ c_uuid and is_admitted(v_actor::uuid) then to_jsonb(v_actor)
      else 'null'::jsonb end);
  end loop;

  v_resp := jsonb_build_object('status', 'imported', 'import_id', v_import, 'project_id', p_project, 'export_id', v_export, 'manifest_sha256', v_msha,
    'provenance', v_prov, 'complete', v_complete, 'records', n_rec, 'events', n_ev, 'attachments', n_att,
    'actors', jsonb_build_object(
      'mapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value <> 'null'::jsonb), '[]'::jsonb),
      'unmapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value = 'null'::jsonb), '[]'::jsonb)),
    'note', 'Imported assertions are claims: they grant no permission, role, approval or verdict here (REQ-EXP-04).');
  insert into recovery_imports (id, project_id, export_id, manifest, manifest_sha256, provenance, origin, identity_map, summary, complete, imported_by, request_id)
    values (v_import, p_project, v_export, m, v_msha, v_prov, v_origin, v_actors, v_resp, v_complete, p_actor, p_request_id);
  insert into recovery_claims (import_id, project_id, seq, kind, record_type, record_id, path, sha256, body, operation, request_id, claimed_at, claimed_actor, mapped_user_id, status)
    select v_import, p_project, (x ->> 'seq')::int, x ->> 'kind', x ->> 'record_type', x ->> 'record_id', x ->> 'path', x ->> 'sha256',
           case when jsonb_typeof(x -> 'body') = 'null' then null else x -> 'body' end, x ->> 'operation', (x ->> 'request_id')::uuid,
           (x ->> 'claimed_at')::timestamptz, x ->> 'claimed_actor', (v_actors ->> (x ->> 'claimed_actor'))::uuid, x ->> 'status'
      from jsonb_array_elements(v_claims) x;
  return log_and_return(p_request_id, 'import_project_archive', p_actor, v_resp);
end $function$;
CREATE OR REPLACE FUNCTION public.inference_job_view(p_job uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_job inference_jobs; v_seen timestamptz; v_devices integer; v_connected boolean; v_state text; v_reason text; v_cloud boolean;
        v_identity uuid; v_holder text;
begin
  if not exists (select 1 from maintenance_windows where ended_at is null) then
    perform expire_jobs();                                                        -- a write: skipped during a window (review4)
  end if;
  select * into v_job from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if not is_current_member(v_job.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'inference_jobs', v_job.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  select count(*), max(last_seen_at) into v_devices, v_seen from devices where user_id = v_job.created_by and revoked_at is null;
  v_connected := v_seen is not null and v_seen > now() - interval '45 seconds';
  v_cloud := exists (select 1 from profiles where id = v_job.profile_id and route_class = 'cloud');   -- sent by the server, never a workstation (0114)
  -- an identity's job: claimed by the identity itself, never by a workstation (ADR-016 point 1a); queued, it waits for that identity
  v_identity := coalesce(v_job.identity_id, case when is_service_user(v_job.created_by) then v_job.created_by end);
  v_state := case v_job.status when 'queued' then case when v_connected or v_cloud or v_identity is not null then 'waiting' else 'unavailable' end
                               when 'claimed' then 'running' else v_job.status end;
  v_holder := case when v_job.status = 'claimed' then case when v_job.device_id is not null then 'workstation'
                                                           when v_job.identity_id is not null then 'identity' else 'server' end end;
  v_reason := case
    when v_state = 'unavailable' and v_devices = 0 then 'no workstation is paired for the requester'
    when v_state = 'unavailable' then 'no paired workstation is connected (asleep, offline or connector stopped); the request waits until it expires and is never sent elsewhere'
    when v_job.status = 'failed' then v_job.failure->>'reason'
    when v_job.status = 'expired' then 'no result before the job expired'
    when v_job.status = 'refused' then v_job.refusal_reason
    else null end;
  return jsonb_build_object('job_id', v_job.id, 'status', v_job.status, 'state', v_state, 'reason', v_reason,
    'failure', v_job.failure, 'attempts', v_job.attempts, 'availability', v_job.availability,
    'expires_at', v_job.expires_at, 'proposal_id', v_job.result_proposal_id, 'stale_draft', v_job.result_stale,
    'assurance_tier', v_job.result->'observed'->'assurance'->>'tier',
    'workstation', jsonb_build_object('paired_devices', v_devices, 'last_seen_at', v_seen, 'connected', v_connected),
    'held_by', v_holder,
    'waiting_for', case when v_job.status = 'queued' then case when v_cloud then 'server' when v_identity is not null then 'identity' else 'workstation' end end,
    'identity', case when v_identity is not null then
      jsonb_build_object('identity_id', v_identity, 'name', (select name from service_identities where user_id = v_identity)) end,
    'manual_work_available', true);
end $function$;
CREATE OR REPLACE FUNCTION public.inference_jobs_one_in_flight()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.status in ('queued', 'claimed') and exists (
       select 1 from inference_jobs where conversation_id = new.conversation_id and id <> new.id and status in ('queued', 'claimed')
         and expires_at >= now()) then   -- alive by the clock, the rule connector_held_job and connector_renew apply (0102)
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:request_in_flight', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_CONFLICT: [sdd:request_in_flight] This is refused because an AI request for this conversation is already waiting or running. Cancel it, or wait for it to finish. Detail: an AI request for this conversation is already waiting or running; cancel it or wait for it to finish' using errcode = 'P0001'; end;
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.job_held(p_job uuid, p_claim uuid, p_device uuid, p_identity uuid, p_user uuid)
 RETURNS inference_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_job inference_jobs;
        v_holder text := case when p_device is not null then 'this device' when p_identity is not null then 'this identity' else 'the server' end;
begin
  select * into v_job from inference_jobs
   where id = p_job and device_id is not distinct from p_device and identity_id is not distinct from p_identity for update;
  if not found or v_job.status <> 'claimed' then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: job not held by %', v_holder using errcode = 'P0001'; end if;   -- no existence probe (DEC-173)
  if p_claim is null or v_job.claim_id is distinct from p_claim then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: result from an earlier claim of this job' using errcode = 'P0001'; end if;
  if v_job.lease_until < now() or v_job.expires_at < now() then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: lease or job expired' using errcode = 'P0001'; end if;
  if not inference_member(v_job.project_id, p_user) then
    if is_service_user(p_user) then
      raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act. An agent or service identity runs AI jobs only while it holds GOD.' using errcode = 'P0001';
    end if;
    if not god_set_aside_record('C-06-membership', 'inference_jobs', v_job.id) then raise exception 'ERR_FORBIDDEN: [C-06-membership] This needs an admitted member of the project. Detail: membership no longer current' using errcode = 'P0001'; end if;
  end if;
  return v_job;
end $function$;
CREATE OR REPLACE FUNCTION public.job_held(p_job uuid, p_claim uuid, p_device uuid, p_user uuid)
 RETURNS inference_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  return job_held(p_job, p_claim, p_device, null::uuid, p_user);
end $function$;
CREATE OR REPLACE FUNCTION public.job_renew(p_job uuid, p_claim uuid, p_device uuid, p_identity uuid, p_user uuid, p_seconds integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  perform maintenance_guard();
  select project_id into v_project from inference_jobs
   where id = p_job and device_id is not distinct from p_device and identity_id is not distinct from p_identity and claim_id = p_claim
     and status = 'claimed' and lease_until > now() and expires_at > now();
  if not found then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: lease not held' using errcode = 'P0001'; end if;   -- no existence probe (DEC-173)
  if v_project is not null and not inference_member(v_project, p_user) then
    if is_service_user(p_user) then
      raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act. An agent or service identity runs AI jobs only while it holds GOD.' using errcode = 'P0001';
    end if;
    if not god_set_aside_record('C-06-membership', 'inference_jobs', p_job) then raise exception 'ERR_FORBIDDEN: [C-06-membership] This needs an admitted member of the project. Detail: membership no longer current' using errcode = 'P0001'; end if;
  end if;
  update inference_jobs set lease_until = now() + make_interval(secs => p_seconds)
   where id = p_job and device_id is not distinct from p_device and identity_id is not distinct from p_identity and claim_id = p_claim
     and status = 'claimed' and lease_until > now() and expires_at > now();
  if not found then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: lease not held' using errcode = 'P0001'; end if;
end $function$;
CREATE OR REPLACE FUNCTION public.job_renew(p_job uuid, p_claim uuid, p_device uuid, p_user uuid, p_seconds integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform maintenance_guard();
  perform job_renew(p_job, p_claim, p_device, null::uuid, p_user, p_seconds);
end $function$;
CREATE OR REPLACE FUNCTION public.mark_ready(p_revision uuid, p_subject_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_content jsonb; v_block jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'mark_ready', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, status, content_sha256, content into v_project, v_status, v_sha, v_content from package_revisions where id = p_revision for update;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_subject_sha256 <> v_sha then if not god_set_aside('sdd:subject_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: subject digest does not match' using errcode = 'P0001'; end if; end if;
  if v_status <> 'draft' then return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'unchanged', 'revision_status', v_status)); end if;
  v_block := readiness_blockers(v_content, p_revision);
  if jsonb_array_length(v_block) > 0 then
    return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'blocked', 'blockers', v_block));
  end if;
  update package_revisions set status = 'ready', ready_at = now(), ready_by = p_actor where id = p_revision;
  return log_and_return(p_request_id, 'mark_ready', p_actor, jsonb_build_object('status', 'ready', 'revision_id', p_revision, 'content_sha256', v_sha));
end $function$;
CREATE OR REPLACE FUNCTION public.memberships_ended_by_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if old.effective_to is not null and new.ended_by is distinct from old.ended_by then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:record_immutable', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: memberships rows are immutable; ended_by is set only with the end it names' using errcode = 'P0001'; end;
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.module_event_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k record; v_new jsonb := to_jsonb(new); v_old jsonb; v_on jsonb; v_col text; v_hit boolean; v_declared boolean := false;
begin
  if tg_op = 'UPDATE' then v_old := to_jsonb(old); end if;
  for k in select e.module, e.kind, e.source from module_event_kinds() e where e.source->>'recordKind' = tg_table_name order by e.kind loop
    v_declared := true;
    v_on := k.source->'on';
    if v_on ? 'insert' then
      v_hit := tg_op = 'INSERT' and v_new @> coalesce(v_on->'where', '{}'::jsonb);
    elsif v_on ? 'to' then
      v_col := v_on->>'column';
      v_hit := tg_op = 'UPDATE' and v_new->>v_col = v_on->>'to' and (v_old->>v_col) is distinct from (v_new->>v_col);
    elsif v_on->'set' = 'true'::jsonb then
      v_col := v_on->>'column';
      v_hit := tg_op = 'UPDATE' and v_old->>v_col is null and v_new->>v_col is not null;
    else
      raise exception '[core:invariant] This would break an internal invariant of the records, which no act changes: module_event_trigger: event kind % declares no insert or change of state', k.kind;
    end if;
    if v_hit then
      perform publish_event(k.module, k.kind, (v_new->>(k.source->>'actor'))::uuid, (v_new->>'id')::uuid,
        case when k.source ? 'digest' then v_new->>(k.source->>'digest') else module_record_sha256(new) end);
    end if;
  end loop;
  if not v_declared then
    raise exception '[core:invariant] This would break an internal invariant of the records, which no act changes: module_event_trigger: % is not a record kind any declared event kind names', tg_table_name;
  end if;
  return null;
end $function$;
CREATE OR REPLACE FUNCTION public.module_record_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_module text;
begin
  select module into v_module from module_record_kinds where record_kind = tg_table_name;
  if v_module is null then
    raise exception '[core:invariant] This would break an internal invariant of the records, which no act changes: module_record_guard: % is not a declared record kind of a switchable module', tg_table_name;
  end if;
  -- TRUNCATE (review round 1, L2) is decided as any write: the owner's role passes by the owner-session way, the staging reset
  -- included, which runs as that role; no setting lets another role past (revision v0.26.1)
  -- the switch's lock, shared, before the state is read and held to commit (review round 2, H1): set_module_state takes it
  -- exclusively, so a switch waits for every transaction that wrote a record kind of a switchable module, and a writer that comes
  -- after it waits for the switch's commit and reads its result. Lock order (review round 3, M-A): the GOD record's lock first
  -- (ADR-016; a function that takes it does so before its first write of a switchable module's record
  -- kind, so before this), then this one, then the stream's `module:events` (publish_event, 0145) last
  perform pg_advisory_xact_lock_shared(hashtextextended('module:switch', 0));
  -- the statement's kind, for module_write_allowed: a TRUNCATE is never let through by a GOD act (T-GOD02-04b)
  perform set_config('cyberos.module_guard_op', tg_op, true);
  if not module_write_allowed(v_module, tg_relid) then
    raise exception 'ERR_UNPROCESSABLE: [module:%:off] this module is off on this installation; the organization owner switches it on, on the Organization screen''s Modules tab', v_module
      using errcode = 'P0001';
  end if;
  return null;
end $function$;
CREATE OR REPLACE FUNCTION public.my_provider_keys_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_actor is null or not is_admitted(p_actor) then if not god_set_aside('core:not_admitted', 'users', p_actor::text) then raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('profile_id', p.id, 'name', p.name, 'provider', profile_key_provider(p.id), 'enabled', p.enabled,
        'member_keys_allowed', member_keys_allowed(p.id), 'slot', provider_key_slot(p.id, 'member', p_actor)) order by p.name)
      from profiles p where profile_key_provider(p.id) is not null
        and (member_keys_allowed(p.id) or exists (select 1 from provider_key_events e where e.profile_id = p.id and e.owner_kind = 'member' and e.owner_user = p_actor))), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('profile_id', e.profile_id, 'profile', p.name, 'event', e.event, 'cause', e.cause, 'at', e.at,
        'by_self', e.actor_id is not distinct from p_actor) order by e.at desc, e.id)
      from provider_key_events e join profiles p on p.id = e.profile_id where e.owner_kind = 'member' and e.owner_user = p_actor), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.overrides_immutable()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:record_immutable', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_FORBIDDEN: [sdd:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: overrides are append-only (C-32)' using errcode = 'P0001'; end; end $function$;
CREATE OR REPLACE FUNCTION public.own_upload(p_upload uuid, p_actor uuid, p_lock boolean)
 RETURNS object_uploads
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare u object_uploads;
begin
  if p_lock then select * into u from object_uploads where id = p_upload for update;
  else select * into u from object_uploads where id = p_upload; end if;
  if not found then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if not is_current_member(u.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'object_uploads', u.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- no existence probe (DEC-160)
  if u.created_by is distinct from p_actor then if not god_set_aside_record('sdd:not_uploader', 'object_uploads', u.id) then raise exception 'ERR_FORBIDDEN: [sdd:not_uploader] This is refused because only the member who staged an upload binds it. Ask that member, or stage the file again.' using errcode = 'P0001'; end if; end if;
  return u;
end $function$;
CREATE OR REPLACE FUNCTION public.package_deliveries(p_package uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'created_at', d.created_at,
      'latest_version', (select max(version) from submissions s where s.delivery_id = d.id),
      'latest_blockers', (select submission_blockers(s.id) from submissions s where s.delivery_id = d.id order by s.version desc limit 1)) order by d.created_at desc)
    from deliveries d where d.package_id = p_package), '[]'::jsonb);
end $function$;
CREATE OR REPLACE FUNCTION public.package_handoffs(p_package uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'revision_id', h.revision_id, 'task_ids', to_jsonb(h.task_ids), 'base_ref', h.base_ref, 'patch_ref', h.patch_ref,
      'from_agent', h.from_agent, 'to_agent', h.to_agent, 'previous_id', h.previous_id, 'manifest_sha256', h.manifest_sha256,
      'by', (select email from users where id = h.created_by), 'at', h.created_at, 'verify', verify_handoff(h.id, p_actor)) order by h.created_at desc)
    from handoffs h where h.package_id = p_package), '[]'::jsonb);
end $function$;
CREATE OR REPLACE FUNCTION public.package_revision_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if tg_op = 'DELETE' then <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:record_immutable', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: package_revisions rows are immutable' using errcode = 'P0001'; end; end if;
  if (to_jsonb(new) - array['status', 'ready_at', 'ready_by']) is distinct from (to_jsonb(old) - array['status', 'ready_at', 'ready_by']) then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:record_immutable', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: package_revisions rows are immutable; only the status changes' using errcode = 'P0001'; end;
  end if;
  if new.status is not distinct from old.status and new.ready_at is not distinct from old.ready_at and new.ready_by is not distinct from old.ready_by then
    return new;                                                                   -- nothing changes
  end if;
  if not ((old.status = 'draft' and new.status = 'ready' and old.ready_at is null and new.ready_at is not null and new.ready_by is not null)
       or (old.status in ('draft', 'ready') and new.status = 'approved')
       or (old.status = 'approved' and new.status = 'superseded'))
     or (old.status <> 'draft' or new.status <> 'ready') and (new.ready_at is distinct from old.ready_at or new.ready_by is distinct from old.ready_by) then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('sdd:status_forward_only', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_UNPROCESSABLE: [sdd:status_forward_only] This is refused because a revision''s status only moves forward. Create a new revision instead. Detail: a package revision''s status only ever moves forward (% to % refused)', old.status, new.status using errcode = 'P0001'; end;
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.package_view(p_package uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'package', (select jsonb_build_object('id', id, 'project_id', project_id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = p_package),
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'authorization', current_authorization(p_package),
    'authorization_history', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'reason', reason, 'by', created_by, 'at', created_at) order by seq desc) from authorizations where package_id = p_package), '[]'::jsonb),
    'revisions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rev', r.rev, 'status', r.status, 'predecessor_id', r.predecessor_id, 'content_sha256', r.content_sha256, 'created_at', r.created_at, 'created_by', r.created_by, 'out_of_date', revision_out_of_date(r.id),
                  'override_count', (select count(*) from overrides o where o.subject_kind = 'revision' and o.subject_id = r.id),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = r.id and d.gate = 1),
                  'team_label', (select team_label_view(d.id) from decisions d where d.revision_id = r.id and d.gate = 1)) order by r.rev desc) from package_revisions r where r.package_id = p_package), '[]'::jsonb),
    'overrides', coalesce((select jsonb_agg(x order by x->>'at') from (
                  select x from package_revisions r, jsonb_array_elements(overrides_for_subject('revision', r.id)) x where r.package_id = p_package
                  union all
                  select x from submissions s2, jsonb_array_elements(overrides_for_subject('delivery', s2.id)) x where s2.package_id = p_package) o), '[]'::jsonb),
    'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p_package) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p_package)),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'task_ref', task_ref, 'status', status, 'note', note, 'by', created_by, 'by_email', (select email from users u where u.id = progress_reports.created_by), 'at', created_at, 'revision_id', revision_id) order by created_at desc) from progress_reports where package_id = p_package), '[]'::jsonb),
    'exports', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'manifest_sha256', manifest_sha256, 'at', created_at, 'by', created_by) order by created_at desc) from exports where project_id = v_project), '[]'::jsonb),
    -- 0127 (REQ-TEAM-06): the package's verdicts, each with its label, for the History tab
    'verdicts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'gate', d.gate, 'verdict', d.verdict, 'decided_at', d.decided_at,
                  'subject', case when d.gate = 1 then 'revision #' || r.rev else dl.title || ' — version ' || s.version end,
                  'team_label', team_label_view(d.id)) order by d.decided_at desc, d.id)
                  from decisions d join package_revisions r on r.id = d.revision_id
                  left join submissions s on s.id = d.submission_id left join deliveries dl on dl.id = s.delivery_id
                 where d.package_id = p_package), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'status', status) order by created_at desc) from lessons where package_id = p_package), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.pair_device(p_code text, p_device_name text, p_token_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: token hash must be a sha256 hex digest' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p_device_name)), 0) = 0 or length(p_device_name) > 100 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: device name' using errcode = 'P0001'; end if;
  if v_code !~ '^[0-9A-F]{20}$' then
    return jsonb_build_object('status', 'refused', 'reason', 'sdd:pairing_invalid');   -- not a code: not looked up as one, not counted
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
    return jsonb_build_object('status', 'refused', 'reason', 'sdd:pairing_locked',
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (coalesce(v_free, v_minute) + c_window - now()))))::integer);
  end if;
  return jsonb_build_object('status', 'refused', 'reason', 'sdd:pairing_invalid');
end $function$;
CREATE OR REPLACE FUNCTION public.project_adapters(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object('is_approver', is_current_approver(p_project, p_actor),
    'adapters', jsonb_build_array(adapter_config(p_project, 'speckit'), adapter_config(p_project, 'openspec')),
    'history', coalesce((select jsonb_agg(jsonb_build_object('adapter', c.adapter, 'generation', c.generation, 'enabled', c.enabled, 'declared', c.declared,
        'adapter_version', coalesce(c.adapter_version, c.probe->>'adapterVersion'), 'compatible', c.probe->'compatible', 'by', (select email from users where id = c.actor_id), 'at', c.created_at)
        order by c.created_at desc, c.generation desc) from adapter_configs c where c.project_id = p_project), '[]'::jsonb),
    'migrations', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'adapter', m.adapter, 'step', m.step, 'from_version', m.from_version, 'to_version', m.to_version,
        'config_generation', m.config_generation, 'report_sha256', m.report_sha256, 'report', m.report, 'by', (select email from users where id = m.actor_id), 'at', m.created_at)
        order by m.created_at desc) from adapter_migrations m where m.project_id = p_project), '[]'::jsonb),
    'projections', (select count(*) from projections where project_id = p_project));
end $function$;
CREATE OR REPLACE FUNCTION public.project_admin_view(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_approver(p_project, p_actor) then if not god_set_aside_record('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'is_approver', is_current_approver(p_project, m.user_id)) order by u.email)
                 from memberships m join users u on u.id = m.user_id where m.project_id = p_project and m.effective_to is null), '[]'::jsonb),
    'candidates', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email) order by u.email) from users u
                 where u.admitted_at is not null and not is_current_member(p_project, u.id)), '[]'::jsonb),
    'ai', coalesce((select jsonb_build_object('paused', s.ai_paused, 'reason', s.paused_reason, 'updated_at', s.updated_at,
                 'updated_by', (select email from users where id = s.updated_by)) from project_settings s where s.project_id = p_project),
                 jsonb_build_object('paused', false, 'reason', null, 'updated_at', null, 'updated_by', null)));
end $function$;
CREATE OR REPLACE FUNCTION public.project_drafts(p_project uuid, p_actor uuid)
 RETURNS TABLE(draft_id uuid, title text, current_version integer, updated_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return query
    select d.id, d.title, d.current_version, coalesce(max(v.created_at), d.created_at)
    from drafts d left join draft_versions v on v.draft_id = d.id
    where d.project_id = p_project group by d.id order by 4 desc;
end $function$;
CREATE OR REPLACE FUNCTION public.project_profiles_view(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- DEC-160
  return jsonb_build_object('is_approver', is_current_approver(p_project, p_actor),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'runtime', p.runtime, 'model_id', p.model_id, 'enabled', p.enabled,
                  'selected', pp.profile_id is not null, 'is_default', coalesce(pp.is_default, false)) order by p.name)
                from profiles p left join project_profiles pp on pp.profile_id = p.id and pp.project_id = p_project
                where p.enabled or pp.profile_id is not null), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.project_projection_sources(p_project uuid, p_adapter text, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_cfg jsonb;
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_cfg := adapter_config(p_project, p_adapter);
  return jsonb_build_object('config', v_cfg, 'sources', coalesce((select jsonb_agg(projection_source(p.current_approved_revision, p_adapter, p_actor)
        || jsonb_build_object('published', (select jsonb_build_object('id', x.id, 'manifest', x.manifest, 'config_generation', x.config_generation)
              from projections x where x.revision_id = p.current_approved_revision and x.adapter = p_adapter and x.adapter_version = v_cfg->>'adapter_version'
              order by x.seq desc limit 1)) order by p.created_at, p.id)
      from packages p where p.project_id = p_project and p.current_approved_revision is not null), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.project_team_statement(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_case jsonb;
begin
  if p_actor is null or not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_case := project_team_case(p_project);
  return jsonb_build_object(
    'counted', jsonb_array_length(v_case->'counted'),
    'case', v_case->>'case',
    'full_separation_required', v_case->'full_separation_required',
    'approver', (select u.email from approver_assignments a join users u on u.id = a.user_id where a.project_id = p_project and a.effective_to is null limit 1),
    'evidence_reviewer', current_evidence_reviewer(p_project)->>'email',
    'packages', team_higher_packages(p_project));
end $function$;
CREATE OR REPLACE FUNCTION public.project_view(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = p_project),
    'is_approver', is_current_approver(p_project, p_actor),
    'is_god', is_current_god(p_actor),
    'approver_id', (select user_id from approver_assignments where project_id = p_project and effective_to is null),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = p_project and m.effective_to is null), '[]'::jsonb),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('draft_id', draft_id, 'title', title, 'current_version', current_version, 'updated_at', updated_at)) from project_drafts(p_project, p_actor)), '[]'::jsonb),
    'conversations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'draft_id', draft_id, 'intent', intent, 'status', status) order by created_at desc) from conversations where project_id = p_project), '[]'::jsonb),
    'packages', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'current_approved_revision', p.current_approved_revision, 'authorization', current_authorization(p.id),
                  'revisions', (select count(*) from package_revisions r where r.package_id = p.id),
                  'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p.id) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p.id)),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = p.current_approved_revision and d.gate = 1)) order by p.created_at) from packages p where p.project_id = p_project), '[]'::jsonb),
    'override_count', (select count(*) from overrides where project_id = p_project),
    'overrides', overrides_for_project(p_project));
end $function$;
CREATE OR REPLACE FUNCTION public.projection_files(p_projection uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p projections;
begin
  select * into p from projections where id = p_projection;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(p.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'projections', p.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object('manifest', p.manifest, 'manifest_sha256', p.manifest_sha256, 'namespace', p.namespace, 'files', p.files);
end $function$;
CREATE OR REPLACE FUNCTION public.projection_source(p_revision uuid, p_adapter text, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r package_revisions; v jsonb;
begin
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'package_revisions', r.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  select jsonb_build_object('revision_id', r.id, 'rev', r.rev, 'status', r.status, 'content', r.content, 'content_sha256', r.content_sha256, 'created_at', r.created_at,
      'package_id', p.id, 'package_title', p.title, 'project_id', r.project_id, 'project_name', pr.name,
      'package_ordinal', (select count(*) from packages q where q.project_id = p.project_id and (q.created_at, q.id) <= (p.created_at, p.id)),
      'config', adapter_config(r.project_id, p_adapter),
      'predecessor', (select jsonb_build_object('revision_id', q.id, 'rev', q.rev, 'status', q.status, 'content', q.content, 'content_sha256', q.content_sha256)
                        from package_revisions q where q.id = r.predecessor_id))   -- the base an OpenSpec delta is computed against
    into v from packages p join projects pr on pr.id = p.project_id where p.id = r.package_id;
  return v;
end $function$;
CREATE OR REPLACE FUNCTION public.propose(p_conversation uuid, p_base_version integer, p_content jsonb, p_source text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'propose', p_actor); if v_resp is not null then return v_resp; end if;
  if p_source is distinct from 'manual' then if not god_set_aside('sdd:manual_source_only', 'conversations', p_conversation) then raise exception 'ERR_UNPROCESSABLE: [sdd:manual_source_only] This is refused because a person records only manual content here; AI output comes only from the connector. Record it as manual. Detail: source must be manual; AI output comes only from the connector' using errcode = 'P0001'; end if; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (p_conversation, v_project, p_source, p_base_version, p_content, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'proposed', 'proposal_id', v_id);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'propose', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.raise_finding(p_submission uuid, p_submission_sha256 text, p_severity text, p_criterion text, p_text text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_seq integer; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'raise_finding', p_actor); if v_resp is not null then return v_resp; end if;
  s := submission_for_review(p_submission, p_submission_sha256, p_actor);
  if coalesce(p_severity, '') not in ('blocking', 'non_blocking') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: severity must be blocking or non_blocking' using errcode = 'P0001'; end if;
  if p_criterion is not null and not (p_criterion = any (revision_criteria(s.revision_id))) then
    if not god_set_aside('sdd:criterion_not_in_revision', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:criterion_not_in_revision] This is refused because the criterion named is not in the revision this work implements. Name a criterion of that revision. Detail: criterion % is not in the revision this submission implements', p_criterion using errcode = 'P0001'; end if;
  end if;
  if nullif(btrim(coalesce(p_text, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a finding needs text' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('finding:' || p_submission, 0));
  select coalesce(max(seq), 0) + 1 into v_seq from findings where submission_id = p_submission;
  insert into findings (submission_id, project_id, seq, severity, criterion_id, text, raised_by, request_id)
    values (p_submission, s.project_id, v_seq, p_severity, p_criterion, btrim(p_text), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'raise_finding', p_actor, jsonb_build_object('status', 'raised', 'finding_id', v_id, 'code', 'F-' || v_seq,
    'submission_id', p_submission, 'package_id', s.package_id, 'severity', p_severity));
end $function$;
CREATE OR REPLACE FUNCTION public.reconcile_capability(p_project uuid, p_capability text, p_state_sha256 text, p_accepted_submission uuid, p_rationale text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; st jsonb; v_version integer; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'reconcile_capability', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: not the current designated approver' using errcode = 'P0001'; end if; end if;
  if coalesce(btrim(p_rationale), '') = '' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: rationale is required' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('capability:' || p_project || ':' || p_capability, 0));
  if not (p_capability = any (project_capabilities(p_project))) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: capability % has no intent or acceptance in this project', p_capability using errcode = 'P0002'; end if;
  st := capability_state(p_project, p_capability);
  if p_state_sha256 is distinct from st->>'state_sha256' then if not god_set_aside('sdd:subject_changed', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: the capability state has changed; reload and reconcile the current state' using errcode = 'P0001'; end if; end if;
  if not (st->>'overlap_open')::boolean then if not god_set_aside('sdd:nothing_to_reconcile', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:nothing_to_reconcile] This is refused because the capability has no open overlap to reconcile. Reload the capability''s state. Detail: no open overlap for % (one package, or this state is already reconciled)', p_capability using errcode = 'P0001'; end if; end if;
  if jsonb_array_length(st->'accepted') > 0 then
    if p_accepted_submission is null or not exists (select 1 from jsonb_array_elements(st->'accepted') x where (x->>'submission_id')::uuid = p_accepted_submission) then
      if not god_set_aside('sdd:not_accepted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_accepted] This is refused because the delivered version has not been accepted at Gate 2. Use an accepted delivered version. Detail: name one of the accepted deliveries of this capability; reconciliation cannot manufacture acceptance (C-15, AC-30)' using errcode = 'P0001'; end if;
    end if;
  elsif p_accepted_submission is not null then
    if not god_set_aside('sdd:not_accepted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_accepted] This is refused because the delivered version has not been accepted at Gate 2. Use an accepted delivered version. Detail: nothing is accepted for this capability yet; reconciliation cannot manufacture acceptance (C-15, AC-30)' using errcode = 'P0001'; end if;
  end if;
  select coalesce(max(version), 0) + 1 into v_version from capability_reconciliations where project_id = p_project and capability_id = p_capability;
  insert into capability_reconciliations (project_id, capability_id, version, state_sha256, covers, accepted_submission_id, rationale, actor_id, request_id)
    values (p_project, p_capability, v_version, st->>'state_sha256',
            jsonb_build_object('target_revisions', (select coalesce(jsonb_agg(x->'revision_id'), '[]'::jsonb) from jsonb_array_elements(st->'target') x),
                               'accepted', (select coalesce(jsonb_agg(x->'submission_id'), '[]'::jsonb) from jsonb_array_elements(st->'accepted') x)),
            p_accepted_submission, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'reconcile_capability', p_actor, jsonb_build_object('status', 'reconciled', 'reconciliation_id', v_id, 'project_id', p_project,
    'capability_id', p_capability, 'version', v_version, 'state_sha256', st->>'state_sha256', 'accepted_submission_id', p_accepted_submission));
end $function$;
CREATE OR REPLACE FUNCTION public.record_assessment(p_submission uuid, p_submission_sha256 text, p_criterion text, p_verdict text, p_rationale text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_version integer; v_id uuid; v_code text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_assessment', p_actor); if v_resp is not null then return v_resp; end if;
  s := submission_for_review(p_submission, p_submission_sha256, p_actor);
  -- 0126 (REQ-TEAM-04, ADR-013 point 3): one and two people, who may assess follows the package's case, asked first; nothing is stored
  if team_case(s.package_id)->>'case' <> 'full' then
    v_code := team_actor_allowed(p_submission, p_actor, 'assess', null);
    if v_code = 'no_evidence_reviewer' then
      if not god_set_aside('team:no_evidence_reviewer', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:no_evidence_reviewer] No evidence reviewer is designated for this project.' using errcode = 'P0001'; end if;
    elsif v_code is not null then
      if not god_set_aside('team:assessor_not_allowed', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [team:assessor_not_allowed] The case of this package does not allow this person to record its assessments.' using errcode = 'P0001'; end if;
    end if;
  else
    -- REQ-ACC-07 (DEC-068): only the project's current evidence reviewer, never a declared contributor or operator or the submitter
    -- of this delivery, and never the approver (spec §2 E). With no current designation nobody can assess (Gate 2 stays blocked).
    if evidence_reviewer_at(s.project_id, now()) is null then
      if not god_set_aside('team:no_evidence_reviewer', 'submissions', p_submission) then raise exception 'ERR_FORBIDDEN: [team:no_evidence_reviewer] No evidence reviewer is designated for this project. Detail: no evidence reviewer is designated for this project; no assessment can be recorded (REQ-ACC-07)' using errcode = 'P0001'; end if;
    end if;
    if not is_current_evidence_reviewer(s.project_id, p_actor) then
      if not god_set_aside('sdd:not_evidence_reviewer', 'submissions', p_submission) then raise exception 'ERR_FORBIDDEN: [sdd:not_evidence_reviewer] This is refused because only the project''s evidence reviewer records criterion assessments. Ask the evidence reviewer. Detail: only the project''s evidence reviewer records criterion assessments (REQ-ACC-07)' using errcode = 'P0001'; end if;
    end if;
    if is_current_approver(s.project_id, p_actor) then
      if not god_set_aside('sdd:separation_of_duties', 'submissions', p_submission) then raise exception 'ERR_FORBIDDEN: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the approver does not assess the evidence it accepts (REQ-ACC-07)' using errcode = 'P0001'; end if;
    end if;
    if p_actor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p_actor) then
      if not god_set_aside('sdd:separation_of_duties', 'submissions', p_submission) then raise exception 'ERR_FORBIDDEN: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: a declared contributor or the submitter of this delivery does not assess it (REQ-ACC-07)' using errcode = 'P0001'; end if;
    end if;
  end if;
  if not (p_criterion = any (revision_criteria(s.revision_id))) then
    if not god_set_aside('sdd:criterion_not_in_revision', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:criterion_not_in_revision] This is refused because the criterion named is not in the revision this work implements. Name a criterion of that revision. Detail: criterion % is not in the revision this submission implements', p_criterion using errcode = 'P0001'; end if;
  end if;
  if coalesce(p_verdict, '') not in ('satisfied', 'not_satisfied') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: verdict must be satisfied or not_satisfied' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_rationale, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: an assessment states its rationale against the evidence' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('assessment:' || p_submission || ':' || p_criterion, 0));
  select coalesce(max(version), 0) + 1 into v_version from assessments where submission_id = p_submission and criterion_id = p_criterion;
  insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id)
    values (p_submission, s.project_id, p_criterion, v_version, p_verdict, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_assessment', p_actor, jsonb_build_object('status', 'assessed', 'assessment_id', v_id, 'submission_id', p_submission,
    'package_id', s.package_id, 'criterion_id', p_criterion, 'version', v_version, 'verdict', p_verdict));
end $function$;
CREATE OR REPLACE FUNCTION public.record_assumption(p_conversation uuid, p_text text, p_source text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_assumption', p_actor); if v_resp is not null then return v_resp; end if;
  if p_source is distinct from 'manual' then if not god_set_aside('sdd:manual_source_only', 'conversations', p_conversation) then raise exception 'ERR_UNPROCESSABLE: [sdd:manual_source_only] This is refused because a person records only manual content here; AI output comes only from the connector. Record it as manual. Detail: source must be manual; AI output comes only from the connector' using errcode = 'P0001'; end if; end if;
  select project_id into v_project from conversations where id = p_conversation;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  insert into assumptions (conversation_id, project_id, text, source, created_by) values (p_conversation, v_project, p_text, p_source, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'recorded', 'assumption_id', v_id);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'record_assumption', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.record_attestation(p_device uuid, p_runtime text, p_config_sha256 text, p_statements jsonb, p_expires_at timestamp with time zone, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_dev record; v_key text; v_id uuid; v_expires timestamptz;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_attestation', p_actor); if v_resp is not null then return v_resp; end if;
  select * into v_dev from devices where id = p_device for update;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:not_device_owner] This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if v_dev.user_id <> p_actor then if not god_set_aside('sdd:not_device_owner', 'devices', p_device) then raise exception 'ERR_NOT_FOUND: [sdd:not_device_owner] This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.' using errcode = 'P0002'; end if; end if;   -- only the owner attests its device
  if v_dev.revoked_at is not null then if not god_set_aside('sdd:device_revoked', 'devices', p_device) then raise exception 'ERR_FORBIDDEN: [sdd:device_revoked] This is refused because the workstation was revoked. Pair it again. Detail: device revoked' using errcode = 'P0001'; end if; end if;
  if not is_admitted(p_actor) then if not god_set_aside('core:not_admitted', 'devices', p_device) then raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001'; end if; end if;
  if p_runtime not in ('lmstudio', 'ollama') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: runtime must be lmstudio or ollama' using errcode = 'P0001'; end if;
  if p_config_sha256 is null or p_config_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: config digest must be a sha256 hex digest' using errcode = 'P0001'; end if;
  if p_statements is null or jsonb_typeof(p_statements) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: statements must be an object' using errcode = 'P0001'; end if;
  foreach v_key in array attestation_statements(p_runtime) loop
    if p_statements->v_key is distinct from 'true'::jsonb then if not god_set_aside('sdd:statement_not_affirmed', 'devices', p_device) then raise exception 'ERR_UNPROCESSABLE: [sdd:statement_not_affirmed] This is refused because a workstation confirmation affirms each of its statements. Affirm every statement. Detail: statement % is not affirmed', v_key using errcode = 'P0001'; end if; end if;
  end loop;
  if p_expires_at is not null and p_expires_at <= now() then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: expiry must be in the future' using errcode = 'P0001'; end if;
  if p_expires_at is not null and p_expires_at > now() + interval '30 days' then
    if not god_set_aside('sdd:attestation_too_long', 'devices', p_device) then raise exception 'ERR_UNPROCESSABLE: [sdd:attestation_too_long] This is refused because a workstation confirmation is valid for at most 30 days. Give an earlier expiry. Detail: an attestation is valid at most 30 days (DEC-083)' using errcode = 'P0001'; end if;
  end if;
  v_expires := coalesce(p_expires_at, now() + interval '30 days');
  update device_attestations set superseded_at = now() where device_id = p_device and superseded_at is null and revoked_at is null;
  insert into device_attestations (device_id, runtime, config_sha256, statements, attested_by, expires_at, request_id)
    values (p_device, p_runtime, p_config_sha256, p_statements, p_actor, v_expires, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_attestation', p_actor, jsonb_build_object('status', 'attested', 'attestation_id', v_id, 'device_id', p_device,
    'config_sha256', p_config_sha256, 'expires_at', v_expires));
end $function$;
CREATE OR REPLACE FUNCTION public.record_coverage_unit(p_project uuid, p_unit text, p_classification text, p_rationale text, p_provenance jsonb, p_eligibility text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_coverage_unit', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || p_project, 0));   -- serializes with Gate 2's generated-scope check (AC-42)
  if p_classification is distinct from 'generated' and not is_current_approver(p_project, p_actor)
     and (select classification from coverage_units where project_id = p_project and unit = p_unit order by seq desc limit 1) = 'generated' then
    if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the approver takes a unit out of generated scope (REQ-SRC-08)' using errcode = 'P0001'; end if;
  end if;
  insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, last_proof_id, created_by)
    values (p_project, p_unit, p_classification, p_rationale, coalesce(p_provenance, '{}'::jsonb), coalesce(p_eligibility, 'eligible'),
            -- 0109 (REQ-SRC-03): the unit keeps its last proof link; read after the coverage lock, from its current version
            (select last_proof_id from coverage_units where project_id = p_project and unit = p_unit order by seq desc limit 1), p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_coverage_unit', p_actor, jsonb_build_object('status', 'recorded', 'coverage_unit_id', v_id));
end $function$;
CREATE OR REPLACE FUNCTION public.record_handoff(p_revision uuid, p_revision_sha256 text, p_task_jsonb jsonb, p_base_ref text, p_patch_ref text, p_from_agent text, p_to_agent text, p_previous uuid, p_checkpoint jsonb, p_files jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; r package_revisions; v_current uuid; v_auth text; v_tasks text[]; t text; p_task_ids text[]; f jsonb; v_paths text[] := '{}'; v_manifest jsonb; v_export uuid; v_id uuid; v_prev handoffs; v_digest text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_handoff', p_actor); if v_resp is not null then return v_resp; end if;
  if jsonb_typeof(p_task_jsonb) is distinct from 'array' or exists (select 1 from jsonb_array_elements(p_task_jsonb) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: task ids must be an array of strings' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(x order by o), '{}') into p_task_ids from jsonb_array_elements_text(p_task_jsonb) with ordinality as e(x, o);
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from packages where id = r.package_id for update;                        -- ordered with approvals, supersession and pause
  select current_approved_revision into v_current from packages where id = r.package_id;
  if v_current is distinct from r.id then
    if not god_set_aside('sdd:revision_superseded', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:revision_superseded] This is refused because a newer approved revision exists. Work from the current approved revision. Detail: only the current approved revision is handed off (this revision is %); hand off the current one', r.status using errcode = 'P0001'; end if;
  end if;
  if p_revision_sha256 is distinct from r.content_sha256 then if not god_set_aside('sdd:subject_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: revision digest does not match' using errcode = 'P0001'; end if; end if;
  v_auth := coalesce(current_authorization(r.package_id), 'active');
  if v_auth <> 'active' then if not god_set_aside('sdd:work_paused', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:work_paused] This is refused because implementation of this package is paused. Ask the approver to resume it. Detail: implementation of this package is paused; no handoff of paused work (C-15)' using errcode = 'P0001'; end if; end if;
  select coalesce(array_agg(x->>'id'), '{}') into v_tasks from jsonb_array_elements(case jsonb_typeof(r.content->'tasks') when 'array' then r.content->'tasks' else '[]'::jsonb end) x where x->>'id' is not null;
  if p_task_ids is null or cardinality(p_task_ids) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: name at least one task of the revision (bounded scope)' using errcode = 'P0001'; end if;
  foreach t in array p_task_ids loop
    if not (t = any (v_tasks)) then if not god_set_aside('sdd:task_not_in_revision', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:task_not_in_revision] This is refused because the task named is not in the approved revision. Name a task of that revision. Detail: task % is not in the approved revision', t using errcode = 'P0001'; end if; end if;
  end loop;
  if coalesce(btrim(p_base_ref), '') = '' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: baseRef (the code base the work starts from) is required' using errcode = 'P0001'; end if;
  if p_previous is not null then
    select * into v_prev from handoffs where id = p_previous;
    -- No such handoff and a handoff of another project are facts of the data, with the same answer. No act sets them aside. A
    -- handoff of another package of this project is the rule (review of 7977ca3a9, M-1; security review of the fix round).
    if not found or (select project_id from packages where id = v_prev.package_id) is distinct from r.project_id then raise exception 'ERR_UNPROCESSABLE: [sdd:not_of_this_package] This is refused because the record named belongs to another package. Name a record of this package. Detail: the previous handoff must belong to this package' using errcode = 'P0001'; end if;
    if v_prev.package_id <> r.package_id then if not god_set_aside('sdd:not_of_this_package', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_of_this_package] This is refused because the record named belongs to another package. Name a record of this package. Detail: the previous handoff must belong to this package' using errcode = 'P0001'; end if; end if;
    if exists (select 1 from handoffs where previous_id = p_previous) then   -- 0109: a chain never forks (REQ-HND-02)
      if not god_set_aside('sdd:handoff_continued', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:handoff_continued] This is refused because a later handoff already continues from this one. Continue from the latest handoff. Detail: a later handoff already continues from this one; continue from the latest' using errcode = 'P0001'; end if;
    end if;
  end if;
  if jsonb_typeof(p_checkpoint) is distinct from 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: checkpoint must be an object' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: files must be a non-empty array' using errcode = 'P0001'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f->>'path', '') !~ '^[A-Za-z0-9._-][A-Za-z0-9._/-]*$' or (f->>'path') ~ '(^|/)\.\.(/|$)' or (f->>'path') ~ '//' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unsafe handoff path %', f->>'path' using errcode = 'P0001';
    end if;
    if (f->>'path') = any (v_paths) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: duplicate handoff path %', f->>'path' using errcode = 'P0001'; end if;
    if jsonb_typeof(f->'content') is distinct from 'string' or encode(sha256(convert_to(f->>'content', 'UTF8')), 'hex') is distinct from f->>'sha256'
       or octet_length(convert_to(f->>'content', 'UTF8')) is distinct from (f->>'bytes')::integer then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: handoff file % does not match its digest or size', f->>'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (f->>'path');
  end loop;
  if not ('HANDOFF.md' = any (v_paths) and 'handoff.json' = any (v_paths)) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: HANDOFF.md and handoff.json are required' using errcode = 'P0001'; end if;
  v_manifest := jsonb_build_object('schemaVersion', '1.0.0', 'kind', 'handoff', 'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = r.project_id),
    'approvedSource', jsonb_build_object('revision_id', r.id, 'rev', r.rev, 'content_sha256', r.content_sha256), 'baseRevision', btrim(p_base_ref),
    'boundedScope', to_jsonb(p_task_ids), 'authorization', v_auth, 'patchRef', nullif(btrim(coalesce(p_patch_ref, '')), ''), 'previous', p_previous,
    'records', (select jsonb_agg(jsonb_build_object('path', x->>'path', 'sha256', x->>'sha256', 'bytes', (x->>'bytes')::integer) order by x->>'path') from jsonb_array_elements(p_files) x),
    'completeness', jsonb_build_object('complete', true, 'missing', '[]'::jsonb, 'externalOnly', jsonb_build_array('code at baseRevision and patchRef — not cloned (REQ-HND-03)')));
  insert into exports (project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
    values (r.project_id, 'handoff', jsonb_build_object('revision_id', r.id, 'task_ids', to_jsonb(p_task_ids)), v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning id, manifest_sha256 into v_export, v_digest;   -- 0149: the digest the trigger stored
  insert into handoffs (export_id, project_id, package_id, revision_id, revision_sha256, task_ids, base_ref, patch_ref, from_agent, to_agent, previous_id, checkpoint, files,
                        manifest_sha256, created_by, request_id)
    values (v_export, r.project_id, r.package_id, r.id, r.content_sha256, p_task_ids, btrim(p_base_ref), nullif(btrim(coalesce(p_patch_ref, '')), ''),
            nullif(btrim(coalesce(p_from_agent, '')), ''), nullif(btrim(coalesce(p_to_agent, '')), ''), p_previous, p_checkpoint, p_files, v_digest, p_actor, p_request_id)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_handoff', p_actor, jsonb_build_object('status', 'exported', 'handoff_id', v_id, 'export_id', v_export,
    'manifest_sha256', v_digest, 'files', jsonb_array_length(p_files)));
end $function$;
CREATE OR REPLACE FUNCTION public.record_independent_review(p_kind text, p_subject uuid, p_subject_sha256 text, p_reviewer_kind text, p_identity text, p_examined text, p_upload uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_package uuid; v_sha text; u object_uploads; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_independent_review', p_actor); if v_resp is not null then return v_resp; end if;
  if p_kind = 'revision' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_subject;
  elsif p_kind = 'delivery' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from submissions where id = p_subject;
  end if;
  if v_project is null then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if not is_current_member(v_project, p_actor) then if not ((p_kind = 'delivery' and god_set_aside('C-06-membership', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('C-06-membership', 'package_revisions', p_subject))) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- 0130 (state audit L-2): the project lock the gates take (no key update), so the approver check is ordered against appoint_approver (F-089)
  perform 1 from projects where id = v_project for no key update;
  perform 1 from packages where id = v_package for share;   -- ordered with a gate deciding this package (ADR-013 point 5; F-089)
  if not is_current_approver(v_project, p_actor) then
    if not ((p_kind = 'delivery' and god_set_aside('sdd:not_approver', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('sdd:not_approver', 'package_revisions', p_subject))) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the project approver records an independent review' using errcode = 'P0001'; end if;
  end if;
  if team_case(v_package)->>'case' <> 'one' then
    if not ((p_kind = 'delivery' and god_set_aside('team:not_one_person_case', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('team:not_one_person_case', 'package_revisions', p_subject))) then raise exception 'ERR_UNPROCESSABLE: [team:not_one_person_case] This is only for a package whose case is one person.' using errcode = 'P0001'; end if;
  end if;
  if p_subject_sha256 is distinct from v_sha then
    if not ((p_kind = 'delivery' and god_set_aside('team:independent_review_subject', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('team:independent_review_subject', 'package_revisions', p_subject))) then raise exception 'ERR_UNPROCESSABLE: [team:independent_review_subject] The independent review does not name this subject''s current fingerprint.' using errcode = 'P0001'; end if;
  end if;
  -- the upload is read by its id only, whoever made it. A field left blank, no such upload and an upload of another project are
  -- facts of the data. No act sets them aside (review of 7977ca3a9, M-1; review of 4b3a36864, M-C). Another person's upload and an
  -- upload that is not bound are the rule. A GOD act that sets team:independent_review_incomplete aside covers them (REQ-GOD-05)
  select * into u from object_uploads where id = p_upload;
  if coalesce(p_reviewer_kind, '') not in ('agent', 'person') or coalesce(p_identity, '') !~ '[^[:space:]]' or coalesce(p_examined, '') !~ '[^[:space:]]'
     or u.id is null or u.project_id is distinct from v_project then
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_incomplete] Every field of an independent review must be filled, with a report you uploaded and verified for this project.' using errcode = 'P0001';
  end if;
  if u.status is distinct from 'bound' or u.created_by is distinct from p_actor
     or not exists (select 1 from objects o join object_bindings b on b.sha256 = o.sha256
                                     where o.sha256 = u.sha256 and b.project_id = v_project and b.tombstoned_at is null) then
    if not ((p_kind = 'delivery' and god_set_aside('team:independent_review_incomplete', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('team:independent_review_incomplete', 'package_revisions', p_subject))) then raise exception 'ERR_UNPROCESSABLE: [team:independent_review_incomplete] Every field of an independent review must be filled, with a report you uploaded and verified for this project.' using errcode = 'P0001'; end if;
  end if;
  if char_length(p_identity) > 300 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the identity is at most 300 characters' using errcode = 'P0001'; end if;
  if char_length(p_examined) > 4000 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: what was examined is at most 4000 characters' using errcode = 'P0001'; end if;
  if independent_review_names(p_identity, p_actor) then
    if not ((p_kind = 'delivery' and god_set_aside('team:independent_review_names_actor', 'submissions', p_subject)) or (p_kind = 'revision' and god_set_aside('team:independent_review_names_actor', 'package_revisions', p_subject))) then raise exception 'ERR_UNPROCESSABLE: [team:independent_review_names_actor] The independent reviewer''s identity names you; an independent review is by someone else.' using errcode = 'P0001'; end if;
  end if;
  insert into independent_reviews (project_id, package_id, subject_kind, subject_id, subject_sha256, reviewer_kind, identity, examined, report_upload_id, report_sha256, recorded_by, request_id)
    values (v_project, v_package, p_kind, p_subject, v_sha, p_reviewer_kind, p_identity, p_examined, u.id, u.sha256, p_actor, p_request_id) returning id, recorded_at into v_id, v_at;
  return log_and_return(p_request_id, 'record_independent_review', p_actor,
    jsonb_build_object('status', 'recorded', 'independent_review_id', v_id, 'report_sha256', u.sha256, 'recorded_at', v_at));
end $function$;
CREATE OR REPLACE FUNCTION public.record_lesson(p_project uuid, p_package uuid, p_revision uuid, p_text text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_lesson', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  insert into lessons (project_id, package_id, revision_id, text, created_by) values (p_project, p_package, p_revision, p_text, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_lesson', p_actor, jsonb_build_object('status', 'proposed', 'lesson_id', v_id));
end $function$;
CREATE OR REPLACE FUNCTION public.record_mail_state(p_state text, p_now timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform maintenance_guard();
  if p_state is null or p_state not in ('verified', 'changed_since_verification') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: state must be verified or changed_since_verification' using errcode = 'P0001';
  end if;
  update installation_settings set mail_state = p_state, mail_state_at = coalesce(p_now, now()) where id = 1 and mail_verified_at is not null;
end $function$;
CREATE OR REPLACE FUNCTION public.record_migration_dry_run(p_project uuid, p_adapter text, p_from text, p_to text, p_report jsonb, p_ok boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_cfg jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_migration_dry_run', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver migrates project adapters' using errcode = 'P0001'; end if; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_cfg := adapter_config(p_project, p_adapter);
  if (v_cfg->>'generation')::integer = 0 then if not god_set_aside('sdd:adapter_not_configured', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:adapter_not_configured] This is refused because this toolkit export was never configured for the project. Configure it first. Detail: % has never been configured for this project; nothing to migrate', p_adapter using errcode = 'P0001'; end if; end if;
  if p_from is distinct from v_cfg->>'adapter_version' then if not god_set_aside('sdd:adapter_pinned', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:adapter_pinned] This is refused because the project is pinned to another toolkit export version; a version changes only through a migration. Dry-run a migration first. Detail: the project is pinned to %, not %', v_cfg->>'adapter_version', p_from using errcode = 'P0001'; end if; end if;
  if p_to is null or p_to = p_from then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the target version must differ from the pinned version' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_report) is distinct from 'object' or p_ok is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: report and ok are required' using errcode = 'P0001'; end if;
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, case when p_ok then 'dry_run' else 'failed' end, p_from, p_to, (v_cfg->>'generation')::integer, p_report, canonical_sha256(p_report), p_actor, p_request_id)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_migration_dry_run', p_actor, jsonb_build_object('status', case when p_ok then 'dry_run' else 'failed' end,
    'migration_id', v_id, 'report_sha256', canonical_sha256(p_report), 'from_version', p_from, 'to_version', p_to, 'config_generation', (v_cfg->>'generation')::integer));
end $function$;
CREATE OR REPLACE FUNCTION public.record_notice_reach(p_user uuid, p_count integer, p_advance boolean, p_recipient text DEFAULT NULL::text, p_outcome text DEFAULT NULL::text, p_now timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_at timestamptz := coalesce(p_now, now());
begin
  perform maintenance_guard();
  if p_user is null or p_count is null or p_count < 0 or p_advance is null or (p_outcome is null) <> (p_recipient is null) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a reached person, a count, whether it is kept, and an outcome with its recipient or neither' using errcode = 'P0001';
  end if;
  if p_outcome is not null then
    insert into sent_notices (recipient, count, outcome, sent_at) values (lower(btrim(p_recipient)), p_count, p_outcome, v_at);
  end if;
  insert into notice_observations (user_id, last_count, observed_at) values (p_user, case when p_advance then p_count else 0 end, v_at)
    on conflict (user_id) do update set observed_at = excluded.observed_at,
      last_count = case when p_advance then p_count else notice_observations.last_count end;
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
  if not is_current_god(p_actor) then raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act. Detail: not a current GOD holder' using errcode = 'P0001'; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if not (p_rule = any (override_rules())) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: rule % is not an overridable process rule (C-32); an override act sets aside any other rule (REQ-J05-04)', p_rule using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_rationale), '') = '' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: rationale is required' using errcode = 'P0001'; end if;
  if p_subject_kind = 'revision' then
    select content_sha256, project_id into v_sha, v_proj from package_revisions where id = p_subject_id;
    if not found or v_proj <> p_project then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
    if v_sha <> p_subject_sha256 then if not god_set_aside('sdd:subject_changed', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: subject digest does not match' using errcode = 'P0001'; end if; end if;
  elsif p_subject_kind = 'delivery' then                                          -- one exact delivered version (a submission)
    select content_sha256, project_id into v_sha, v_proj from submissions where id = p_subject_id;
    if not found or v_proj <> p_project then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
    if v_sha <> p_subject_sha256 then if not god_set_aside('sdd:subject_changed', 'projects', p_project) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: subject digest does not match' using errcode = 'P0001'; end if; end if;
  else
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: subject_kind must be revision or delivery' using errcode = 'P0001';
  end if;
  insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
    values (p_project, p_rule, p_subject_kind, p_subject_id, p_subject_sha256, p_actor, btrim(p_rationale), p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_override', p_actor,
    jsonb_build_object('status', 'recorded', 'override_id', v_id, 'rule_id', p_rule, 'subject_kind', p_subject_kind, 'subject_id', p_subject_id, 'subject_sha256', p_subject_sha256, 'actor_id', p_actor));
end $function$;
CREATE OR REPLACE FUNCTION public.record_projection(p_revision uuid, p_revision_sha256 text, p_adapter text, p_adapter_version text, p_template_digest text, p_config_generation integer, p_namespace text, p_files jsonb, p_mapping jsonb, p_loss jsonb, p_diagnostics jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; r package_revisions; v_cfg jsonb; v_existing projections; f jsonb; v_paths text[] := '{}'; v_manifest jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_projection', p_actor); if v_resp is not null then return v_resp; end if;
  select * into r from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(r.project_id, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if r.status not in ('approved', 'superseded') then if not god_set_aside('sdd:revision_not_approved', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:revision_not_approved] This is refused because only a revision that passed Gate 1 is used here. Use the approved revision. Detail: only an approved revision is projected (status %)', r.status using errcode = 'P0001'; end if; end if;
  if p_revision_sha256 is distinct from r.content_sha256 then if not god_set_aside('sdd:subject_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: revision digest does not match' using errcode = 'P0001'; end if; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || r.project_id || ':' || p_adapter, 0));   -- serializes with configuration changes
  v_cfg := adapter_config(r.project_id, p_adapter);
  if not (v_cfg->>'enabled')::boolean then
    if not god_set_aside('sdd:adapter_not_enabled', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:adapter_not_enabled] This is refused because this toolkit export is not enabled for the project. Ask the approver to enable it. Detail: adapter % is not enabled for this project; native work is unaffected (REQ-ADP-04)', p_adapter using errcode = 'P0001'; end if;
  end if;
  if (v_cfg->>'generation')::integer is distinct from p_config_generation then
    if not god_set_aside('sdd:adapter_config_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:adapter_config_changed] This is refused because the toolkit export''s configuration changed. Save the configuration again and retry. Detail: adapter configuration changed (generation % now %); a late projection is refused (REQ-ADP-04)', p_config_generation, v_cfg->>'generation' using errcode = 'P0001'; end if;
  end if;
  if v_cfg->'probe' is not null and v_cfg->'probe' <> 'null'::jsonb and not coalesce((v_cfg->'probe'->>'compatible')::boolean, false) then   -- 0022: incompatible = dependent action disabled
    if not god_set_aside('sdd:adapter_incompatible', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:adapter_incompatible] This is refused because the toolkit export is not compatible with the declared configuration. Change the configuration or the version. Detail: adapter % is incompatible with the declared tool configuration (%; supported %); native work is unaffected (REQ-ADP-04)',
      p_adapter, (select string_agg(x, '; ') from jsonb_array_elements_text(coalesce(v_cfg->'probe'->'reasons', '[]'::jsonb)) x), v_cfg->'probe'->>'supportedRange' using errcode = 'P0001'; end if;
  end if;
  if (v_cfg->>'adapter_version') is not null and (v_cfg->>'adapter_version') is distinct from p_adapter_version then   -- 0023: the pinned adapter version
    if not god_set_aside('sdd:adapter_pinned', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:adapter_pinned] This is refused because the project is pinned to another toolkit export version; a version changes only through a migration. Dry-run a migration first. Detail: this project is pinned to % adapter version %, not %; versions change only through a migration (REQ-ADP-06)', p_adapter, v_cfg->>'adapter_version', p_adapter_version using errcode = 'P0001'; end if;
  end if;
  if v_cfg->'probe' is not null and v_cfg->'probe' <> 'null'::jsonb and (v_cfg->'probe'->>'adapterVersion') is distinct from p_adapter_version then
    if not god_set_aside('sdd:adapter_config_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:adapter_config_changed] This is refused because the toolkit export''s configuration changed. Save the configuration again and retry. Detail: the configuration was probed against adapter version %, not %; re-probe by saving the configuration again', v_cfg->'probe'->>'adapterVersion', p_adapter_version using errcode = 'P0001'; end if;
  end if;
  select * into v_existing from projections where revision_id = p_revision and adapter = p_adapter and adapter_version = p_adapter_version
    and template_digest = p_template_digest and config_generation = p_config_generation;
  if found then
    return log_and_return(p_request_id, 'record_projection', p_actor, jsonb_build_object('status', 'unchanged', 'projection_id', v_existing.id,
      'manifest_sha256', v_existing.manifest_sha256, 'files', jsonb_array_length(v_existing.files)));
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: files must be a non-empty array' using errcode = 'P0001'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f->>'path', '') !~ '^[A-Za-z0-9._-][A-Za-z0-9._/-]*$' or (f->>'path') ~ '(^|/)\.\.(/|$)' or (f->>'path') ~ '//' then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unsafe projected path %', f->>'path' using errcode = 'P0001';
    end if;
    if (f->>'path') = any (v_paths) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: duplicate projected path %', f->>'path' using errcode = 'P0001'; end if;
    if jsonb_typeof(f->'content') is distinct from 'string' or encode(sha256(convert_to(f->>'content', 'UTF8')), 'hex') is distinct from f->>'sha256'
       or octet_length(convert_to(f->>'content', 'UTF8')) is distinct from (f->>'bytes')::integer then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: projected file % does not match its digest or size', f->>'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (f->>'path');
  end loop;
  if exists (select 1 from jsonb_array_elements(coalesce(p_diagnostics, '[]'::jsonb)) x where x->>'severity' = 'error') then
    if not god_set_aside('sdd:projection_invalid', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:projection_invalid] This is refused because the projection failed validation and nothing was published. Correct the projection and record it again. Detail: the projection failed validation; nothing was published' using errcode = 'P0001'; end if;
  end if;
  v_manifest := jsonb_build_object('schema', 'cyberos-projection/1', 'adapter', p_adapter, 'adapter_version', p_adapter_version, 'template_digest', p_template_digest,
    'config_generation', p_config_generation, 'namespace', p_namespace, 'source', jsonb_build_object('revision_id', p_revision, 'rev', r.rev, 'content_sha256', r.content_sha256),
    'files', (select jsonb_agg(jsonb_build_object('path', x->>'path', 'sha256', x->>'sha256', 'bytes', (x->>'bytes')::integer) order by x->>'path') from jsonb_array_elements(p_files) x),
    'losses', jsonb_array_length(coalesce(p_loss->'losses', '[]'::jsonb)), 'gaps', jsonb_array_length(coalesce(p_loss->'gaps', '[]'::jsonb)),
    'authority', 'none — export only; approvals, scope and acceptance are CyberOS records');
  insert into projections (project_id, package_id, revision_id, revision_sha256, adapter, adapter_version, template_digest, config_generation, namespace,
                           files, mapping, loss, diagnostics, manifest, manifest_sha256, request_id, created_by)
    values (r.project_id, r.package_id, p_revision, r.content_sha256, p_adapter, p_adapter_version, p_template_digest, p_config_generation, p_namespace,
            p_files, coalesce(p_mapping, '[]'::jsonb), coalesce(p_loss, '{}'::jsonb), coalesce(p_diagnostics, '[]'::jsonb), v_manifest, canonical_sha256(v_manifest), p_request_id, p_actor)
    returning id into v_id;
  return log_and_return(p_request_id, 'record_projection', p_actor, jsonb_build_object('status', 'published', 'projection_id', v_id,
    'manifest_sha256', canonical_sha256(v_manifest), 'files', jsonb_array_length(p_files)));
end $function$;
CREATE OR REPLACE FUNCTION public.record_proof(p_run uuid, p_verdict text, p_notes text, p_units jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_creator uuid; v_kind text; v_id uuid; u text; v_cu record; v_code text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_proof', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, created_by, kind into v_project, v_creator, v_kind from run_manifests where id = p_run;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'run_manifests', p_run) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- 0130 (state audit M-1; REQ-TEAM-04, ADR-013 point 3): who may prove this run now, the one rule delivery_view (can_prove) and
  -- resume_view (the proof item) ask too; full separation as written: only the run's creator refused here
  v_code := proof_write_rule(p_run, p_actor)->>'refusal';
  if v_code = 'no_evidence_reviewer' then
    if not god_set_aside('team:no_evidence_reviewer', 'run_manifests', p_run) then raise exception 'ERR_UNPROCESSABLE: [team:no_evidence_reviewer] No evidence reviewer is designated for this project.' using errcode = 'P0001'; end if;
  elsif v_code = 'creator' then if not god_set_aside('sdd:separation_of_duties', 'run_manifests', p_run) then raise exception 'ERR_FORBIDDEN: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the proof must be assessed independently of the run creator' using errcode = 'P0001'; end if;
  elsif v_code is not null then
    if not god_set_aside('team:proof_not_allowed', 'run_manifests', p_run) then raise exception 'ERR_UNPROCESSABLE: [team:proof_not_allowed] The case of this package does not allow this person to record the regeneration proof.' using errcode = 'P0001'; end if;
  end if;
  if p_verdict not in ('pass', 'fail') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: verdict must be pass or fail' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || v_project, 0));   -- new unit versions: serialized with Gate 2 (AC-42)
  insert into proofs (project_id, run_manifest_id, kind, verdict, notes, assessed_by) values (v_project, p_run, v_kind, p_verdict, p_notes, p_actor) returning id into v_id;
  for u in select jsonb_array_elements_text(coalesce(p_units, '[]'::jsonb)) loop
    select * into v_cu from coverage_units where project_id = v_project and unit = u order by seq desc limit 1;
    if found then   -- new version of the unit pointing at this proof; history retained
      insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, last_proof_id, created_by)
        values (v_project, u, v_cu.classification, v_cu.rationale, v_cu.provenance || jsonb_build_object('run_manifest_id', p_run), case when p_verdict = 'pass' or v_cu.eligibility in ('retired', 'unavailable') then v_cu.eligibility else 'ineligible' end /* 0109 */, v_id, p_actor);
    end if;
  end loop;
  return log_and_return(p_request_id, 'record_proof', p_actor, jsonb_build_object('status', p_verdict, 'proof_id', v_id));
end $function$;
CREATE OR REPLACE FUNCTION public.record_release(p_project uuid, p_version_label text, p_deployed_ref text, p_schema_version text, p_config_sha256 text, p_submissions jsonb, p_note text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_seq integer; v_id uuid; v_sub uuid; v_ids uuid[] := '{}'; v_sha text; x jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_release', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [core:not_owner] not the organization owner' using errcode = 'P0001'; end if; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if coalesce(btrim(p_version_label), '') = '' or coalesce(btrim(p_deployed_ref), '') = '' or coalesce(btrim(p_schema_version), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: versionLabel, deployedRef and schemaVersion are required' using errcode = 'P0001';
  end if;
  if coalesce(p_config_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: configSha256 must be a SHA-256 hex digest' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_submissions) is distinct from 'array' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: submissions must be an array of ids' using errcode = 'P0001'; end if;
  for x in select * from jsonb_array_elements(p_submissions) loop
    begin v_sub := (x #>> '{}')::uuid; exception when others then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: submissions must be an array of ids' using errcode = 'P0001'; end;
    if v_sub = any (v_ids) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: submission % is listed twice', v_sub using errcode = 'P0001'; end if;
    if not exists (select 1 from submissions s where s.id = v_sub and s.project_id = p_project) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: submission % is not in this project', v_sub using errcode = 'P0002'; end if;
    if not exists (select 1 from accepted_submissions(p_project) a where a.submission_id = v_sub) then
      if not god_set_aside('sdd:not_accepted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_accepted] This is refused because the delivered version has not been accepted at Gate 2. Use an accepted delivered version. Detail: submission % has not been accepted at Gate 2; deployment cannot manufacture acceptance (C-15, AC-30)', v_sub using errcode = 'P0001'; end if;
    end if;
    v_ids := v_ids || v_sub;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('release:' || p_project, 0));
  select coalesce(max(seq), 0) + 1 into v_seq from releases where project_id = p_project;
  v_sha := canonical_sha256(jsonb_build_object('project_id', p_project, 'seq', v_seq, 'version_label', btrim(p_version_label), 'deployed_ref', btrim(p_deployed_ref),
    'schema_version', btrim(p_schema_version), 'config_sha256', p_config_sha256, 'submissions', (select coalesce(jsonb_agg(i order by i), '[]'::jsonb) from unnest(v_ids) i), 'note', p_note));
  insert into releases (project_id, seq, version_label, deployed_ref, schema_version, config_sha256, note, actor_id, content_sha256, request_id)
    values (p_project, v_seq, btrim(p_version_label), btrim(p_deployed_ref), btrim(p_schema_version), p_config_sha256, nullif(btrim(coalesce(p_note, '')), ''), p_actor, v_sha, p_request_id)
    returning id into v_id;
  insert into release_items (release_id, project_id, submission_id) select v_id, p_project, i from unnest(v_ids) i;
  return log_and_return(p_request_id, 'record_release', p_actor, jsonb_build_object('status', 'recorded', 'release_id', v_id, 'project_id', p_project, 'seq', v_seq,
    'content_sha256', v_sha, 'submissions', to_jsonb(v_ids)));
end $function$;
CREATE OR REPLACE FUNCTION public.record_review(p_revision uuid, p_subject_sha256 text, p_examined text, p_findings jsonb, p_blocking integer, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_status text; v_sha text; v_id uuid; v_package uuid; v_blocking integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_review', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock (review4)
  perform 1 from packages where id = v_package for share;                         -- ordered with a gate deciding this package (F-089)
  select status into v_status from package_revisions where id = p_revision;      -- read under the lock
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if is_current_approver(v_project, p_actor) then if not god_set_aside('sdd:separation_of_duties', 'package_revisions', p_revision) then raise exception 'ERR_FORBIDDEN: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the approver cannot review their own subject (C-11)' using errcode = 'P0001'; end if; end if;
  if p_subject_sha256 <> v_sha then if not god_set_aside('sdd:subject_changed', 'package_revisions', p_revision) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: subject digest does not match' using errcode = 'P0001'; end if; end if;
  if v_status <> 'ready' then if not god_set_aside('sdd:revision_not_ready', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [sdd:revision_not_ready] This is refused because the revision is not ready. Mark it ready first. Detail: only a ready revision is reviewed' using errcode = 'P0001'; end if; end if;
  if coalesce(p_examined, '') = '' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: state what was examined' using errcode = 'P0001'; end if;
  -- 0083: the count is at least the blocking findings listed, so each is a numbered finding that can be resolved
  select greatest(coalesce(p_blocking, 0), count(*)::integer) into v_blocking from jsonb_array_elements(case when jsonb_typeof(p_findings) = 'array' then p_findings else '[]'::jsonb end) e
   where jsonb_typeof(e) = 'object' and e->>'severity' = 'blocking';
  insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined)
    values (p_revision, v_project, p_actor, v_sha, coalesce(p_findings, '[]'::jsonb), v_blocking, p_examined) returning id into v_id;
  return log_and_return(p_request_id, 'record_review', p_actor, jsonb_build_object('status', 'reviewed', 'review_id', v_id, 'blocking_count', v_blocking));
end $function$;
CREATE OR REPLACE FUNCTION public.record_run_manifest(p_contract uuid, p_contract_sha256 text, p_kind text, p_source_hashes jsonb, p_task_scope jsonb, p_actual_inputs jsonb, p_toolchain jsonb, p_recipe_command text, p_environment_ref text, p_agent_observed jsonb, p_output_commit text, p_output_hashes jsonb, p_results jsonb, p_unknown_metadata jsonb, p_isolation jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_sha text; v_allowed jsonb; v_checks jsonb; v_id uuid; v_bad jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_run_manifest', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id, contract_sha256, allowed_inputs, deciding_checks into v_project, v_sha, v_allowed, v_checks from generation_contracts where id = p_contract and frozen_at is not null;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'generation_contracts', p_contract) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_contract_sha256 <> v_sha then if not god_set_aside('sdd:contract_mismatch', 'generation_contracts', p_contract) then raise exception 'ERR_UNPROCESSABLE: [sdd:contract_mismatch] This is refused because the run''s proof names another generation contract. Record the run against its own contract. Detail: mismatched proof — contract digest differs' using errcode = 'P0001'; end if; end if;
  select coalesce(jsonb_agg(a->>'ref'), '[]'::jsonb) into v_bad from jsonb_array_elements(coalesce(p_actual_inputs, '[]'::jsonb)) a
    where not exists (select 1 from jsonb_array_elements(v_allowed) w where w->>'ref' = a->>'ref' and w->>'sha256' = a->>'sha256');
  if jsonb_array_length(v_bad) > 0 then if not god_set_aside('sdd:inputs_undeclared', 'generation_contracts', p_contract) then raise exception 'ERR_UNPROCESSABLE: [sdd:inputs_undeclared] This is refused because the run used inputs the generation contract does not declare, or changed them. Use only the declared inputs. Detail: undeclared or changed inputs used: %', v_bad using errcode = 'P0001'; end if; end if;
  if (select coalesce(jsonb_agg(c->>'check' order by c->>'check'), '[]'::jsonb) from jsonb_array_elements(v_checks) c)
     <> (select coalesce(jsonb_agg(r->>'check' order by r->>'check'), '[]'::jsonb) from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) r) then
    if not god_set_aside('sdd:checks_mismatch', 'generation_contracts', p_contract) then raise exception 'ERR_UNPROCESSABLE: [sdd:checks_mismatch] This is refused because the results do not report exactly the approved deciding checks. Report each approved check. Detail: results must report exactly the approved deciding checks (no candidate-driven replacement)' using errcode = 'P0001'; end if;
  end if;
  if p_output_hashes is null or jsonb_typeof(p_output_hashes) <> 'object' or p_output_hashes = '{}'::jsonb then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: output hashes required' using errcode = 'P0001'; end if;
  insert into run_manifests (project_id, contract_id, contract_sha256, source_hashes, task_scope, actual_inputs, toolchain, recipe_command, environment_ref, agent_observed, output_commit, output_hashes, results, unknown_metadata, isolation_observations, kind, request_id, created_by)
    values (v_project, p_contract, p_contract_sha256, p_source_hashes, p_task_scope, coalesce(p_actual_inputs, '[]'::jsonb), p_toolchain, p_recipe_command, p_environment_ref, coalesce(p_agent_observed, '{}'::jsonb), p_output_commit, p_output_hashes, p_results, coalesce(p_unknown_metadata, '[]'::jsonb), coalesce(p_isolation, '[]'::jsonb), p_kind, p_request_id, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_run_manifest', p_actor, jsonb_build_object('status', 'recorded', 'run_manifest_id', v_id, 'all_checks_passed', not exists (select 1 from jsonb_array_elements(p_results) r where r->>'outcome' <> 'pass')));
end $function$;
CREATE OR REPLACE FUNCTION public.record_submission_review(p_submission uuid, p_submission_sha256 text, p_examined text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_submission_review', p_actor); if v_resp is not null then return v_resp; end if;
  s := submission_for_review(p_submission, p_submission_sha256, p_actor);
  if is_current_approver(s.project_id, p_actor) then
    if not god_set_aside('sdd:separation_of_duties', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [sdd:separation_of_duties] This is refused because one person does not hold two roles that check each other on one subject: approver, evidence reviewer, contributor, submitter or run creator. Ask another member to do it. Detail: the approver cannot review for C-11; another project member reviews' using errcode = 'P0001'; end if;
  end if;
  if nullif(btrim(coalesce(p_examined, '')), '') is null then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a review states what was examined (DEC-036)' using errcode = 'P0001';
  end if;
  insert into submission_reviews (submission_id, project_id, reviewer_id, subject_sha256, examined, request_id)
    values (p_submission, s.project_id, p_actor, s.content_sha256, btrim(p_examined), p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_submission_review', p_actor, jsonb_build_object('status', 'reviewed', 'review_id', v_id,
    'submission_id', p_submission, 'package_id', s.package_id));
end $function$;
CREATE OR REPLACE FUNCTION public.remove_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer; v_current jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes with appoint_approver and add_member (F-088)
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.' using errcode = 'P0001'; end if; end if;   -- under the lock (review4)
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    if not god_set_aside('sdd:approver_removal', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:approver_removal] This is refused because the current approver is not removed. Appoint another approver first. Detail: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001'; end if;
  end if;
  v_current := project_team_case(p_project)->'counted';                         -- the current members, under the lock (REQ-TEAM-08)
  if v_current ? p_user::text and jsonb_array_length(v_current) in (2, 3) then
    if not god_set_aside('team:removal_lowers_case', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [team:removal_lowers_case] This removal would lower the case the project''s current members make. Only the organization owner makes it, from the Organization screen.' using errcode = 'P0001'; end if;
  end if;
  update memberships set effective_to = now(), ended_by = p_actor where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_member', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member_by_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    if not god_set_aside('team:not_owner', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001'; end if;
  end if;
  perform 1 from projects where id = p_project for update;                       -- the lock remove_member takes (ADR-013 point 1)
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    if not god_set_aside('sdd:approver_removal', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:approver_removal] This is refused because the current approver is not removed. Appoint another approver first. Detail: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001'; end if;
  end if;
  update memberships set effective_to = now(), ended_by = p_actor where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  return log_and_return(p_request_id, 'remove_member_by_owner', p_actor,
    jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user));
end $function$;
CREATE OR REPLACE FUNCTION public.report_progress(p_package uuid, p_revision uuid, p_task_ref text, p_status text, p_note text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'report_progress', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_revision is not null and not exists (select 1 from package_revisions where id = p_revision and package_id = p_package) then
    raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: revision is not a revision of this package' using errcode = 'P0002';   -- 0109: never another package's trace
  end if;
  insert into progress_reports (package_id, revision_id, project_id, task_ref, status, note, created_by) values (p_package, p_revision, v_project, p_task_ref, p_status, p_note, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'report_progress', p_actor, jsonb_build_object('status', 'reported', 'report_id', v_id));
end $function$;
CREATE OR REPLACE FUNCTION public.resolve_finding(p_finding uuid, p_status text, p_rationale text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; f findings; v_current text; v_version integer; v_id uuid; v_package uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'resolve_finding', p_actor); if v_resp is not null then return v_resp; end if;
  select * into f from findings where id = p_finding;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(f.project_id, p_actor) then if not god_set_aside('C-06-membership', 'findings', p_finding) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- REQ-ACC-07: a finding is resolved (or reopened) by the approver or by the member who raised it
  if not (is_current_approver(f.project_id, p_actor) or f.raised_by = p_actor) then
    if not god_set_aside('sdd:not_resolver', 'findings', p_finding) then raise exception 'ERR_FORBIDDEN: [sdd:not_resolver] This is refused because only the approver or the member who raised a finding resolves it. Ask one of them. Detail: only the approver or the member who raised F-% resolves it (REQ-ACC-07)', f.seq using errcode = 'P0001'; end if;
  end if;
  if coalesce(p_status, '') not in ('resolved', 'reopened') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: status must be resolved or reopened' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_rationale, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a resolution states its rationale' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('resolution:' || p_finding, 0));
  v_current := finding_status(p_finding);
  if (p_status = 'resolved' and v_current = 'resolved') or (p_status = 'reopened' and v_current = 'open') then
    if not god_set_aside('sdd:finding_state', 'findings', p_finding) then raise exception 'ERR_UNPROCESSABLE: [sdd:finding_state] This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding. Detail: finding F-% is already %', f.seq, v_current using errcode = 'P0001'; end if;
  end if;
  select coalesce(max(version), 0) + 1 into v_version from finding_resolutions where finding_id = p_finding;
  insert into finding_resolutions (finding_id, project_id, version, status, rationale, actor_id, request_id)
    values (p_finding, f.project_id, v_version, p_status, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  select package_id into v_package from submissions where id = f.submission_id;
  return log_and_return(p_request_id, 'resolve_finding', p_actor, jsonb_build_object('status', p_status, 'resolution_id', v_id, 'finding_id', p_finding,
    'code', 'F-' || f.seq, 'package_id', v_package, 'version', v_version));
end $function$;
CREATE OR REPLACE FUNCTION public.resolve_review_finding(p_review uuid, p_seq integer, p_resolution text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; rv reviews; v_package uuid; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'resolve_review_finding', p_actor); if v_resp is not null then return v_resp; end if;
  select * into rv from reviews where id = p_review;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(rv.project_id, p_actor) then if not god_set_aside('C-06-membership', 'reviews', p_review) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- before any lock or disclosure
  select package_id into v_package from package_revisions where id = rv.revision_id;
  perform 1 from projects where id = rv.project_id for no key update;             -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = v_package for share;                         -- ordered with a Gate 1 deciding this package
  if not is_current_member(rv.project_id, p_actor) then if not god_set_aside('C-06-membership', 'reviews', p_review) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- under the lock (review4)
  if not exists (select 1 from review_findings_of(p_review) f where f.seq = p_seq) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- REQ-ACC-07: a finding is resolved by the approver or by the member who raised it (the reviewer)
  if not (is_current_approver(rv.project_id, p_actor) or rv.reviewer_id = p_actor) then
    if not god_set_aside('sdd:not_resolver', 'reviews', p_review) then raise exception 'ERR_FORBIDDEN: [sdd:not_resolver] This is refused because only the approver or the member who raised a finding resolves it. Ask one of them. Detail: only the approver or the member who raised finding % resolves it (REQ-ACC-07)', p_seq using errcode = 'P0001'; end if;
  end if;
  if nullif(btrim(coalesce(p_resolution, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a resolution states what resolved the finding' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('review-finding:' || p_review || ':' || p_seq, 0));
  if exists (select 1 from review_finding_resolutions where review_id = p_review and seq = p_seq) then
    if not god_set_aside('sdd:finding_state', 'reviews', p_review) then raise exception 'ERR_UNPROCESSABLE: [sdd:finding_state] This is refused because the finding is already in that state, and a resolution is never changed. Reload the finding. Detail: finding % is already resolved; a resolution is never changed', p_seq using errcode = 'P0001'; end if;
  end if;
  insert into review_finding_resolutions (review_id, seq, project_id, resolution, actor_id, request_id)
    values (p_review, p_seq, rv.project_id, btrim(p_resolution), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'resolve_review_finding', p_actor, jsonb_build_object('status', 'resolved', 'resolution_id', v_id, 'review_id', p_review,
    'seq', p_seq, 'revision_id', rv.revision_id, 'package_id', v_package));
end $function$;
CREATE OR REPLACE FUNCTION public.revision_projections(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  select project_id into v_project from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'adapters', jsonb_build_array(adapter_config(v_project, 'speckit'), adapter_config(v_project, 'openspec')),
    'projections', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'adapter', p.adapter, 'adapter_version', p.adapter_version, 'template_digest', p.template_digest,
        'config_generation', p.config_generation, 'namespace', p.namespace, 'manifest', p.manifest, 'manifest_sha256', p.manifest_sha256, 'loss', p.loss,
        'diagnostics', p.diagnostics, 'by', (select email from users where id = p.created_by), 'at', p.created_at,
        'current_generation', p.config_generation = (adapter_config(v_project, p.adapter)->>'generation')::integer) order by p.created_at desc)
      from projections p where p.revision_id = p_revision), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.revision_view(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_package uuid; v_content jsonb;
begin
  select project_id, package_id, content into v_project, v_package, v_content from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'revision', (select jsonb_build_object('id', id, 'package_id', package_id, 'project_id', project_id, 'rev', rev, 'status', status, 'predecessor_id', predecessor_id, 'content_sha256', content_sha256, 'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by, 'out_of_date', revision_out_of_date(id)) from package_revisions where id = p_revision),
    'content', v_content,
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'actor_contributed', exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor),
    'review_condition_met', review_condition_met('revision', p_revision, p_actor, team_case(v_package)->>'case'),   -- 0132 (M-1): the gate's condition
    'readiness_blockers', readiness_blockers(v_content, p_revision),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', rv.id, 'reviewer_id', rv.reviewer_id, 'examined', rv.examined, 'findings', rv.findings, 'blocking_count', rv.blocking_count, 'subject_sha256', rv.subject_sha256, 'at', rv.created_at,
        -- 0083 (REQ-J03-06): the review's findings, each with its resolution and whether this viewer may resolve it
        'items', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'severity', f.severity, 'text', f.body,
                   'can_resolve', is_current_approver(v_project, p_actor) or rv.reviewer_id = p_actor,
                   'resolution', (select jsonb_build_object('text', x.resolution, 'by', (select email from users where id = x.actor_id), 'at', x.created_at)
                                    from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)) order by f.seq)
                   from review_findings_of(rv.id) f), '[]'::jsonb)) order by rv.created_at) from reviews rv where rv.revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id), 'rationale', rationale,
                    'team_label', team_label_view(id))) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    -- 0123 (REQ-TEAM-05, AC-81): the package's case and this revision's independent reviews
    'team_case', team_case(v_package)->>'case',
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.revoke_attestation(p_attestation uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_owner uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'revoke_attestation', p_actor); if v_resp is not null then return v_resp; end if;
  select d.user_id into v_owner from device_attestations a join devices d on d.id = a.device_id where a.id = p_attestation and a.revoked_at is null;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if v_owner <> p_actor and not is_org_admin(p_actor) then if not god_set_aside('sdd:not_device_owner', 'device_attestations', p_attestation) then raise exception 'ERR_NOT_FOUND: [sdd:not_device_owner] This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.' using errcode = 'P0002'; end if; end if;
  update device_attestations set revoked_at = now(), revoked_by = p_actor where id = p_attestation;
  return log_and_return(p_request_id, 'revoke_attestation', p_actor, jsonb_build_object('status', 'revoked', 'attestation_id', p_attestation));
end $function$;
CREATE OR REPLACE FUNCTION public.revoke_device(p_device uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'revoke_device', p_actor); if v_resp is not null then return v_resp; end if;
  perform 1 from devices where id = p_device and revoked_at is null for update;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:not_device_owner] This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.' using errcode = 'P0002'; end if;   -- a missing record answers as the rule does, never set aside (DEC-160)
  if exists (select 1 from devices where id = p_device and user_id <> p_actor) then if not god_set_aside('sdd:not_device_owner', 'devices', p_device) then raise exception 'ERR_NOT_FOUND: [sdd:not_device_owner] This is refused because only the person who paired a workstation acts on it and its confirmations. Ask that person.' using errcode = 'P0002'; end if; end if;
  update devices set revoked_at = now() where id = p_device and revoked_at is null;
  return log_and_return(p_request_id, 'revoke_device', p_actor, jsonb_build_object('status', 'revoked', 'device_id', p_device));
end $function$;
CREATE OR REPLACE FUNCTION public.role_holder_person_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if exists (select 1 from users where id = new.user_id and kind = 'service') then
    <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('core:not_admitted', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this: an agent or service identity holds no membership or project role.' using errcode = 'P0001'; end;
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.rollback_adapter_migration(p_project uuid, p_adapter text, p_probe jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_cfg jsonb; m adapter_migrations; v_gen integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'rollback_adapter_migration', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver migrates project adapters' using errcode = 'P0001'; end if; end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_cfg := adapter_config(p_project, p_adapter);
  select * into m from adapter_migrations where project_id = p_project and adapter = p_adapter and step in ('applied', 'rolled_back') order by seq desc limit 1;
  if not found or m.step <> 'applied' or m.to_version is distinct from v_cfg->>'adapter_version' then
    if not god_set_aside('sdd:no_migration', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:no_migration] This is refused because there is no applied migration to roll back. Nothing needs to be done. Detail: no applied migration to roll back for the pinned version' using errcode = 'P0001'; end if;
  end if;
  if p_probe is null or (p_probe->>'adapterVersion') is distinct from m.from_version then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: probe of the previous version is required' using errcode = 'P0001'; end if;
  v_gen := (v_cfg->>'generation')::integer + 1;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, (v_cfg->>'enabled')::boolean, v_cfg->'declared', p_probe, m.from_version, p_actor, gen_random_uuid());
  insert into adapter_migrations (project_id, adapter, step, from_version, to_version, config_generation, report, report_sha256, actor_id, request_id)
    values (p_project, p_adapter, 'rolled_back', m.to_version, m.from_version, v_gen, jsonb_build_object('applied', m.id), m.report_sha256, p_actor, p_request_id);
  return log_and_return(p_request_id, 'rollback_adapter_migration', p_actor, jsonb_build_object('status', 'rolled_back', 'adapter', p_adapter,
    'from_version', m.to_version, 'to_version', m.from_version, 'generation', v_gen));
end $function$;
CREATE OR REPLACE FUNCTION public.run_candidates(p_package uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_revision uuid;
begin
  select project_id, current_approved_revision into v_project, v_revision from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'output_commit', x.output_commit, 'created_at', x.created_at,
             'recorded_by', (select email from users where id = x.created_by),
             'out_of_scope_tasks', case when v_revision is null then '[]'::jsonb else run_out_of_scope_tasks(x.id, v_revision) end) order by x.created_at desc, x.id)
           from (select * from run_manifests r where r.project_id = v_project order by r.created_at desc, r.id limit 200) x), '[]'::jsonb);
end $function$;
CREATE OR REPLACE FUNCTION public.run_manifest_shape()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.output_commit is not null then
    new.output_commit := trim_commit(new.output_commit);
    -- DEC-139: printable ASCII and the plain space only (code points 32 to 126), checked by code point, not by a locale's classes
    if not printable_ascii(new.output_commit) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: the output commit is empty or holds a character other than printable ASCII and plain spaces (DEC-139)' using errcode = 'P0001';
    end if;
  end if;
  if not task_scope_ok(new.task_scope) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: task_scope must be an object whose tasks, when given, is a list of task ids' using errcode = 'P0001';
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.runs_to_acknowledge(p_submission uuid, p_cited_run uuid DEFAULT NULL::uuid, p_counted uuid[] DEFAULT NULL::uuid[])
 RETURNS uuid[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_counted uuid[]; v_out uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_counted := coalesce(p_counted, counted_scope_runs(p_submission, p_cited_run));
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_out from run_manifests r
   where r.project_id = s.project_id and not (r.id = any(v_counted))
     and (r.id = any(s.matching_runs)
          or (s.matching_runs is null and same_commit(r.output_commit, s.output_ref) and r.created_at <= s.created_at))
     and jsonb_array_length(run_out_of_scope_tasks(r.id, s.revision_id)) > 0;
  return v_out;
end $function$;
CREATE OR REPLACE FUNCTION public.save_draft(p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_resp jsonb;
begin
  perform maintenance_guard();
  -- idempotent replay
  select r into v_resp from replay(p_request_id, 'save_draft', p_actor) r where r is not null;
  if found then return v_resp; end if;

  if not is_current_member(p_project, p_actor) then
    if not god_set_aside('C-06-membership', 'drafts', p_draft) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;
  end if;

  return save_draft_write(p_project, p_draft, p_expected_version, p_content, p_actor, p_request_id);
end $function$;
CREATE OR REPLACE FUNCTION public.save_draft_write(p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- the inner form of save_draft, with no membership check (review of 71a615c0f, H1). Only save_draft and apply_proposal call it.
-- Each checks the actor's membership of p_project first, or an act on its own subject sets that check aside. This form checks
-- that the draft is in p_project.
declare
  v_current integer;
  v_current_content jsonb;
  v_sha text;
  v_resp jsonb;
begin
  select current_version into v_current from drafts where id = p_draft and project_id = p_project for update;
  if not found then
    raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002';
  end if;

  v_sha := canonical_sha256(p_content);

  if p_expected_version = v_current then
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
      values (p_draft, p_project, 'accepted', v_current + 1, p_expected_version, p_content, v_sha, p_request_id, p_actor);
    update drafts set current_version = v_current + 1 where id = p_draft;
    v_resp := jsonb_build_object('status', 'saved', 'version', v_current + 1, 'content_sha256', v_sha);
  else
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
      values (p_draft, p_project, 'conflict', null, p_expected_version, p_content, v_sha, p_request_id, p_actor);
    select content into v_current_content from draft_versions
      where draft_id = p_draft and kind = 'accepted' and version = v_current;
    v_resp := jsonb_build_object(
      'status', 'conflict',
      'current', jsonb_build_object('version', v_current, 'content', coalesce(v_current_content, '{}'::jsonb)),
      'yours',   jsonb_build_object('base_version', p_expected_version, 'content', p_content, 'content_sha256', v_sha));
  end if;

  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'save_draft', p_actor, v_resp);
  return v_resp;
end $function$;
revoke execute on function save_draft_write(uuid, uuid, integer, jsonb, uuid, uuid) from public, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.select_context(p_conversation uuid, p_ref_type text, p_ref_id text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_sha text; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'select_context', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_ref_type = 'draft' then
    select v.content_sha256 into v_sha from drafts d join draft_versions v on v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version
      where d.id = p_ref_id::uuid and d.project_id = v_project;
  elsif p_ref_type = 'object' then
    select o.sha256 into v_sha from objects o join object_bindings b on b.sha256 = o.sha256 and b.project_id = v_project and b.tombstoned_at is null
      where o.sha256 = p_ref_id;
  else
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: unknown ref_type' using errcode = 'P0001';
  end if;
  if v_sha is null then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;   -- not in this project (or no content yet): same answer as absent
  insert into context_selections (conversation_id, project_id, ref_type, ref_id, content_sha256, created_by)
    values (p_conversation, v_project, p_ref_type, p_ref_id, v_sha, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'selected', 'selection_id', v_id, 'content_sha256', v_sha);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'select_context', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.select_project_profile(p_project uuid, p_profile uuid, p_selected boolean, p_default boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_enabled boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'select_project_profile', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- DEC-160
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver selects the project''s profiles (U-04)' using errcode = 'P0001'; end if; end if;
  if p_selected is null or p_default is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: selected and default must be true or false' using errcode = 'P0001'; end if;
  if p_default and not p_selected then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: only a selected profile can be the default' using errcode = 'P0001'; end if;
  select enabled into v_enabled from profiles where id = p_profile;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such profile' using errcode = 'P0001'; end if;
  if p_selected then
    if not v_enabled then if not god_set_aside('sdd:profile_not_enabled', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:profile_not_enabled] This is refused because only a profile the organization owner has enabled is selected. Ask the owner to enable it. Detail: only a profile the organization owner has enabled can be selected' using errcode = 'P0001'; end if; end if;
    begin
      if p_default then update project_profiles set is_default = false where project_id = p_project and is_default and profile_id <> p_profile; end if;
      insert into project_profiles (project_id, profile_id, selected_by, is_default) values (p_project, p_profile, p_actor, p_default)
        on conflict (project_id, profile_id) do update set is_default = excluded.is_default;
    exception when unique_violation then   -- a concurrent "make default" took the one default slot first
      raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: another default was set at the same time; reload and try again' using errcode = 'P0001';
    end;
  else
    delete from project_profiles where project_id = p_project and profile_id = p_profile;
    perform expire_jobs();   -- REQ-AI-13: its queued requests in this project end refused now (0105)
  end if;
  v_resp := jsonb_build_object('status', case when p_selected then 'selected' else 'deselected' end, 'project_id', p_project, 'profile_id', p_profile,
    'default_profile_id', (select profile_id from project_profiles where project_id = p_project and is_default));
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'select_project_profile', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.set_adapter_config(p_project uuid, p_adapter text, p_enabled boolean, p_declared jsonb, p_actor uuid, p_request_id uuid, p_probe jsonb DEFAULT NULL::jsonb, p_adapter_version text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_gen integer; v_pin text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_adapter_config', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver. Detail: only the designated approver manages project adapters (U-04)' using errcode = 'P0001'; end if; end if;
  if p_adapter is null or p_adapter not in ('speckit', 'openspec') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: adapter must be speckit or openspec (catalog)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: enabled is required' using errcode = 'P0001'; end if;
  if p_declared is not null and jsonb_typeof(p_declared) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: declared must be an object' using errcode = 'P0001'; end if;
  if p_probe is not null and (jsonb_typeof(p_probe) <> 'object' or jsonb_typeof(p_probe->'compatible') <> 'boolean') then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: probe must be an object with a boolean compatible' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('adapter:' || p_project || ':' || p_adapter, 0));
  v_pin := adapter_config(p_project, p_adapter)->>'adapter_version';
  if v_pin is not null and p_adapter_version is not null and p_adapter_version <> v_pin then
    if not god_set_aside('sdd:adapter_pinned', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:adapter_pinned] This is refused because the project is pinned to another toolkit export version; a version changes only through a migration. Dry-run a migration first. Detail: % is pinned to adapter version %; changing it is a migration — dry-run first (REQ-ADP-06)', p_adapter, v_pin using errcode = 'P0001'; end if;
  end if;
  select coalesce(max(generation), 0) + 1 into v_gen from adapter_configs where project_id = p_project and adapter = p_adapter;
  insert into adapter_configs (project_id, adapter, generation, enabled, declared, probe, adapter_version, actor_id, request_id)
    values (p_project, p_adapter, v_gen, p_enabled, coalesce(p_declared, '{}'::jsonb), p_probe, coalesce(v_pin, p_adapter_version), p_actor, p_request_id);
  return log_and_return(p_request_id, 'set_adapter_config', p_actor, jsonb_build_object('status', 'configured', 'project_id', p_project, 'adapter', p_adapter,
    'enabled', p_enabled, 'generation', v_gen, 'probe', p_probe, 'adapter_version', coalesce(v_pin, p_adapter_version)));
end $function$;
CREATE OR REPLACE FUNCTION public.set_ai_pause(p_project uuid, p_paused boolean, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_ai_pause', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.' using errcode = 'P0001'; end if; end if;
  insert into project_settings (project_id, ai_paused, paused_reason, updated_by) values (p_project, p_paused, p_reason, p_actor)
    on conflict (project_id) do update set ai_paused = excluded.ai_paused, paused_reason = excluded.paused_reason, updated_at = now(), updated_by = excluded.updated_by;
  if p_paused then perform expire_jobs(); end if;   -- REQ-AI-13: the project's queued requests end refused now (0105)
  v_resp := jsonb_build_object('status', case when p_paused then 'paused' else 'active' end, 'project_id', p_project);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_ai_pause', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.set_assumption_status(p_assumption uuid, p_status text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_assumption_status', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from assumptions where id = p_assumption;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'assumptions', p_assumption) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_status not in ('confirmed', 'retracted') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: status must be confirmed or retracted' using errcode = 'P0001'; end if;
  update assumptions set status = p_status,
    retracted_at = case when p_status = 'retracted' then coalesce(retracted_at, now()) end   -- 0085
    where id = p_assumption;
  v_resp := jsonb_build_object('status', p_status, 'assumption_id', p_assumption);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_assumption_status', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.set_authorization(p_package uuid, p_state text, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_authorization', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;   -- no existence probe (DEC-160)
  if not is_current_approver(v_project, p_actor) then if not god_set_aside('sdd:not_approver', 'packages', p_package) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.' using errcode = 'P0001'; end if; end if;
  if p_state not in ('active', 'paused') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: state must be active or paused' using errcode = 'P0001'; end if;
  insert into authorizations (package_id, project_id, state, reason, created_by) values (p_package, v_project, p_state, p_reason, p_actor);
  return log_and_return(p_request_id, 'set_authorization', p_actor, jsonb_build_object('status', p_state, 'package_id', p_package));
end $function$;
CREATE OR REPLACE FUNCTION public.set_full_separation(p_required boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_current boolean; s separation_settings;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_full_separation', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    if not god_set_aside('team:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001'; end if;
  end if;
  if p_required is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: required must be true or false' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('team:separation', 0));   -- exclusive; the gates take it shared (ADR-013 point 1)
  v_current := coalesce((select required from separation_settings order by effective_from desc limit 1), false);
  if v_current = p_required then
    return jsonb_build_object('status', 'unchanged', 'required', p_required);   -- writes nothing (ADR-013 point 8)
  end if;
  insert into separation_settings (required, set_by, request_id) values (p_required, p_actor, p_request_id) returning * into s;
  return log_and_return(p_request_id, 'set_full_separation', p_actor,
    jsonb_build_object('status', 'set', 'required', s.required, 'effective_from', s.effective_from));
end $function$;
CREATE OR REPLACE FUNCTION public.set_notice_setting(p_on boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_notice_setting', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) then if not god_set_aside('core:not_admitted', 'users', p_actor) then raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001'; end if; end if;
  if p_on is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: on must be true or false' using errcode = 'P0001'; end if;
  select email_on into v_prev from person_notice_settings where user_id = p_actor for update;
  if coalesce(v_prev, true) = p_on then
    return log_and_return(p_request_id, 'set_notice_setting', p_actor, jsonb_build_object('status', 'unchanged', 'email_on', p_on));
  end if;
  insert into person_notice_settings (user_id, email_on, updated_at, request_id) values (p_actor, p_on, now(), p_request_id)
    on conflict (user_id) do update set email_on = excluded.email_on, updated_at = excluded.updated_at, request_id = excluded.request_id;
  return log_and_return(p_request_id, 'set_notice_setting', p_actor, jsonb_build_object('status', 'set', 'email_on', p_on));
end $function$;
CREATE OR REPLACE FUNCTION public.stage_attachment(p_project uuid, p_sha256 text, p_size bigint, p_mime text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid := gen_random_uuid(); v_path text; v_exp timestamptz;
begin
  perform maintenance_guard();
  if p_project is null or not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_resp := attachment_replay(p_request_id, p_actor, 'stage_attachment'); if v_resp is not null then return v_resp; end if;
  perform pg_advisory_xact_lock(hashtextextended('uploads:' || p_project || ':' || p_actor, 0));
  if (select count(*) from object_uploads where project_id = p_project and created_by = p_actor and status = 'staged' and expires_at > now()) >= 20 then
    if not god_set_aside('sdd:upload_limit', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:upload_limit] This is refused because a member has at most 20 open upload intents in a project. Bind some, or let them expire. Detail: at most 20 open upload intents per member and project; bind or let some expire first' using errcode = 'P0001'; end if;
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: sha256 must be 64 lowercase hex characters' using errcode = 'P0001'; end if;
  if p_size is null or p_size < 1 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: size must be at least 1 byte' using errcode = 'P0001'; end if;
  if p_size > 104857600 then if not god_set_aside('sdd:attachment_too_large', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:attachment_too_large] This is refused because an attachment is at most 100 MB. Use a smaller file. Detail: an attachment is at most 100 MB (104857600 bytes)' using errcode = 'P0001'; end if; end if;
  if p_mime is null or not attachment_mime_allowed(p_mime) then
    if not god_set_aside('sdd:attachment_type', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:attachment_type] This is refused because this attachment type is not allowed. Use an allowed type. Detail: attachment type % is not allowed', coalesce(p_mime, '(none)') using errcode = 'P0001'; end if;
  end if;
  if exists (select 1 from object_bindings b where b.sha256 = p_sha256 and b.project_id = p_project and b.tombstoned_at is null) then
    return log_and_return(p_request_id, 'stage_attachment', p_actor, jsonb_build_object('status', 'already_bound', 'project_id', p_project, 'sha256', p_sha256));
  end if;
  -- One path per upload intent, under the project folder and named by the random intent id: two stagers of one digest never
  -- share a path, so nobody can pre-claim, block or overwrite another member's upload (signed upload URLs never upsert).
  v_path := 'evidence/' || p_project || '/' || p_sha256 || '/' || v_id;
  insert into object_uploads (id, project_id, sha256, size_bytes, mime, storage_path, request_id, created_by)
    values (v_id, p_project, p_sha256, p_size, p_mime, v_path, p_request_id, p_actor) returning expires_at into v_exp;
  return log_and_return(p_request_id, 'stage_attachment', p_actor, jsonb_build_object('status', 'staged', 'upload_id', v_id, 'project_id', p_project,
    'sha256', p_sha256, 'size_bytes', p_size, 'mime', p_mime, 'storage_path', v_path, 'expires_at', v_exp));
end $function$;
CREATE OR REPLACE FUNCTION public.start_conversation(p_project uuid, p_draft uuid, p_intent text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'start_conversation', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if not exists (select 1 from drafts where id = p_draft and project_id = p_project) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  insert into conversations (project_id, draft_id, intent, created_by) values (p_project, p_draft, p_intent, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'started', 'conversation_id', v_id);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'start_conversation', p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.store_job_result(p_job inference_jobs, p_result jsonb, p_actor uuid, p_op text, p_request_id uuid, p_device uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_base integer; v_current integer; v_draft uuid; v_proposal uuid; v_issues text[]; v_reason text;
begin
  perform maintenance_guard();
  v_reason := inference_request_refusal(p_job.project_id, p_job.profile_id);
  if v_reason is not null then   -- REQ-AI-13: answered, not raised, so ending the job and releasing its reservation commit (0105)
    update inference_jobs set status = 'refused', refusal_reason = v_reason, completed_at = now(), lease_until = null, claim_id = null
     where id = p_job.id;
    update allowance_reservations set status = 'released', amount_usd = 0 where job_id = p_job.id and status = 'reserved';
    v_resp := jsonb_build_object('status', 'refused', 'job_id', p_job.id, 'reason', inference_refusal_code(v_reason), 'proposed', false);
    insert into request_log (request_id, operation, actor_id, response) values (p_request_id, p_op, p_actor, v_resp);
    return v_resp;
  end if;
  if p_device is not null or p_job.identity_id is not null then   -- a workstation's or an identity's assurance (0031; 0147, v0.26.2); the server's send has none (0114)
    perform check_result_assurance(p_job.id, p_device, coalesce(p_result->'observed', '{}'::jsonb));
  end if;
  v_draft := (p_job.request->'source_draft'->>'draft_id')::uuid; v_base := (p_job.request->'source_draft'->>'version')::integer;
  -- DR-1: the proposal keeps the shape of the draft it was made from (the content the sender received, 0028 connector_material).
  v_issues := proposal_shape_issues(p_result->'proposal', connector_material(p_job.id)->'source_draft');
  if cardinality(v_issues) > 0 then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: invalid_output: proposal does not match the draft''s fields: %',
      array_to_string(v_issues[1:10], '; ') || case when cardinality(v_issues) > 10 then format('; and %s more', cardinality(v_issues) - 10) else '' end using errcode = 'P0001';
  end if;
  select current_version into v_current from drafts where id = v_draft;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (p_job.conversation_id, p_job.project_id, 'ai', v_base, p_result->'proposal', p_actor) returning id into v_proposal;
  update inference_jobs set status = 'completed', result = p_result, result_proposal_id = v_proposal, result_stale = (v_current <> v_base), completed_at = now(), lease_until = null where id = p_job.id;
  perform settle_job_reservation(p_job.id, p_result -> 'usage');                      -- settled with its result (F-094)
  v_resp := jsonb_build_object('status', 'stored', 'job_id', p_job.id, 'proposal_id', v_proposal, 'stale_draft', v_current <> v_base, 'applied', false,
                               'assurance_tier', p_result->'observed'->'assurance'->>'tier');
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, p_op, p_actor, v_resp);
  return v_resp;
end $function$;
CREATE OR REPLACE FUNCTION public.submission_for_review(p_submission uuid, p_submission_sha256 text, p_actor uuid)
 RETURNS submissions
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(s.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'submissions', s.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then if not god_set_aside_record('sdd:subject_changed', 'submissions', s.id) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: submission digest does not match' using errcode = 'P0001'; end if; end if;
  return s;
end $function$;
CREATE OR REPLACE FUNCTION public.submit_delivery(p_package uuid, p_delivery uuid, p_title text, p_revision uuid, p_revision_sha256 text, p_output_ref text, p_output_sha256 text, p_tool_label text, p_declarations jsonb, p_evidence jsonb, p_note text, p_actor uuid, p_request_id uuid, p_runs jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_scope uuid[]; v_matching uuid[]; v_resp jsonb; v_project uuid; v_rev record; v_delivery uuid := p_delivery; v_version integer; v_id uuid; v_sha text;
        d jsonb; e jsonb; v_human uuid; v_criteria text[]; v_seen text[] := '{}'; rn jsonb; v_run uuid; v_commit text; v_runs uuid[] := '{}'; v_run_project uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'submit_delivery', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;

  -- exact references: an approved (or since superseded) revision of this package, at the digest the submitter saw
  select id, package_id, status, content_sha256, content into v_rev from package_revisions where id = p_revision;
  -- One answer for each case, so the answer discloses nothing (DEC-160; review of d94ec110a, M-A). No such revision and a revision
  -- of another project are facts of the data: no act sets them aside. A revision of another package of this project is the rule.
  if not found or (select project_id from packages where id = v_rev.package_id) is distinct from v_project then raise exception 'ERR_NOT_FOUND: [sdd:not_of_this_package] This is refused because the record named belongs to another package. Name a record of this package. Detail: revision not in this package' using errcode = 'P0002'; end if;
  if v_rev.package_id <> p_package then
    if not god_set_aside('sdd:not_of_this_package', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [sdd:not_of_this_package] This is refused because the record named belongs to another package. Name a record of this package. Detail: revision not in this package' using errcode = 'P0002'; end if;
  end if;
  if v_rev.status not in ('approved', 'superseded') then
    if not god_set_aside('sdd:revision_not_approved', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:revision_not_approved] This is refused because only a revision that passed Gate 1 is used here. Use the approved revision. Detail: revision % has not passed Gate 1; deliveries implement approved revisions only', p_revision using errcode = 'P0001'; end if;
  end if;
  if p_revision_sha256 is distinct from v_rev.content_sha256 then if not god_set_aside('sdd:subject_changed', 'packages', p_package) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: revision digest does not match' using errcode = 'P0001'; end if; end if;
  if p_output_ref is null or length(trim_commit(p_output_ref)) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: outputRef (the delivered version) is required' using errcode = 'P0001'; end if;
  if not printable_ascii(trim_commit(p_output_ref)) then   -- DEC-140: checked and stored trimmed of every kind of whitespace (0081)
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: outputRef (the delivered version) holds a character other than printable ASCII and plain spaces (DEC-140)' using errcode = 'P0001';
  end if;
  if p_output_sha256 is not null and p_output_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: outputSha256 must be a 64-hex sha256' using errcode = 'P0001'; end if;

  -- declarations: admitted current members only; operator needs the agent it ran; no duplicates or contradictions
  if p_declarations is null or jsonb_typeof(p_declarations) <> 'array' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: declarations must be an array' using errcode = 'P0001'; end if;
  for d in select * from jsonb_array_elements(p_declarations) loop
    v_human := try_uuid(d->>'human_id');
    -- No human named, or no such user, is a fact of the data. No act sets it aside (review of 7977ca3a9, M-1).
    if v_human is null or not exists (select 1 from users where id = v_human) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: every declaration names a human (agent identity is not attribution)' using errcode = 'P0001'; end if;
    if not (is_admitted(v_human) and is_current_member(v_project, v_human)) then
      if not god_set_aside('sdd:person_not_member', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_member] This is refused because the person named must be a current member of the project. Add the person to the project first. Detail: declared human % is not an admitted current member of this project', v_human using errcode = 'P0001'; end if;
    end if;
    if coalesce(d->>'role', '') not in ('contributor', 'operator') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: role must be contributor or operator' using errcode = 'P0001'; end if;
    if d->>'role' = 'operator' and nullif(btrim(coalesce(d->>'agent_label', '')), '') is null then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: an operator declaration names the agent or model that was operated' using errcode = 'P0001';
    end if;
    if (v_human::text || '/' || (d->>'role')) = any (v_seen) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: contradictory declarations: % is declared twice as %', v_human, d->>'role' using errcode = 'P0001';
    end if;
    v_seen := v_seen || (v_human::text || '/' || (d->>'role'));
  end loop;

  -- evidence: criteria of the revision only; attachments must already be bound to this project (stage → bind, spec §7)
  select coalesce(array_agg(x->>'id'), '{}') into v_criteria from jsonb_array_elements(coalesce(v_rev.content->'criteria', '[]'::jsonb)) x;
  if p_evidence is null or jsonb_typeof(p_evidence) <> 'array' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: evidence must be an array' using errcode = 'P0001'; end if;
  for e in select * from jsonb_array_elements(p_evidence) loop
    if not ((e->>'criterion_id') = any (v_criteria)) then
      if not god_set_aside('sdd:criterion_not_in_revision', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:criterion_not_in_revision] This is refused because the criterion named is not in the revision this work implements. Name a criterion of that revision. Detail: evidence names criterion % which is not in the approved revision', e->>'criterion_id' using errcode = 'P0001'; end if;
    end if;
    if coalesce(e->>'result', '') not in ('pass', 'fail', 'not_run') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: result must be pass, fail or not_run' using errcode = 'P0001'; end if;
    if nullif(btrim(coalesce(e->>'summary', '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: every evidence item has a summary' using errcode = 'P0001'; end if;
    if e->>'object_sha256' is not null and not exists (select 1 from object_bindings b where b.sha256 = e->>'object_sha256' and b.project_id = v_project and b.tombstoned_at is null) then
      if not god_set_aside('sdd:attachment_not_bound', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:attachment_not_bound] This is refused because the attachment named is not bound to this project. Upload and bind it first. Detail: attachment % is not bound to this project (upload and bind it first)', e->>'object_sha256' using errcode = 'P0001'; end if;
    end if;
  end loop;

  -- runs (DEC-133): the run manifests that produced this exact version, named by the submitter; each is a run of this project
  -- with the delivered output commit, so it existed before the submission; the list is part of the digest and immutable
  if p_runs is null or jsonb_typeof(p_runs) <> 'array' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: runs must be an array of run manifest ids' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_runs) > 100 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: at most 100 runs are named per version' using errcode = 'P0001'; end if;
  for rn in select * from jsonb_array_elements(p_runs) loop
    v_run := case when jsonb_typeof(rn) = 'string' then try_uuid(rn #>> '{}') end;
    if v_run is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: every named run is a run manifest id' using errcode = 'P0001'; end if;
    if v_run = any (v_runs) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: run % is named twice', v_run using errcode = 'P0001'; end if;
    select output_commit, project_id into v_commit, v_run_project from run_manifests where id = v_run;
    -- No such run and a run of another project are facts of the data, with one answer. No act sets them aside, so an act never
    -- binds a run of another tenant (security review of the fix round, existence across projects).
    if not found or v_run_project <> v_project then raise exception 'ERR_UNPROCESSABLE: [sdd:run_not_of_project] The run named is not a run manifest of this project. Detail: run % is not a run manifest of this project', v_run using errcode = 'P0001'; end if;
    if coalesce(norm_commit(v_commit), '') <> norm_commit(p_output_ref) then   -- DEC-135: equal after trimming and lower-casing (0081: any whitespace)
      if not god_set_aside('sdd:run_output_mismatch', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:run_output_mismatch] This is refused because the run produced another output than the delivered version. Name the runs that produced this version. Detail: run % produced output %, not the delivered version %', v_run, coalesce(v_commit, 'none'), trim_commit(p_output_ref) using errcode = 'P0001'; end if;
    end if;
    v_runs := v_runs || v_run;
  end loop;
  select coalesce(array_agg(r order by r::text), '{}') into v_runs from unnest(v_runs) r;

  -- the runs Gate 2 counts besides the named ones (DEC-134), fixed now: the submitter's and the declared humans' runs with the
  -- delivered output commit that are recorded (committed) when the submission is made (0081, scope-binding-lows: comparing
  -- transaction-start times let a run committed after the submission count, and missed one started after it but committed before)
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_scope from run_manifests r
   where r.project_id = v_project and same_commit(r.output_commit, p_output_ref)
     and (r.created_by = p_actor or r.created_by in (select try_uuid(x->>'human_id') from jsonb_array_elements(p_declarations) x));
  -- every run with the delivered output commit recorded by now, counted or not: the ones Gate 2 does not count and that worked out
  -- of scope are the ones the approver acknowledges (DEC-136, 0082)
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_matching from run_manifests r
   where r.project_id = v_project and same_commit(r.output_commit, p_output_ref);

  -- delivery identity and version
  if v_delivery is null then
    if p_title is null or length(btrim(p_title)) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a new delivery needs a title' using errcode = 'P0001'; end if;
    insert into deliveries (project_id, package_id, title, created_by) values (v_project, p_package, btrim(p_title), p_actor) returning id into v_delivery;
    v_version := 1;
  else
    perform 1 from deliveries where id = v_delivery and package_id = p_package for update;
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: delivery not in this package' using errcode = 'P0002'; end if;
    if not delivery_owner(v_delivery, p_actor) then   -- DEC-137
      if not god_set_aside('sdd:not_delivery_owner', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_delivery_owner] This is refused because only the delivery''s creator, the submitters of its versions and the people they declared add a version to it. Start a new delivery instead. Detail: only the delivery''s owners (its creator, the submitters of its versions and the humans they declared) add a version to it; start a new delivery (DEC-137)' using errcode = 'P0001'; end if;
    end if;
    select coalesce(max(version), 0) + 1 into v_version from submissions where delivery_id = v_delivery;
  end if;

  v_sha := canonical_sha256(jsonb_build_object('delivery_id', v_delivery, 'version', v_version, 'package_id', p_package, 'revision_id', p_revision,
             'revision_sha256', p_revision_sha256, 'output_ref', trim_commit(p_output_ref), 'output_sha256', p_output_sha256, 'tool_label', p_tool_label,
             'note', p_note, 'submitter_id', p_actor, 'declarations', p_declarations, 'evidence', p_evidence, 'runs', to_jsonb(v_runs)));
  insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, output_sha256, tool_label, note, submitter_id, content_sha256, request_id, scope_runs, matching_runs)
    values (v_delivery, v_project, p_package, v_version, p_revision, p_revision_sha256, trim_commit(p_output_ref), p_output_sha256, p_tool_label, p_note, p_actor, v_sha, p_request_id, v_scope, v_matching)
    returning id into v_id;
  insert into submission_declarations (submission_id, project_id, human_id, role, agent_label)
    select v_id, v_project, try_uuid(x->>'human_id'), x->>'role', nullif(btrim(coalesce(x->>'agent_label', '')), '') from jsonb_array_elements(p_declarations) x;
  insert into submission_runs (submission_id, project_id, run_manifest_id) select v_id, v_project, r from unnest(v_runs) r;
  insert into evidence_items (submission_id, project_id, criterion_id, result, summary, check_ref, object_sha256, performer, observed_at)
    select v_id, v_project, x->>'criterion_id', x->>'result', x->>'summary', x->>'check_ref', x->>'object_sha256', x->>'performer', (x->>'observed_at')::timestamptz
      from jsonb_array_elements(p_evidence) x;

  return log_and_return(p_request_id, 'submit_delivery', p_actor, jsonb_build_object('status', 'submitted', 'package_id', p_package, 'delivery_id', v_delivery,
    'submission_id', v_id, 'version', v_version, 'content_sha256', v_sha, 'blockers', submission_blockers(v_id)));
end $function$;
CREATE OR REPLACE FUNCTION public.trace_revision(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_content jsonb; v_sha text; v_status text; v_package uuid; v_tasks jsonb; v_task_ids jsonb;
begin
  select project_id, content, content_sha256, status, package_id into v_project, v_content, v_sha, v_status, v_package from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_tasks := case when jsonb_typeof(v_content->'tasks') = 'array' then v_content->'tasks' else '[]'::jsonb end;
  v_task_ids := coalesce((select jsonb_agg(t->>'id') from jsonb_array_elements(v_tasks) t where t->>'id' is not null), '[]'::jsonb);
  return jsonb_build_object(
    'team_size_verdicts', jsonb_build_object('one', (select count(*) from decisions where revision_id = p_revision and team_label->>'case' = 'one'), 'two', (select count(*) from decisions where revision_id = p_revision and team_label->>'case' = 'two')),   -- 0127 (REQ-TEAM-06): the verdicts this trace carries
    'revision', jsonb_build_object('id', p_revision, 'status', v_status, 'content_sha256', v_sha),
    'policy_version', v_content->>'policy_version',
    'adr_refs', coalesce(v_content->'adr_refs', '[]'::jsonb),
    'criteria', coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'check', c->>'check', 'covered', coalesce(c->>'check', '') <> '')) from jsonb_array_elements(coalesce(v_content->'criteria', '[]'::jsonb)) c), '[]'::jsonb),
    'tasks', coalesce(v_content->'tasks', '[]'::jsonb),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('human_id', human_id, 'kind', kind, 'agent_label', agent_label)) from contributions where revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reviewer_id', reviewer_id, 'blocking_count', blocking_count, 'subject_sha256', subject_sha256)) from reviews where revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'team_label', team_label)) from decisions where revision_id = p_revision), '[]'::jsonb),
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'subject_kind', ir.subject_kind, 'subject_id', ir.subject_id, 'subject_sha256', ir.subject_sha256, 'reviewer_kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined, 'report', jsonb_build_object('sha256', ir.report_sha256, 'path', 'objects/' || ir.report_sha256, 'present', false), 'recorded_by', ir.recorded_by, 'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
      from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),   -- 0127
    'progress', coalesce((select jsonb_agg(jsonb_build_object('task_ref', task_ref, 'status', status, 'by', created_by, 'at', created_at) order by created_at) from progress_reports where revision_id = p_revision), '[]'::jsonb),
    'authorization', current_authorization(v_package),
    'deliveries', coalesce((select jsonb_agg(jsonb_build_object('id', dl.id, 'title', dl.title, 'created_at', dl.created_at,
        'submissions', (select jsonb_agg(trace_submission(s.id, v_sha, v_tasks, v_task_ids) order by s.version desc)
                          from submissions s where s.delivery_id = dl.id and s.revision_id = p_revision)) order by dl.created_at, dl.id)
      from deliveries dl where exists (select 1 from submissions s where s.delivery_id = dl.id and s.revision_id = p_revision)), '[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION public.verify_handoff(p_handoff uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h handoffs; v_current uuid; v_auth text; v_reasons text[] := '{}';
begin
  select * into h from handoffs where id = p_handoff;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(h.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'handoffs', h.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  select current_approved_revision into v_current from packages where id = h.package_id;
  v_auth := coalesce(current_authorization(h.package_id), 'active');
  if v_current is distinct from h.revision_id then v_reasons := v_reasons || 'the approved revision changed after this handoff; reconcile against the current revision before continuing'::text; end if;
  if v_auth <> 'active' then v_reasons := v_reasons || 'implementation of this package is paused'::text; end if;
  if exists (select 1 from handoffs n where n.previous_id = h.id) then v_reasons := v_reasons || 'a later handoff continues from this one; use the latest checkpoint'::text; end if;
  return jsonb_build_object('handoff_id', h.id, 'may_continue', cardinality(v_reasons) = 0, 'reasons', to_jsonb(v_reasons), 'revision_id', h.revision_id,
    'current_revision_id', v_current, 'authorization', v_auth, 'task_ids', to_jsonb(h.task_ids), 'checked_at', now());
end $function$;
