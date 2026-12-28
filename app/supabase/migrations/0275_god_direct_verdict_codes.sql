-- CyberOS SDD - schema v0, part 275: a direct GOD change names each rule code that it sets aside (REQ-GOD-05, REQ-GOD-04, REQ-CH-06,
-- REQ-AGT-01).
-- It depends on 0268 and 0274. The number is provisional: it is taken as the next free one at merge.
-- Security-sensitive (access rules): reviewed at high effort.
--
-- A god_change of package_revisions.status to approved, or of packages.current_approved_revision, has the effect of gate1_approve. So the act
-- names each rule of Gate 1 that it sets aside. gate1_rule_codes() gives each code that gate1_approve raises for the revision and the holder, with
-- the session-only rule. The same check covers each record that Gate 1 reads, for a change and for a delete.
-- A god_change that puts an unattended AI account in force names agent:agent_unattended, as the registration asks for.
-- god_act_unnamed_codes() is the one function that says which codes a direct change or a delete must name and does not name.
--
-- One act, one step. god_change writes all fields of the act at the same time, and the codes come from the records before the change. So an act
-- that approves a revision does not also move it or change its content: god_change_one_step() refuses that. Each of these changes stays possible in
-- an act of its own, which names its own codes.
-- The approved revision of a package is a revision of that package. A second foreign key holds this for each new value. The first foreign key
-- stays, because god_delete_files reads the foreign keys of one column only.
--
-- The general rule. god_run_guarded() runs the operation of an act and compares: a code of Gate 1 that a revision needed before the act, and does
-- not need after it, is a code that the act must name.
-- Each person with a part is compared, with a right to decide or without one.
-- The verdict of Gate 1 also reads the content of a ready revision again (C-10), because a GOD act can make a revision ready without mark_ready.
--
-- propose_god_act refuses such an act. god_act_stale_reason makes a waiting act stale, because the review, the members, the approver or the place
-- of a record can change after the proposal.
--
-- A direct change of a decision (Gate 1 and Gate 2). A change that makes a verdict, or gives a verdict another subject, names the codes of that gate for
-- the subject: gate1_rule_codes() or gate2_rule_codes(). gate_verdict_row() makes the row of a verdict: the two gates write it, and each change of a decision
-- is compared with the complete row. So a change of a verdict that stands gives the verdict again, by the holder of the act and with its codes. An agent
-- account that has a runner gives no verdict and no approval of a revision by a direct change: no act sets agent:runner_owner_act aside.
-- The content that a verdict or an override of a delivery is about stays as it is while the verdict or the override is there. The same is true for an
-- override of a revision. An act that sets C-12 aside for generated scope gives the decision the condition god_act.
-- This part covers the codes of Gate 1, and direct changes of a decision.
--
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops the new functions, god_acts.gate_conditions and the
-- two constraints, and gives the constraint of the generated scope its old list.

create function v0275_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0275: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v0275_patch(text, text, text) from public, anon, authenticated, service_role;

-- What is not complete in the content of a revision, from readiness_blockers. A missing contribution is not in it: that has its own code
-- (sdd:attribution_missing). The verdict of Gate 1 reads it too, whatever way made the revision ready.
create function gate1_content_gaps(p_revision uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select readiness_blockers(r.content, r.id) - 'no contribution declared (U-06)' from package_revisions r where r.id = p_revision
$$;
revoke all on function gate1_content_gaps(uuid) from public, anon, authenticated, service_role;
select v0275_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)',
  E'  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-09, C-32): an accountable human is declared on the revision; a C-10 override above',
  $a$  if gate1_content_gaps(p_revision) <> '[]'::jsonb and v_status = 'ready' and v_rule is distinct from 'C-10' then   -- 0275: also when a GOD act made it ready
    if not god_set_aside('C-10', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-10] Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved. Detail: the content of the revision is not complete%', case when god_shows_values(v_project, coalesce(v_holder, p_actor)) then (select ': ' || string_agg(x, ', ') from jsonb_array_elements_text(gate1_content_gaps(p_revision)) x) else '' end using errcode = 'P0001'; end if;
  end if;
  -- Set aside only by a GOD act (REQ-GOD-05), never by an override row (C-09, C-32): an accountable human is declared on the revision; a C-10 override above$a$);

-- A holder who has a part, and who is not the approver, sets sdd:not_approver aside and records the verdict in their own name. The check of their own
-- part (C-11) runs for that verdict too.
select v0275_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)', $a$not holder_review_condition_met('revision', p_revision, v_holder) then$a$,
  $a$not holder_review_condition_met('revision', p_revision, coalesce(v_holder, case when not is_current_approver(v_project, p_actor) then p_actor end)) then   -- 0275: also a holder who is not the approver$a$);
select v0275_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)', 'the GOD holder who records the verdict for the organization owner has a part in this revision', 'the GOD holder who records the verdict has a part in this revision');

-- The same check at Gate 2 (AC-GOD-07 says it for both gates).
select v0275_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', $a$not holder_review_condition_met('delivery', p_submission, v_holder) then$a$,
  $a$not holder_review_condition_met('delivery', p_submission, coalesce(v_holder, case when not is_current_approver(s.project_id, p_actor) then p_actor end)) then   -- 0275: also a holder who is not the approver$a$);
select v0275_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', 'the GOD holder who records the acceptance for the organization owner has a part in this delivery', 'the GOD holder who records the acceptance has a part in this delivery');

-- The record of a verdict, made in one place: gate1_approve and gate2_accept write it, and a direct change of a decision is compared with it.
-- A path that names the file system of one computer (W4, DEC-202); the pattern was in gate2_accept.
create function unit_is_machine_path(p_unit text) returns boolean
language sql immutable set search_path = public as $$
  select p_unit ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)'
$$;
revoke all on function unit_is_machine_path(text) from public, anon, authenticated, service_role;
select v0275_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', $a$   where x ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)' limit 1;$a$, $a$   where unit_is_machine_path(x) limit 1;$a$);

