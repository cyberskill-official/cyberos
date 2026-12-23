-- CyberOS SDD - schema v0, part 220: a decided version shows the proof its decision counted (counted-proof-decided; review round 5
-- of 52ee224, L-3, sdd/records/evidence/team/t-team01-11-12-reviews-2026-11-29/round-5-52ee224.md). The number is provisional: the
-- merge gives it the next free number. A grant migration: counted_proof names is_current_approver.
--
-- counted_proof  as before for a version with no Gate 2 decision. For a decided version, it answers the proof that the
--                decision's generated_scope names, when the decision names this run. For another run, it answers the newest
--                proof that the rules of the case accept among the proofs recorded by the time of the decision. Before, a later
--                proof of the run (for example another reviewer's fail) replaced the pass on the decided version's page. But the
--                decision kept its own proof. A proof still judges the run for every undecided version, as before (round 5:
--                "for an undecided Y: none"). The callers are the named runs of delivery_view, the proof check of a given
--                proof, and proof_offered. Each reads the same function, so the page, the home item and the check agree
--                (DEC-248 clause 2).
-- proof_offered  see its own comment below (review 1b M-2 of batch D2): a decided version offers no proof control.
-- Privileges: as before. The signatures do not change.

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

-- proof_offered  as migration 0142, but it answers false first when the version has a Gate 2 decision, in every case (review 1b
--                M-2). Before, it ended its offer when a proof counted. A later proof never counts for a decided version now. So
--                in the cases of one and two people, a decided version offered the control without end.
CREATE OR REPLACE FUNCTION public.proof_offered(p_run uuid, p_submission uuid, p_actor uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_rule jsonb; v_project uuid; v_creator uuid;
begin
  -- 0220 (review 1b M-2): a decided version awaits no proof, in every case
  if exists (select 1 from decisions d where d.submission_id = p_submission and d.gate = 2) then return false; end if;
  if counted_proof(p_run, p_submission) is not null then return false; end if;   -- not awaited: this version has a proof that counts
  v_rule := proof_write_rule(p_run, p_actor);
  if v_rule->>'refusal' is not null then return false; end if;                    -- record_proof would refuse it
  -- one and two people: whoever the case lets prove, unless the version's own package is in full separation (0142: the write-time
  -- case can be the project's current-members case, lower than the package's)
  if v_rule->>'case' <> 'full'
     and (select team_case(s.package_id)->>'case' from submissions s where s.id = p_submission) <> 'full' then return true; end if;
  select project_id, created_by into v_project, v_creator from run_manifests where id = p_run;
  return p_actor is distinct from v_creator                                       -- never the run's creator (row 61)
     and coalesce(is_current_evidence_reviewer(v_project, p_actor), false)
     -- the given version is the latest of its own delivery and has no Gate 2 decision: a superseded or decided version's row offers
     -- none (review rounds 3 and 4), while another delivery naming the run does not hide this one's (round 4 H-1)
     and exists (select 1 from submissions s where s.id = p_submission
                   and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                   and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2))
     and not exists (select 1 from proofs pf where pf.run_manifest_id = p_run and pf.assessed_by = p_actor
                      and pf.assessed_by = evidence_reviewer_at(pf.project_id, pf.created_at));
end $function$;

revoke execute on function proof_offered(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function proof_offered(uuid, uuid, uuid) to service_role;
