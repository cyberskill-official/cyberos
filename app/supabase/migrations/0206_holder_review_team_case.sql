-- CyberOS SDD - schema v0, part 206: the holder's review condition takes the team case (T-GOD03-10; revision v0.30, R21, Q21 B;
-- DEC-512, DEC-517; spec AC-GOD-07; constitution C-11; baseline v0.11 D-083). The number is provisional: it takes the next free
-- number at merge. Security-sensitive (the gates' rules): reviewed at high effort.
--
-- holder_review_condition_met  takes the project's case from team_case of the package, as revision_view and the gates pass it to
--                              review_condition_met for S. A holder who has a part in the subject meets the condition when a
--                              person other than the holder reviewed the exact subject digest (as 0190). In a one-person
--                              project the independent review of C-11 also stands in, as it does for S. Its identity must not
--                              name the holder (independent_review_names). Without that condition, a holder could record its own
--                              independent review. Each review that is valid on the conditions of independent_review_ok counts.
--                              The signature and the callers do not change.
-- Privileges: granted to no role, as before.

create or replace function holder_review_condition_met(p_kind text, p_subject uuid, p_holder uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_sha text; v_package uuid;
begin
  if p_holder is null then return true; end if;   -- S records the verdict itself: review_condition_met is the whole check
  if p_kind = 'revision' then
    select content_sha256, package_id into v_sha, v_package from package_revisions where id = p_subject;
    if not found then return false; end if;
    if not (exists (select 1 from contributions where revision_id = p_subject and human_id = p_holder)
            or exists (select 1 from package_revisions where id = p_subject and (created_by = p_holder or ready_by = p_holder))
            or exists (select 1 from approval_requests where kind = 'gate1' and subject->>'revision' = p_subject::text and raised_by = p_holder)) then
      return true;
    end if;
    if exists (select 1 from reviews rv join users u on u.id = rv.reviewer_id and u.kind = 'person'
               where rv.revision_id = p_subject and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_holder) then
      return true;
    end if;
  elsif p_kind = 'delivery' then
    select content_sha256, package_id into v_sha, v_package from submissions where id = p_subject;
    if not found then return false; end if;
    if not (exists (select 1 from submission_declarations where submission_id = p_subject and human_id = p_holder)
            or exists (select 1 from submissions where id = p_subject and submitter_id = p_holder)
            or exists (select 1 from approval_requests where kind in ('gate2', 'acceptance') and subject->>'submission' = p_subject::text
                                                        and raised_by = p_holder)) then
      return true;
    end if;
    if exists (select 1 from submission_reviews r join users u on u.id = r.reviewer_id and u.kind = 'person'
               where r.submission_id = p_subject and r.subject_sha256 = v_sha and r.reviewer_id <> p_holder) then
      return true;
    end if;
  else
    return false;
  end if;
  -- The team case (revision v0.30, R21). In a one-person project, an independent review of C-11 stands in for the holder, as it
  -- does for S. The review must not name the holder. Each valid review counts, not only the newest one (review of 50bfeead3,
  -- L-1). A review is valid on the conditions of independent_review_ok: the exact digest, the report still bound to the project,
  -- and an identity that does not name the current approver.
  if team_case(v_package)->>'case' = 'one' then
    return exists (select 1 from independent_reviews r
                    where r.subject_kind = p_kind and r.subject_id = p_subject and r.subject_sha256 = v_sha
                      and exists (select 1 from object_bindings b
                                   where b.sha256 = r.report_sha256 and b.project_id = r.project_id and b.tombstoned_at is null)
                      and not exists (select 1 from approver_assignments a
                                       where a.project_id = r.project_id and a.effective_to is null and independent_review_names(r.identity, a.user_id))
                      and not coalesce(independent_review_names(r.identity, p_holder), true));
  end if;
  return false;
end $$;
