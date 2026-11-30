-- CyberOS SDD — schema v0, part 142: proof_offered keeps full separation's checks for a version whose package is in full separation
-- (T-TEAM01-08, the state audit's M-1 at 15cfe9fd5, sdd/records/evidence/team/state-audit-15cfe9fd5-2026-11-30.md; DEC-335 answer
-- 12, plan §6 row 61). 0141 chose the offer rule by proof_write_rule's case, which falls back to project_team_case (current members
-- only) when no latest undecided version names the run or such versions disagree. team_case also counts former members and declared
-- humans, so after the organization owner removes members a full package's version took the one- and two-person branch: a superseded
-- or decided version's row offered the control the home view did not, against 0141's own rule.
--
-- The same fallback also covers one run named by the latest undecided versions of a full package and a lower one (the audit's
-- second path): there proof_write_rule's creator refusal, which applies only in its full case, did not reach the full package's row.
--
-- proof_offered   the one- and two-person branch only when the version's own package is not in full separation either; otherwise
--                 the full-separation checks of 0141 apply, now with the run's creator excluded in the branch itself (plan §6 row 61:
--                 "never to the run's creator"; redundant where proof_write_rule's case is full, which refuses the creator already;
--                 review M-1 of PR #617). Narrower only: what it offers is still a subset of what record_proof allows (AC-TEAM-03),
--                 and nothing changes for one- or two-person packages. Replaced in place with its signature, so its grants stay as
--                 they were.

create or replace function proof_offered(p_run uuid, p_submission uuid, p_actor uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_rule jsonb; v_project uuid; v_creator uuid;
begin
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
end $$;
