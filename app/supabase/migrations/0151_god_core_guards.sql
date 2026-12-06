-- CyberOS SDD - schema v0, part 151: setting rules aside, the core's guards (T-GOD02-04b; revision v0.26.5, DEC-385, narrowed by
-- v0.26.6, DEC-389 to DEC-397, and v0.26.7, DEC-398, DEC-399, DEC-403; spec section 26 REQ-GOD-05 and REQ-GOD-11, AC-89; ADR-016
-- point 4; plan section 24 rows GOD-05 and 89). The number is provisional: it is taken as the next free one at merge (tasks section
-- 34). It depends on 0150 (god_set_aside, the not-a-rule codes, god_rule_texts) and redefines the functions below as the snapshot
-- holds them after 0150, signatures, attributes and grants unchanged (create or replace keeps each function's privileges).
--
-- The functions are the core's (the module declaration's core list; ADR-016 point 4: a function of no single module's entries, or of
-- the entries of more than one, and a trigger function shared by tables of more than one declaration, so forbid_change,
-- forbid_truncate and range_end_guard). Each raise is sorted by what it checks, never by its error name (DEC-385 S1):
--
-- a rule refusal      keeps its answer and is asked of god_set_aside with its code and the subject it is about, `if not
--                     god_set_aside(code, kind, id) then raise ... end if`: the codes declared before (core:not_owner,
--                     core:not_admitted, team:not_owner, module:*) keep their text where these guards raise them; a new core
--                     code's text is its declared sentence and remedy (god.ts GOD_CORE_CODES), then `Detail:` and the raise's
--                     former words, so a caller reading those still finds them. The status-form refusals carrying a declared code
--                     (end_admission, save_provider_key, remove_provider_key's not-admitted branch, set_member_keys) ask the same;
--                     remove_provider_key's uncoded `not_owner` stays as it was, still checked after a set-aside not-admitted.
-- not a rule          a record that does not exist, an input of the wrong shape or an internal invariant (a state a schema
--                     constraint or the act functions already make impossible): its code (core:record_missing, core:input_shape,
--                     core:invariant, or sdd: when the table it is about is SDD's) and declared sentence, then `:` and the former
--                     words. god_set_aside answers no for these (0150), so nothing here is ever let through by an act.
-- subjects            an operation's own subject (god.ts GOD_OPERATIONS); a function that is no operation, the installation; a row
--                     trigger, its table and the row's id (objects: its sha256), which fails closed for a row with no id. The
--                     trigger functions of no definer (forbid_change, forbid_truncate, range_end_guard, object_guard) run as the
--                     writer, who may not execute god_set_aside, so they ask it only when an act is set (cyberos.god_act).
-- TRUNCATE            names no single row, so forbid_truncate asks with no id, which god_set_aside always answers no.
-- the act functions   propose_god_act, approve_god_act, cancel_god_act, god_act_view, use_god_act, god_apply_act,
--                     god_run_operation, grant_god, revoke_god, god_subject_digest and create_direction_token (god.ts
--                     GOD_ACT_PATH_FUNCTIONS) never ask god_set_aside (revision v0.26.7, DEC-399; AC-89): an act that set one of
--                     their refusals aside would decide its own proposal, approval or use. Every refusal they raise themselves
--                     carries a god: code on the never list (god.ts GOD_NEVER_SET_ASIDE), a new one where no existing sentence
--                     states it: who may view, approve or cancel an act (god:not_act_party, answered not found as before), the
--                     act's state (god:act_not_proposed), its subject's staleness at proposal (god:subject_stale), who is granted
--                     GOD (god:holder_not_admitted, god:statement_not_for_person, god:identity_retired) and the direction token
--                     (god:direction_not_admitted, god:not_direction_maker, god:identity_retired, god:identity_unattended), each
--                     with `Detail:` and its former words where it had some. create_direction_token's two refusals no longer
--                     carry core:not_admitted and core:not_owner, which acts set aside elsewhere, and are no longer wrapped: one
--                     not admitted is refused [god:direction_not_admitted] (403); an admitted person who neither answers for the
--                     identity nor is S is answered ERR_NOT_FOUND as for an unknown or retired identity (ADR-016 point 3; v0.26.3,
--                     DEC-370), its code god:not_direction_maker in the message only, which errors.ts drops for a not-found answer.
--                     A check of a fact together with a rule is split (DEC-385 S1): a missing act, identity or user is
--                     core:record_missing, keeping the answer. Their input shapes stay core:input_shape; a refusal an operation
--                     returns through god_run_operation stays the operation's, and maintenance_guard's stays its own.
-- the never list      god_set_aside answers no for every code of god.ts GOD_NEVER_SET_ASIDE, as listed in it below, even when an
--                     applying act names one (none can: propose_god_act refuses each by name), credential_expired included: only
--                     the credential lookup raises it, outside the operations, so no declared operation answers it (DEC-403).
-- the owner's records  god_owner_record_kinds (0150) lists users, service_identities, service_credentials, org_admins and
--                     god_holders: while that interim block stands, god_run_operation refuses an act whose operation changes or
--                     deletes one of them, so the wraps of admit_user, end_admission, retire_service_identity and
--                     rotate_service_credential, and core:identity_retired, cannot be reached through the act path; they are
--                     tested with a fixture act. range_end_guard asks god_set_aside for none of these tables (god_holders,
--                     org_admins).
-- add_catalog_profile a value the profiles table could store is checked by a rule (REQ-GOD-05): the name and model id, a
--                     workstation's runtime, route class and estimate, the tier and the evaluation record each carry a core
--                     rule code, asked on the installation.
-- who is S             set_first_owner_email's closed step and users_kind_fixed decide who is or may become S: they raise
--                     god:not_owner with its `also not by a GOD act`, as the other who-is-S refusals do (DEC-370 B3, DEC-395),
--                     and are never set aside, since god_set_aside answers no for god:not_owner.
-- left to T-GOD02-04c every status-form refusal with no declared code, the core's and SDD's, is sorted in T-GOD02-04c (revision
--                     v0.26.7, DEC-398, DEC-403): of the functions this migration redefines, remove_provider_key's not_owner,
--                     end_admission's not-admitted, approver and evidence-reviewer and save_provider_key's
--                     member_keys_not_allowed stay as they were here.
-- unreachable wraps   god_run_started_by (called by record_export_run and record_mirror_parity, no GOD operation) and
--                     read_module_events are no operation's, so no act reaches their wraps; they are tested with a fixture act.
-- the module switch  module_write_allowed gains the set-aside branch ADR-014 point 4 asks for: a write module_record_guard
--                     refuses [module:<id>:off] goes through while a GOD act naming module:module_off applies, asked with the
--                     act's own subject as maintenance_guard asks (ADR-016 point 4; the trigger is per statement and names no
--                     row), whatever tables its operation writes; never a TRUNCATE. Its stale comment naming migration 0149 is
--                     corrected (PRG-2805).
-- god_rule_texts      every rule code a GOD act names, now with the new core codes (god.ts godRuleCodes, tested equal).
-- Without an applying act every refusal stays as it is (REQ-GOD-11): god_set_aside answers no outside an act applying in this
-- transaction.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the rule codes, with the core's new codes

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
    ('inference:identity_unattested', 'A job that needs an attested workstation never runs on an agent or service identity.', 'What the act lets through stays recorded; this act does not undo it.')
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_set_aside: no for every code of the never list (god.ts GOD_NEVER_SET_ASIDE; revision v0.26.7, DEC-399), as 0150 wrote it
-- otherwise; signatures and the revoked grants unchanged

create or replace function god_set_aside(p_code text, p_kind text, p_id text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_act uuid := try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
begin
  if v_act is null or p_code is null or p_kind is null or p_id is null
     or p_code in ('god:not_owner', 'god:statement_not_approved', 'god:god_record_append_only',
                   'god:standing_statement_missing', 'god:statement_stale', 'god:not_god_holder', 'god:direction_missing',
                   'god:act_not_usable', 'god:not_act_party', 'god:act_not_proposed', 'god:subject_stale', 'god:holder_not_admitted',
                   'god:statement_not_for_person', 'god:identity_retired', 'god:direction_not_admitted', 'god:not_direction_maker',
                   'god:identity_unattended', 'god:credential_expired')
     or exists (select 1 from god_not_a_rule_codes() n where n.code = p_code) then
    return false;
  end if;
  return exists (select 1 from god_acts a
                  where a.id = v_act and a.state = 'applying' and a.applying_txid = txid_current()
                    and p_code = any(a.rule_codes) and a.subject_kind = p_kind and a.subject_id = p_id);
end $$;

-- acceptance_blockers_unscoped
CREATE OR REPLACE FUNCTION public.acceptance_blockers_unscoped(p_submission uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_out jsonb; c text; v_verdict text; v_assessor uuid; v_undecided boolean; f record; a record;
        v_case text; v_at timestamptz; v_open boolean := false;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_out := submission_blockers(p_submission);
  -- 0102: asked only while the version is undecided, so an accepted version reads the same after a later change of roles
  v_undecided := not exists (select 1 from decisions d where d.submission_id = p_submission and d.gate = 2);
  v_case := team_case(s.package_id)->>'case';   -- 0126 (REQ-TEAM-02): the case now, the gate's
  foreach c in array revision_criteria(s.revision_id) loop
    select verdict, assessor_id, created_at into v_verdict, v_assessor, v_at from assessments where submission_id = p_submission and criterion_id = c order by version desc limit 1;
    if v_verdict is null then v_out := v_out || to_jsonb(format('criterion %s not yet assessed', c)); v_open := true;
    elsif v_verdict <> 'satisfied' then v_out := v_out || to_jsonb(format('criterion %s assessed as not satisfied', c));
    -- 0126 (REQ-TEAM-02, REQ-TEAM-04, ADR-013 point 3): the re-check by the case at the gate, while undecided, the designation read at
    -- the record's time. One person: the approver of that time. Two people: the evidence reviewer of that time, not the current approver.
    elsif v_case = 'one' then
      if v_undecided and v_assessor is distinct from approver_at(s.project_id, v_at) then
        v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c)); v_open := true;
      end if;
    elsif v_case = 'two' then
      if v_undecided and (v_assessor is distinct from evidence_reviewer_at(s.project_id, v_at) or is_current_approver(s.project_id, v_assessor)) then
        v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c)); v_open := true;
      end if;
    -- 0102 (REC-AUDIT-005 H8, REQ-ACC-07): record_assessment refuses the approver when an assessment is written; the approver may
    -- have been appointed since, so the same independence is asked again here, where the assessment is used
    elsif v_undecided and is_current_approver(s.project_id, v_assessor) then
      v_out := v_out || to_jsonb(format('criterion %s was assessed by the current approver; the evidence reviewer reassesses it (REQ-ACC-07)', c));
    -- 0126 (ADR-013 point 3): full separation's one fixed check, which no assessment record_assessment stores under it can fail
    elsif v_undecided and (v_assessor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = v_assessor)) then
      v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c));
    end if;
  end loop;
  -- 0126 (REQ-ACC-07, REQ-TEAM-04): two people with no designation, while an assessment is still to be recorded, the gate names S
  if v_case = 'two' and v_undecided and v_open and evidence_reviewer_at(s.project_id, now()) is null then
    v_out := v_out || to_jsonb('[team:no_evidence_reviewer] No evidence reviewer is designated for this project. The organization owner designates a current member other than the approver as the evidence reviewer.'::text);
  end if;
  for f in select fi.seq, fi.text from findings fi where fi.submission_id = p_submission and fi.severity = 'blocking' and finding_status(fi.id) = 'open' order by fi.seq loop
    v_out := v_out || to_jsonb(format('blocking finding F-%s open: %s', f.seq, left(f.text, 120)));
  end loop;
  for a in select ei.criterion_id, ei.object_sha256 from evidence_items ei
            where ei.submission_id = p_submission and ei.object_sha256 is not null
              and not exists (select 1 from object_bindings b where b.sha256 = ei.object_sha256 and b.project_id = s.project_id and b.tombstoned_at is null)
            order by ei.criterion_id, ei.object_sha256 loop
    v_out := v_out || to_jsonb(format('criterion %s evidence attachment %s is no longer bound to this project (tombstoned or missing)', a.criterion_id, left(a.object_sha256, 12)));
  end loop;
  return v_out;
