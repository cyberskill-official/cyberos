-- CyberOS SDD - schema v0, part 225: two refusal texts name the organization owner by the declared term (item n2-owner-term of
-- batch N2; REQ-UI-05 (1): one term for each thing). The number is provisional: the merge gives it the next free number. These
-- sentences are not approved text. No specification, plan or task has them. They are only in the code: god_rule_texts, and
-- REFUSAL_SENTENCES in app/src/domain/god.ts, which mirrors it.
--
-- god_rule_texts          as before, but sdd:profile_not_enabled says "Ask the organization owner to enable it.", and
--                         sdd:allowance_cap says "ask the organization owner for a larger allowance."
-- select_project_profile  as before, but its [sdd:profile_not_enabled] refusal says "Ask the organization owner to enable it."
-- Privileges: as before. No signature changes.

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
    ('sdd:profile_not_enabled', 'This is refused because only a profile the organization owner has enabled is selected. Ask the organization owner to enable it.', 'What the act lets through stays recorded; this act does not undo it.'),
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
    ('sdd:allowance_cap', 'This is refused because the period''s AI allowance would be exceeded. Wait for the next period, or ask the organization owner for a larger allowance.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_key_owner', 'This is refused because only the key''s owner removes a member''s key, and only the organization owner removes the organization''s key. Ask that person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:admission_not_current', 'This is refused because the person named is not admitted, so there is no admission to end. Nothing needs to be done.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:person_is_approver', 'This is refused because the person is a project''s current approver. Appoint another approver first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:person_is_evidence_reviewer', 'This is refused because the person is a project''s evidence reviewer. Designate another evidence reviewer first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:person_is_answerable', 'This is refused because the person answers for an agent or service identity that is not retired. Give the identity another answerable person, or retire it, first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:member_keys_not_allowed', 'This is refused because members'' own keys are not allowed for this profile. Ask the organization owner to allow them.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:recovery_replaced', 'This is refused because the pending owner recovery is not the one shown. Reload the page.', 'What the act lets through stays recorded; this act does not undo it.'),
    -- T-CH01-01 (revision v0.27): the channel rule codes
    ('channel:approval_needs_session', 'An approval is given only in the person''s signed-in browser session, never with a credential.', 'What the act lets through stays recorded; this act does not undo it.'),
    -- T-CH01-01 (revision v0.27.6, DEC-468 C1)
    ('channel:not_credential_party', 'This is refused because only the credential''s person and the organization owner see it.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-AGT01-02 (ADR-019 point 6): the agent codes of agents.ts
     ('agent:not_request_granter', 'This is refused because only the person that the rule names grants or declines this request. A GOD holder also grants a request of the organization owner, but not a GOD act request, and does not decline it. An agent account grants only as a GOD holder, by a GOD act.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_stopped', 'This is refused because the runner''s stop switch is set. The organization owner clears it.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_cap_reached', 'This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-RUN01-01: the runner's other refusals (agents.ts AGENT_CODES)
     ('agent:runner_caps_unset', 'This is refused because the runner''s daily or monthly spending cap is not set. The organization owner sets both caps.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_profile_not_enabled', 'This is refused because the runner''s AI profile is not an enabled profile of the organization owner''s catalog. The organization owner enables it and names it for the runner.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_budget_reached', 'This is refused because the organization''s shared AI budget for this month is reached. The organization owner raises the budget, or the runner waits for the next month.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_limit_not_confirmed', 'This is refused because the organization owner names an AI profile for a runner only after confirming that the provider''s own spending limit on the runner''s key is no higher than its daily cap. Confirm it.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:not_runner_manager', 'This is refused because only the organization owner, or the approver of a project where the runner''s agent account works, does this.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:lease_lost', 'This is refused because the runner no longer holds the work item: its lease ended, it was stopped or it is done. The runner claims work again.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_spend_refused', 'This is refused because a spending report counts only up to the runner''s daily cap, and not after a cap is reached or while a cap is not set. The report is recorded as refused, and each reader of the runner sees it.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-AGT01-01 (revision v0.27.4, DEC-459 (4))
     ('agent:agent_unattended', 'This is refused because an agent account does not run unattended until an approved text allows it. Register it without the unattended mark.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-AGT01-02 (revision v0.27.4, DEC-459 (2) and Q6)
     ('agent:request_own_grant', 'This is refused because a person never grants or declines a request that the same person raised.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- review of a1022cc16, H1 (Stephen 01:31 answers on H1)
     ('agent:not_request_party', 'This is refused because only the person who raised the request and the person the rule names see it.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-AGT01-01 (revision v0.27.6, DEC-468 A1 and A2)
     ('agent:account_not_current', 'This is refused because the agent account is retired or has no current credential.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('inference:agent_needs_god', 'A local AI job of an agent account runs only through a GOD act that the account holds.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-GOD03-01 (revision v0.29, DEC-427, DEC-507): the god: codes that a GOD act sets aside (god.ts GOD_SETTABLE_CODES)
     ('god:not_owner', 'Only the organization owner grants or revokes GOD.', 'It is not undone by this act. The organization owner, or a later GOD act, grants, revokes or hands over the role again; the installer''s owner recovery gives the installation an organization owner again.'),
     ('god:session_only', 'This act is done only in the organization owner''s signed-in browser session.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('god:not_corrector', 'Only the organization owner records a correction of a GOD record entry.', 'The correction is a new entry of the GOD record. It is never changed or deleted; a later correction cites it.'),
     ('god:not_answerable_changer', 'Only the organization owner gives an agent or service identity another answerable person.', 'The change is kept as written. The organization owner, or a later GOD act, gives the identity another answerable person.'),
     ('god:not_token_revoker', 'Only the direction token''s person and the organization owner revoke the token.', 'It cannot be undone: a revoked direction token stays revoked. The person who directs the agent makes a new token.'),
     ('god:direction_expiry_too_far', 'A direction token lasts at most 90 days from when it is made.', 'The token is revoked on the Organization screen, or it lapses at its expiry.')
$function$;
revoke execute on function god_rule_texts() from public, anon, authenticated, service_role;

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
    if not v_enabled then if not god_set_aside('sdd:profile_not_enabled', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:profile_not_enabled] This is refused because only a profile the organization owner has enabled is selected. Ask the organization owner to enable it. Detail: only a profile the organization owner has enabled can be selected' using errcode = 'P0001'; end if; end if;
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
grant execute on function select_project_profile(uuid, uuid, boolean, boolean, uuid, uuid) to service_role;
