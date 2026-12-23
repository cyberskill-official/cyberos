-- CyberOS SDD - schema v0, part 211: the class 4 findings of the state machine audit (sm-audit-lows class 4;
-- sdd/records/audit-2026-12-06-state-machines.md; DEC-248). The number is provisional: the merge gives it the next free number.
-- Security-sensitive (access rules): review it at high effort.
--
-- god_holders_one_current  a unique index: one current GOD holding for each person or identity (effective_to is null). The two
--                          grant_god functions already read "a current holding exists" under the GOD record's lock. They then
--                          answer unchanged, so no writer makes a second holding. The index states that rule in the schema. It
--                          replaces the plain index god_holders_current_idx of migration 0013 (same column, same predicate).
--                          If one user has two current holdings, the migration stops with a message and changes nothing.
-- decisions_gate1_not_acceptance
--                          a check: a Gate 1 decision is never an acceptance (verdict accept is for Gate 2, DEC-144). Every
--                          writer in every migration (gate1_approve and bootstrap_load) writes approve at Gate 1. The check
--                          refuses accept only, and not reject. The journal tests change a Gate 1 verdict to reject, with the
--                          immutability trigger off. They show that the journal check finds the change (the audit's
--                          break-check, audit-2026-11-10-state-machines.md). The check is NOT VALID, as
--                          decisions_gate2_is_acceptance (migration 0109). Existing rows are not scanned. Postgres still
--                          checks each later insert and update.
-- record_lesson            as before, but the package and the revision that the call names must be of the project that it
--                          names. A package of another project, or a revision of another package, is refused with
--                          sdd:record_missing (ERR_NOT_FOUND). A submission of another project is refused in the same way
--                          (record_release). The membership check stays first. So a person who is not a member learns
--                          nothing about the records.
-- Privileges: as before. The signature of record_lesson does not change.

do $$
begin
  if exists (select 1 from god_holders where effective_to is null group by user_id having count(*) > 1) then
    raise exception 'migration 0211: a user has two current GOD holdings; end one with revoke_god before this migration';
  end if;
end $$;
create unique index god_holders_one_current on god_holders (user_id) where effective_to is null;
drop index god_holders_current_idx;

alter table decisions add constraint decisions_gate1_not_acceptance check (gate <> 1 or verdict <> 'accept') not valid;

-- a lesson of the project: its package and its revision belong to the project named (see the header)
create or replace function record_lesson(p_project uuid, p_package uuid, p_revision uuid, p_text text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_lesson', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  if p_package is not null and not exists (select 1 from packages where id = p_package and project_id = p_project) then
    raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: package is not in this project' using errcode = 'P0002';
  end if;
  if p_revision is not null and not exists (select 1 from package_revisions where id = p_revision and project_id = p_project
                                                                                 and (p_package is null or package_id = p_package)) then
    raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: revision is not in this project or this package' using errcode = 'P0002';
  end if;
  insert into lessons (project_id, package_id, revision_id, text, created_by) values (p_project, p_package, p_revision, p_text, p_actor) returning id into v_id;
  return log_and_return(p_request_id, 'record_lesson', p_actor, jsonb_build_object('status', 'proposed', 'lesson_id', v_id));
end $$;
revoke execute on function record_lesson(uuid, uuid, uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function record_lesson(uuid, uuid, uuid, text, uuid, uuid) to service_role;
