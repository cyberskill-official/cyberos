-- CyberOS SDD — schema v0, part 56: the logs, the generation records and the effective ranges are immutable in the database,
-- whatever the role (REC-AUDIT-004 F-042, the rest after 0039; C-33 bug path; C-14, C-32, ADR-001, architecture section 2
-- "immutable tables have no UPDATE grants", AC-03 removal never rewrites attribution).
-- service_role holds UPDATE and DELETE on every table (0011) and 0039 guarded only the Gate 1 chain. Every UPDATE the schema's
-- functions perform on these tables was inspected (none deletes from any of them):
--   request_log, exports, generation_contracts, run_manifests, proofs, coverage_units, authorizations, progress_reports,
--   object_access_log                       no writer updates them (a new row is the next state)    every UPDATE and DELETE refused
--   objects                                 no writer updates them; mirror_status is the one field  DELETE refused; UPDATE only of
--                                           a mirroring job is to move                               mirror_status
--   object_bindings                         tombstoned in place (a tombstone is not reversed, 0051)  DELETE refused; UPDATE only of
--                                                                                                    tombstoned_at, null to a time
--   memberships, approver_assignments,      ended by remove_member, appoint_approver, revoke_god     DELETE refused; UPDATE only of
--   org_admins, god_holders                 (effective_to; god_holders also revoked_by)              those columns, null to a value,
--                                                                                                    once
-- Triggers refuse for every role including the migration owner (TRUNCATE is not a row change and stays the staging-suite
-- reset). A later migration that must backfill one of these tables disables the trigger for that one statement, as 0049 did.
-- The privilege catalog states that service_role immutability is enforced by triggers, not grants. tests/audit4_history.test.ts.

-- range_end_guard(column, ...): refuses DELETE, and any UPDATE that changes a column other than the named ones or changes a
-- named one other than from null to a value. Used for the effective ranges and the binding tombstone.
create or replace function range_end_guard() returns trigger language plpgsql as $$
declare v_cols text[] := tg_argv[0:tg_nargs - 1]; c text; o jsonb; n jsonb;
begin
  if tg_op = 'DELETE' then raise exception 'ERR_UNPROCESSABLE: % rows are immutable', tg_table_name using errcode = 'P0001'; end if;
  if (to_jsonb(new) - v_cols) is distinct from (to_jsonb(old) - v_cols) then
    raise exception 'ERR_UNPROCESSABLE: % rows are immutable; a range is only ever ended, once', tg_table_name using errcode = 'P0001';
  end if;
  foreach c in array v_cols loop
    o := to_jsonb(old) -> c; n := to_jsonb(new) -> c;
    if o is distinct from n and (jsonb_typeof(o) <> 'null' or jsonb_typeof(n) = 'null') then
      raise exception 'ERR_UNPROCESSABLE: % rows are immutable; a range is only ever ended, once (% refused)', tg_table_name, c using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $$;

create or replace function object_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'ERR_UNPROCESSABLE: objects rows are immutable' using errcode = 'P0001'; end if;
  if (to_jsonb(new) - 'mirror_status') is distinct from (to_jsonb(old) - 'mirror_status') then
    raise exception 'ERR_UNPROCESSABLE: objects rows are immutable; only its mirror status changes' using errcode = 'P0001';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['request_log', 'exports', 'generation_contracts', 'run_manifests', 'proofs', 'coverage_units',
                           'authorizations', 'progress_reports', 'object_access_log'] loop
    execute format('drop trigger if exists %I on %I', t || '_immutable', t);
    execute format('create trigger %I before update or delete on %I for each row execute function forbid_change()', t || '_immutable', t);
  end loop;
end $$;

drop trigger if exists objects_guard on objects;
create trigger objects_guard before update or delete on objects for each row execute function object_guard();
drop trigger if exists object_bindings_guard on object_bindings;
create trigger object_bindings_guard before update or delete on object_bindings for each row execute function range_end_guard('tombstoned_at');
drop trigger if exists memberships_guard on memberships;
create trigger memberships_guard before update or delete on memberships for each row execute function range_end_guard('effective_to');
drop trigger if exists approver_assignments_guard on approver_assignments;
create trigger approver_assignments_guard before update or delete on approver_assignments for each row execute function range_end_guard('effective_to');
drop trigger if exists org_admins_guard on org_admins;
create trigger org_admins_guard before update or delete on org_admins for each row execute function range_end_guard('effective_to');
drop trigger if exists god_holders_guard on god_holders;
create trigger god_holders_guard before update or delete on god_holders for each row execute function range_end_guard('effective_to', 'revoked_by');

-- Privileges: no grant (trigger functions); revoked as in 0027 and 0039.
revoke execute on function range_end_guard(), object_guard() from public, anon, authenticated;