end $function$;

-- counted_scope_runs
CREATE OR REPLACE FUNCTION public.counted_scope_runs(p_submission uuid, p_cited_run uuid DEFAULT NULL::uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_cited uuid; v_out uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_cited := p_cited_run;
  if v_cited is null then
    select try_uuid(d.generated_scope->>'run_manifest_id') into v_cited from decisions d where d.submission_id = s.id and d.gate = 2;
  end if;
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_out from run_manifests r
   where r.project_id = s.project_id
     and (r.id = v_cited
          or exists (select 1 from submission_runs sr where sr.submission_id = s.id and sr.run_manifest_id = r.id)
          or r.id = any(s.scope_runs)                                     -- fixed at submission (0081)
          or (s.scope_runs is null                                        -- versions submitted before 0081
              and same_commit(r.output_commit, s.output_ref) and r.created_at <= s.created_at
              and (r.created_by = s.submitter_id
                   or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = r.created_by))));
  return v_out;
end $function$;

-- scope_blockers
CREATE OR REPLACE FUNCTION public.scope_blockers(p_submission uuid, p_cited_run uuid DEFAULT NULL::uuid, p_counted uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_out jsonb := '[]'::jsonb; v_counted uuid[]; o record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_counted := coalesce(p_counted, counted_scope_runs(p_submission, p_cited_run));   -- once, or as the caller computed it (0082)
  for o in select r.id, r.created_at, task_scope_ok(r.task_scope) as readable from run_manifests r where r.id = any(v_counted) order by r.created_at, r.id loop
    if not o.readable then
      v_out := v_out || to_jsonb(format('run %s records a task scope that is not a list of task ids, so its scope cannot be checked: unreadable scope cannot satisfy acceptance (AC-29)', o.id));
    else
      v_out := v_out || coalesce((select jsonb_agg(to_jsonb(format('run %s worked on task %s, outside the approved revision''s tasks: out-of-scope work cannot satisfy acceptance (AC-29)', o.id, t)) order by t)
                                    from jsonb_array_elements_text(run_out_of_scope_tasks(o.id, s.revision_id)) t), '[]'::jsonb);
    end if;
  end loop;
  return v_out;
end $function$;

-- submission_blockers
CREATE OR REPLACE FUNCTION public.submission_blockers(p_submission uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s record; v_current uuid; v_content jsonb; v_out jsonb := '[]'::jsonb; c jsonb;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  select current_approved_revision into v_current from packages where id = s.package_id;
  select content into v_content from package_revisions where id = s.revision_id;
  if v_current is distinct from s.revision_id then
    v_out := v_out || to_jsonb('out of date: submitted against a revision that is not the package''s current approved revision'::text);
  end if;
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    v_out := v_out || to_jsonb('no accountable contributor declared (U-06, C-09)'::text);
  end if;
  for c in select * from jsonb_array_elements(coalesce(v_content->'criteria', '[]'::jsonb)) loop
    if not exists (select 1 from evidence_items e where e.submission_id = p_submission and e.criterion_id = c->>'id') then
      v_out := v_out || to_jsonb(format('criterion %s has no evidence', c->>'id'));
    elsif not exists (select 1 from evidence_items e where e.submission_id = p_submission and e.criterion_id = c->>'id' and e.result = 'pass') then
      v_out := v_out || to_jsonb(format('criterion %s has no passing evidence', c->>'id'));
    end if;
  end loop;
  return v_out;
end $function$;

-- project_team_case
CREATE OR REPLACE FUNCTION public.project_team_case(p_project uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  return team_case_of((select array_agg(distinct m.user_id order by m.user_id) from memberships m where m.project_id = p_project and m.effective_to is null));
end $function$;

-- proof_write_rule
CREATE OR REPLACE FUNCTION public.proof_write_rule(p_run uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_creator uuid; v_cases text[]; v_case text; v_sub uuid;
begin
  select project_id, created_by into v_project, v_creator from run_manifests where id = p_run;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  select array_agg(distinct team_case(s.package_id)->>'case'), (array_agg(s.id order by s.created_at desc, s.id))[1] into v_cases, v_sub
    from submission_runs sr join submissions s on s.id = sr.submission_id
   where sr.run_manifest_id = p_run
     and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
     and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2);
  if cardinality(v_cases) = 1 then v_case := v_cases[1];
  else v_case := project_team_case(v_project)->>'case'; v_sub := null;   -- none, or in different cases: the current members' case
  end if;
  return jsonb_build_object('case', v_case, 'submission', v_sub, 'refusal',
    case when v_case <> 'full' then team_actor_allowed(v_sub, p_actor, 'prove', p_run)   -- one and two people: the run's creator allowed
         when p_actor = v_creator then 'creator' end);                                     -- full separation as written
end $function$;

-- team_case
CREATE OR REPLACE FUNCTION public.team_case(p_package uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_created timestamptz; v_counted uuid[];
begin
  select project_id, created_at into v_project, v_created from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  select array_agg(distinct u order by u) into v_counted from (
    select m.user_id as u from memberships m where m.project_id = v_project and (m.effective_to is null or m.effective_to > v_created)
    union select c.human_id from contributions c join package_revisions r on r.id = c.revision_id where r.package_id = p_package
    union select d.human_id from submission_declarations d join submissions s on s.id = d.submission_id where s.package_id = p_package) x;
  return team_case_of(v_counted);
end $function$;

-- team_actor_allowed
CREATE OR REPLACE FUNCTION public.team_actor_allowed(p_submission uuid, p_actor uuid, p_act text, p_run uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_case text;
begin
  if p_act is null or p_act not in ('assess', 'prove') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: act must be assess or prove' using errcode = 'P0001'; end if;
  if p_submission is not null then   -- the case of the version's package
    select s.project_id, team_case(s.package_id)->>'case' into v_project, v_case from submissions s where s.id = p_submission;
  else                                -- no version: the case of the run's project's current members (record_proof's fallback)
    select project_id into v_project from run_manifests where id = p_run;
    if v_project is not null then v_case := project_team_case(v_project)->>'case'; end if;
  end if;
  if v_project is null then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if v_case = 'one' then              -- the current approver, with no designation; the run's creator allowed
    if is_current_approver(v_project, p_actor) then return null; end if;
    return case p_act when 'assess' then 'assessor_not_allowed' else 'proof_not_allowed' end;
  elsif v_case = 'two' then           -- the current evidence reviewer, never the approver; creator, submitter and declared humans allowed
    if evidence_reviewer_at(v_project, now()) is null then return 'no_evidence_reviewer'; end if;
    if is_current_evidence_reviewer(v_project, p_actor) and not is_current_approver(v_project, p_actor) then return null; end if;
    return case p_act when 'assess' then 'assessor_not_allowed' else 'proof_not_allowed' end;
  end if;
  return null;                        -- full separation: no team rule; the caller's own checks apply, as written
end $function$;

-- cloud_renew
CREATE OR REPLACE FUNCTION public.cloud_renew(p_job uuid, p_claim uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_user uuid;
begin
  perform maintenance_guard();
  select created_by into v_user from inference_jobs where id = p_job;
  if not found then raise exception 'ERR_STALE: [sdd:record_missing] The record named does not exist: lease not held' using errcode = 'P0001'; end if;
  perform job_renew(p_job, p_claim, null, v_user, 180);
  return jsonb_build_object('status', 'renewed', 'lease_seconds', 180);
end $function$;

-- settle_reservation
CREATE OR REPLACE FUNCTION public.settle_reservation(p_reservation uuid, p_final_status text, p_actual_usd numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  select r into v_resp from replay(p_request_id, 'settle_reservation', p_actor) r where r is not null; if found then return v_resp; end if;
  if p_final_status not in ('settled', 'released') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: final status must be settled or released' using errcode = 'P0001'; end if;
  perform 1 from org_policy where id = 1 for update;
  update allowance_reservations set status = p_final_status, amount_usd = case when p_final_status = 'settled' then coalesce(p_actual_usd, amount_usd) else 0 end
    where id = p_reservation and status = 'reserved';
  if not found then
    -- a reservation that does not exist, or one settled or released already: settled once, never twice (an internal invariant)
    if exists (select 1 from allowance_reservations where id = p_reservation) then
      raise exception 'ERR_NOT_FOUND: [sdd:invariant] This would break an internal invariant of the records, which no act changes: the reservation is settled or released already' using errcode = 'P0002';
    end if;
    raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002';
  end if;
  v_resp := jsonb_build_object('status', p_final_status, 'reservation_id', p_reservation);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'settle_reservation', p_actor, v_resp);
  return v_resp;
end $function$;

-- module_status
CREATE OR REPLACE FUNCTION public.module_status(p_module text)
 RETURNS TABLE(state text, since timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_default text; s module_switches;
begin
  v_default := case p_module when 'sdd' then 'on' when 'evolve' then 'off' end;   -- the defaults by absence (plan §22, ADR-014 point 2)
  if v_default is null then raise exception 'ERR_NOT_FOUND: [core:input_shape] An input is not of the shape the operation takes.' using errcode = 'P0002'; end if;
  select * into s from module_switches where module = p_module order by set_at desc, seq desc limit 1;
  if not found then return query select v_default, null::timestamptz; return; end if;
  return query select s.state, s.set_at;
end $function$;

-- attestation_listing
CREATE OR REPLACE FUNCTION public.attestation_listing(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object('attestations', coalesce((select jsonb_agg(jsonb_build_object(
      'attestation_id', a.id, 'device_id', d.id, 'device_name', d.name, 'owner_id', d.user_id, 'owner_email', o.email,
      'runtime', a.runtime, 'config_sha256', a.config_sha256, 'attested_at', a.attested_at,
      'expires_at', attestation_ends_at(a.attested_at, a.expires_at),
      'state', case when a.revoked_at is not null then 'revoked'
                    when a.superseded_at is not null then 'superseded'
                    when current_attestation(a.device_id)->>'id' = a.id::text then 'current'
                    else 'expired' end,
      'revoked_at', a.revoked_at, 'revoked_by', a.revoked_by, 'revoked_by_email', r.email)
    order by a.attested_at desc, a.id)
    from device_attestations a join devices d on d.id = a.device_id join users o on o.id = d.user_id left join users r on r.id = a.revoked_by), '[]'::jsonb));
end $function$;

-- bootstrap_load_view
CREATE OR REPLACE FUNCTION public.bootstrap_load_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v jsonb;
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner sees the seed load' using errcode = 'P0001'; end if; end if;
  select jsonb_build_object('loaded', true, 'bundle_sha256', l.bundle_sha256, 'source_commit', l.source_commit, 'project', p.name,
                            'rows', l.result->'rows', 'loaded_at', l.loaded_at, 'loaded_by', u.email)
    into v from bootstrap_loads l join projects p on p.id = l.project_id join users u on u.id = l.loaded_by limit 1;
  return coalesce(v, jsonb_build_object('loaded', false));
end $function$;

-- org_admin_view
CREATE OR REPLACE FUNCTION public.org_admin_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)
                         from users u where u.kind = 'person' and u.admitted_at is null), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'admitted_at', u.admitted_at,
                         'is_god', is_current_god(u.id), 'is_org_admin', is_org_admin(u.id)) order by u.email)
                       from users u where u.kind = 'person' and u.admitted_at is not null), '[]'::jsonb),
    -- the service identities (0147, REQ-GOD-01, REQ-GOD-02): each an agent, with the person who answers for it, its unattended mark,
    -- its current credential's expiry and whether it holds GOD; a retired one is listed with when it was retired
    'identities', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'kind', 'agent',
                         'answerable_email', (select email from users where id = s.answerable_user_id), 'unattended', s.unattended,
                         'created_at', s.created_at, 'retired_at', s.retired_at,
                         'credential_expires_at', (select c.expires_at from service_credentials c where c.identity = s.user_id and c.ended_at is null),
                         'is_god', is_current_god(s.user_id),
                         'standing_statement_sha256', (select g.standing_statement_sha256 from god_holders g where g.user_id = s.user_id and g.effective_to is null))
                         order by s.retired_at nulls first, s.name, s.user_id)
                       from service_identities s), '[]'::jsonb),
    -- the projects are SDD's records: read only while SDD is on (0144, review round 2, L3); pending and users are the core's
    'projects', case when module_state('sdd') = 'on' then coalesce((select jsonb_agg(jsonb_build_object('project_id', p.id, 'name', p.name,
                         'approver', (select jsonb_build_object('user_id', a.user_id, 'email', u.email) from approver_assignments a join users u on u.id = a.user_id
                                       where a.project_id = p.id and a.effective_to is null limit 1),
                         'evidence_reviewer', current_evidence_reviewer(p.id),
                         'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email)
                                     from memberships m join users u on u.id = m.user_id where m.project_id = p.id and m.effective_to is null), '[]'::jsonb),
                         -- 0129 (REQ-TEAM-09): the current members' case and each higher-case package by identifier and reason, never its title
                         'team', (select jsonb_build_object('counted', jsonb_array_length(c->'counted'), 'case', c->>'case',
                                    'full_separation_required', c->'full_separation_required',
                                    'packages', coalesce((select jsonb_agg(e.h - 'title' order by e.n) from jsonb_array_elements(team_higher_packages(p.id)) with ordinality e(h, n)), '[]'::jsonb))
                                  from project_team_case(p.id) c))
                         order by p.created_at, p.id) from projects p), '[]'::jsonb) else '[]'::jsonb end);
