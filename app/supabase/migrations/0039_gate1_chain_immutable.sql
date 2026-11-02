-- CyberOS SDD — schema v0, part 39: the Gate 1 chain is immutable in the database, whatever the role (REC-AUDIT-004 F-042, C-33 bug
-- path; C-14, C-32, ADR-001 append-only decision history, architecture section 2 "immutable tables have no UPDATE grants").
-- service_role holds UPDATE and DELETE on every table (0011) and nothing refused a change to a Gate 1 verdict, a review, a
-- contribution declaration, a draft version or an approved revision's content; the guards of 0016 onward covered only the tables
-- created from 0013. Triggers now refuse, for every role including the migration owner (TRUNCATE is not a row change and stays the
-- staging-suite reset):
--   decisions, reviews, contributions, draft_versions   every UPDATE and DELETE (forbid_change, 0016)
--   package_revisions                                   every DELETE, and every UPDATE except the status moving forward
--                                                       (draft to ready, draft or ready to approved, approved to superseded)
--                                                       with ready_at and ready_by set once, on draft to ready; no other column
-- The writers are unchanged: mark_ready (draft to ready with ready_at, ready_by), gate1_approve (draft with a cited C-10 or ready
-- to approved; the previous approved revision to superseded). tests/audit4_immutability.test.ts.

drop trigger if exists decisions_immutable on decisions;
create trigger decisions_immutable before update or delete on decisions for each row execute function forbid_change();
drop trigger if exists reviews_immutable on reviews;
create trigger reviews_immutable before update or delete on reviews for each row execute function forbid_change();
drop trigger if exists contributions_immutable on contributions;
create trigger contributions_immutable before update or delete on contributions for each row execute function forbid_change();
drop trigger if exists draft_versions_immutable on draft_versions;
create trigger draft_versions_immutable before update or delete on draft_versions for each row execute function forbid_change();

create or replace function package_revision_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'ERR_UNPROCESSABLE: package_revisions rows are immutable' using errcode = 'P0001'; end if;
  if (to_jsonb(new) - array['status', 'ready_at', 'ready_by']) is distinct from (to_jsonb(old) - array['status', 'ready_at', 'ready_by']) then
    raise exception 'ERR_UNPROCESSABLE: package_revisions rows are immutable; only the status changes' using errcode = 'P0001';
  end if;
  if new.status is not distinct from old.status and new.ready_at is not distinct from old.ready_at and new.ready_by is not distinct from old.ready_by then
    return new;                                                                   -- nothing changes
  end if;
  if not ((old.status = 'draft' and new.status = 'ready' and old.ready_at is null and new.ready_at is not null and new.ready_by is not null)
       or (old.status in ('draft', 'ready') and new.status = 'approved')
       or (old.status = 'approved' and new.status = 'superseded'))
     or (old.status <> 'draft' or new.status <> 'ready') and (new.ready_at is distinct from old.ready_at or new.ready_by is distinct from old.ready_by) then
    raise exception 'ERR_UNPROCESSABLE: a package revision''s status only ever moves forward (% to % refused)', old.status, new.status using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists package_revisions_guard on package_revisions;
create trigger package_revisions_guard before update or delete on package_revisions for each row execute function package_revision_guard();

-- Privileges: no grant (a trigger function); revoked as in 0027.
revoke execute on function package_revision_guard() from public, anon, authenticated;
