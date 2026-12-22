-- CyberOS SDD - schema v0, part 220: a decided version shows the proof its decision counted (counted-proof-decided; review round 5
-- of 52ee224, L-3, sdd/records/evidence/team/t-team01-11-12-reviews-2026-11-29/round-5-52ee224.md). The number is provisional: the
-- merge gives it the next free number. A grant migration: counted_proof names is_current_approver.
--
-- counted_proof  as before for a version with no Gate 2 decision. For a decided version: the proof that its decision's
--                generated_scope names, when the decision names this run; for another run, the newest proof that the rules of
--                the case accept among those recorded by the time of the decision. Before, a later proof of the run (for example
--                another reviewer's fail) replaced the pass on the decided version's page, although the decision kept its own
--                proof. A proof still judges the run for every undecided version, as before (round 5: "for an undecided Y: none").
--                Callers: delivery_view's named runs, the proof check of a given proof, and proof_offered; each reads the same
--                function, so the page, the home item and the check agree (DEC-248 clause 2).
-- Privileges: as before. The signature does not change.

CREATE OR REPLACE FUNCTION public.counted_proof(p_run uuid, p_submission uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_case text; v_id uuid; v_by uuid; v_scope jsonb; v_decided timestamptz;
begin
  select * into s from submissions where id = p_submission;
  if not found then return null; end if;
  -- 0220 (counted-proof-decided; round 5 of 52ee224, L-3): a decided version keeps the proof of its decision. Its Gate 2 decision
  -- names the run and the proof it counted (generated_scope); for that run the answer is that proof. For any other run, only a
  -- proof recorded by the time of the decision counts, so a later proof of the run does not change what a decided version shows.
  select d.generated_scope, d.decided_at into v_scope, v_decided from decisions d
   where d.submission_id = s.id and d.gate = 2 order by d.decided_at desc limit 1;
  if v_scope->>'run_manifest_id' = p_run::text and v_scope->>'proof_id' is not null then
    return (v_scope->>'proof_id')::uuid;
  end if;
  v_case := team_case(s.package_id)->>'case';
  if v_case = 'one' then              -- the approver's of its time (the run's creator included)
    select pf.id into v_id from proofs pf
     where pf.run_manifest_id = p_run and pf.project_id = s.project_id and pf.assessed_by = approver_at(pf.project_id, pf.created_at)
       and (v_decided is null or pf.created_at <= v_decided)
     order by pf.seq desc limit 1;
    return v_id;
  elsif v_case = 'two' then           -- the evidence reviewer's of its time, not the current approver while the version is undecided
    select pf.id, pf.assessed_by into v_id, v_by from proofs pf
     where pf.run_manifest_id = p_run and pf.project_id = s.project_id and pf.assessed_by = evidence_reviewer_at(pf.project_id, pf.created_at)
       and (v_decided is null or pf.created_at <= v_decided)
     order by pf.seq desc limit 1;
    if v_id is not null and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
       and is_current_approver(s.project_id, v_by) then return null; end if;
    return v_id;
  end if;
  -- full separation (0131, H-1 option A): generated_scope_proof's choice, the newest proof today's checks and the creator check accept
  select x.id into v_id from proofs x where x.run_manifest_id = p_run and generation_proof_assessor_ok(x.id, p_submission)
    and (v_decided is null or x.created_at <= v_decided) order by x.seq desc limit 1;
  return v_id;
end $function$;

revoke execute on function counted_proof(uuid, uuid) from public, anon, authenticated;
grant execute on function counted_proof(uuid, uuid) to service_role;