end $function$;

-- owner_recovery_view
CREATE OR REPLACE FUNCTION public.owner_recovery_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v jsonb;
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  select jsonb_build_object('pending', true, 'decision_id', p.decision_id, 'email', p.email, 'started_at', p.started_at, 'expires_at', p.expires_at,
           'operator', d.operator, 'reason', d.reason) into v
  from owner_recovery_pending() p join installation_decisions d on d.id = p.decision_id;
  return coalesce(v, jsonb_build_object('pending', false));
end $function$;

-- profile_catalog_view
CREATE OR REPLACE FUNCTION public.profile_catalog_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'conditions', profile_conditions(), 'conditions_sha256', encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex'),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('profile_id', p.id, 'name', p.name, 'runtime', p.runtime, 'route_class', p.route_class,
                  'model_id', p.model_id, 'paid', p.paid, 'enabled', p.enabled,
                  'last_enabled', (select jsonb_build_object('at', e.decided_at, 'by', u.email, 'conditions_sha256', e.conditions_sha256)
                                   from profile_enablements e join users u on u.id = e.actor_id
                                   where e.profile_id = p.id and e.enabled order by e.decided_at desc limit 1))
                  order by p.name) from profiles p), '[]'::jsonb));
end $function$;

-- provider_keys_admin_view
CREATE OR REPLACE FUNCTION public.provider_keys_admin_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'statement', member_keys_statement(), 'statement_sha256', encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('profile_id', p.id, 'name', p.name, 'provider', profile_key_provider(p.id), 'enabled', p.enabled,
        'organization_key', provider_key_slot(p.id, 'organization', null),
        'member_keys', jsonb_build_object('allowed', member_keys_allowed(p.id),
          'last', (select jsonb_build_object('method', d.method, 'at', d.decided_at, 'by', d.email) from installation_decisions d
                    where d.profile_id = p.id order by d.decided_at desc, d.id desc limit 1)),
        'member_slots', coalesce((select jsonb_agg(jsonb_build_object('user_id', k.owner_user, 'email', u.email, 'state', k.state, 'saved_at', k.saved_at) order by u.email)
          from provider_keys k join users u on u.id = k.owner_user where k.profile_id = p.id and k.owner_kind = 'member'), '[]'::jsonb))
      order by p.name) from profiles p where profile_key_provider(p.id) is not null), '[]'::jsonb));
end $function$;

-- recovery_imports_view
CREATE OR REPLACE FUNCTION public.recovery_imports_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object('imports', coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
    select jsonb_build_object('import_id', i.id, 'project_id', i.project_id, 'project', p.name, 'export_id', i.export_id, 'provenance', i.provenance,
             'origin', i.origin, 'complete', i.complete, 'records', i.summary -> 'records', 'events', i.summary -> 'events',
             'attachments', i.summary -> 'attachments', 'actors', i.summary -> 'actors', 'imported_by', u.email, 'created_at', i.created_at) x
      from recovery_imports i join projects p on p.id = i.project_id join users u on u.id = i.imported_by
     order by i.created_at desc limit 50) s), '[]'::jsonb));
end $function$;

