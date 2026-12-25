-- CyberOS SDD - schema v0, part 246: no 30-day notice for a file that entitles nothing (T-ENT01-05, the audit of SDD-ENT-01, EN-8; spec
-- section 29 REQ-ENT-04, AC-ENT-01; DEC-248 clause 4). It depends on 0244. The number is provisional: it is taken as the next free one
-- at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- The change: entitlement_ending_soon() answers false when the current file is not signed with this release's key. Such a file entitles
-- nothing, so each module is off already. Before, the Modules tab and the email said that the modules turn off at the end of the file.
-- The rest of the body is that of 0244. No table and no row changes. Rollback: a later part gives the body of 0244 again.

create or replace function entitlement_ending_soon() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_file jsonb := current_entitlement(); v_end timestamptz;
begin
  -- no file, or a file that entitles nothing here: it names another installation (a restore into a new project, REQ-ENT-02), or this
  -- release has another key
  if v_file is null or (v_file ->> 'installation_id') is distinct from installation_id()::text
     or not coalesce((v_file ->> 'key_current')::boolean, false) then return false; end if;
  begin v_end := (v_file ->> 'not_after')::timestamptz; exception when others then return false; end;
  return coalesce(clock_timestamp() >= v_end - interval '30 days' and clock_timestamp() < v_end, false);
end $$;
