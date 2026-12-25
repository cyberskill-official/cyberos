-- T-KEYS01-10 (REQ-KEY-08; AC-107, the keys part; ADR-010 point 6; revision v0.44 item F, DEC-585): `keys reset --cause restored` also
-- runs while a maintenance window is open. A platform backup that was taken during a window restores that window with the keys, and the
-- reset must run on the restored project before hosting points at it.
-- provider_keys_guard decides it for both functions: for the cause `restored` it takes the table lock and the owner lock and does not
-- check the window. For each other cause it is the full guard. end_admission has the full guard itself, before it drops a key.
create function provider_keys_guard(p_cause text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_cause = 'restored' then
    lock table maintenance_windows in row share mode;   -- the first lock of each write (ADR-015 point 2)
    perform owner_lock();
  else
    perform maintenance_guard();
  end if;
end $$;
revoke all on function provider_keys_guard(text) from public, anon, authenticated, service_role;

do $do$
declare x regprocedure; v_def text; v_was text := 'perform maintenance_guard();';
begin
  foreach x in array array['reset_provider_keys(text, uuid)'::regprocedure, 'drop_provider_keys(uuid[], text, uuid, uuid)'::regprocedure] loop
    v_def := pg_get_functiondef(x);
    if (length(v_def) - length(replace(v_def, v_was, ''))) / length(v_was) <> 1 then
      raise exception 'keys_reset_window: the guard is not found exactly once in %', x;
    end if;
    execute replace(v_def, v_was, 'perform provider_keys_guard(p_cause);');
  end loop;
end $do$;
