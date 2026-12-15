-- CyberOS SDD - schema v0, part 206: the holder's review condition takes the team case (T-GOD03-10; revision v0.30, R21, Q21 B;
-- DEC-512, DEC-517; spec AC-GOD-07; constitution C-11; baseline v0.11 D-083). The number is provisional: it takes the next free
-- number at merge. Security-sensitive (the gates' rules): reviewed at high effort.
--
-- holder_review_condition_met  takes the project's case from team_case of the package, as revision_view and the gates pass it to
--                              review_condition_met for S. A holder who has a part in the subject meets the condition when a
--                              person other than the holder reviewed the exact subject digest (as 0190). In a one-person
--                              project the independent review of C-11 also stands in, as it does for S. Its identity must not
--                              name the holder (independent_review_names). Without that condition, a holder could record its own
--                              independent review. Each valid review counts (independent_reviews_valid).
--                              The signature and the callers do not change.
-- independent_reviews_valid    new: the valid independent reviews of a subject's exact digest. It holds the conditions that
--                              independent_review_ok had (review of 0693992d5, M-A; DEC-248). No role runs it.
-- independent_review_ok        selects the newest row of independent_reviews_valid, with the same order as before (recorded_at
--                              desc, then id desc). Its signature and grants do not change.
-- Privileges: holder_review_condition_met is granted to no role, as before.

create function independent_reviews_valid(p_kind text, p_subject uuid, p_sha text) returns setof independent_reviews
language sql stable security definer set search_path = public as $$
  -- The valid independent reviews of a subject's exact digest. A check that can change after the record was written is read
  -- again: the report must still be bound to the project (a tombstone ends it), and the identity must not name the project's
  -- current approver (one appointed after the record).
  select r.* from independent_reviews r
   where r.subject_kind = p_kind and r.subject_id = p_subject and r.subject_sha256 = p_sha
     and exists (select 1 from object_bindings b where b.sha256 = r.report_sha256 and b.project_id = r.project_id and b.tombstoned_at is null)
     and not exists (select 1 from approver_assignments a where a.project_id = r.project_id and a.effective_to is null and independent_review_names(r.identity, a.user_id));
$$;
revoke execute on function independent_reviews_valid(text, uuid, text) from public, anon, authenticated, service_role;

create or replace function independent_review_ok(p_kind text, p_subject uuid, p_sha text) returns uuid
language sql stable security definer set search_path = public as $$
  -- the newest valid review, as before: the newest recorded_at, then the highest id
  select r.id from independent_reviews_valid(p_kind, p_subject, p_sha) r order by r.recorded_at desc, r.id desc limit 1;
$$;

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
  -- does for S. Each valid review counts, not only the newest one (review of 50bfeead3, L-1). independent_reviews_valid holds
  -- the conditions of a valid review. The review must also not name the holder.
  if team_case(v_package)->>'case' = 'one' then
    return exists (select 1 from independent_reviews_valid(p_kind, p_subject, v_sha) r
                    where not coalesce(independent_review_names(r.identity, p_holder), true));
  end if;
  return false;
end $$;
