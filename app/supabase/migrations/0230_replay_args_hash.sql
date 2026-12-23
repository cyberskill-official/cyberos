-- CyberOS SDD - schema v0, part 230: a request id used again with other inputs is refused (replay-args-hash; review 6130228167
-- low, PRG-809, lows triage 2026-12-17, SDD-SEC-01). The number is provisional: the merge gives it the next free number.
-- Security-sensitive (the idempotency rule of every transition function): review it at high effort.
--
-- Before: replay(request id, operation, actor) refused a request id only when the operation or the actor was different. With the
-- same operation and actor and other inputs, it gave the first answer and did nothing with the new inputs. So a client that used
-- an id again by mistake got a success for an act that was not done.
-- Now: the inputs are what the client sent. The API layer computes one SHA-256 for each write request (a version of the form, the
-- method, the served path, the query and the body, without the request id; app/src/db/requestHashInputs.ts) and sends it with
-- each database call of that request, in the header x-cyberos-request-sha256 (app/src/db/requestHash.ts). PostgREST gives the
-- headers to SQL as current_setting('request.headers').
--   request_sha256() reads that hash. A value that is not 64 lower-case hexadecimal characters counts as none.
--   The trigger request_log_args writes it to request_log.args_sha256 on each insert. A value that the insert gives is replaced.
--   One rule for the three replay functions: replay, attachment_replay (it calls replay) and connector_replay refuse a request
--   id whose row has another hash, each with the conflict refusal that it has now (core:invariant, the same words). Then nothing
--   changes: the replay runs before each writer does its work. connector_replay also keeps its rule of the job.
--   connector_replay serves the results and failures of the workstation (connector/worker.ts) and of the cloud send
--   (src/domain/providers/index.ts). Each version of the workstation in the history of this repository, from 19287166a, makes one
--   request id for each job and sends the same body again on each retry. The cloud send makes its id in the server, inside one
--   request. So a correct retry has the same hash.
--   The cases with no hash: a row from before this migration, or a row of a write that no API request made (a script, the
--   sign-in callback, a scheduled job), has no hash. A call with no hash (no API request runs) against a row with a hash gets the
--   rule of the operation and the actor only, as before: such a caller cannot state its inputs, and it is the server's own code.
--   Server values (a token, a time, a computed report or projection) do not count: a correct retry gets the first answer.
--   Key routes (ADR-010 point 6: a key route writes its request body nowhere): the fields that hold a key are not in the hash, so
--   the hash is not a value made from a key (KEY_ROUTE_FIELDS; saveKey refuses to run in a write request that is not on that
--   list). A body of a key route that is not a JSON object gives no hash.
--   Limit: on a key route the same request id with another key gets the first answer, and the key stays as it was. The screens
--   make a new id for each save.
--   Limit: a change of the form of the hash (its version, a path, KEY_ROUTE_FIELDS) makes a correct retry across that deploy a
--   conflict, for as long as a client keeps an id (a browser tab, a runner process). See requestHashInputs.ts.
-- The conflict has its own SQLSTATE, CY409 (T-STATE02-08; review of fd579988a, point 5): `[core:invariant]` is the code of
-- many refusals, so the API layer reads the SQLSTATE, not the words, and answers `conflict: "request_id_reused"` beside the code
-- (app/src/domain/errors.ts REQUEST_ID_REUSED). The class CY is not a class of PostgreSQL, and PostgREST answers it as any
-- raised error. A handler that catches raise_exception (P0001) does not catch it; `raise;` keeps it.
-- ops_request_hash() gives the hash of the call back, for the health probe: its `request_hash` check fails when the header does
-- not reach SQL (a proxy or a client that drops it), because then every replay would keep the old rule with no sign.
-- The signatures and the bodies of the writers do not change.
-- Privileges: replay and connector_replay keep their grants. ops_request_hash is for service_role, as the probe's other reads.
-- The other new functions are for the owner only.

alter table request_log add column args_sha256 text
  constraint request_log_args_sha256_shape check (args_sha256 ~ '^[0-9a-f]{64}$');

-- request_sha256: the hash of the inputs of the API request that runs now, or none
create or replace function request_sha256() returns text
language plpgsql stable security definer set search_path = public as $function$
declare v text;
begin
  v := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-cyberos-request-sha256';
  return case when v ~ '^[0-9a-f]{64}$' then v end;
exception when others then
  return null;   -- a request.headers value that is not JSON: no hash
end $function$;
revoke execute on function request_sha256() from public, anon, authenticated, service_role;

-- request_log_set_args: only the request's hash, never a value that the insert gives
create or replace function request_log_set_args() returns trigger
language plpgsql security definer set search_path = public as $function$
begin
  new.args_sha256 := request_sha256();
  return new;
end $function$;
revoke execute on function request_log_set_args() from public, anon, authenticated, service_role;
create trigger request_log_args before insert on request_log for each row execute function request_log_set_args();

-- replay: as migration 0036, and a row with a hash is refused for a request with another hash
create or replace function replay(p_request_id uuid, p_op text, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $function$
declare v_log record; v_sha text;
begin
  select operation, actor_id, response, args_sha256 into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  v_sha := request_sha256();
  if v_log.operation is distinct from p_op or v_log.actor_id is distinct from p_actor
     or (v_log.args_sha256 is not null and v_sha is not null and v_log.args_sha256 <> v_sha) then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: request id already used for another request' using errcode = 'CY409';
  end if;
  return v_log.response;
end $function$;

-- connector_replay: as migration 0156, and a row with a hash is refused for a request with another hash
create or replace function connector_replay(p_request_id uuid, p_op text, p_user uuid, p_job uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $function$
declare v_log record; v_sha text;
begin
  select * into v_log from request_log where request_id = p_request_id;
  if not found then return null; end if;
  v_sha := request_sha256();
  if v_log.operation <> p_op or v_log.actor_id <> p_user or v_log.response->>'job_id' is distinct from p_job::text
     or (v_log.args_sha256 is not null and v_sha is not null and v_log.args_sha256 <> v_sha) then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: request id already used for another operation' using errcode = 'CY409';
  end if;
  return v_log.response;
end $function$;

-- ops_request_hash: the request hash of this call, or null; the health probe sends one and compares
create or replace function ops_request_hash() returns text
language sql stable security definer set search_path = public as $function$
  select request_sha256()
$function$;
revoke execute on function ops_request_hash() from public, anon, authenticated;
grant execute on function ops_request_hash() to service_role;
