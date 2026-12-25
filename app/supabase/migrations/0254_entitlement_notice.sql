-- CyberOS SDD - schema v0, part 244: the email line of the entitlement's 30-day notice (T-ENT01-03; spec section 29 REQ-ENT-04,
-- AC-ENT-01; plan section 6 row ENT-01; DEC-248 clause 2). It depends on 0175. The number is provisional: it is taken as the next
-- free one at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- one decision  entitlement_ending_soon() decides the notice: the current file names this installation, and the time now is in the
--               30 days before its end. Before this part entitlement_view held that decision. Now the Modules tab and the email
--               line read the same function, so that they cannot disagree.
-- email line    entitlement_notice(person) is true when that person is the organization owner and the notice is on. The notice job
--               reads it for each person whom it reaches. It is a boolean: the email gets no date, no module and no serial.
--
-- Rollback: this part is forward-only. To undo it, a later part gives entitlement_view its body of 0175 again and drops the two
-- functions of this part. No table and no row changes.

create function entitlement_ending_soon() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_file jsonb := current_entitlement(); v_end timestamptz;
begin
  -- no file, or a file of another installation (a restore into a new project, REQ-ENT-02): it entitles nothing here, so no notice
  if v_file is null or (v_file ->> 'installation_id') is distinct from installation_id()::text then return false; end if;
  begin v_end := (v_file ->> 'not_after')::timestamptz; exception when others then return false; end;
  return coalesce(clock_timestamp() >= v_end - interval '30 days' and clock_timestamp() < v_end, false);
end $$;
revoke execute on function entitlement_ending_soon() from public, anon, authenticated, service_role;

create function entitlement_notice(p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_actor is not null and is_admitted(p_actor) and is_org_admin(p_actor) and entitlement_ending_soon(), false)
$$;
revoke execute on function entitlement_notice(uuid) from public, anon, authenticated;
grant execute on function entitlement_notice(uuid) to service_role;

create or replace function entitlement_view(p_modules jsonb, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_file jsonb := current_entitlement(); v_id uuid := installation_id();
begin
  -- only S; the entitlement is outside GOD acts (REQ-ENT-04), so no GOD act sets this refusal aside
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'file', case when v_file is null then null else v_file - 'installation_id' - 'key_fingerprint' end,
    -- the current file names another installation (a restore into a new project, REQ-ENT-02): it entitles nothing here
    'file_other_installation', v_file is not null and (v_id is null or (v_file ->> 'installation_id') is distinct from v_id::text),
    'installation_id', v_id,
    'modules', coalesce((select jsonb_object_agg(m, entitlement_state(m))
                           from jsonb_array_elements_text(case when jsonb_typeof(p_modules) = 'array' then p_modules else '[]'::jsonb end) m), '{}'::jsonb),
    'ending_soon', entitlement_ending_soon(),
    'fetch', entitlement_fetch_state());
end $$;