-- separation_view
CREATE OR REPLACE FUNCTION public.separation_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- 0132 (review L-2): S's test as set_full_separation asks it, admission included
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    if not god_set_aside('team:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001'; end if;
  end if;
  return jsonb_build_object(
    'required', coalesce((select required from separation_settings order by effective_from desc limit 1), false),
    'history', coalesce((select jsonb_agg(jsonb_build_object('required', h.required, 'effective_from', h.effective_from, 'set_by', u.email) order by h.effective_from desc)
                         from separation_settings h join users u on u.id = h.set_by), '[]'::jsonb));
end $function$;

-- maintenance_view
CREATE OR REPLACE FUNCTION public.maintenance_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v jsonb; v_admitted boolean; v_admin boolean;
begin
  select admitted_at is not null into v_admitted from users where id = p_actor;
  if not found then raise exception 'ERR_FORBIDDEN: [core:record_missing] The record named does not exist.' using errcode = 'P0001'; end if;
  v_admin := is_org_admin(p_actor);
  select jsonb_build_object('active', true, 'window_id', w.id, 'started_at', w.started_at)
         || case when v_admitted then jsonb_build_object('reason', w.reason) else '{}'::jsonb end
         || case when v_admin then jsonb_build_object('started_by', u.email) else '{}'::jsonb end
    into v from maintenance_windows w join users u on u.id = w.started_by where w.ended_at is null;
  v := coalesce(v, jsonb_build_object('active', false));
  if v_admin then
    v := v || jsonb_build_object('history', coalesce((
      select jsonb_agg(jsonb_build_object('window_id', h.id, 'reason', h.reason, 'started_at', h.started_at, 'started_by', su.email,
                                          'ended_at', h.ended_at, 'ended_by', eu.email, 'end_reason', h.end_reason) order by h.started_at desc)
      from (select * from maintenance_windows order by started_at desc limit 20) h
      join users su on su.id = h.started_by left join users eu on eu.id = h.ended_by), '[]'::jsonb));
  end if;
  return v;
end $function$;

-- god_entries_for_project
CREATE OR REPLACE FUNCTION public.god_entries_for_project(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_actor is null or p_project is null or not (is_current_member(p_project, p_actor) or is_current_god(p_actor)) then
    if not god_set_aside('core:not_project_reader', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [core:not_project_reader] This is refused because only a current member of the project or a GOD holder reads the project''s entries in the GOD record. Ask the organization owner to add you to the project.' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160), as every project read
  end if;
  return jsonb_build_object('project_id', p_project,
    'entries', coalesce((select jsonb_agg(god_entry_json(g) order by g.seq) from god_record g where god_entry_project(g) = p_project), '[]'::jsonb));
end $function$;

-- add_catalog_profile
CREATE OR REPLACE FUNCTION public.add_catalog_profile(p_name text, p_runtime text, p_route_class text, p_model_id text, p_model_digest text, p_tier text, p_evaluation_ref text, p_evaluation_sha256 text, p_evaluated_at timestamp with time zone, p_adapter text, p_endpoint text, p_est_cost_usd numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_catalog_profile', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner adds a catalog entry (U-04)' using errcode = 'P0001'; end if; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_model_id), '') = '' then
    if not god_set_aside('core:catalog_entry_incomplete', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:catalog_entry_incomplete] This is refused because a catalog entry is added only with a name and a model id. Give both. Detail: a catalog entry needs a name and a model id' using errcode = 'P0001'; end if; end if;
  if p_adapter is not null or p_endpoint is not null then   -- REQ-KEY-11: the adapter, and an HTTPS endpoint on its provider's host (0114)
    if p_route_class is distinct from 'cloud' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: only a cloud profile names an adapter and an endpoint' using errcode = 'P0001'; end if;
    if cloud_adapter_host(p_adapter) is null then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: adapter_unknown: a cloud profile names an adapter of the registry' using errcode = 'P0001'; end if;
    if p_endpoint is null or p_endpoint !~ '^https://' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: endpoint_not_https: a cloud endpoint is https://' using errcode = 'P0001'; end if;
    if length(p_endpoint) > 500 or substring(p_endpoint from '^https://([^/?#]*)') is distinct from cloud_adapter_host(p_adapter) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: endpoint_wrong_host: the endpoint''s host must be %', cloud_adapter_host(p_adapter) using errcode = 'P0001'; end if;
    if p_runtime is distinct from 'cloud:' || p_adapter then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a cloud profile''s runtime is cloud:<adapter>' using errcode = 'P0001'; end if;
    -- DEC-318 (REQ-AI-07): what each request on the organization's key reserves against the shared cap; NaN and overflow refused
    if p_est_cost_usd is null or not (round(p_est_cost_usd, 4) > 0 and round(p_est_cost_usd, 4) < 100000000) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: estimate_required: a cloud profile needs its estimated cost per request in USD, above zero (DEC-318)' using errcode = 'P0001'; end if;
  else   -- a workstation entry, as 0100
    if p_runtime is null or p_runtime not in ('lmstudio', 'ollama') then
      if not god_set_aside('core:workstation_runtime', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:workstation_runtime] This is refused because a workstation profile runs on lmstudio or ollama. Choose one of them, or name a cloud adapter and its endpoint. Detail: runtime must be lmstudio or ollama for a workstation profile (a cloud profile names its adapter and endpoint)' using errcode = 'P0001'; end if; end if;
    if p_route_class is distinct from 'local' then
      if not god_set_aside('core:workstation_route_local', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:workstation_route_local] This is refused because a workstation profile''s route class is local. Choose the local route class. Detail: route class must be local for a workstation runtime' using errcode = 'P0001'; end if; end if;
    if p_est_cost_usd is not null then
      if not god_set_aside('core:estimate_not_cloud', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:estimate_not_cloud] This is refused because only a cloud profile takes an estimated cost per request. Leave the estimate empty for a workstation profile. Detail: estimate_not_cloud: only a cloud profile takes an estimated cost per request' using errcode = 'P0001'; end if; end if;
  end if;
  if p_tier is null or p_tier not in ('T1', 'T2') then   -- DEC-019: T2 for protected content, T1 for synthetic fixtures; T0 never, T3 reserved
    if not god_set_aside('core:tier_not_allowed', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:tier_not_allowed] This is refused because a profile''s tier is T1 or T2: T2 for protected content, T1 for synthetic fixtures. Choose T1 or T2. Detail: tier must be T1 or T2 (DEC-019)' using errcode = 'P0001'; end if; end if;
  if p_evaluation_sha256 is not null and p_evaluation_sha256 !~ '^[0-9a-f]{64}$' then   -- a value profiles cannot store (review round 2, L-c)
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the evaluation SHA-256 is 64 lowercase hexadecimal characters' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_evaluation_ref), '') = '' or p_evaluation_sha256 is null or p_evaluated_at is null then
    if not god_set_aside('core:evaluation_missing', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:evaluation_missing] This is refused because a profile is added and enabled only with its evaluation record: the report path, its SHA-256 and the evaluation date. Add the catalog entry with its evaluation; a profile already in the catalog without one is added again under a new name. Detail: a catalog entry needs its evaluation record: report path, its SHA-256 and the evaluation date (REQ-AI-03, AC-06)' using errcode = 'P0001'; end if; end if;
  if exists (select 1 from profiles where name = p_name) then raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: a profile with this name exists' using errcode = 'P0001'; end if;
  begin
    insert into profiles (name, runtime, route_class, model_id, model_digest, tier, evaluation_ref, evaluation_sha256, evaluated_at, adapter, endpoint,
                          paid, est_cost_usd, created_by)
      values (p_name, p_runtime, p_route_class, p_model_id, p_model_digest, p_tier, p_evaluation_ref, p_evaluation_sha256, p_evaluated_at, p_adapter, p_endpoint,
              p_adapter is not null, coalesce(round(p_est_cost_usd, 4), 0), p_actor)
      returning id into v_id;
  exception when unique_violation then   -- a concurrent add of the same name
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: a profile with this name exists' using errcode = 'P0001';
  end;
  v_resp := jsonb_build_object('status', 'added', 'profile_id', v_id, 'enabled', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_catalog_profile', p_actor, v_resp);
  return v_resp;
end $function$;

-- set_profile_enabled
CREATE OR REPLACE FUNCTION public.set_profile_enabled(p_profile uuid, p_enabled boolean, p_conditions_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev boolean; v_text text := profile_conditions(); v_sha text := encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex');
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_profile_enabled', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'profiles', p_profile) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner enables or disables a profile (REQ-AI-01)' using errcode = 'P0001'; end if; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: enabled must be true or false' using errcode = 'P0001'; end if;
  select enabled into v_prev from profiles where id = p_profile for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such profile' using errcode = 'P0001'; end if;
  if p_enabled and exists (select 1 from profiles where id = p_profile and evaluation_sha256 is null) then
    if not god_set_aside('core:evaluation_missing', 'profiles', p_profile) then raise exception 'ERR_UNPROCESSABLE: [core:evaluation_missing] This is refused because a profile is added and enabled only with its evaluation record: the report path, its SHA-256 and the evaluation date. Add the catalog entry with its evaluation; a profile already in the catalog without one is added again under a new name. Detail: this profile has no evaluation record; add it to the catalog with its evaluation (REQ-AI-03, AC-06)' using errcode = 'P0001'; end if;
  end if;
  if p_enabled and p_conditions_sha256 is distinct from v_sha then
    if not god_set_aside('core:conditions_not_confirmed', 'profiles', p_profile) then raise exception 'ERR_UNPROCESSABLE: [core:conditions_not_confirmed] This is refused because a profile is enabled only once the provider conditions are confirmed as currently shown. Reload the page and confirm them. Detail: confirm the D-022 conditions as currently shown (no provider training, retention of 30 days or less) to enable a profile; reload the page if they changed' using errcode = 'P0001'; end if;
  end if;
  if v_prev = p_enabled then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'enabled', p_enabled);
  else
    perform set_config('sdd.profile_enable', 'on', true);   -- profile_enable_guard lets this update through
    update profiles set enabled = p_enabled where id = p_profile;
    perform set_config('sdd.profile_enable', '', true);
    -- REQ-AI-13: its queued requests end refused now (0105); SDD's requests, so only while SDD is on (0144). The state is read
    -- under the switch's shared lock (review round 2, H1), as the record-kind guard reads it, so a switch cannot land between
    -- this read and expire_jobs's write
    if not p_enabled then
      perform pg_advisory_xact_lock_shared(hashtextextended('module:switch', 0));
      if module_state('sdd') = 'on' then perform expire_jobs(); end if;
    end if;
    insert into profile_enablements (profile_id, enabled, conditions, conditions_sha256, actor_id, request_id)
      values (p_profile, p_enabled, case when p_enabled then v_text end,
              case when p_enabled then v_sha end, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', case when p_enabled then 'enabled' else 'disabled' end, 'profile_id', p_profile, 'enabled', p_enabled,
                                 'conditions_sha256', case when p_enabled then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_profile_enabled', p_actor, v_resp);
  return v_resp;
end $function$;

-- save_provider_key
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
  if p_owner_kind = 'member' and not member_keys_allowed(p_profile) then
    return jsonb_build_object('status', 'refused', 'reason', 'member_keys_not_allowed');   -- REQ-KEY-02: nothing stored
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

-- remove_provider_key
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
  -- 0147, M3: not the key's owner stays uncoded (T-GOD02-04); not admitted is core:not_admitted, set aside only by an act naming
  -- it, and the owner check still applies after it
  if not v_ok then
    if (p_actor is null or not is_admitted(p_actor)) and not god_set_aside('core:not_admitted', 'profiles', p_profile) then
      return jsonb_build_object('status', 'refused', 'reason', 'core:not_admitted');
    end if;
    if not coalesce(case when p_owner_kind = 'organization' then is_org_admin(p_actor) when p_cause = 'removed_by_owner' then p_owner_user = p_actor
                         else is_org_admin(p_actor) end, false) then
      return jsonb_build_object('status', 'refused', 'reason', 'not_owner');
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

-- reset_provider_keys
CREATE OR REPLACE FUNCTION public.reset_provider_keys(p_cause text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer;
begin
  perform maintenance_guard();
  if p_cause is null or p_cause not in ('kek_unavailable', 'restored') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the reset cause is kek_unavailable or restored' using errcode = 'P0001';
  end if;
  n := drop_provider_keys(array(select id from provider_keys order by id for update), p_cause, null, p_request_id);
  return jsonb_build_object('status', 'reset', 'cause', p_cause, 'removed', n);
end $function$;

-- set_member_keys
CREATE OR REPLACE FUNCTION public.set_member_keys(p_profile uuid, p_allowed boolean, p_statement_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_email text; v_sha text := encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'); v_removed integer := 0; v_decision uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_member_keys', p_actor); if v_resp is not null then return v_resp; end if;
  if (p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor)) and not god_set_aside('core:not_owner', 'profiles', p_profile) then
    return jsonb_build_object('status', 'refused', 'reason', 'core:not_owner');   -- REQ-KEY-02: S only; nothing recorded (0147, M3)
  end if;
  if p_allowed is null then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: allowed must be true or false' using errcode = 'P0001'; end if;
  perform 1 from profiles where id = p_profile for update;   -- one decision at a time per profile
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such profile' using errcode = 'P0001'; end if;
  if profile_key_provider(p_profile) is null then   -- a decision installation_decisions could store (review round 2, M-1)
    if not god_set_aside('core:member_keys_cloud_only', 'profiles', p_profile) then raise exception 'ERR_UNPROCESSABLE: [core:member_keys_cloud_only] This is refused because members'' own keys are allowed only for a cloud profile. Choose a cloud profile. Detail: member keys are for a cloud profile of the catalog (REQ-KEY-01)' using errcode = 'P0001'; end if;
  end if;
  if p_allowed and p_statement_sha256 is distinct from v_sha then
    if not god_set_aside('core:statement_not_confirmed', 'profiles', p_profile) then raise exception 'ERR_UNPROCESSABLE: [core:statement_not_confirmed] This is refused because members'' own keys are allowed only once the statement about their provider accounts is confirmed as currently shown. Reload the page and confirm it. Detail: confirm the statement about members'' own provider accounts as currently shown; reload the page if it changed' using errcode = 'P0001'; end if;
  end if;
  if member_keys_allowed(p_profile) = p_allowed then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'allowed', p_allowed);
  else
    select email into v_email from users where id = p_actor;
    insert into installation_decisions (method, actor_id, email, request_id, profile_id, statement_sha256)
      values (case when p_allowed then 'member-keys-allowed' else 'member-keys-withdrawn' end, p_actor, v_email, p_request_id, p_profile,
              case when p_allowed then v_sha end) returning id into v_decision;
    if not p_allowed then   -- DEC-300: withdrawal removes every member key of the profile, in this transaction
      v_removed := drop_provider_keys(array(select id from provider_keys where profile_id = p_profile and owner_kind = 'member' order by id for update),
                                      'withdrawn', p_actor, p_request_id);
    end if;
    v_resp := jsonb_build_object('status', case when p_allowed then 'allowed' else 'withdrawn' end, 'profile_id', p_profile, 'allowed', p_allowed,
                                 'decision_id', v_decision, 'removed', v_removed, 'statement_sha256', case when p_allowed then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_member_keys', p_actor, v_resp);
  return v_resp;
end $function$;

-- admit_user
CREATE OR REPLACE FUNCTION public.admit_user(p_user uuid, p_email text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'admit_user', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'users', p_user) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  -- a service identity is never admitted: to admission it is no person at all (DEC-160: not found, uncoded)
  if exists (select 1 from users where id = p_user and kind = 'service') then raise exception 'ERR_NOT_FOUND: [core:invariant] This would break an internal invariant of the records, which no act changes.' using errcode = 'P0002'; end if;
  insert into users (id, email, admitted_at, admitted_by) values (p_user, p_email, now(), p_actor)
    on conflict (id) do update set admitted_at = coalesce(users.admitted_at, now()), admitted_by = coalesce(users.admitted_by, excluded.admitted_by);
  v_resp := jsonb_build_object('status', 'admitted', 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'admit_user', p_actor, v_resp);
  return v_resp;
end $function$;

-- end_admission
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

-- register_service_identity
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
  if not exists (select 1 from users where id = p_answerable and kind = 'person' and admitted_at is not null) then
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

-- retire_service_identity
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
    if not god_set_aside('core:not_owner', 'service_identities', p_identity) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  select * into s from service_identities where user_id = p_identity for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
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

-- rotate_service_credential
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
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if s.retired_at is not null then if not god_set_aside('core:identity_retired', 'service_identities', p_identity) then raise exception 'ERR_UNPROCESSABLE: [core:identity_retired] This is refused because this agent or service identity is retired, and a retired identity is never used again. Register a new identity instead. Detail: this service identity is retired' using errcode = 'P0001'; end if; end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the credential needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_credential_sha256 is null or p_credential_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the credential digest must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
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

-- create_direction_token
CREATE OR REPLACE FUNCTION public.create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamp with time zone, p_token_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s service_identities; v_id uuid;
begin
  v_resp := replay(p_request_id, 'create_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
  -- its own refusals carry god: codes never set aside, and it asks no god_set_aside (revision v0.26.7, DEC-399)
  if p_actor is null or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:direction_not_admitted] Only an admitted person makes a direction token.' using errcode = 'P0001';
  end if;
  select * into s from service_identities where user_id = p_identity for share;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if s.retired_at is not null then
    raise exception 'ERR_NOT_FOUND: [god:identity_retired] This agent or service identity is retired: it is not granted GOD, and no direction token is made for it.' using errcode = 'P0002';
  end if;
  -- the person who answers for the identity, or S (review round 1, M4; settled by DEC-370 B5). Anyone else is answered as for an
  -- unknown or retired identity, ERR_NOT_FOUND, so the answer does not disclose that the identity exists (ADR-016 point 3; v0.26.3,
  -- DEC-370): the code is in the message only, which errors.ts drops for a not-found answer (revision v0.26.7, reading 6)
  if p_actor is distinct from s.answerable_user_id and not is_org_admin(p_actor) then
    raise exception 'ERR_NOT_FOUND: [god:not_direction_maker] Only the organization owner, or the person who answers for the identity, makes its direction tokens.' using errcode = 'P0002';
  end if;
  if s.unattended then
    raise exception 'ERR_UNPROCESSABLE: [god:identity_unattended] An agent or service identity that runs unattended takes no direction token: no person directs its sessions.' using errcode = 'P0001';
  end if;
  if p_session_id is null or p_session_id !~ '^[A-Za-z0-9._:-]{1,200}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the session: 1 to 200 letters, digits, dots, colons, underscores or hyphens' using errcode = 'P0001';
  end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the direction token needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_token_sha256 is null or p_token_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the token fingerprint must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id)
    values (p_token_sha256, p_identity, p_actor, p_session_id, p_expires_at, p_request_id) returning id into v_id;
  v_resp := jsonb_build_object('status', 'created', 'token_id', v_id, 'identity_id', p_identity, 'session_id', p_session_id, 'expires_at', p_expires_at);
  perform god_log_and_return(p_request_id, 'create_direction_token', p_actor, v_resp);   -- the digest only in this call's answer
  return v_resp || jsonb_build_object('token_sha256', p_token_sha256);
end $function$;

-- users_kind_fixed
CREATE OR REPLACE FUNCTION public.users_kind_fixed()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  -- who is S, never set aside (DEC-370 B3, DEC-395): god:not_owner, which god_set_aside always answers no
  if new.kind is distinct from old.kind then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] A person never becomes an agent or service identity, nor an identity a person, also not by a GOD act.' using errcode = 'P0001';
  end if;
  return new;
end $function$;

-- set_first_owner_email
CREATE OR REPLACE FUNCTION public.set_first_owner_email(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_prev text;
begin
  perform maintenance_guard();
  if length(v_email) > 320 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: first owner email must be one address (name@domain)' using errcode = 'P0001';
  end if;
  lock table installation_settings in exclusive mode;   -- the same lock as first_owner: no change while a first sign-in decides
  select first_owner_email into v_prev from installation_settings where id = 1;
  if v_prev is not distinct from v_email then
    return jsonb_build_object('status', 'unchanged', 'first_owner_email', v_email);
  end if;
  -- closed for good once any S has ever existed (also one from before this migration, with no decision row: review low 4); who is
  -- S, never set aside (DEC-370 B3, DEC-395): god:not_owner, which god_set_aside always answers no
  if exists (select 1 from org_admins) or exists (select 1 from installation_decisions where method = 'first-owner') then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] The first-owner step is closed once an organization owner exists or has existed, also not by a GOD act.' using errcode = 'P0001';
  end if;
  insert into installation_settings (id, first_owner_email, updated_at) values (1, v_email, now())
    on conflict (id) do update set first_owner_email = excluded.first_owner_email, updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'set', 'first_owner_email', v_email);
end $function$;

-- record_mail_verification
CREATE OR REPLACE FUNCTION public.record_mail_verification(p_host text, p_port integer, p_user text, p_sender text, p_digest text, p_salt text, p_params jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_at timestamptz := now();
begin
  perform maintenance_guard();
  if p_params is null or jsonb_typeof(p_params) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the digest parameters must be an object' using errcode = 'P0001';
  end if;
  insert into installation_settings (id, mail_host, mail_port, mail_user, mail_sender, mail_digest, mail_salt, mail_digest_params, mail_verified_at, mail_state, mail_state_at, updated_at)
    values (1, p_host, p_port, p_user, p_sender, p_digest, p_salt, p_params, v_at, null, null, v_at)
    on conflict (id) do update set mail_host = excluded.mail_host, mail_port = excluded.mail_port, mail_user = excluded.mail_user,
      mail_sender = excluded.mail_sender, mail_digest = excluded.mail_digest, mail_salt = excluded.mail_salt,
      mail_digest_params = excluded.mail_digest_params, mail_verified_at = excluded.mail_verified_at, mail_state = null, mail_state_at = null,
      updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'verified', 'verified_at', v_at);
end $function$;

-- set_maintenance
CREATE OR REPLACE FUNCTION public.set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; w maintenance_windows; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] only the organization owner starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if; end if;
  v_resp := replay(p_request_id, 'set_maintenance', p_actor); if v_resp is not null then return v_resp; end if;
  if p_active is null then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: active must be true or false' using errcode = 'P0001'; end if;
  if p_active and v_reason is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a reason is required; it is shown to every user' using errcode = 'P0001';
  end if;
  lock table maintenance_windows in exclusive mode;
  select * into w from maintenance_windows where ended_at is null;
  if p_active then
    if found then
      v_resp := jsonb_build_object('status', 'unchanged', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at);
    else
      insert into maintenance_windows (reason, started_by) values (v_reason, p_actor) returning * into w;
      v_resp := jsonb_build_object('status', 'set', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at, 'started_by', w.started_by);
    end if;
  elsif not found then
    v_resp := jsonb_build_object('status', 'unchanged', 'active', false);
  else
    update maintenance_windows set ended_at = now(), ended_by = p_actor, end_reason = v_reason where id = w.id returning * into w;
    v_resp := jsonb_build_object('status', 'cleared', 'active', false, 'window_id', w.id, 'ended_at', w.ended_at, 'ended_by', w.ended_by);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_maintenance', p_actor, v_resp);
  return v_resp;
