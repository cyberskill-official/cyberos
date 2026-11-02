-- CyberOS SDD — schema v0, part 68: two corrections to the maintenance flag of 0060 (agent review 6130228167, lows; DEC-126).
-- 1. inference_job_view is a read (unguarded), but it called expire_jobs(), a guarded write, first; during a recovery window
--    viewing a job raised ERR_MAINTENANCE, contrary to 0060's "reads keep working". It now runs the expiry sweep only while no
--    window is open; during a window a job past its expiry shows its stored status until the window ends and the next sweep
--    runs (nothing can claim or complete it meanwhile, since those are writes).
-- 2. set_maintenance answered a replay before is_org_admin. It now checks S first, so anyone who is not S, or no longer S, is
--    refused ERR_FORBIDDEN before a request id is looked up, as every other transition function since 0037 does.
-- Each function is redefined from its current definition with only the anchored text changed; the block fails the migration
-- unless each anchor occurs exactly once. tests/review4_maintenance.test.ts.

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'inference_job_view(uuid, uuid)'::regprocedure,
     $a$  perform expire_jobs();$a$,
     $a$  if not exists (select 1 from maintenance_windows where ended_at is null) then
    perform expire_jobs();                                                        -- a write: skipped during a window (review4)
  end if;$a$),
    (2, 'set_maintenance(boolean, text, uuid, uuid)'::regprocedure,
     $a$  v_resp := replay(p_request_id, 'set_maintenance', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if;$a$,
     $a$  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if;
  v_resp := replay(p_request_id, 'set_maintenance', p_actor); if v_resp is not null then return v_resp; end if;$a$)
  ) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0068: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function inference_job_view(uuid, uuid), set_maintenance(boolean, text, uuid, uuid) from public, anon, authenticated;
grant execute on function inference_job_view(uuid, uuid), set_maintenance(boolean, text, uuid, uuid) to service_role;
