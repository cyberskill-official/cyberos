-- CyberOS SDD - schema v0, part 188: a GOD holder who has a part in a gate's subject does not pass the separation of duties as S
-- (T-GOD03-10; baseline v0.11 D-083; spec SPEC v0.38 AC-GOD-07; constitution C-11; the security review of 0183, finding HIGH).
-- The number is provisional: it takes the next free number at merge. Security-sensitive (access rules: who decides a gate):
-- reviewed at high effort.
--
-- The problem: in gate1_approve and gate2_accept, 0183 makes S the actor when a GOD holder records S's verdict. The contribution,
-- review and separation checks then run only against S. A holder who made the subject could record its verdict as S, with no
-- review by another person.
--
-- holder_review_condition_met  true when the holder has no part in the subject, or when a person other than the holder reviewed
--                       the exact subject digest. Else false. The holder has a part when the holder:
--                       - for a revision: declared a contribution to it, created it, marked it ready, or raised its gate1
--                         request;
--                       - for a delivery version: is declared on it, submitted it, or raised its gate2 or acceptance request.
--                       It is true when no holder is given (S records the verdict itself). Only database functions call it.
-- gate1_approve, gate2_accept  after the own-contribution check of S, the same check runs for the holder. A holder who has a part
--                       is refused with C-11, unless a person other than the holder reviewed the exact subject, or the call
--                       cites a C-11 override on this subject, or a GOD act sets C-11 aside. The approved texts do not say
--                       which code refuses a holder. C-11 is the code of this separation check, so the holder gets it
--                       (reading of this task; the coordinator records it for the analyst).
-- revision_view, delivery_view  review_condition_met is true only when the condition holds for S and for the holder who reads
--                       the screen.
-- Privileges: holder_review_condition_met is granted to no role. A patched function keeps its grants.

create function migration_0188_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0188: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
create function holder_review_condition_met(p_kind text, p_subject uuid, p_holder uuid) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare v_sha text;
begin
  if p_holder is null then return true; end if;   -- S records the verdict itself: review_condition_met is the whole check
  if p_kind = 'revision' then
    select content_sha256 into v_sha from package_revisions where id = p_subject;
    if not found then return false; end if;
    if not (exists (select 1 from contributions where revision_id = p_subject and human_id = p_holder)
            or exists (select 1 from package_revisions where id = p_subject and (created_by = p_holder or ready_by = p_holder))
            or exists (select 1 from approval_requests where kind = 'gate1' and subject->>'revision' = p_subject::text and raised_by = p_holder)) then
      return true;
    end if;
    return exists (select 1 from reviews rv join users u on u.id = rv.reviewer_id and u.kind = 'person'
                   where rv.revision_id = p_subject and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_holder);
  elsif p_kind = 'delivery' then
    select content_sha256 into v_sha from submissions where id = p_subject;
    if not found then return false; end if;
    if not (exists (select 1 from submission_declarations where submission_id = p_subject and human_id = p_holder)
            or exists (select 1 from submissions where id = p_subject and submitter_id = p_holder)
            or exists (select 1 from approval_requests where kind in ('gate2', 'acceptance') and subject->>'submission' = p_subject::text
                                                        and raised_by = p_holder)) then
      return true;
    end if;
    return exists (select 1 from submission_reviews r join users u on u.id = r.reviewer_id and u.kind = 'person'
                   where r.submission_id = p_subject and r.subject_sha256 = v_sha and r.reviewer_id <> p_holder);
  end if;
  return false;
end $$;
revoke execute on function holder_review_condition_met(text, uuid, uuid) from public, anon, authenticated, service_role;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- the two gates
select migration_0188_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)',
$a$  -- a current GOD holder records S's verdict where S is the approver: the checks below run for S, and the decision names both (D-083)$a$,
$a$  -- a current GOD holder records S's verdict where S is the approver: the checks below run for S, and the decision names both (D-083).
  -- The own-part check runs for the holder too (0188)$a$);
select migration_0188_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)',
$a$  -- 0083 (REQ-J03-06): only an unresolved blocking finding blocks; a resolved one no longer does$a$,
$a$  -- 0188 (C-11; the security review of 0183): a holder who has a part in the revision records S's verdict only after a person
  -- other than the holder reviewed its exact digest
  if v_rule is distinct from 'C-11' and not holder_review_condition_met('revision', p_revision, v_holder) then
    if not god_set_aside('C-11', 'package_revisions', p_revision) then raise exception 'ERR_UNPROCESSABLE: [C-11] When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first. Detail: the GOD holder who records the verdict for S has a part in this revision. No other person reviewed its exact digest (0188)' using errcode = 'P0001'; end if;
  end if;
  -- 0083 (REQ-J03-06): only an unresolved blocking finding blocks; a resolved one no longer does$a$);

select migration_0188_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)',
$a$  -- a current GOD holder records S's acceptance where S is the approver: the checks below run for S, and the decision names both (D-083)$a$,
$a$  -- a current GOD holder records S's acceptance where S is the approver: the checks below run for S, and the decision names both (D-083).
  -- The own-part check runs for the holder too (0188)$a$);
select migration_0188_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)',
$a$  -- AC-42: the decision states generated scope.$a$,
$a$  -- 0188 (C-11; the security review of 0183): a holder who has a part in the delivery version records S's acceptance only after a
  -- person other than the holder reviewed its exact digest
  if v_rule is distinct from 'C-11' and not holder_review_condition_met('delivery', p_submission, v_holder) then
    if not god_set_aside('C-11', 'submissions', p_submission) then raise exception 'ERR_UNPROCESSABLE: [C-11] When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first. Detail: the GOD holder who records the acceptance for S has a part in this delivery. No other person reviewed its exact digest (0188)' using errcode = 'P0001'; end if;
  end if;
  -- AC-42: the decision states generated scope.$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- the two screens: the condition holds for S and for the holder who reads the screen
select migration_0188_patch('revision_view(uuid, uuid, text)',
$a$review_condition_met('revision', p_revision, coalesce(v_owner, p_actor), team_case(v_package)->>'case'),$a$,
$a$review_condition_met('revision', p_revision, coalesce(v_owner, p_actor), team_case(v_package)->>'case')
      and holder_review_condition_met('revision', p_revision, case when v_owner is not null and v_owner <> p_actor then p_actor end),$a$);
select migration_0188_patch('delivery_view(uuid, uuid, text)',
$a$review_condition_met('delivery', s.id, coalesce(v_owner, p_actor), v_case),$a$,
$a$review_condition_met('delivery', s.id, coalesce(v_owner, p_actor), v_case)
          and holder_review_condition_met('delivery', s.id, case when v_owner is not null and v_owner <> p_actor then p_actor end),$a$);

drop function migration_0188_patch(text, text, text);
