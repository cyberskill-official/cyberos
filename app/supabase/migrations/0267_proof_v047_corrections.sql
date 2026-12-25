-- T-V047-01, item C (revision v0.47; spec REQ-J05-08 and REQ-TEAM-04, AC-61, AC-TEAM-03; plan section 6 row 61; DEC-248 clauses 2 and 3).
-- It depends on 0254. The number is provisional: it is taken as the next free one at merge. Security-sensitive (who may prove): reviewed
-- at high effort.
--
-- 1. proof_person_refusal: why the proof of a person does not count for a version in full separation. The four checks were in
--    generation_proof_assessor_ok, and delivery_view had a copy of three. Gate 2 (generation_proof_assessor_ok), the proof control and the
--    home item (proof_offered), and the two reasons of the delivery page (delivery_view) now read this one function.
-- 2. proof_offered: in full separation the control is offered only to an evidence reviewer whose own proof can count. Before, a reviewer
--    who submitted the version, is declared on it or is the approver was offered a control whose proof Gate 2 does not count.
-- 3. delivery_view: reviewer_refusal says why the proof of the present evidence reviewer cannot count, so the page says that another
--    evidence reviewer must record it.
-- No Gate 2 outcome changes, record_proof does not change, and no row changes. The bodies change by patch, so that a change of another part
-- to the same function stays. Each anchor must be found exactly one time, or the migration stops and changes nothing.
-- Rollback: this part is forward-only. To undo it, a later part patches the three bodies back and drops the function.

create function v047_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0267: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v047_patch(text, text, text) from public, anon, authenticated, service_role;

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
  $a$        -- 0267: not the submitter, a declared human, the person who now holds the gate (0102), or the run's creator (0131)
        and proof_person_refusal(p.run_manifest_id, s.id, p.assessed_by) is null));$a$);

select v047_patch('proof_offered(uuid, uuid, uuid)',
  $a$  select project_id, created_by into v_project, v_creator from run_manifests where id = p_run;$a$,
  $a$  -- 0267 (revision v0.47, AC-61): in full separation, nobody is offered a proof that Gate 2 does not count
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
  $a$                          -- 0267 (revision v0.47): full separation, while the version awaits a proof of this run: why the proof of the
                          -- present evidence reviewer cannot count, so another evidence reviewer must record it; or null
                          'reviewer_refusal', case when v_case = 'full' and rp.proof_id is null and proof_contract_refusal(rm.contract_id, s.id) is null
                                                   then proof_person_refusal(rm.id, s.id, (current_evidence_reviewer(s.project_id)->>'user_id')::uuid) end,
                          'can_prove', proof_offered(rm.id, s.id, p_actor))$a$);

drop function v047_patch(text, text, text);