-- The generated scope that an acceptance of this delivery states, from the changed units, the contract and the run that p_scope names. Null when
-- gate2_accept refuses the shape of p_scope. p_rule: the rule of the override that the acceptance names. An act can set C-12 aside without an override: the
-- condition is then god_act (REQ-GOD-05).
create function gate2_scope_statement(p_submission uuid, p_scope jsonb, p_override uuid, p_rule text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_project uuid := (select x.project_id from submissions x where x.id = p_submission); v_changed text[]; v_units text[]; v_changes text[]; v_proof jsonb := '{}'::jsonb;
        v_block jsonb := '[]'::jsonb; v_contract uuid := try_uuid(p_scope->>'contract_id'); v_run uuid := try_uuid(p_scope->>'run_manifest_id'); v_applies boolean;
begin
  if jsonb_typeof(p_scope->'changed_units') is distinct from 'array' then return null; end if;
  if jsonb_array_length(p_scope->'changed_units') = 0
     or exists (select 1 from jsonb_array_elements(p_scope->'changed_units') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '' or unit_is_machine_path(x #>> '{}'))
     or (v_run is not null and not exists (select 1 from run_manifests m where m.id = v_run and m.project_id = v_project)) then return null; end if;
  select array_agg(distinct btrim(x)) into v_changed from jsonb_array_elements_text(p_scope->'changed_units') x;
  v_units := generated_units_changed(v_project, v_changed); v_applies := cardinality(v_units) > 0; v_changes := generated_changes(v_project, v_changed);
  if v_applies then v_proof := generated_scope_proof(p_submission, v_changes, v_contract, v_run); v_block := v_proof->'blockers'; end if;
  return jsonb_build_object('applies', v_applies,
    'condition', case when not v_applies then 'not_applicable' when v_block = '[]'::jsonb then 'proof' when p_rule = 'C-12' then 'overridden' else 'god_act' end,
    'coverage_version', coverage_inventory_version(v_project), 'changed_units', to_jsonb(v_changed), 'generated_units', to_jsonb(v_units), 'generated_changes', to_jsonb(v_changes),
    'contract_id', case when v_applies then v_contract end, 'run_manifest_id', v_run, 'proof_id', v_proof->'proof_id',
    'override_id', case when v_block <> '[]'::jsonb and p_rule = 'C-12' then p_override end, 'overridden_conditions', v_block,
    'acknowledged_runs', to_jsonb(runs_to_acknowledge(p_submission, v_run)));   -- DEC-136
end $$;
revoke all on function gate2_scope_statement(uuid, jsonb, uuid, text) from public, anon, authenticated, service_role;

-- The row of a verdict that this person gives now, as gate1_approve and gate2_accept write it; its id is null when there is no such subject. The database
-- gives the id and the time. The label (REQ-TEAM-06): one person, the independent review that counts; two people, who assessed (the latest
-- assessment of each criterion) and, when the approver contributed, who reviewed the exact version.
create function gate_verdict_row(p_gate integer, p_subject uuid, p_actor uuid, p_holder uuid, p_override uuid, p_rule text, p_rationale text, p_scope jsonb, p_request uuid) returns decisions
language plpgsql stable security definer set search_path = public as $$
declare d decisions; v_case jsonb; v_ir uuid; v_assessed jsonb := '[]'::jsonb; v_reviewed jsonb := '[]'::jsonb;
begin
  if p_gate = 1 then
    select r.project_id, r.package_id, r.id, r.content_sha256 into d.project_id, d.package_id, d.revision_id, d.subject_sha256 from package_revisions r where r.id = p_subject;
  else
    select x.project_id, x.package_id, x.revision_id, x.content_sha256, x.id into d.project_id, d.package_id, d.revision_id, d.subject_sha256, d.submission_id from submissions x where x.id = p_subject;
  end if;
  if not found then return null; end if;
  v_case := team_case(d.package_id);
  if v_case->>'case' = 'one' then v_ir := independent_review_ok(case p_gate when 1 then 'revision' else 'delivery' end, p_subject, d.subject_sha256); end if;
  if v_case->>'case' = 'two' and p_gate = 1 then
    if exists (select 1 from contributions c where c.revision_id = p_subject and c.human_id = p_actor) then
      v_reviewed := to_jsonb(array(select distinct rv.reviewer_id from reviews rv join users ru on ru.id = rv.reviewer_id and ru.kind = 'person'
        where rv.revision_id = p_subject and rv.subject_sha256 = d.subject_sha256 and rv.reviewer_id <> p_actor order by 1));
    end if;
  elsif v_case->>'case' = 'two' then
    v_assessed := to_jsonb(array(select distinct a.assessor_id from assessments a
      where a.submission_id = p_subject and a.criterion_id = any (revision_criteria(d.revision_id))
        and a.version = (select max(m.version) from assessments m where m.submission_id = p_subject and m.criterion_id = a.criterion_id) order by 1));
    if approver_contributed_to(p_subject) then
      v_reviewed := to_jsonb(array(select distinct r.reviewer_id from submission_reviews r join users ru on ru.id = r.reviewer_id and ru.kind = 'person'
        where r.submission_id = p_subject and r.subject_sha256 = d.subject_sha256 and not is_current_approver(d.project_id, r.reviewer_id) order by 1));
    end if;
  end if;
  d.id := gen_random_uuid(); d.decided_at := clock_timestamp(); d.request_id := p_request; d.gate := p_gate; d.verdict := case p_gate when 1 then 'approve' else 'accept' end;
  d.actor_id := p_actor; d.holder_id := p_holder; d.override_id := p_override; d.rationale := nullif(btrim(p_rationale), '');
  if p_gate = 2 then d.generated_scope := gate2_scope_statement(p_subject, p_scope, p_override, p_rule); end if;
  d.team_label := jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
    'independent_review_id', v_ir, 'assessed_by', v_assessed, 'reviewed_by', v_reviewed);
  return d;
end $$;
revoke all on function gate_verdict_row(integer, uuid, uuid, uuid, uuid, text, text, jsonb, uuid) from public, anon, authenticated, service_role;
select v0275_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', $a$  v_gs := jsonb_build_object('applies', v_applies,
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
      v_reviewed := to_jsonb(array(select distinct r.reviewer_id from submission_reviews r join users ru on ru.id = r.reviewer_id and ru.kind = 'person'
        where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and not is_current_approver(s.project_id, r.reviewer_id) order by 1));
    end if;
  end if;
  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale, team_label, holder_id)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', v_assessed, 'reviewed_by', v_reviewed), v_holder) returning id into v_dec;
$a$, $a$  -- the record, from the one function that a direct change of a decision is compared with (0275)
  insert into decisions select g.* from gate_verdict_row(2, p_submission, p_actor, v_holder, p_override, v_rule, p_rationale, p_generated_scope, p_request_id) g returning id, generated_scope into v_dec, v_gs;
$a$);
select v0275_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', $a$  if v_case->>'case' = 'one' then v_ir := independent_review_ok('delivery', p_submission, s.content_sha256); end if;
$a$, '');
select v0275_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)', $a$  -- The label (REQ-TEAM-06): who reviewed, in the two-person case, are the reviewers of the exact digest the gate counted.
  if v_case->>'case' = 'two' and exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor) then
    v_reviewed := to_jsonb(array(select distinct rv.reviewer_id from reviews rv join users ru on ru.id = rv.reviewer_id and ru.kind = 'person' where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor order by 1));
  end if;
  insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, rationale, team_label, holder_id)
    values (v_project, v_package, p_revision, 1, 'approve', v_sha, p_actor, p_request_id, p_override, nullif(btrim(p_rationale), ''),
      jsonb_build_object('case', v_case->'case', 'counted', v_case->'counted', 'full_separation_required', v_case->'full_separation_required',
        'independent_review_id', v_ir, 'assessed_by', '[]'::jsonb, 'reviewed_by', v_reviewed), v_holder) returning id into v_dec;
$a$, $a$  -- the record, from the one function that a direct change of a decision is compared with (0275)
  insert into decisions select g.* from gate_verdict_row(1, p_revision, p_actor, v_holder, p_override, v_rule, p_rationale, null, p_request_id) g returning id into v_dec;
$a$);
select v0275_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)', $a$  if v_case->>'case' = 'one' then v_ir := independent_review_ok('revision', p_revision, v_sha); end if;
$a$, '');
select v0275_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)', $a$ v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb; v_assessed jsonb := '[]'::jsonb;$a$, ' v_other uuid;');
select v0275_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)', $a$ v_ir uuid; v_other uuid; v_reviewed jsonb := '[]'::jsonb;$a$, ' v_other uuid;');
do $$
declare v_def text := (select pg_get_constraintdef(c.oid) from pg_constraint c where c.conname = 'decisions_gate2_states_generated_scope' and c.conrelid = 'public.decisions'::regclass);
begin
  if v_def is null or (length(v_def) - length(replace(v_def, $a$'overridden'::text]$a$, ''))) <> length($a$'overridden'::text]$a$) then raise exception '0275: the constraint decisions_gate2_states_generated_scope is not the expected one'; end if;
  alter table decisions drop constraint decisions_gate2_states_generated_scope;
  execute 'alter table decisions add constraint decisions_gate2_states_generated_scope ' || replace(v_def, $a$'overridden'::text]$a$, $a$'overridden'::text, 'god_act'::text]$a$);
end $$;
-- The statement of a verdict says who can change it: only a later GOD act.
select v0275_patch('god_operations()', x.effect || E'\',\n     \'A recorded verdict is never changed; it is not undone, and only a later act can add to the record.\'',
                                           x.effect || E'\',\n     \'No ordinary function changes or deletes a recorded verdict. Only a later GOD act can.\'')
  from (values ('Records the Gate 1 approval of the revision named as the subject.'), ('Records the delivery acceptance of the delivered version named as the subject.')) x(effect);

