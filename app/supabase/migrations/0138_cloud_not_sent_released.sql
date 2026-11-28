-- CyberOS SDD — schema v0, part 138: a cloud request on the organization's key that never reached the provider does not count
-- against the shared cap (DEC-324, Stephen: "Don't count it"; open item dec324-not-sent-fix, from the review of the audit follow-ups,
-- L1 dec323-unreachable-overcount; REQ-AI-07, REQ-KEY-04). Under DEC-323 (0134) provider_unreachable settles at the estimate, and it
-- also covered a send that failed before anything left the server. The sender now reports that case with its own reason,
-- provider_not_reached: the provider's name did not resolve, the connection was refused, or the TLS certificate check failed
-- (app/src/domain/providers/index.ts notSent, by the code of fetch's cause). Every other failed send keeps its reason and DEC-323's
-- outcome: a timeout, a connection dropped or reset after it was made, a refused redirect and any failure the server cannot place
-- stay provider_unreachable or provider_timeout and count at the estimate.
--
-- cloud_fail   accepts provider_not_reached. cloud_failure_charged (0134) does not list it, so cloud_fail settles nothing and the
--              release in end_cloud_job_refused and fail_held_job releases the reservation, as for a provider's error.
--
-- Redefined from its current definition with only the anchored text changed; the block fails the migration unless the anchor
-- occurs exactly once (as 0066). Signature and grants are unchanged. tests/api/cloud_spend.test.ts, tests/provider_adapter.test.ts (the reasons pinned).

do $$
declare v_def text; v_old text := $a$'provider_timeout', 'provider_unreachable', 'invalid_request'$a$;
begin
  v_def := pg_get_functiondef('cloud_fail(uuid, uuid, text, integer, text, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0138: anchor not found exactly once in cloud_fail';
  end if;
  execute replace(v_def, v_old, $a$'provider_timeout', 'provider_unreachable', 'provider_not_reached', 'invalid_request'$a$);
end $$;

-- Privileges: service_role only, as before (create or replace keeps them; stated, as since 0013).
revoke execute on function cloud_fail(uuid, uuid, text, integer, text, uuid) from public, anon, authenticated;
grant execute on function cloud_fail(uuid, uuid, text, integer, text, uuid) to service_role;
