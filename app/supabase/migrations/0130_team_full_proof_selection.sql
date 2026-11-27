-- CyberOS SDD — schema v0, part 130: the full-separation proof selection as today, plus the creator check (SDD-TEAM-01, state audit
-- H-1, option A; pending item team01-proof-selection-text; spec v0.15 REQ-TEAM-04, REQ-TEAM-11, AC-TEAM-03; ADR-013 point 3).
-- Signatures and grants are unchanged; the one- and two-person cases are unchanged.
--
-- generation_proof_assessor_ok  full separation: judges the proof it is given by today's checks again (base e7e69ffd3, verbatim), plus
--                               the one fixed check that the run's creator did not record it; 0125's restriction to the proof
--                               run_reviewer_proof chooses is dropped, so generated_scope_proof (unchanged) again counts the newest
--                               proof that passes, and an older valid proof counts where a newer one fails.
-- counted_proof                 full separation: that same choice, the newest proof generation_proof_assessor_ok accepts.
-- run_reviewer_proof, delivery_view, resume_view  unchanged: the proof shown and awaited in full separation is today's (the newest by
--                               the evidence reviewer of its time) with the creator's skipped (0125).

create or replace function public.generation_proof_assessor_ok(p_proof uuid, p_submission uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_case text; v_run uuid;
begin
  -- 0125 (REQ-TEAM-04, ADR-013 point 3): by the gate's case. One and two people: the proof counted_proof names. 0130 (H-1, option A):
  -- full separation, the proof given judged by today's checks, verbatim, plus only that the run's creator did not record it.
  select team_case(s.package_id)->>'case' into v_case from submissions s where s.id = p_submission;
  select run_manifest_id into v_run from proofs where id = p_proof;
  if v_case is null or v_run is null then return false; end if;
  if v_case <> 'full' then return coalesce(p_proof = counted_proof(v_run, p_submission), false); end if;
  return (
  select exists (select 1 from proofs p join submissions s on s.id = p_submission
      where p.id = p_proof and p.project_id = s.project_id and p.assessed_by <> s.submitter_id
        and not exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p.assessed_by)
        and p.assessed_by = evidence_reviewer_at(s.project_id, p.created_at)   -- 0027: the evidence reviewer designated when the proof was recorded
        -- 0102 (REC-AUDIT-005 H8, REQ-ACC-07): not the person who now holds the gate, asked while the version is undecided
        and (exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2) or not is_current_approver(s.project_id, p.assessed_by))
        -- 0130: not the run's creator; a creator's proof exists only when written under the one- or two-person case
        and p.assessed_by <> (select rm.created_by from run_manifests rm where rm.id = p.run_manifest_id)));
end $function$;

create or replace function public.counted_proof(p_run uuid, p_submission uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_case text; v_id uuid; v_by uuid;
begin
  select * into s from submissions where id = p_submission;
  if not found then return null; end if;
  v_case := team_case(s.package_id)->>'case';
  if v_case = 'one' then              -- the approver's of its time (the run's creator included)
    select pf.id into v_id from proofs pf
     where pf.run_manifest_id = p_run and pf.project_id = s.project_id and pf.assessed_by = approver_at(pf.project_id, pf.created_at)
     order by pf.seq desc limit 1;
    return v_id;
  elsif v_case = 'two' then           -- the evidence reviewer's of its time, not the current approver while the version is undecided
    select pf.id, pf.assessed_by into v_id, v_by from proofs pf
     where pf.run_manifest_id = p_run and pf.project_id = s.project_id and pf.assessed_by = evidence_reviewer_at(pf.project_id, pf.created_at)
     order by pf.seq desc limit 1;
    if v_id is not null and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
       and is_current_approver(s.project_id, v_by) then return null; end if;
    return v_id;
  end if;
  -- full separation (0130, H-1 option A): generated_scope_proof's choice, the newest proof today's checks and the creator check accept
  select x.id into v_id from proofs x where x.run_manifest_id = p_run and generation_proof_assessor_ok(x.id, p_submission) order by x.seq desc limit 1;
  return v_id;
end $function$;