-- The codes that gate1_approve raises for this revision when this holder gives the verdict in the browser session, each condition from the
-- function that gate1_approve asks. A GOD act pins its subject by the fingerprint, so sdd:subject_changed cannot apply. A verdict that exists
-- does not end the check here: the change is made again and no new verdict is given. tests/god_verdict_guard.test.ts holds the two equal.
create function gate1_rule_codes(p_revision uuid, p_holder uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare r package_revisions; v_actor uuid; v_case jsonb; v_own text[]; v_out text[];
begin
  select * into r from package_revisions where id = p_revision;
  if not found then return '{}'; end if;
  v_out := array['channel:approval_needs_session'] || gate_right_codes(r.project_id, p_holder);
  v_actor := coalesce(approver_owner_for(r.project_id, p_holder, 'session'), p_holder);   -- a holder records the verdict of S (D-083)
  if r.status <> 'ready' then v_out := v_out || 'C-10'::text; end if;
  v_out := v_out || gate1_revision_codes(r.id);
  v_case := team_case(r.package_id);
  v_own := gate_review_codes('revision', r.id, v_actor, v_case);
  if v_own = '{}' and not holder_review_condition_met('revision', r.id, case when v_actor is distinct from p_holder or not is_current_approver(r.project_id, v_actor) then p_holder end) then
    v_own := array['C-11'];
  end if;
  return array(select c from unnest(v_out || v_own) with ordinality x(c, i) group by c order by min(i));
end $$;
revoke all on function gate1_rule_codes(uuid, uuid) from public, anon, authenticated, service_role;

-- The parts of it. The codes of the right to decide, for the person that the verdict is for.
create function gate_right_codes(p_project uuid, p_holder uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[case when not is_current_member(p_project, a.v) then 'C-06-membership' end, case when not is_current_approver(p_project, a.v) then 'sdd:not_approver' end], null)
    from (select coalesce(approver_owner_for(p_project, p_holder, 'session'), p_holder) as v) a
$$;
revoke all on function gate_right_codes(uuid, uuid) from public, anon, authenticated, service_role;
-- The conditions of the revision that are the same for each person.
create function gate1_revision_codes(p_revision uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[case when gate1_content_gaps(r.id) <> '[]'::jsonb or unresolved_blocking_findings(r.id, r.content_sha256) > 0 then 'C-10' end,
                            case when not exists (select 1 from contributions c where c.revision_id = r.id) then 'sdd:attribution_missing' end], null) || gate_superseded_codes(1, r.id)
    from package_revisions r where r.id = p_revision
$$;
revoke all on function gate1_revision_codes(uuid) from public, anon, authenticated, service_role;
-- The review that the verdict needs when this person is the approver, by the case of the package. The subject is a revision or a delivery.
create function gate_review_codes(p_kind text, p_subject uuid, p_approver uuid, p_case jsonb) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare v_other uuid; v_project uuid; v_out text[] := '{}';
begin
  if review_condition_met(p_kind, p_subject, p_approver, p_case->>'case') then return v_out; end if;
  if p_case->>'case' = 'one' then v_out := v_out || 'team:independent_review_missing'::text; end if;
  if p_case->>'case' = 'two' then
    v_project := case p_kind when 'revision' then (select r.project_id from package_revisions r where r.id = p_subject) else (select x.project_id from submissions x where x.id = p_subject) end;
    select x::uuid into v_other from jsonb_array_elements_text(p_case->'counted') x where x::uuid <> p_approver limit 1;
    if v_other is not null and not is_current_member(v_project, v_other) then v_out := v_out || 'team:other_person_not_member'::text; end if;
  end if;
  return v_out || 'C-11'::text;
end $$;
revoke all on function gate_review_codes(text, uuid, uuid, jsonb) from public, anon, authenticated, service_role;

-- The codes that gate2_accept raises for this delivery when this holder gives the acceptance in the browser session with this statement of generated
-- scope, each condition from the function that gate2_accept asks. p_rule: the rule of the override that the acceptance names.
create function gate2_rule_codes(p_submission uuid, p_holder uuid, p_scope jsonb, p_rule text) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare x submissions; v_actor uuid; v_run uuid := try_uuid(p_scope->>'run_manifest_id'); v_own text[] := '{}'; v_out text[];
begin
  select * into x from submissions where id = p_submission;
  if not found then return '{}'; end if;
  v_actor := coalesce(approver_owner_for(x.project_id, p_holder, 'session'), p_holder);
  v_out := array['channel:approval_needs_session'] || gate_right_codes(x.project_id, p_holder) || gate_superseded_codes(2, x.id) || array_remove(array[
    case when not exists (select 1 from submission_declarations d where d.submission_id = x.id and d.role = 'contributor') then 'sdd:attribution_missing' end,
    case when v_run is not null and not exists (select 1 from submission_runs n where n.submission_id = x.id and n.run_manifest_id = v_run) then 'sdd:run_not_named' end,
    case when scope_blockers(x.id, v_run) <> '[]'::jsonb
           or (p_rule is distinct from 'C-12' and (acceptance_blockers(x.id) <> '[]'::jsonb or gate2_scope_statement(x.id, p_scope, null, p_rule)->'overridden_conditions' <> '[]'::jsonb)) then 'C-12' end,
    case when exists (select 1 from unnest(runs_to_acknowledge(x.id, v_run)) n where not coalesce(p_scope->'acknowledged_runs' ? n::text, false)) then 'sdd:runs_out_of_scope' end], null);
  if p_rule is distinct from 'C-11' then
    v_own := gate_review_codes('delivery', x.id, v_actor, team_case(x.package_id));
    if v_own = '{}' and not holder_review_condition_met('delivery', x.id, case when v_actor is distinct from p_holder or not is_current_approver(x.project_id, v_actor) then p_holder end) then
      v_own := array['C-11'];
    end if;
  end if;
  return array(select c from unnest(v_out || v_own) with ordinality y(c, i) group by c order by min(i));
end $$;
revoke all on function gate2_rule_codes(uuid, uuid, jsonb, text) from public, anon, authenticated, service_role;

-- The verdict that a change of this decision gives; null when it gives none. A verdict is given again when its subject, its person, its time or another
-- part of it changes, so a second act cannot make what one act does not. The rationale is the text of the row, and the id and the request number are its keys.
create function god_new_verdict(p_row jsonb, p_fields jsonb) returns decisions
language plpgsql stable security definer set search_path = public as $$
declare o decisions := jsonb_populate_record(null::decisions, p_row); n decisions := jsonb_populate_record(o, p_fields); c_free constant text[] := array['id', 'rationale', 'request_id'];
begin
  if to_jsonb(n) - c_free = to_jsonb(o) - c_free then return null; end if;
  return n;
end $$;
revoke all on function god_new_verdict(jsonb, jsonb) from public, anon, authenticated, service_role;
-- The rule of the override that this decision names; null when there is none that its gate takes for this exact subject.
create function decision_override_rule(p_decision decisions) returns text
language sql stable security definer set search_path = public as $$
  select o.rule_id from overrides o
   where o.id = p_decision.override_id and o.project_id = p_decision.project_id and o.subject_sha256 = p_decision.subject_sha256
     and case p_decision.gate when 1 then o.subject_kind = 'revision' and o.subject_id = p_decision.revision_id and o.rule_id in ('C-10', 'C-11')
                              else o.subject_kind = 'delivery' and o.subject_id = p_decision.submission_id and o.rule_id in ('C-11', 'C-12') end
$$;
revoke all on function decision_override_rule(decisions) from public, anon, authenticated, service_role;

-- If a direct change gives a verdict or an approval. An agent account that has a runner gives none, and no act sets that aside (owner_act_runner_guard).
create function god_gives_verdict(p_operation text, p_kind text, p_id text, p_args jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_row jsonb; v_fields jsonb := p_args->'p_fields'; v decisions;
begin
  if p_operation is distinct from 'god_change' or not coalesce(p_kind = any(array['decisions', 'package_revisions', 'packages']), false) then return false; end if;
  v_row := god_subject_row(p_kind, p_id);
  if v_row is null then return false; end if;
  if p_kind = 'decisions' then v := god_new_verdict(v_row, v_fields); return v.id is not null; end if;
  if p_kind = 'package_revisions' then return coalesce(v_fields->>'status' = 'approved', false) and v_row->>'status' <> 'approved'; end if;
  return v_fields->>'current_approved_revision' is not null and lower(v_fields->>'current_approved_revision') is distinct from v_row->>'current_approved_revision';
exception when data_exception then return false;   -- a value that is not of its type: the change itself fails
end $$;
revoke all on function god_gives_verdict(text, text, text, jsonb) from public, anon, authenticated, service_role;

-- If an identity names a person of this id, address and name: the test of independent_review_names, for values that are not in the record yet.
create function identity_names_person(p_identity text, p_id uuid, p_email text, p_name text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(position(lower(p_email) in lower(p_identity)) > 0
      or position(lower(p_id::text) in lower(p_identity)) > 0
      or (w.name <> '' and position(' ' || w.name || ' ' in ' ' || btrim(lower(regexp_replace(p_identity, '[^[:alnum:]]+', ' ', 'g'))) || ' ') > 0), false)
  from (select btrim(lower(regexp_replace(coalesce(p_name, ''), '[^[:alnum:]]+', ' ', 'g'))) as name) w
$$;
revoke all on function identity_names_person(text, uuid, text, text) from public, anon, authenticated, service_role;

-- The codes that this act must name for its effect and does not name; empty when it names each of them.
-- Gate 1 reads its conditions from many records. So this function covers each record that Gate 1 reads and that a direct change or a delete can write. For each one it
-- gives the codes that the ordinary function raises for the same effect. A code that a trigger of the record raises is not here: the change
-- itself fails without it. tests/god_verdict_guard.test.ts holds the list of each column that Gate 1 reads, with its codes.
create function god_act_unnamed_codes(p_operation text, p_kind text, p_id text, p_args jsonb, p_holder uuid, p_codes text[]) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare v_fields jsonb := p_args->'p_fields'; v_row jsonb; v_need text[] := '{}'; v_del boolean := p_operation = 'god_delete';
        v_owner boolean := is_org_admin(p_holder) and is_admitted(p_holder); v_agent boolean; v_ends boolean; v_starts boolean; v_case jsonb; d jsonb;
        ro package_revisions; rn package_revisions; po packages; pn packages; mo memberships; mn memberships; ao approver_assignments; an approver_assignments;
        so separation_settings; sn separation_settings; qo approval_requests; qn approval_requests; uo users; un users; io service_identities; i_n service_identities; oo overrides; ov overrides; dn decisions; v_rule text;
begin
  if not coalesce(p_operation = any(array['god_change', 'god_delete']), false)
     or not coalesce(p_kind = any(array['package_revisions', 'packages', 'memberships', 'approver_assignments', 'separation_settings', 'approval_requests',
                                        'users', 'service_identities', 'overrides', 'decisions']), false) then return '{}'; end if;
  v_row := god_subject_row(p_kind, p_id);
  if v_row is null then return '{}'; end if;
  begin   -- the values as god_change reads them; a delete has no new values
    case p_kind
      when 'package_revisions' then ro := jsonb_populate_record(null::package_revisions, v_row); rn := jsonb_populate_record(ro, v_fields);
      when 'packages' then po := jsonb_populate_record(null::packages, v_row); pn := jsonb_populate_record(po, v_fields);
      when 'memberships' then mo := jsonb_populate_record(null::memberships, v_row); mn := jsonb_populate_record(mo, v_fields);
      when 'approver_assignments' then ao := jsonb_populate_record(null::approver_assignments, v_row); an := jsonb_populate_record(ao, v_fields);
      when 'separation_settings' then so := jsonb_populate_record(null::separation_settings, v_row); sn := jsonb_populate_record(so, v_fields);
      when 'approval_requests' then qo := jsonb_populate_record(null::approval_requests, v_row); qn := jsonb_populate_record(qo, v_fields);
      when 'users' then uo := jsonb_populate_record(null::users, v_row); un := jsonb_populate_record(uo, v_fields);
      when 'overrides' then oo := jsonb_populate_record(null::overrides, v_row); ov := jsonb_populate_record(oo, v_fields);
      when 'decisions' then dn := god_new_verdict(v_row, v_fields);
      when 'service_identities' then io := jsonb_populate_record(null::service_identities, v_row); i_n := jsonb_populate_record(io, v_fields);
    end case;
  exception when data_exception then
    return '{}';   -- a value that is not of its type: the change itself fails
  end;

  if p_kind = 'package_revisions' and not v_del then
    if rn.status = 'approved' and ro.status <> 'approved' then
      v_need := gate1_rule_codes(ro.id, p_holder);
    else
      -- the approval is taken back; gate1_approve ends one only with a new approval
      if ro.status = 'approved' and rn.status is distinct from 'approved' then v_need := array['sdd:status_forward_only']; end if;
      -- mark_ready writes its caller, and C-11 reads that person's part: the record keeps that person
      if (case when rn.status = 'ready' and ro.status = 'draft' then rn.ready_by is distinct from p_holder else rn.ready_by is distinct from ro.ready_by end) then
        v_need := v_need || 'sdd:record_immutable'::text;
      end if;
      if rn.status = 'ready' and ro.status not in ('ready', 'approved') then   -- the refusals of mark_ready
        if not is_current_member(rn.project_id, p_holder) then v_need := v_need || 'C-06-membership'::text; end if;
        if exists (select 1 from packages p where p.id = rn.package_id and p.current_approved_revision is not null and p.current_approved_revision is distinct from rn.predecessor_id) then
          v_need := v_need || 'sdd:revision_superseded'::text;
        end if;
      end if;
      if rn.status = 'ready' and (ro.status <> 'ready' or rn.content is distinct from ro.content) and jsonb_array_length(readiness_blockers(rn.content, ro.id)) > 0 then
        v_need := v_need || 'C-10'::text;
      end if;
    end if;
    -- a review counts for the fingerprint, so new content has its own fingerprint
    if (rn.content, rn.content_sha256) is distinct from (ro.content, ro.content_sha256) and rn.content_sha256 is distinct from canonical_sha256(rn.content) then
      v_need := v_need || 'sdd:subject_changed'::text;
    end if;

  elsif p_kind = 'packages' and not v_del then
    -- the project and the time of a package decide who is counted; no function of the product changes them
    if (pn.id, pn.project_id, pn.created_at) is distinct from (po.id, po.project_id, po.created_at) then v_need := v_need || 'sdd:record_immutable'::text; end if;
    if pn.current_approved_revision is distinct from po.current_approved_revision then
      if po.current_approved_revision is not null then v_need := v_need || 'sdd:status_forward_only'::text; end if;   -- the approval is taken back
      v_need := v_need || gate1_rule_codes(pn.current_approved_revision, p_holder);   -- none for a change that empties it
    end if;

  elsif p_kind = 'memberships' then
    v_ends := mo.effective_to is null and (v_del or mn.effective_to is not null or (mn.project_id, mn.user_id) is distinct from (mo.project_id, mo.user_id));
    v_starts := not v_del and mn.effective_to is null and (mo.effective_to is not null or (mn.project_id, mn.user_id) is distinct from (mo.project_id, mo.user_id));
    if v_ends then   -- the refusals of remove_member and remove_member_by_owner
      if not v_owner then
        v_case := project_team_case(mo.project_id)->'counted';
        if not is_current_approver(mo.project_id, p_holder) then v_need := v_need || 'team:not_owner'::text;   -- the way of the owner lowers the case
        elsif v_case ? mo.user_id::text and jsonb_array_length(v_case) in (2, 3) then v_need := v_need || 'team:removal_lowers_case'::text; end if;
      end if;
      if exists (select 1 from approver_assignments a where a.project_id = mo.project_id and a.user_id = mo.user_id and a.effective_to is null) then
        v_need := v_need || 'sdd:approver_removal'::text;
      end if;
      -- an end before a package of the project takes the person out of its count; the functions write the time of the removal only
      if not v_del and mn.effective_to is not null and exists (select 1 from packages p where p.project_id = mo.project_id and p.created_at >= mn.effective_to) then
        v_need := v_need || 'core:record_immutable'::text;
      end if;
    end if;
    if v_starts then   -- the refusals of add_member
      v_agent := exists (select 1 from service_identities i where i.user_id = mn.user_id and i.purpose = 'agent');
      if not (v_agent and v_owner) then
        if not is_current_member(mn.project_id, p_holder) then v_need := v_need || 'C-06-membership'::text; end if;
        if not is_current_approver(mn.project_id, p_holder) then v_need := v_need || 'sdd:not_approver'::text; end if;
      end if;
      if v_agent and not agent_account_current(mn.user_id) then v_need := v_need || 'agent:account_not_current'::text;
      elsif not v_agent and not is_admitted(mn.user_id) then v_need := v_need || 'sdd:person_not_admitted'::text; end if;
    end if;

  elsif p_kind = 'approver_assignments' then   -- the refusals of appoint_approver
    v_ends := ao.effective_to is null and (v_del or an.effective_to is not null or (an.project_id, an.user_id) is distinct from (ao.project_id, ao.user_id));
    v_starts := not v_del and an.effective_to is null and (ao.effective_to is not null or (an.project_id, an.user_id) is distinct from (ao.project_id, ao.user_id));
    if (v_ends or v_starts) and not v_owner then v_need := v_need || 'core:not_owner'::text; end if;
    if v_starts then
      if not is_admitted(an.user_id) then v_need := v_need || 'sdd:person_not_admitted'::text; end if;
      if exists (select 1 from evidence_reviewer_designations d where d.project_id = an.project_id and d.user_id = an.user_id and d.effective_to is null) then
        v_need := v_need || 'sdd:separation_of_duties'::text;
      end if;
    end if;

  elsif p_kind = 'separation_settings' then   -- the refusal of set_full_separation
    if not v_owner and (v_del or (sn.required, sn.effective_from) is distinct from (so.required, so.effective_from)) then v_need := array['team:not_owner']; end if;

  elsif p_kind = 'approval_requests' then
    -- the person who raised a gate request has a part in its subject (C-11); no function of the product changes or deletes what was asked
    if v_del or (qn.kind, qn.subject, qn.raised_by) is distinct from (qo.kind, qo.subject, qo.raised_by) then v_need := array['core:record_immutable']; end if;

  elsif p_kind = 'users' and v_del then   -- the delete takes the memberships, the roles and the requests of the person with it
    for d in select x from jsonb_array_elements(god_dependents(p_kind, p_id)) x where x->>'kind' = any(array['memberships', 'approver_assignments', 'approval_requests']) loop
      v_need := v_need || god_act_unnamed_codes('god_delete', d->>'kind', d->>'key', '{}'::jsonb, p_holder, '{}'::text[]);
    end loop;

  elsif p_kind = 'users' then
    -- an independent review that names this person does not count for them; a new name or address that no longer agrees would make it count
    if (un.id, un.email, un.display_name) is distinct from (uo.id, uo.email, uo.display_name)
       and exists (select 1 from independent_reviews r where independent_review_names(r.identity, uo.id) and not identity_names_person(r.identity, un.id, un.email, un.display_name)
                    and not exists (select 1 from decisions x where x.gate = case r.subject_kind when 'revision' then 1 else 2 end and r.subject_id in (x.revision_id, x.submission_id))) then
      v_need := array['team:independent_review_names_actor'];
    end if;

  elsif p_kind = 'overrides' and not v_del then
    -- record_override runs only in an act that names the rule overridden. A change of what an override covers makes an override of that rule
    if (ov.project_id, ov.rule_id, ov.subject_kind, ov.subject_id, ov.subject_sha256) is distinct from (oo.project_id, oo.rule_id, oo.subject_kind, oo.subject_id, oo.subject_sha256)
       and ov.rule_id = any(override_rules()) then v_need := array[ov.rule_id]; end if;

  elsif p_kind = 'decisions' and not v_del and dn.id is not null then   -- the refusals of the gate, for the verdict that this change makes
    v_rule := decision_override_rule(dn);
    if dn.gate = 2 then v_need := gate2_rule_codes(dn.submission_id, p_holder, dn.generated_scope, v_rule);
    else
      v_need := gate1_rule_codes(dn.revision_id, p_holder);
      if v_rule = 'C-11' then v_need := array(select c from unnest(v_need) c where c <> all(array['C-11', 'team:independent_review_missing', 'team:other_person_not_member']));
      elsif v_rule = 'C-10' and exists (select 1 from package_revisions r where r.id = dn.revision_id and r.status not in ('approved', 'superseded') and unresolved_blocking_findings(r.id, r.content_sha256) = 0) then
        v_need := array_remove(v_need, 'C-10');
      end if;
    end if;

  elsif p_kind = 'service_identities' and not v_del then
    if i_n.purpose = 'agent' and i_n.unattended and i_n.retired_at is null
       and (io.purpose, io.unattended, io.retired_at is null, io.user_id) is distinct from (i_n.purpose, i_n.unattended, true, i_n.user_id) then
      v_need := array['agent:agent_unattended'];
    end if;
  end if;
  return array(select c from unnest(v_need) with ordinality x(c, i) where not (c = any(p_codes)) group by c order by min(i));
end $$;
revoke all on function god_act_unnamed_codes(text, text, text, jsonb, uuid, text[]) from public, anon, authenticated, service_role;

-- Those of these deliveries whose content a verdict or an override is about now; null when there is none. The digest of a delivery covers its row, its
-- declarations, its evidence and its named runs, and each verdict and override is about that exact digest. p_gone: the rows that go in the same act.
create function deliveries_held(p_submissions uuid[], p_gone jsonb) returns uuid[]
language sql stable security definer set search_path = public as $$
  with gone as materialized (select x->>'kind' as k, x->>'key' as key from jsonb_array_elements(coalesce(p_gone, '[]'::jsonb)) x)
  select array_agg(s.id order by s.id) from submissions s
   where s.id = any(p_submissions) and not exists (select 1 from gone n where n.k = 'submissions' and n.key = s.id::text)
     and (exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2 and not exists (select 1 from gone n where n.k = 'decisions' and n.key = d.id::text))
          or exists (select 1 from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id and not exists (select 1 from gone n where n.k = 'overrides' and n.key = o.id::text)))
$$;
revoke all on function deliveries_held(uuid[], jsonb) from public, anon, authenticated, service_role;
-- If a refusal shows this holder the values of the records of a project: only a current member. A refused act leaves no row, so the codes that it names
-- give no right to read. A holder who is not a member first adds the membership in an act of its own, which is in the GOD record.
create function god_shows_values(p_project uuid, p_holder uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_current_member(p_project, p_holder)
$$;
revoke all on function god_shows_values(uuid, uuid) from public, anon, authenticated, service_role;
-- These deliveries as the text of a refusal; null when there is none.
create function god_deliveries_text(p_submissions uuid[], p_holder uuid) returns text
language sql stable security definer set search_path = public as $$
  select nullif(concat_ws(', ', string_agg(s.id::text, ', ' order by s.id) filter (where s.shown),
           case when count(*) filter (where not s.shown) > 0 then count(*) filter (where not s.shown) || ' in a project that you are not a member of' end), '')
    from (select x.id, god_shows_values(x.project_id, p_holder) as shown from submissions x where x.id = any(p_submissions)) s
$$;
revoke all on function god_deliveries_text(uuid[], uuid) from public, anon, authenticated, service_role;
-- The deliveries that lose a part when these rows go.
create function god_delivery_parts(p_gone jsonb) returns uuid[]
language sql stable security definer set search_path = public as $$
  select array_agg(distinct try_uuid(god_subject_row(x.kind, x.key)->>'submission_id')) from (
    select e->>'kind' as kind, e->>'key' as key from jsonb_array_elements(coalesce(p_gone, '[]'::jsonb)) e
     where case when e->>'kind' = any(array['submission_declarations', 'evidence_items', 'submission_runs']) then true else false end offset 0) x
$$;
revoke all on function god_delivery_parts(jsonb) from public, anon, authenticated, service_role;

-- Why a decision row, as this change leaves it, is not the row that the gate writes now; null when it is, or when the change gives no verdict. The complete
-- row is compared. The time is not before the subject, the verdict that was there, and each record that the verdict reads or names. The refusal gives the right values
-- when god_shows_values() is true, and else only the names of the fields.
create function god_verdict_row_wrong(p_row jsonb, p_fields jsonb, p_holder uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare o decisions := jsonb_populate_record(null::decisions, p_row); n decisions := god_new_verdict(p_row, p_fields); g decisions; v_subject uuid; v_project uuid; v_actor uuid; v_after timestamptz; v_wrong text; v_shown boolean;
begin
  if n.id is null then return null; end if;
  if n.gate = 1 then
    v_subject := n.revision_id; select r.project_id, r.created_at into v_project, v_after from package_revisions r where r.id = v_subject;
  else
    v_subject := n.submission_id; select x.project_id, x.created_at into v_project, v_after from submissions x where x.id = v_subject;
  end if;
  v_actor := coalesce(approver_owner_for(v_project, p_holder, 'session'), p_holder);
  g := gate_verdict_row(n.gate, v_subject, v_actor, nullif(p_holder, v_actor), n.override_id, decision_override_rule(n), n.rationale, n.generated_scope, n.request_id);
  if g.id is null then return 'a verdict is about a revision (Gate 1) or a delivered version (Gate 2) that exists'; end if;
  if n.override_id is not null and decision_override_rule(n) is null and n.subject_sha256 = g.subject_sha256 and n.project_id = g.project_id then
    return 'the override that a verdict names is one of its gate and of its exact subject: give another one in this act, or none';
  end if;
  if n.gate = 2 and g.generated_scope is null then
    return 'generated_scope is not of the shape that the gate takes: give changed_units, a list of repository paths or component names, and a run_manifest_id of this project or none';
  end if;
  g.id := n.id; g.decided_at := n.decided_at;
  v_shown := god_shows_values(v_project, p_holder) and god_shows_values(o.project_id, p_holder);
  select string_agg(case when v_shown then format('%s: %s', e.key, e.value) else e.key end, case when v_shown then '; ' else ', ' end order by e.key) into v_wrong from jsonb_each(to_jsonb(g)) e where e.value is distinct from to_jsonb(n)->e.key;
  if v_wrong is not null then
    return 'a change of a verdict gives the verdict again, so this act gives the complete row that the gate writes now. These fields are different' ||
      case when v_shown then '; the gate writes ' || v_wrong else ': ' || v_wrong || '. Only a member of the project sees the values' end;
  end if;
  v_after := greatest(v_after, case when o.decided_at <= clock_timestamp() then o.decided_at + interval '1 microsecond' end, (select x.created_at from overrides x where x.id = n.override_id),
    (select x.recorded_at from proofs x where x.id = try_uuid(n.generated_scope->>'proof_id')), (select x.recorded_at from independent_reviews x where x.id = try_uuid(n.team_label->>'independent_review_id')),
    case n.gate when 1 then (select max(x.created_at) from reviews x where x.revision_id = v_subject and x.subject_sha256 = n.subject_sha256)
                else (select max(x.created_at) from submission_reviews x where x.submission_id = v_subject and x.subject_sha256 = n.subject_sha256) end,
    case n.gate when 2 then (select max(x.created_at) from assessments x where x.submission_id = v_subject and x.criterion_id = any(revision_criteria(n.revision_id))) end,
    (select x.created_at from run_manifests x where x.id = try_uuid(n.generated_scope->>'run_manifest_id')),
    (select greatest(x.created_at, x.frozen_at) from generation_contracts x where x.id = try_uuid(n.generated_scope->>'contract_id')));
  if not (p_fields ? 'rationale') or not (p_fields ? 'decided_at') or n.decided_at < v_after or n.decided_at > clock_timestamp() then
    return format('the time and the rationale of the verdict that was there are not those of this one: give the rationale, or null, and a decided_at from %s to now in this act',
      case when v_shown then to_char(v_after at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') else 'the last record that the verdict reads' end);
  end if;
  return null;
end $$;
revoke all on function god_verdict_row_wrong(jsonb, jsonb, uuid) from public, anon, authenticated, service_role;

-- Why this change cannot be made in one GOD act; null when it can. A revision counts as approved when its status says so, or when it is the
-- approved revision of a package. A verdict of Gate 1 is about one exact revision of one package in one project.
create function god_change_one_step(p_operation text, p_kind text, p_id text, p_args jsonb, p_holder uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_fields jsonb := p_args->'p_fields'; v_row jsonb; ro package_revisions; rn package_revisions; po packages; pn packages;
        c_mixed constant text := 'an approval is an act of its own: change the other fields in another act first';
        c_place constant text := 'the revision is not a revision of this package in the project of the package';
        c_approved constant text := 'the record holds an approval: first take the approval back in an act of its own, then make this change, then approve again';
        c_held constant text := 'an acceptance or an override is about this exact delivery and its revision: first take it back in an act of its own, then make this change, then give it again. The deliveries: ';
        c_override constant text := 'an override is about this exact revision: first take it back in an act of its own, then make this change';
        c_parts constant text[] := array['submission_declarations', 'evidence_items', 'submission_runs']; v_new jsonb; v_gone jsonb; v_held uuid[];
begin
  -- a delete that takes a part of a delivery and leaves the delivery
  if p_operation = 'god_delete' then
    if coalesce(god_kind_named(p_kind) and p_kind <> all(array['projects', 'packages']), false) then
      v_gone := jsonb_build_array(jsonb_build_object('kind', p_kind, 'key', p_id)) || god_dependents(p_kind, p_id);
      v_held := deliveries_held(god_delivery_parts(v_gone), v_gone);
    end if;
    return c_held || god_deliveries_text(v_held, p_holder);   -- null when no delivery is held
  end if;
  if p_operation is distinct from 'god_change' or not coalesce(p_kind = any(array['package_revisions', 'packages', 'decisions', 'submissions'] || c_parts), false) then return null; end if;
  v_row := god_subject_row(p_kind, p_id);
  if v_row is null then return null; end if;
  begin   -- the values as god_change reads them
    if p_kind = 'decisions' then return god_verdict_row_wrong(v_row, v_fields, p_holder); end if;
    if p_kind = 'submissions' or p_kind = any(c_parts) then
      v_new := case p_kind when 'submissions' then to_jsonb(jsonb_populate_record(jsonb_populate_record(null::submissions, v_row), v_fields)) - array['request_id', 'created_at', 'scope_runs', 'matching_runs']
                           when 'submission_declarations' then to_jsonb(jsonb_populate_record(jsonb_populate_record(null::submission_declarations, v_row), v_fields))
                           when 'evidence_items' then to_jsonb(jsonb_populate_record(jsonb_populate_record(null::evidence_items, v_row), v_fields)) - 'result_schema'
                           else to_jsonb(jsonb_populate_record(jsonb_populate_record(null::submission_runs, v_row), v_fields)) end;
      if v_new is distinct from (v_row - case p_kind when 'submissions' then array['request_id', 'created_at', 'scope_runs', 'matching_runs'] when 'evidence_items' then array['result_schema'] else '{}'::text[] end) then
        v_held := deliveries_held(array[try_uuid(coalesce(v_row->>'submission_id', v_row->>'id')), try_uuid(coalesce(v_new->>'submission_id', v_new->>'id'))], null);
      end if;
      return c_held || god_deliveries_text(v_held, p_holder);   -- null when no delivery is held
    end if;
    if p_kind = 'packages' then
      po := jsonb_populate_record(null::packages, v_row); pn := jsonb_populate_record(po, v_fields);
    else
      ro := jsonb_populate_record(null::package_revisions, v_row); rn := jsonb_populate_record(ro, v_fields);
    end if;
  exception when data_exception then
    return null;   -- a value that is not of its type: the change itself fails
  end;
  if p_kind = 'packages' then
    if pn.current_approved_revision is null then return null; end if;
    if pn.current_approved_revision is distinct from po.current_approved_revision then
      if to_jsonb(pn) - 'current_approved_revision' is distinct from to_jsonb(po) - 'current_approved_revision' then return c_mixed; end if;
      if not exists (select 1 from package_revisions r where r.id = pn.current_approved_revision and r.package_id = pn.id and r.project_id = pn.project_id) then return c_place; end if;
    elsif (pn.id, pn.project_id) is distinct from (po.id, po.project_id) then
      return c_approved;
    end if;
    return null;
  end if;
  if rn.status = 'approved' and ro.status is distinct from 'approved' then
    if to_jsonb(rn) - 'status' is distinct from to_jsonb(ro) - 'status' then return c_mixed; end if;
    if not exists (select 1 from packages p where p.id = rn.package_id and p.project_id = rn.project_id) then return c_place; end if;
  elsif (rn.status = 'approved' or exists (select 1 from packages p where p.current_approved_revision = ro.id))
        and (rn.id, rn.package_id, rn.project_id, rn.predecessor_id, rn.content, rn.content_sha256)
            is distinct from (ro.id, ro.package_id, ro.project_id, ro.predecessor_id, ro.content, ro.content_sha256) then
    return c_approved;
  end if;
  if exists (select 1 from overrides o where o.subject_kind = 'revision' and o.subject_id = ro.id)
     and (rn.id, rn.package_id, rn.project_id, rn.content, rn.content_sha256) is distinct from (ro.id, ro.package_id, ro.project_id, ro.content, ro.content_sha256) then
    return c_override;
  end if;
  -- the digest of a delivery covers the fingerprint of the revision that it implements
  if (rn.id, rn.content, rn.content_sha256) is distinct from (ro.id, ro.content, ro.content_sha256) then
    v_held := deliveries_held(array(select s.id from submissions s where s.revision_id = ro.id), null);
  end if;
  return c_held || god_deliveries_text(v_held, p_holder);   -- null when no delivery is held
end $$;
revoke all on function god_change_one_step(text, text, text, jsonb, uuid) from public, anon, authenticated, service_role;

-- No function of the product writes a revision of another package here: gate1_approve and bootstrap_load take the revision of the package.
-- The foreign key is not valid: it checks each new value and leaves the rows that are there. A row with another value stays as it is, because the right
-- value is not known, and a stop in the middle of an upgrade costs the operator a restore. A notice names the packages.
do $$
declare v_ids text;
begin
  select string_agg(p.id::text, ', ' order by p.id) into v_ids from packages p join package_revisions r on r.id = p.current_approved_revision where r.package_id <> p.id;
  if v_ids is not null then
    raise notice '0275: the approved revision of these packages is a revision of another package: %. The rows stay as they are, and the upgrade goes on. To correct one, a GOD act empties the approved revision of the package, and then a revision of the package is approved.', v_ids;
  end if;
end $$;
alter table package_revisions add constraint package_revisions_id_package_key unique (id, package_id);
alter table packages add constraint packages_current_of_package_fk foreign key (current_approved_revision, id) references package_revisions (id, package_id) not valid;

-- The general rule (REQ-GOD-05). An act that changes or deletes a record can take away a condition that an approval of a revision needs. So each such
-- act names each code that disappears with it. The codes are those of gate1_rule_codes, read before the act and after it, by the function that the
-- approval reads. So a chain of acts that ends in an approval names each code that the approval needed at the start: a code goes in an act that
-- names it, or it stays and the approval names it. The codes above come from the ordinary functions; this rule does not depend on a list of cases.
-- The revisions whose conditions a record of this kind can change.
create function god_gate_scope(p_kind text, p_row jsonb) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare v_package uuid; v_project uuid; v_user uuid;
begin
  v_package := case p_kind
    when 'package_revisions' then try_uuid(p_row->>'package_id')
    when 'packages' then try_uuid(p_row->>'id')
    when 'submissions' then try_uuid(p_row->>'package_id')
    when 'decisions' then try_uuid(p_row->>'package_id')
    when 'contributions' then (select r.package_id from package_revisions r where r.id = try_uuid(p_row->>'revision_id'))
    when 'reviews' then (select r.package_id from package_revisions r where r.id = try_uuid(p_row->>'revision_id'))
    when 'review_finding_resolutions' then (select r.package_id from reviews v join package_revisions r on r.id = v.revision_id where v.id = try_uuid(p_row->>'review_id'))
    when 'independent_reviews' then (select r.package_id from package_revisions r where r.id = try_uuid(p_row->>'subject_id'))
    when 'submission_declarations' then (select x.package_id from submissions x where x.id = try_uuid(p_row->>'submission_id'))
    when 'approval_requests' then (select r.package_id from package_revisions r where r.id = try_uuid(p_row->'subject'->>'revision')) end;
  if v_package is not null then return query select r.id from package_revisions r where r.package_id = v_package; return; end if;
  if p_kind = 'separation_settings' then return query select r.id from package_revisions r; return; end if;
  if p_kind = any(array['memberships', 'approver_assignments', 'object_bindings']) then
    v_project := try_uuid(p_row->>'project_id');
    return query select r.id from package_revisions r join packages p on p.id = r.package_id where v_project in (r.project_id, p.project_id); return;
  end if;
  v_user := case p_kind when 'users' then try_uuid(p_row->>'id') when 'service_identities' then try_uuid(p_row->>'user_id')
                        when 'service_credentials' then try_uuid(p_row->>'identity') end;
  if v_user is not null then
    return query select r.id from package_revisions r join packages p on p.id = r.package_id
      where exists (select 1 from memberships m where m.user_id = v_user and m.project_id in (r.project_id, p.project_id))
         or exists (select 1 from contributions c join package_revisions o on o.id = c.revision_id where c.human_id = v_user and o.package_id = p.id)
         or exists (select 1 from submission_declarations d join submissions x on x.id = d.submission_id where d.human_id = v_user and x.package_id = p.id)
         or exists (select 1 from approver_assignments z where z.user_id = v_user and z.project_id in (r.project_id, p.project_id))
         or exists (select 1 from reviews v where v.reviewer_id = v_user and v.revision_id = r.id)
         or exists (select 1 from independent_reviews i where i.subject_kind = 'revision' and i.subject_id = r.id and independent_review_names(i.identity, v_user));
  end if;
end $$;
revoke all on function god_gate_scope(text, jsonb) from public, anon, authenticated, service_role;

-- If the act moves a revision or a package. Then another person can have the right to decide there, so the codes of that right are compared too. An act on
-- a member, an approver or a GOD holder gives or ends the right, and it names the refusals of the ordinary function.
create function god_act_moves(a god_acts) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(a.operation = 'god_change' and a.subject_kind = any(array['package_revisions', 'packages']) and a.args->'p_fields' ?| array['project_id', 'package_id'], false)
$$;
revoke all on function god_act_moves(god_acts) from public, anon, authenticated, service_role;

-- The conditions of these pairs of a revision and a person. The status (draft, or approved before) is no condition, and a right to decide plays no part,
-- because it can come later. As a GOD holder, more is a part than a contribution (C-11#holder, holder_review_condition_met). It stays apart from the plain
-- C-11 of an approver, or one hides that the other goes. For the same reason each cause of a code that is a row has a mark of its own,
-- "<code>#<cause>:<row>". The code is the part before #. The causes of each code:
--   C-10: content that is not complete (one value of the revision, C-10#content); each open blocking finding (C-10#finding, with its text, because
--     a finding that says another thing is another finding);
--   C-11 of an approver: no valid independent review while one person is counted (an absence, the plain C-11); each contribution of the person
--     (C-11#contributor), which stays a cause when the package has more than one person later;
--   C-11 of a holder (C-11#holder): each contribution, the person who created the revision, the person who made it ready, and each request for the approval;
--   sdd:revision_superseded: the one current approved revision of the package; team:other_person_not_member: the one other person of the case;
--   sdd:attribution_missing, team:independent_review_missing, C-06-membership, sdd:not_approver: a record that is not there.
-- A code with one cause, or with an absence, cannot hide a second one. p_pairs: revision, person, approver (the plain C-11 is compared for this person).
create function god_gate_codes(p_pairs jsonb, p_rights boolean) returns table (revision uuid, person uuid, approver boolean, codes text[])
language sql stable security definer set search_path = public as $$
  with pairs as materialized (select b.revision, b.person, b.approver, r.package_id from jsonb_to_recordset(p_pairs) as b(revision uuid, person uuid, approver boolean) join package_revisions r on r.id = b.revision),
       cases as materialized (select x.package_id, team_case(x.package_id) as c from (select distinct p.package_id from pairs p) x),   -- one read for each package
       same as materialized (select x.revision, array_remove(gate1_revision_codes(x.revision), 'C-10') as c,
                               case when gate1_content_gaps(x.revision) <> '[]'::jsonb then array['C-10#content'] else '{}' end
                               || array(select format('C-10#finding:%s:%s:%s', o.review_id, o.seq, md5(f.body)) from open_blocking_findings(x.revision, (select r.content_sha256 from package_revisions r where r.id = x.revision)) o
                                          join lateral review_findings_of(o.review_id) f on f.seq = o.seq) as parts from (select distinct p.revision from pairs p) x)
  select p.revision, p.person, p.approver, s.c || s.parts || case when p_rights then gate_right_codes((select r.project_id from package_revisions r where r.id = p.revision), p.person) else '{}' end
         || o.own || case when 'C-11' = any(o.own) and not review_condition_met('revision', p.revision, p.person, 'full') then array(select 'C-11#contributor:' || t.id from contributions t where t.revision_id = p.revision and t.human_id = p.person) else '{}' end
         || case when holder_review_condition_met('revision', p.revision, p.person) then '{}'::text[] else array(
              select 'C-11#holder:contribution:' || t.id from contributions t where t.revision_id = p.revision and t.human_id = p.person
              union all select 'C-11#holder:' || v.k from package_revisions r cross join lateral (values ('created', r.created_by), ('ready', r.ready_by)) v(k, u) where r.id = p.revision and v.u = p.person
              union all select 'C-11#holder:request:' || q.id from approval_requests q where q.kind = 'gate1' and q.subject->>'revision' = p.revision::text and q.raised_by = p.person) end
    from pairs p join cases k using (package_id) join same s using (revision)
         cross join lateral (select case when p.approver then gate_review_codes('revision', p.revision, p.person, k.c) else '{}'::text[] end as own) o
$$;
revoke all on function god_gate_codes(jsonb, boolean) from public, anon, authenticated, service_role;

-- The conditions of each revision that this act can change: for the approver of the project and each person who has a part in the revision, and for the
-- holder of an act that moves the revision. A part does not need a right to decide: the right can come later, by an act or by an ordinary function
-- The review that the team case asks for is a condition of the approver, so a person who did not contribute does not carry it too,
-- while the project has an approver. A revision with no condition is not in the answer.
-- Measured limit (PGlite, one computer): 200 revisions with five contributors each in 200 packages, one separation setting: the proposal takes 0.9 s, one
-- view of the act 0.9 s, the approval 1.7 s. The time grows with the number of pairs of a revision and a person.
create function god_gate_conditions(a god_acts) returns table (revision uuid, person uuid, approver boolean, codes text[])
language plpgsql stable security definer set search_path = public as $$
declare v_row jsonb; v_ids uuid[] := '{}';
begin
  -- with a package or a project, each of its revisions goes too, so no condition stays
  if not coalesce(a.operation = 'god_change' or (a.operation = 'god_delete' and a.subject_kind <> all(array['packages', 'projects'])), false) or a.subject_kind = 'job_route' then return; end if;
  -- the columns that Gate 1 does not read (tests/god_verdict_guard.test.ts compares them with its list)
  if a.operation = 'god_change' and (a.args->'p_fields') - (case a.subject_kind when 'packages' then array['title', 'created_by'] when 'users' then array['admitted_by', 'created_at'] else '{}' end) = '{}'::jsonb then return; end if;
  v_row := god_subject_row(a.subject_kind, a.subject_id);
  if v_row is null then return; end if;
  v_ids := array(select god_gate_scope(a.subject_kind, v_row));
  if a.operation = 'god_change' then v_ids := v_ids || array(select god_gate_scope(a.subject_kind, v_row || coalesce(a.args->'p_fields', '{}'::jsonb)));
  else
    v_ids := v_ids || array(select distinct g from jsonb_array_elements(god_dependents(a.subject_kind, a.subject_id)) x
                              cross join lateral god_gate_scope(x->>'kind', god_subject_row(x->>'kind', x->>'key')) g where god_kind_named(x->>'kind'));
  end if;
  return query
    select g.* from god_gate_codes((
      select jsonb_agg(jsonb_build_object('revision', r.id, 'person', w.p, 'approver',
               exists (select 1 from approver_assignments z where z.project_id = r.project_id and z.effective_to is null and z.user_id = w.p)
               or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = w.p)
               or not exists (select 1 from approver_assignments z where z.project_id = r.project_id and z.effective_to is null)))
        from package_revisions r cross join lateral (
          select a.holder as p where god_act_moves(a) union select z.user_id from approver_assignments z where z.project_id = r.project_id and z.effective_to is null
          union select r.created_by union select r.ready_by union select c.human_id from contributions c where c.revision_id = r.id
          union select q.raised_by from approval_requests q where q.kind = 'gate1' and q.subject->>'revision' = r.id::text) w
       where r.id = any(v_ids) and w.p is not null), god_act_moves(a)) g
     where cardinality(g.codes) > 0;
end $$;
revoke all on function god_gate_conditions(god_acts) from public, anon, authenticated, service_role;

-- The operation of an act, and the rule above. A revision that the act deletes has no conditions after it. A condition that is met is not set aside
-- (REQ-GOD-06), so two codes that go are not asked for:
--   the two codes of the team case, while C-11 stays: another case applies, and C-11 still asks for a review;
--   C-10, when the act completes the content and gives it its own fingerprint, and no open finding goes with it.
-- A revision that is approved now is compared too, because its approval can be taken back and given again. Such a revision has a condition only when
-- it is not met now.
create function god_run_guarded(a god_acts, p_before jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_result jsonb; v_open jsonb; v_lost text[]; v_id uuid; v_fills boolean := false;
begin
  if a.operation = 'god_change' and a.subject_kind = 'package_revisions' then
    v_id := try_uuid(a.args->'p_fields'->>'id');   -- the act can give the revision a new id
    v_fills := a.args->'p_fields' ? 'content' and exists (select 1 from package_revisions r where r.id::text = a.subject_id and unresolved_blocking_findings(r.id, r.content_sha256) = 0);
  end if;
  v_result := god_run_operation(a);
  if p_before is not null then
    -- only the pairs with a code that the act does not name are read again
    v_open := (select jsonb_agg(jsonb_build_object('was', b.revision, 'revision', case when b.revision::text = a.subject_id then coalesce(v_id, b.revision) else b.revision end,
                                                   'person', b.person, 'approver', b.approver, 'codes', o.codes))
                 from jsonb_to_recordset(p_before) as b(revision uuid, person uuid, approver boolean, codes text[])
                 cross join lateral (select array(select c from unnest(b.codes) c where split_part(c, '#', 1) <> all(a.rule_codes)) as codes) o where cardinality(o.codes) > 0);
    v_lost := array(select distinct split_part(c, '#', 1) from jsonb_to_recordset(v_open) as o(was uuid, revision uuid, person uuid, codes text[])
                      join god_gate_codes(v_open, god_act_moves(a)) n on n.revision = o.revision and n.person = o.person
                      join package_revisions r on r.id = o.revision cross join lateral unnest(o.codes) c
                     where not (c = any(n.codes)) and not (c = 'C-10#content' and v_fills and o.was::text = a.subject_id and r.content_sha256 = canonical_sha256(r.content))
                       and not (c = any(array['team:independent_review_missing', 'team:other_person_not_member']) and 'C-11' = any(n.codes)) order by 1);
    if cardinality(v_lost) > 0 then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: this change sets aside rules that the act does not name; name each of their codes too. Detail: %', array_to_string(v_lost, ', ') using errcode = 'P0001';
    end if;
  end if;
  return v_result;
end $$;
revoke all on function god_run_guarded(god_acts, jsonb) from public, anon, authenticated, service_role;
select v0275_patch('god_apply_act(uuid, uuid, bigint)', 'v_result := god_run_operation(a);', 'v_result := god_run_guarded(a, (select jsonb_agg(to_jsonb(x)) from god_gate_conditions(a) x));   -- 0275');

-- A waiting act keeps the conditions of its proposal, so the page and the approval find the same new condition (god_act_stale_reason).
alter table god_acts add column gate_conditions jsonb;
comment on column god_acts.gate_conditions is 'The Gate 1 conditions of the revisions that a waiting direct act can change, at its proposal: revision, person, codes (0275).';
-- If a condition that this act can change is new since the proposal, and the act does not name it. A revision that is made after the act does not count, or
-- each new draft makes each waiting act stale. For the same reason a cause counts one time here, without its row: one more finding
-- does not make an act stale. The exact comparison at the approval reads that revision and each row too.
create function god_act_new_condition(a god_acts) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from god_gate_conditions(a) n join package_revisions r on r.id = n.revision and r.created_at <= a.created_at cross join lateral unnest(n.codes) c
                  where split_part(c, '#', 1) <> all(a.rule_codes)
                    and not exists (select 1 from jsonb_to_recordset(coalesce(a.gate_conditions, '[]'::jsonb)) as o(revision uuid, person uuid, codes text[])
                                     where o.revision = n.revision and o.person = n.person
                                       and exists (select 1 from unnest(o.codes) p where regexp_replace(p, '(#[a-z]+):.*$', '\1') = regexp_replace(c, '(#[a-z]+):.*$', '\1'))))
$$;
revoke all on function god_act_new_condition(god_acts) from public, anon, authenticated, service_role;

-- The same rule at the proposal, so nobody approves a statement with a list that is not complete. The operation runs and is undone. Another refusal is
-- not raised here: it comes at the approval, as before.
create function god_act_try(p_act uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a god_acts;
begin
  select * into a from god_acts where id = p_act;
  if a.gate_conditions is null then return; end if;   -- nothing to take away
  begin
    perform set_config('cyberos.god_act_fn', 'approve_god_act', true);
    update god_acts set state = 'applying', applying_txid = txid_current(), approved_by = coalesce(directing_user_id, holder) where id = p_act returning * into a;
    perform set_config('cyberos.god_act', p_act::text, true);
    begin
      perform god_run_guarded(a, a.gate_conditions);
    exception when others then
      if position('sets aside rules that the act does not name' in sqlerrm) > 0 then raise; end if;
    end;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the try of a GOD act is undone' using errcode = 'P0275';   -- no caller sees it: the next line ends it
  exception when sqlstate 'P0275' then null;
  end;
end $$;
revoke all on function god_act_try(uuid) from public, anon, authenticated, service_role;

-- A review, a contribution, a member or the approver must not change between the check and the change. So a direct
-- change of a revision or a package locks the project, then the package, then the row, in the order of gate1_approve. An act on a membership or on
-- an approver locks the project first, as remove_member and appoint_approver do.
select v0275_patch('god_act_subject_lock(text, text, text, text, boolean)', $a$declare v_locked uuid[] := '{}';$a$, $a$declare v_row jsonb; v_locked uuid[] := '{}';$a$);
select v0275_patch('god_act_subject_lock(text, text, text, text, boolean)', E'  if p_kind is not null then\n',
  $a$  if p_fn = 'god_change' and p_kind = any(array['package_revisions', 'packages'])
     or p_fn = any(array['god_change', 'god_delete']) and p_kind = any(array['memberships', 'approver_assignments']) then   -- 0275
    v_row := god_subject_row(p_kind, p_id);
    perform 1 from projects where id = (v_row->>'project_id')::uuid for no key update;
    perform 1 from packages where id = coalesce(v_row->>'package_id', v_row->>'id')::uuid for update;
  end if;
  if p_kind is not null then
$a$);

-- A decision, a delivery and its parts: the projects and then the packages of the old and of the new subject, in the order of gate2_accept.
create function god_act_delivery_lock(p_operation text, p_kind text, p_id text, p_args jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_row jsonb; v_packages uuid[]; v_parts uuid[]; v_project uuid;
begin
  if not coalesce(p_operation = any(array['god_change', 'god_delete']) and god_kind_named(p_kind), false) then return; end if;
  -- a delete of another record can take parts of deliveries with it
  if p_operation = 'god_delete' then v_parts := god_delivery_parts(god_dependents(p_kind, p_id)); end if;
  if v_parts is null and p_kind <> all(array['decisions', 'submissions', 'submission_declarations', 'evidence_items', 'submission_runs']) then return; end if;
  v_row := god_subject_row(p_kind, p_id);
  select array_agg(x.package_id) into v_packages from (
    select s.package_id from submissions s where s.id in (try_uuid(v_row->>'submission_id'), try_uuid(p_args->'p_fields'->>'submission_id'), case when p_kind = 'submissions' then try_uuid(p_id) end) or s.id = any(v_parts)
    union select r.package_id from package_revisions r where p_kind = 'decisions' and r.id in (try_uuid(v_row->>'revision_id'), try_uuid(p_args->'p_fields'->>'revision_id'))) x;
  perform 1 from projects p where p.id in (select k.project_id from packages k where k.id = any(v_packages)) order by p.id for no key update;
  perform 1 from packages k where k.id = any(v_packages) order by k.id for update;
  if p_kind = 'decisions' then   -- the verdict reads the team case and the inventory
    perform pg_advisory_xact_lock_shared(hashtextextended('team:separation', 0));
    for v_project in select distinct k.project_id from packages k where k.id = any(v_packages) order by 1 loop
      perform pg_advisory_xact_lock(hashtextextended('coverage:' || v_project, 0));
    end loop;
  end if;
end $$;
revoke all on function god_act_delivery_lock(text, text, text, jsonb) from public, anon, authenticated, service_role;
select v0275_patch('approve_god_act(uuid, text, uuid, uuid, uuid, text)', '  perform god_act_subject_lock(op.fn,', E'  perform god_act_delivery_lock(a.operation, a.subject_kind, a.subject_id, a.args);   -- 0275\n  perform god_act_subject_lock(op.fn,');
select v0275_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', '    perform god_act_subject_lock(op.fn,', E'    perform god_act_delivery_lock(p_operation, p_subject_kind, p_subject_id, v_args);   -- 0275\n    perform god_act_subject_lock(op.fn,');

select v0275_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
  E'  -- the effect decides, not the operation (REQ-CH-06, revision v0.47)\n',
  $a$  -- an agent account that has a runner gives no verdict, also not by a direct change (0275)
  if god_gives_verdict(p_operation, p_subject_kind, p_subject_id, v_args) then perform owner_act_runner_guard(p_actor); end if;
  -- a change of an approval is an act of its own (0275): the detail says why
  if god_change_one_step(p_operation, p_subject_kind, p_subject_id, v_args, p_actor) is not null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: %. Detail: %',
      case p_subject_kind when 'decisions' then 'a GOD act changes a verdict only to the row that its gate writes now' else 'this change is not made in one GOD act' end,
      god_change_one_step(p_operation, p_subject_kind, p_subject_id, v_args, p_actor) using errcode = 'P0001';
  end if;
  -- a direct change or a delete names each rule code that it sets aside (REQ-GOD-05; 0275)
  if cardinality(god_act_unnamed_codes(p_operation, p_subject_kind, p_subject_id, v_args, p_actor, v_codes)) > 0 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: this change sets aside rules that the act does not name; name each of their codes too. Detail: %',
      array_to_string(god_act_unnamed_codes(p_operation, p_subject_kind, p_subject_id, v_args, p_actor, v_codes), ', ') using errcode = 'P0001';
  end if;
  -- the effect decides, not the operation (REQ-CH-06, revision v0.47)
$a$);
select v0275_patch('god_act_stale_reason(god_acts, uuid)',
  $a$     or god_statement(a.holder, a.operation,$a$,
  $a$     or god_act_new_condition(a)   -- 0275
     or (agent_has_runner(a.holder) and god_gives_verdict(a.operation, a.subject_kind, a.subject_id, a.args))   -- 0275
     or god_change_one_step(a.operation, a.subject_kind, a.subject_id, a.args, a.holder) is not null   -- 0275
     or cardinality(god_act_unnamed_codes(a.operation, a.subject_kind, a.subject_id, a.args, a.holder, a.rule_codes)) > 0   -- 0275
     or god_statement(a.holder, a.operation,$a$);

-- A GOD delete of a revision, of a designation of an evidence reviewer and of an override (REQ-GOD-05 gives each table a GOD delete). A delete that
-- names the code of the trigger gives the old row back, and each other delete is refused. The rules below that point are about a change, so
-- a delete does not ask for their codes (sdd:status_forward_only for a revision, sdd:range_ended_once for an ended designation).
select v0275_patch('package_revision_guard()', $a$Detail: package_revisions rows are immutable' using errcode = 'P0001'; end; end if;$a$,
  $a$Detail: package_revisions rows are immutable' using errcode = 'P0001'; end; return old; end if;$a$);
select v0275_patch('evidence_reviewer_history_guard()', $a$are never deleted' using errcode = 'P0001'; end; end if;$a$, $a$are never deleted' using errcode = 'P0001'; end; return old; end if;$a$);
select v0275_patch('overrides_immutable()', $a$overrides are append-only (C-32)' using errcode = 'P0001'; end; end$a$,
  $a$overrides are append-only (C-32)' using errcode = 'P0001'; end; return case when tg_op = 'DELETE' then old else new end; end$a$);
-- The order of the rows that go. A package names its approved revision and the revision names the package, so the package lets that revision go first.
-- And a row found late can be the parent of a row found early, such as a delivery and its version.
select v0275_patch('god_delete(text, text, uuid, uuid)', $a$declare v_deps jsonb; v_rows jsonb := '[]'::jsonb;$a$, $a$declare v_deps jsonb; v_rows jsonb := '[]'::jsonb; v_wait jsonb; v_removed boolean;$a$);
select v0275_patch('god_delete(text, text, uuid, uuid)', $a$    for d in select x from jsonb_array_elements(v_rows) x loop
      perform god_delete_row(d->>'kind', d->>'key');
    end loop;
    -- the row by its key of any type (T-GOD03-04)
    execute format('delete from public.%I t using jsonb_populate_record(null::public.%I, $1) k where %s', p_kind, p_kind, god_key_match(p_kind))
      using god_key_record(p_kind, p_id);
    get diagnostics v_n = row_count;
    if v_n = 0 then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
$a$, $a$    -- 0275: a package that goes lets its approved revision go first
    update packages set current_approved_revision = null
     where current_approved_revision is not null and id::text in (select p_id where p_kind = 'packages' union all select x->>'key' from jsonb_array_elements(v_rows) x where x->>'kind' = 'packages');
    -- 0275: the later revisions first, then what a revision names, so a long chain needs few rounds
    v_rows := (select coalesce(jsonb_agg(x order by case x->>'kind' when 'package_revisions' then 2 when 'packages' then 3 when 'projects' then 3 when 'users' then 3 else 1 end, r.rev desc nulls last, n), '[]'::jsonb)
                 from jsonb_array_elements(v_rows) with ordinality e(x, n) left join package_revisions r on x->>'kind' = 'package_revisions' and r.id::text = x->>'key');
    -- 0275: a row that another row of this delete still names waits for the next round; the subject goes after its rows, but before the rows that it
    -- names. A round that removes nothing is a real refusal, and it is raised.
    loop
      v_wait := '[]'::jsonb; v_removed := false;
      for d in select x from jsonb_array_elements(v_rows) x loop
        begin
          perform god_delete_row(d->>'kind', d->>'key'); v_removed := true;
        exception when foreign_key_violation then v_wait := v_wait || jsonb_build_array(d);
        end;
      end loop;
      if v_n is null then
        begin
          -- the row by its key of any type (T-GOD03-04)
          execute format('delete from public.%I t using jsonb_populate_record(null::public.%I, $1) k where %s', p_kind, p_kind, god_key_match(p_kind))
            using god_key_record(p_kind, p_id);
          get diagnostics v_n = row_count;
          if v_n = 0 then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
          v_removed := true;
        exception when foreign_key_violation then
          if not v_removed then raise; end if;
        end;
      end if;
      exit when v_n is not null and v_wait = '[]'::jsonb;
      if not v_removed then perform god_delete_row(v_wait->0->>'kind', v_wait->0->>'key'); end if;
      v_rows := v_wait;
    end loop;
$a$);

-- The proposal keeps the conditions with the act that waits.
select v0275_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', 'unattended, request_id, operation_input)', 'unattended, request_id, operation_input, gate_conditions)');
select v0275_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', 'v_unattended, p_request_id, v_input)', $a$v_unattended, p_request_id, v_input,
            case when not v_unattended then (select jsonb_agg(to_jsonb(x)) from god_gate_conditions(jsonb_populate_record(null::god_acts, jsonb_build_object(
              'holder', p_actor, 'operation', p_operation, 'args', v_args, 'subject_kind', p_subject_kind, 'subject_id', p_subject_id))) x) end)$a$);
-- The proposal of an act that waits tries it. An act that applies at once needs no try: god_apply_act refuses it.
select v0275_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', E'  if v_unattended then\n    -- applied at once under the standing statement.',
  E'  if not v_unattended then perform god_act_try(v_id); end if;   -- 0275\n  if v_unattended then\n    -- applied at once under the standing statement.');
-- A condition that came after the proposal, and that the statement does not name: the act is stale, as for each other change since then.
select v0275_patch('approve_god_act(uuid, text, uuid, uuid, uuid, text)', $a$  v_applied := god_apply_act(p_act, p_actor, null);
$a$, $a$  begin
    v_applied := god_apply_act(p_act, p_actor, null);
  exception when raise_exception then
    if position('sets aside rules that the act does not name' in sqlerrm) = 0 then raise; end if;   -- 0275
    update god_acts set state = 'stale', decided_at = now() where id = p_act;
    return god_act_fn_done(god_log_and_return(p_request_id, 'approve_god_act', p_actor, jsonb_build_object('status', 'stale', 'act_id', p_act, 'state', 'stale', 'reason', 'statement_stale')));
  end;
$a$);

drop function v0275_patch(text, text, text);