end $function$;

-- set_module_state
CREATE OR REPLACE FUNCTION public.set_module_state(p_module text, p_state text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_current text; s module_switches;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_module_state', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    if not god_set_aside('module:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [module:not_owner] Only the organization owner switches a module on or off.' using errcode = 'P0001'; end if;
  end if;
  if p_state is null or p_state not in ('on', 'off') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: state must be on or off' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module:switch', 0));
  v_current := module_state(p_module);   -- under the lock; ERR_NOT_FOUND for a module that is not switchable
  if v_current = p_state then
    return jsonb_build_object('status', 'unchanged', 'module', p_module, 'state', p_state);   -- writes nothing
  end if;
  insert into module_switches (module, state, set_by, request_id) values (p_module, p_state, p_actor, p_request_id) returning * into s;
  perform publish_event('core', 'module_switched', p_actor, s.id, module_record_sha256(s));   -- the core's event (0145, ADR-015 point 2)
  return log_and_return(p_request_id, 'set_module_state', p_actor,
    jsonb_build_object('status', 'set', 'module', s.module, 'state', s.state, 'set_at', s.set_at));
end $function$;

-- read_module_events
CREATE OR REPLACE FUNCTION public.read_module_events(p_reader text, p_after bigint, p_limit integer)
 RETURNS TABLE(seq bigint, module text, kind text, occurred_at timestamp with time zone, actor_id uuid, subject_id uuid, record_sha256 text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare v_modules text[]; v_reader_state text;
begin
  select array_agg(r.module order by r.module) into v_modules from module_stream_readers() r where r.reader = p_reader;
  if v_modules is null then
    if not god_set_aside('module:stream_not_permitted', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [module:stream_not_permitted] The module declaration permits this reader to read no module''s events.' using errcode = 'P0001'; end if;
  end if;
  -- a reader that is a switchable module reads nothing while it is off (review round 2, L7): module_state decides, and a reader
  -- the state function does not know (ERR_NOT_FOUND) is not switchable, so never off
  begin v_reader_state := module_state(p_reader); exception when no_data_found then v_reader_state := null; end;
  if v_reader_state = 'off' then
    if not god_set_aside('module:module_off', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [module:%:off] this module is off on this installation; the organization owner switches it on, on the Organization screen''s Modules tab', p_reader
      using errcode = 'P0001'; end if;
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: limit must be 1 to 1000' using errcode = 'P0001';
  end if;
  return query
    select e.seq, e.module, e.kind, e.occurred_at, e.actor_id, e.subject_id, e.record_sha256
      from module_events e where e.module = any(v_modules) and e.seq > coalesce(p_after, 0) order by e.seq limit p_limit;
end $function$;

-- publish_event
CREATE OR REPLACE FUNCTION public.publish_event(p_module text, p_kind text, p_actor uuid, p_subject uuid, p_sha text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_seq bigint;
begin
  if not exists (select 1 from module_event_kinds() e where e.module = p_module and e.kind = p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: the module declaration lists no event kind % for module %', p_kind, p_module using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module:events', 0));   -- held to commit: seq order is commit order
  -- a switchable module that is off publishes nothing, also for a declared core writer's change (REQ-MOD-04, REQ-MOD-07); read
  -- after the stream's lock (review round 2, H1), so no event of a module lands after its module_switched(off): the switch appends
  -- that event under the same lock, and a writer of the module's records holds the switch's shared lock (0144) until it commits
  if p_module <> 'core' and module_state(p_module) = 'off' then return null; end if;
  select coalesce(max(e.seq), 0) + 1 into v_seq from module_events e;
  insert into module_events (seq, module, kind, actor_id, subject_id, record_sha256) values (v_seq, p_module, p_kind, p_actor, p_subject, p_sha);
  return v_seq;
end $function$;

-- replay
CREATE OR REPLACE FUNCTION public.replay(p_request_id uuid, p_op text, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_log record;
begin
  select operation, actor_id, response into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  if v_log.operation is distinct from p_op or v_log.actor_id is distinct from p_actor then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: request id already used for another request' using errcode = 'P0001';
  end if;
  return v_log.response;
end $function$;

-- mirror_objects
CREATE OR REPLACE FUNCTION public.mirror_objects(p_after text, p_limit integer, p_only text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: limit must be 1 to 1000' using errcode = 'P0001';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('sha256', o.sha256, 'size_bytes', o.size_bytes, 'mime', o.mime,
                                        'storage_path', o.storage_path, 'mirror_status', o.mirror_status) order by o.sha256)
      from (select * from objects
             where (p_only is null or sha256 = p_only) and (p_after is null or sha256 > p_after)
             order by sha256 limit p_limit) o), '[]'::jsonb);
end $function$;

-- record_object_mirror
CREATE OR REPLACE FUNCTION public.record_object_mirror(p_sha text, p_status text, p_detail text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_old text; v_detail text := nullif(btrim(coalesce(p_detail, '')), '');
begin
  perform maintenance_guard();
  if p_status is null or p_status not in ('mirrored', 'failed') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a mirror status is mirrored or failed' using errcode = 'P0001';
  end if;
  if v_detail is null then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a mirror status change needs its reason' using errcode = 'P0001'; end if;
  select mirror_status into v_old from objects where sha256 = p_sha for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no object %', p_sha using errcode = 'P0002'; end if;
  if v_old is distinct from p_status then
    update objects set mirror_status = p_status where sha256 = p_sha;
    insert into object_mirror_log (sha256, from_status, to_status, detail) values (p_sha, v_old, p_status, left(v_detail, 1000));
  end if;
  return jsonb_build_object('sha256', p_sha, 'mirror_status', p_status, 'previous', v_old, 'changed', v_old is distinct from p_status);
end $function$;

-- record_export_run
CREATE OR REPLACE FUNCTION public.record_export_run(p_run jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid; v_by uuid;
begin
  perform maintenance_guard();
  if p_run is null or jsonb_typeof(p_run) <> 'object' or coalesce(p_run->>'export_id', '') !~ '^\d{8}T\d{9}Z$'
     or coalesce(p_run->>'manifest_sha256', '') !~ '^[0-9a-f]{64}$' or p_run->>'snapshot_at' is null or p_run->>'finished_at' is null
     or jsonb_typeof(p_run->'tables') <> 'number' or jsonb_typeof(p_run->'rows') <> 'number' or jsonb_typeof(p_run->'bytes') <> 'number' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: an export run has export_id, manifest_sha256, snapshot_at, finished_at, tables, rows and bytes'
      using errcode = 'P0001';
  end if;
  v_by := god_run_started_by(p_run);
  insert into export_runs (export_id, manifest_sha256, snapshot_at, finished_at, tables, rows, bytes, started_by)
    values (p_run->>'export_id', p_run->>'manifest_sha256', (p_run->>'snapshot_at')::timestamptz, (p_run->>'finished_at')::timestamptz,
            (p_run->>'tables')::integer, (p_run->>'rows')::bigint, (p_run->>'bytes')::bigint, v_by)
    on conflict (export_id) do nothing
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'recorded', v_id is not null);
end $function$;

-- record_mirror_parity
CREATE OR REPLACE FUNCTION public.record_mirror_parity(p_report jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid; v_by uuid;
begin
  perform maintenance_guard();
  if p_report is null or jsonb_typeof(p_report) <> 'object' or p_report->>'schema' is distinct from 'mirror-parity/1'
     or jsonb_typeof(p_report->'parity') <> 'boolean' or jsonb_typeof(p_report->'unresolved') <> 'number'
     or p_report->>'started_at' is null or p_report->>'finished_at' is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a parity report is a mirror-parity/1 object with started_at, finished_at, parity and unresolved'
      using errcode = 'P0001';
  end if;
  v_by := god_run_started_by(p_report);
  insert into mirror_parity_runs (started_at, finished_at, parity, unresolved, hash_cursor, report, started_by)
    values ((p_report->>'started_at')::timestamptz, (p_report->>'finished_at')::timestamptz, (p_report->>'parity')::boolean,
            (p_report->>'unresolved')::integer, p_report->>'hash_cursor', p_report, v_by)
    returning id into v_id;
  return jsonb_build_object('id', v_id);
end $function$;

-- god_run_started_by
CREATE OR REPLACE FUNCTION public.god_run_started_by(p_report jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v uuid := try_uuid(p_report->>'started_by');
begin
  if p_report ? 'started_by' and jsonb_typeof(p_report->'started_by') <> 'null' and v is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: started_by names the agent identity that started the run, or is left out for the scheduler' using errcode = 'P0001';
  end if;
  if v is not null and not exists (select 1 from users where id = v) then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist: started_by names no user' using errcode = 'P0001';
  end if;
  if v is not null and not is_service_user(v) then   -- a person's id, which started_by could store (review round 2, L-d); no act reaches it
    if not god_set_aside('core:run_starter_not_identity', 'installation', god_installation_id()) then raise exception 'ERR_UNPROCESSABLE: [core:run_starter_not_identity] This is refused because a run is recorded as started by the scheduler or by an agent or service identity, never by a person. Leave started_by out, or name the agent or service identity that started the run. Detail: started_by names the agent identity that started the run, or is left out for the scheduler' using errcode = 'P0001'; end if;
  end if;
  return v;
end $function$;

-- bootstrap_at
CREATE OR REPLACE FUNCTION public.bootstrap_at(p text, p_where text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}[T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)? ?(Z|[+-](0\d|1[0-4])(:?[0-5]\d)?)$' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % needs a time in ISO 8601 with Z or an offset, not %', p_where, coalesce(p, '(none)') using errcode = 'P0001';
  end if;
  if p::timestamptz > now() then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % is dated in the future (%)', p_where, p using errcode = 'P0001'; end if;
  return p::timestamptz;
exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then
  raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: % has an unreadable time %', p_where, p using errcode = 'P0001';
end $function$;

-- bootstrap_person
CREATE OR REPLACE FUNCTION public.bootstrap_person(p_email text, p_where text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v uuid;
begin
  select id into v from users where lower(email) = lower(btrim(coalesce(p_email, ''))) and admitted_at is not null;
  if v is null then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist: % names %, who is not an admitted user of this installation', p_where, coalesce(p_email, '(nobody)') using errcode = 'P0001';
  end if;
  return v;
end $function$;

-- god_record_check
CREATE OR REPLACE FUNCTION public.god_record_check(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h record; v_seq bigint; v_sha text; v_source text; v_backup text; v_rb bigint; v_bb bigint; v_bb_name text; v_bb_bound boolean := false;
  v_bb_reason text := 'backup_not_contained'; v_bb_earlier text; v_bad bigint; v_first bigint; v_reason text; v_rb_reason text;
begin
  p := coalesce(p, '{}'::jsonb);
  if jsonb_typeof(p) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the check takes an object' using errcode = 'P0001'; end if;
  v_source := coalesce(p ->> 'source', 'none');
  if v_source not in ('backup', 'restore', 'none') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the anchor''s source is backup, restore or none' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'anchor') = 'object' then
    if jsonb_typeof(p -> 'anchor' -> 'seq') <> 'number' or (p -> 'anchor' ->> 'seq') !~ '^[0-9]+$' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: an anchor is a seq of 0 or more with its 64-hex digest, or neither' using errcode = 'P0001';
    end if;
    v_seq := (p -> 'anchor' ->> 'seq')::bigint; v_sha := p -> 'anchor' ->> 'entry_sha256';
  elsif p -> 'anchor' is not null and jsonb_typeof(p -> 'anchor') <> 'null' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: an anchor is a seq of 0 or more with its 64-hex digest, or neither' using errcode = 'P0001';
  end if;
  if (v_seq is null) <> (v_source = 'none') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: an anchor names its source, and the source none names no anchor' using errcode = 'P0001';
  end if;
  v_backup := p ->> 'backup';
  if v_backup is not null and v_backup !~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a backup is named <identity>/<export id>' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'restore_break') = 'object' then
    -- a seq is a JSON number of at most 18 digits (review round 5, L-4), so it always reads as a bigint
    if jsonb_typeof(p -> 'restore_break' -> 'seq') is distinct from 'number' or (p -> 'restore_break' ->> 'seq') !~ '^[1-9][0-9]{0,17}$' or coalesce(p -> 'restore_break' ->> 'reason', '') not in ('restore_unconfirmed', 'restore_receipt_not_contained') then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a restore break names the restore entry''s seq and the reason restore_unconfirmed or restore_receipt_not_contained' using errcode = 'P0001';
    end if;
    v_rb := (p -> 'restore_break' ->> 'seq')::bigint; v_rb_reason := p -> 'restore_break' ->> 'reason';
  elsif coalesce(jsonb_typeof(p -> 'restore_break'), 'null') <> 'null' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a restore break names the restore entry''s seq and the reason restore_unconfirmed or restore_receipt_not_contained' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'backup_break') = 'object' then
    if jsonb_typeof(p -> 'backup_break' -> 'seq') is distinct from 'number' or (p -> 'backup_break' ->> 'seq') !~ '^[1-9][0-9]{0,17}$' or coalesce(p -> 'backup_break' ->> 'backup', '') !~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a backup break names the first entry that differs and the backup <identity>/<export id>' using errcode = 'P0001';
    end if;
    if coalesce(jsonb_typeof(p -> 'backup_break' -> 'bound'), 'boolean') <> 'boolean' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a backup break names the first entry that differs and the backup <identity>/<export id>' using errcode = 'P0001';
    end if;
    -- a break where backups go back (review round 4, H1): the later backup's copy lacks an earlier backup's head, which it names
    if coalesce(p -> 'backup_break' ->> 'reason', 'backup_not_contained') not in ('backup_not_contained', 'backup_regressed', 'backup_not_held')
       or (coalesce(p -> 'backup_break' ->> 'reason', '') = 'backup_regressed') <> (coalesce(p -> 'backup_break' ->> 'earlier_backup', '') ~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$')
       or (coalesce(p -> 'backup_break' ->> 'reason', '') <> 'backup_regressed' and p -> 'backup_break' ? 'earlier_backup')
       -- the earlier backup sorts below the later one (review round 5, L-4)
       or (p -> 'backup_break' ->> 'earlier_backup') collate "C" >= (p -> 'backup_break' ->> 'backup') collate "C" then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a backup break is backup_not_contained, backup_not_held, or backup_regressed naming the earlier backup <identity>/<export id>' using errcode = 'P0001';
    end if;
    v_bb := (p -> 'backup_break' ->> 'seq')::bigint; v_bb_name := p -> 'backup_break' ->> 'backup';
    v_bb_bound := coalesce((p -> 'backup_break' ->> 'bound')::boolean, false);
    v_bb_reason := coalesce(p -> 'backup_break' ->> 'reason', 'backup_not_contained'); v_bb_earlier := p -> 'backup_break' ->> 'earlier_backup';
  elsif coalesce(jsonb_typeof(p -> 'backup_break'), 'null') <> 'null' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a backup break names the first entry that differs and the backup <identity>/<export id>' using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p -> 'warnings'), 'null') not in ('null', 'array') or exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(p -> 'warnings') = 'array' then p -> 'warnings' else '[]'::jsonb end) w
      where jsonb_typeof(w) <> 'object' or (w ->> 'reason') is null
         or (w ->> 'reason') not in ('newest_backup_unusable', 'backup_unusable', 'restore_below_backup', 'retention_pinned', 'backup_not_chain',
                                     'restore_receipt_superseded', 'anchor_missing')) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the warnings are a list of objects, each with a known reason' using errcode = 'P0001';
  end if;
  -- a check that could not read the store reports no backup, restore or receipt rule (reading 11): it names why, and passes no break
  if coalesce(jsonb_typeof(p -> 'store_unreadable'), 'null') not in ('null', 'string')
     or (p ? 'store_unreadable' and jsonb_typeof(p -> 'store_unreadable') = 'string' and (v_rb is not null or v_bb is not null or v_source <> 'none')) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: store_unreadable is a sentence, with no anchor and no restore or backup break' using errcode = 'P0001';
  end if;
  v_bad := verify_god_chain(v_seq, v_sha);   -- refuses a malformed digest itself
  v_first := least(v_bad, v_rb, v_bb);
  v_reason := case when v_first is null then null when v_first = v_bad then 'chain' when v_first = v_rb then v_rb_reason else v_bb_reason end;
  select * into h from god_record_head();
  return jsonb_build_object(
    'head', jsonb_build_object('seq', h.seq, 'entry_sha256', h.entry_sha256),
    'anchor', case when v_seq is null then null else jsonb_build_object('seq', v_seq, 'entry_sha256', v_sha) end,
    'anchor_source', v_source, 'backup', v_backup,
    'ok', v_first is null, 'first_bad_seq', v_first, 'reason', v_reason)
    || case when v_reason in ('backup_not_contained', 'backup_regressed', 'backup_not_held') then jsonb_build_object('break_backup', v_bb_name) else '{}'::jsonb end
    || case when v_reason = 'backup_regressed' then jsonb_build_object('break_earlier_backup', v_bb_earlier) else '{}'::jsonb end
    -- a backup's own copy of the record could not be read: the first bad entry is at or before this one (review round 3, M2)
    || case when v_reason in ('backup_not_contained', 'backup_regressed', 'backup_not_held') and v_bb_bound and v_first = v_bb then jsonb_build_object('first_bad_seq_bound', v_first) else '{}'::jsonb end
    || case when jsonb_array_length(coalesce(nullif(p -> 'warnings', 'null'::jsonb), '[]'::jsonb)) > 0 then jsonb_build_object('warnings', p -> 'warnings') else '{}'::jsonb end
    || case when jsonb_typeof(p -> 'store_unreadable') = 'string' then jsonb_build_object('store_unreadable', p -> 'store_unreadable') else '{}'::jsonb end;
end $function$;

-- verify_god_chain
CREATE OR REPLACE FUNCTION public.verify_god_chain(p_anchor_seq bigint, p_anchor_sha256 text)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r god_record; v_expect bigint := 1; v_prev text := repeat('0', 64);
begin
  if (p_anchor_seq is null) <> (p_anchor_sha256 is null) or p_anchor_seq < 0 or p_anchor_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: an anchor is a seq of 0 or more with its 64-hex digest, or neither' using errcode = 'P0001';
  end if;
  if p_anchor_seq = 0 and p_anchor_sha256 <> repeat('0', 64) then return 1; end if;           -- seq 0 names the empty record
  for r in select * from god_record g order by g.seq loop
    if r.seq <> v_expect then return v_expect; end if;                                    -- a gap: the first missing number
    if r.prev_sha256 <> v_prev or r.entry_sha256 <> god_entry_sha256(r) then return r.seq; end if;
    if r.seq = p_anchor_seq and r.entry_sha256 <> p_anchor_sha256 then return r.seq; end if;   -- not the entry the anchor names
    v_prev := r.entry_sha256;
    v_expect := v_expect + 1;
  end loop;
  if p_anchor_seq >= v_expect then return v_expect; end if;                               -- the record ends before the anchor
  return null;
end $function$;

-- record_god_restore
CREATE OR REPLACE FUNCTION public.record_god_restore(p_backup text, p_manifest_sha256 text, p_head_seq bigint, p_head_sha256 text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h record;
begin
  if p_backup is null or p_backup !~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a backup is named <identity>/<export id>' using errcode = 'P0001';
  end if;
  if p_manifest_sha256 is null or p_manifest_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the backup''s manifest SHA-256 is 64 hex characters' using errcode = 'P0001';
  end if;
  -- the record's lock first, so the head read is the head the entry follows
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  select * into h from god_record_head();
  if p_head_seq is null or p_head_sha256 is null or h.seq <> p_head_seq or h.entry_sha256 <> p_head_sha256 then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the GOD record''s head is % (%), not the head the backup''s manifest records', h.seq, h.entry_sha256 using errcode = 'P0001';
  end if;
  return append_god_entry('restore', jsonb_build_object(
    'operation', 'restore', 'subject_kind', 'backup', 'subject_sha256', p_manifest_sha256, 'cites_seq', nullif(p_head_seq, 0),
    'statement', format('Restored from the backup %s (manifest SHA-256 %s), whose newest GOD record entry is %s (%s).',
                        p_backup, p_manifest_sha256, p_head_seq, p_head_sha256)));
end $function$;

-- god_act_subject_sha256
CREATE OR REPLACE FUNCTION public.god_act_subject_sha256(p_kind text, p_id text, p_input jsonb)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_kind = 'installation' then
    return case when p_id = god_installation_id() then encode(sha256(convert_to(god_canonical_json(p_input), 'UTF8')), 'hex') end;
  elsif p_kind = 'job_route' then
    return case when exists (select 1 from god_job_routes() r where r.path = p_id) then encode(sha256(convert_to(p_id, 'UTF8')), 'hex') end;
  end if;
  if try_uuid(p_id) is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act names a record of a declared kind by its id' using errcode = 'P0001';
  end if;
  return god_subject_sha256(p_kind, try_uuid(p_id));
end $function$;

-- god_subject_sha256
CREATE OR REPLACE FUNCTION public.god_subject_sha256(p_kind text, p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v text;
begin
  if not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act names a record of a declared kind by its id; % is not one', coalesce(p_kind, 'no kind') using errcode = 'P0001';
  end if;
  execute format('select module_record_sha256(t) from public.%I t where t.id = $1', p_kind) into v using p_id;
  return v;
end $function$;

-- god_statement
CREATE OR REPLACE FUNCTION public.god_statement(p_holder uuid, p_operation text, p_rule_codes text[], p_kind text, p_id text, p_sha256 text, p_args jsonb, p_directing uuid, p_unattended boolean, p_input jsonb)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

-- god_subject_digest
CREATE OR REPLACE FUNCTION public.god_subject_digest(p_kind text, p_id text, p_actor uuid, p_operation text DEFAULT NULL::text, p_args jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v text; v_id text := p_id; op record;
begin
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  if p_kind = 'installation' then
    select * into op from god_operations() o where o.name = p_operation and o.subject_kind = 'installation';
    if not found then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the installation''s digest is that of an operation''s input: name an operation on the installation' using errcode = 'P0001';
    end if;
    if p_args is not null and jsonb_typeof(p_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
    v := god_act_subject_sha256(p_kind, p_id, god_operation_input(p_operation, coalesce(p_args, '{}'::jsonb)));
  elsif p_kind = 'job_route' then
    v := god_act_subject_sha256(p_kind, p_id, null);
  elsif not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act does not name a record of kind %', p_kind using errcode = 'P0001';
  else
    v_id := try_uuid(p_id)::text;
    v := case when v_id is null then null else god_subject_sha256(p_kind, v_id::uuid) end;
  end if;
  if v is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  return jsonb_build_object('subject_kind', p_kind, 'subject_id', v_id, 'subject_sha256', v);
end $function$;

-- god_run_operation
CREATE OR REPLACE FUNCTION public.god_run_operation(a god_acts)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare op record; v_args jsonb; v_list text; v_result jsonb; v_fixed jsonb;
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
end $function$;

-- propose_god_act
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
    -- them (review round 7, M1); every other code of the never list (god.ts GOD_NEVER_SET_ASIDE, revision v0.26.7) refused below as
    -- one no act sets aside
    if c = 'god:not_owner' then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
    elsif c = 'god:statement_not_approved' then
      raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint.' using errcode = 'P0001';
    elsif c = 'god:god_record_append_only' then
      raise exception 'ERR_FORBIDDEN: [god:god_record_append_only] A GOD record entry is never changed or deleted, also not by a GOD act.' using errcode = 'P0001';
    elsif c in ('god:standing_statement_missing', 'god:statement_stale', 'god:not_god_holder', 'god:direction_missing', 'god:act_not_usable',
                'god:not_act_party', 'god:act_not_proposed', 'god:subject_stale', 'god:holder_not_admitted', 'god:statement_not_for_person',
                'god:identity_retired', 'god:direction_not_admitted', 'god:not_direction_maker', 'god:identity_unattended',
                'god:credential_expired') then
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

-- approve_god_act
CREATE OR REPLACE FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text; v_input jsonb;
begin
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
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
end $function$;

-- grant_god
CREATE OR REPLACE FUNCTION public.grant_god(p_user uuid, p_standing_statement text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid; v_statement text := nullif(btrim(coalesce(p_standing_statement, '')), '');
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'grant_god', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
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
  if length(v_statement) > 20000 then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the standing statement is at most 20000 characters' using errcode = 'P0001'; end if;
  if exists (select 1 from god_holders where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into god_holders (user_id, granted_by, standing_statement, standing_statement_sha256)
      values (p_user, p_actor, v_statement, encode(sha256(convert_to(v_statement, 'UTF8')), 'hex')) returning id into v_id;
    perform god_holding_entry('grant', 'grant_god', p_user, p_actor, p_actor, 'god_holders', v_id, v_statement);
    v_resp := jsonb_build_object('status', 'granted', 'user_id', p_user, 'holder_id', v_id,
                                 'standing_statement_sha256', encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'));
  end if;
  return log_and_return(p_request_id, 'grant_god', p_actor, v_resp);
end $function$;

-- grant_god, a person's grant (0147, as the snapshot holds it): a user that does not exist is a fact, one not admitted its own
-- refusal, with a god: code never set aside (revision v0.26.7, DEC-399)
CREATE OR REPLACE FUNCTION public.grant_god(p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'grant_god', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));           -- the GOD record's lock before any write (ADR-016 point 2)
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if exists (select 1 from users where id = p_user and kind = 'service') then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from users where id = p_user) then
    raise exception 'ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist: holder must be an admitted human user' using errcode = 'P0001';
  end if;
  if not is_admitted(p_user) then
    raise exception 'ERR_UNPROCESSABLE: [god:holder_not_admitted] Only an admitted person is granted GOD. Detail: holder must be an admitted human user' using errcode = 'P0001';
  end if;
  if exists (select 1 from god_holders where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into god_holders (user_id, granted_by) values (p_user, p_actor) returning id into v_id;
    perform god_holding_entry('grant', 'grant_god', p_user, p_actor, p_actor, 'god_holders', v_id);
    v_resp := jsonb_build_object('status', 'granted', 'user_id', p_user, 'holder_id', v_id);
  end if;
  return log_and_return(p_request_id, 'grant_god', p_actor, v_resp);
end $function$;

-- cancel_god_act (0148, as the snapshot holds it): an act that does not exist is a fact; one the actor neither holds nor directs is
-- answered not found as before, and an act no longer proposed is refused, each with a god: code never set aside (revision
-- v0.26.7, DEC-399)
CREATE OR REPLACE FUNCTION public.cancel_god_act(p_act uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts;
begin
  perform set_config('cyberos.god_act_fn', 'cancel_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'cancel_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if p_actor is null or (p_actor is distinct from a.holder and p_actor is distinct from a.directing_user_id) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder and the person directing it cancel the act.' using errcode = 'P0002';
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: [god:act_not_proposed] Only a proposed GOD act is approved or cancelled. Detail: this GOD act is %; only a proposed act is cancelled', a.state using errcode = 'P0001';
  end if;
  update god_acts set state = 'cancelled', decided_at = now() where id = p_act;
  return god_act_fn_done(god_log_and_return(p_request_id, 'cancel_god_act', p_actor, jsonb_build_object('status', 'cancelled', 'act_id', p_act, 'state', 'cancelled')));
end $function$;

-- god_act_view (0148, as the snapshot holds it): an act that does not exist is a fact; one the actor neither holds, approves nor is
-- S for is answered not found as before, with a god: code never set aside (revision v0.26.7, DEC-399)
CREATE OR REPLACE FUNCTION public.god_act_view(p_act uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a god_acts; v_approver uuid; v_seq bigint;
begin
  select * into a from god_acts where id = p_act;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := case when a.unattended then a.approved_by else coalesce(a.directing_user_id, a.holder) end;
  if p_actor is null or (p_actor is distinct from a.holder and p_actor is distinct from v_approver and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  select g.seq into v_seq from god_record g where g.entry_kind = 'act' and g.act_id = a.id;
  return jsonb_build_object('act_id', a.id, 'state', a.state, 'operation', a.operation, 'rule_codes', to_jsonb(a.rule_codes),
    'subject_kind', a.subject_kind, 'subject_id', a.subject_id, 'subject_sha256', a.subject_sha256,
    'statement', a.statement, 'statement_sha256', a.statement_sha256,
    'holder_id', a.holder, 'holder', god_actor_name(a.holder), 'holder_kind', (select kind from users where id = a.holder),
    'approver_id', v_approver, 'approver', god_actor_name(v_approver), 'directed', a.directing_user_id is not null,
    'session_id', a.session_id, 'unattended', a.unattended, 'approved_by', a.approved_by,
    'created_at', a.created_at, 'decided_at', a.decided_at, 'entry_seq', v_seq,
    -- each a boolean, never null: an act with no directing person or no approver yet answers false (review round 6, L2)
    'can_approve', coalesce(a.state = 'proposed' and p_actor = v_approver and is_admitted(p_actor), false),
    'can_cancel', coalesce(a.state = 'proposed' and (p_actor = a.holder or p_actor = a.directing_user_id), false));
end $function$;

-- god_acts_guard
CREATE OR REPLACE FUNCTION public.god_acts_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_fn text := coalesce(current_setting('cyberos.god_act_fn', true), ''); v_ok boolean;
        v_fixed text[] := array['state', 'applying_txid', 'approved_by', 'decided_at', 'used_at', 'used_txid'];
begin
  if tg_op = 'DELETE' then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a GOD act is never deleted; it ends applied, cancelled or stale' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    -- the restore of a backup loads every act as it was, in any state (0144's declared core writer; ADR-014 point 4; review round 1,
    -- H1). An owner-session writer: the mark counts only when the session's role is a member of the table owner's role, never by its
    -- name alone (review round 2, H-A), and only while `restore` is a declared core writer (review round 3, L3). T-MOD01-03's
    -- rework puts its own owner-session check inline in module_write_allowed. At the merge with it, this guard stays a named second
    -- reader of the mark, stricter than that check (the mark as well as the owner's role), and tests/db/module_record_guard.test.ts
    -- names both readers.
    -- the declared writer is read inside, once the session is known to be the owner's: a client role reads no module_core_writers
    if current_setting('cyberos.core_write', true) = 'restore'
       and pg_has_role(coalesce(nullif(current_setting('role'), 'none'), session_user::text)::name,
                       (select c.relowner from pg_class c where c.oid = tg_relid), 'member') then
      if exists (select 1 from public.module_core_writers w where w.name = 'restore') then
        return new;
      end if;
    end if;
    if v_fn <> 'propose_god_act' or new.state <> 'proposed' or new.applying_txid is not null or new.approved_by is not null or new.decided_at is not null
       or new.used_at is not null or new.used_txid is not null then
      raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a GOD act is proposed only by propose_god_act, as proposed' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - v_fixed) is distinct from (to_jsonb(old) - v_fixed) then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: only a GOD act''s state changes, by the act functions' using errcode = 'P0001';
  end if;
  -- the one change to an applied act: use_god_act sets used_at, from null to now, with used_txid, on an applied run_job,
  -- queue_inference or create_pairing_code act, once, and nothing else (revision v0.26.2; ADR-016 points 1a and 3; DEC-368)
  if v_fn = 'use_god_act' then
    if not (old.state = 'applied' and new.state = 'applied' and old.operation in ('run_job', 'queue_inference', 'create_pairing_code')
            and old.used_at is null and new.used_at = now() and new.used_txid = txid_current()
            and new.applying_txid is not distinct from old.applying_txid and new.approved_by is not distinct from old.approved_by
            and new.decided_at is not distinct from old.decided_at) then
      raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: an applied GOD act is used once, by use_god_act, and nothing else of it changes' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.used_at is distinct from old.used_at or new.used_txid is distinct from old.used_txid then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: an applied GOD act is used once, by use_god_act, and nothing else of it changes' using errcode = 'P0001';
  end if;
  v_ok := case v_fn
    when 'approve_god_act' then (old.state = 'proposed' and new.state in ('applying', 'stale')) or (old.state = 'applying' and new.state = 'applied')
    when 'propose_god_act' then old.unattended and ((old.state = 'proposed' and new.state = 'applying') or (old.state = 'applying' and new.state = 'applied'))
    when 'cancel_god_act'  then old.state = 'proposed' and new.state = 'cancelled'
    else false end;
  if not v_ok
     or (new.state = 'applying' and new.applying_txid is distinct from txid_current())
     or (old.state = 'applying' and old.applying_txid is distinct from txid_current())
     or (old.state <> 'proposed' and (new.applying_txid is distinct from old.applying_txid or new.approved_by is distinct from old.approved_by)) then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a GOD act''s state changes only along its declared transitions, by the act function that makes each' using errcode = 'P0001';
  end if;
  return new;
end $function$;

-- god_acts_no_truncate
CREATE OR REPLACE FUNCTION public.god_acts_no_truncate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_setting('cyberos.staging_reset', true) = 'on' and current_user::text not in ('anon', 'authenticated', 'service_role') then
    return null;
  end if;
  raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a GOD act is never deleted; it ends applied, cancelled or stale' using errcode = 'P0001';
end $function$;

-- profile_enable_guard
CREATE OR REPLACE FUNCTION public.profile_enable_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if not old.enabled and new.enabled and current_setting('sdd.profile_enable', true) is distinct from 'on' then
    raise exception 'ERR_FORBIDDEN: [core:invariant] This would break an internal invariant of the records, which no act changes: a profile is enabled only through set_profile_enabled' using errcode = 'P0001';
  end if;
  return new;
end $function$;

-- forbid_change
CREATE OR REPLACE FUNCTION public.forbid_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare v_aside boolean := false;
begin
  -- the row is the subject: an act naming core:record_immutable for this table's row lets this one change through (ADR-016 point 4)
  v_aside := false; if coalesce(current_setting('cyberos.god_act', true), '') <> '' then v_aside := god_set_aside('core:record_immutable', tg_table_name::text, to_jsonb(old) ->> 'id'); end if;
    if not v_aside then
    raise exception 'ERR_UNPROCESSABLE: [core:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: % rows are immutable', tg_table_name using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $function$;

-- forbid_truncate
CREATE OR REPLACE FUNCTION public.forbid_truncate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_aside boolean := false;
begin
  if current_setting('cyberos.staging_reset', true) = 'on' and current_user::text not in ('anon', 'authenticated', 'service_role') then
    return null;
  end if;
  -- a TRUNCATE names no single row, so no act's exact subject (REQ-GOD-05) is ever matched: the question is asked with no id, which
  -- god_set_aside always answers no (open question b of T-GOD02-04b's delivery)
  v_aside := false; if coalesce(current_setting('cyberos.god_act', true), '') <> '' then v_aside := god_set_aside('core:record_immutable', tg_table_name::text, null::text); end if;
    if not v_aside then
    raise exception 'ERR_UNPROCESSABLE: [core:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: % rows are immutable; TRUNCATE is refused', tg_table_name using errcode = 'P0001';
  end if;
  return null;
end $function$;

-- range_end_guard
CREATE OR REPLACE FUNCTION public.range_end_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare v_aside boolean := false; v_cols text[] := tg_argv[0:tg_nargs - 1]; c text; o jsonb; n jsonb;
begin
  -- the owner's records (god_holders, org_admins) are never set aside here, while the interim block of god_owner_record_kinds stands
  if tg_op = 'DELETE' then
    v_aside := false; if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if tg_table_name::text <> all(god_owner_record_kinds()) then v_aside := god_set_aside('core:record_immutable', tg_table_name::text, to_jsonb(old) ->> 'id'); end if; end if;
    if not v_aside then raise exception 'ERR_UNPROCESSABLE: [core:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: % rows are immutable', tg_table_name using errcode = 'P0001'; end if;
    return old;   -- set aside: the row goes, and the range checks below are about an update
  end if;
  if (to_jsonb(new) - v_cols) is distinct from (to_jsonb(old) - v_cols) then
    v_aside := false; if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if tg_table_name::text <> all(god_owner_record_kinds()) then v_aside := god_set_aside('core:range_ended_once', tg_table_name::text, to_jsonb(old) ->> 'id'); end if; end if;
    if not v_aside then raise exception 'ERR_UNPROCESSABLE: [core:range_ended_once] This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead. Detail: % rows are immutable; a range is only ever ended, once', tg_table_name using errcode = 'P0001'; end if;
  end if;
  foreach c in array v_cols loop
    o := to_jsonb(old) -> c; n := to_jsonb(new) -> c;
    if o is distinct from n and (jsonb_typeof(o) <> 'null' or jsonb_typeof(n) = 'null') then
      v_aside := false; if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if tg_table_name::text <> all(god_owner_record_kinds()) then v_aside := god_set_aside('core:range_ended_once', tg_table_name::text, to_jsonb(old) ->> 'id'); end if; end if;
    if not v_aside then raise exception 'ERR_UNPROCESSABLE: [core:range_ended_once] This is refused because a range of these records is only ever ended, once, and nothing else of it changes. Start a new range instead. Detail: % rows are immutable; a range is only ever ended, once (% refused)', tg_table_name, c using errcode = 'P0001'; end if;
    end if;
  end loop;
  return new;
end $function$;

-- object_guard
CREATE OR REPLACE FUNCTION public.object_guard()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare v_aside boolean := false;
begin
  if tg_op = 'DELETE' then
    v_aside := false; if coalesce(current_setting('cyberos.god_act', true), '') <> '' then v_aside := god_set_aside('core:record_immutable', 'objects', to_jsonb(old) ->> 'sha256'); end if;
    if not v_aside then raise exception 'ERR_UNPROCESSABLE: [core:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: objects rows are immutable' using errcode = 'P0001'; end if;
    return old;
  end if;
  if (to_jsonb(new) - 'mirror_status') is distinct from (to_jsonb(old) - 'mirror_status') then
    v_aside := false; if coalesce(current_setting('cyberos.god_act', true), '') <> '' then v_aside := god_set_aside('core:record_immutable', 'objects', to_jsonb(old) ->> 'sha256'); end if;
    if not v_aside then raise exception 'ERR_UNPROCESSABLE: [core:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: objects rows are immutable; only its mirror status changes' using errcode = 'P0001'; end if;
  end if;
  return new;
end $function$;

-- module_record_guard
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
    raise exception 'module_record_guard: % is not a declared record kind of a switchable module', tg_table_name;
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

-- module_write_allowed
CREATE OR REPLACE FUNCTION public.module_write_allowed(p_module text, p_table regclass)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_writer text := nullif(current_setting('cyberos.core_write', true), '');
  -- the session's role: the `role` setting SET ROLE sets ('none' when none is), else the login role; a security-definer function
  -- changes neither (revision v0.26.1)
  v_role name := coalesce(nullif(current_setting('role'), 'none'), session_user)::name;
  v_act uuid := try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
  v_kind text; v_id text;
begin
  if module_state(p_module) = 'on' then return true; end if;
  -- a transaction a declared function writer marked (ADR-014 point 4); any other name, an owner session's included, is refused
  if v_writer is not null and exists (select 1 from module_core_writers where name = v_writer and kind = 'function') then return true; end if;
  -- an owner-session writer (the restore, the upgrade): the session's role is a member of the role that owns the guarded table;
  -- the branch applies only while the declaration lists such a writer (DEC-248 clause 1)
  if exists (select 1 from module_core_writers where kind = 'owner session')
     and pg_has_role(v_role, (select relowner from pg_class where oid = p_table), 'MEMBER') then return true; end if;
  -- a GOD act that sets the switch aside is applying in this transaction (ADR-014 point 4, ADR-016; T-GOD02-04b, migration
  -- god_core_guards): it names module:module_off, and god_set_aside answers for that code and the act's own subject. The trigger
  -- is per statement and names no row, so, as maintenance_guard does (ADR-016 point 4), it asks with the applying act's subject:
  -- the act's transaction runs only its operation's function (god_run_operation), whatever tables that function writes. A
  -- TRUNCATE names no record and is never let through this way (module_record_guard marks it in cyberos.module_guard_op).
  if v_act is not null and coalesce(current_setting('cyberos.module_guard_op', true), '') <> 'TRUNCATE' then
    select a.subject_kind, a.subject_id into v_kind, v_id from god_acts a
      where a.id = v_act and a.state = 'applying' and a.applying_txid = txid_current();
    if v_kind is not null and god_set_aside('module:module_off', v_kind, v_id) then return true; end if;
  end if;
  return false;
end $function$;
