-- CyberOS SDD — schema v0, part 44: the one-AI-request-in-flight rule holds under concurrency (REC-AUDIT-004 F-091, C-33 bug path;
-- REQ-AI-10 resume and retry avoid duplicate proposals, REQ-AI-09, AC-27; design note of 0030). Redefines create_inference_request
-- (0005, as rewritten by 0036).
-- The rule is the BEFORE INSERT trigger inference_jobs_one_in_flight (0030), which sees committed rows only: two requests on one
-- conversation in concurrent transactions each saw no sibling and both queued. create_inference_request now locks the conversation
-- row (FOR NO KEY UPDATE, so inserts that reference the conversation are not blocked) after its membership check and before it
-- inserts the job; a second request waits for the first to commit, and its trigger, running in a later statement with a fresh
-- snapshot (READ COMMITTED), sees the first job and refuses with ERR_CONFLICT (409). The trigger keeps its expiry rule (an expired
-- queued job never blocks), which a partial unique index could not express without expiring jobs first.
-- The block fails the migration unless the anchor occurs exactly once. tests/audit4_locks.test.ts (F-091).

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    ('create_inference_request(uuid, uuid, text, text, uuid, uuid)'::regprocedure,
     $a$  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;$a$,
     $a$  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform 1 from conversations where id = p_conversation for no key update;      -- one request in flight, also under concurrency (F-091)$a$)) as t(fn, old, new)
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0044: anchor not found exactly once in %', p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function create_inference_request(uuid, uuid, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function create_inference_request(uuid, uuid, text, text, uuid, uuid) to service_role;
