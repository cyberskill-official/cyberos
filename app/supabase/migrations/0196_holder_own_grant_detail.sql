-- CyberOS SDD - schema v0, part 196: the Detail of the own-grant refusal of a GOD holder (T-GOD03-10; baseline v0.11 D-083;
-- spec SPEC v0.38 AC-GOD-07, REQ-INB-04; the review of 2cb808ceb, finding L-2). The number is provisional: it takes the next free
-- number at merge. Security-sensitive (access rules: who grants a request): reviewed at high effort.
--
-- The problem: 0194 (M-4) refuses a holder's grant for S when S raised the request, with agent:request_own_grant. The sentence
-- says that a person never grants a request that the same person raised. The holder did not raise the request, so the sentence
-- alone does not tell the holder why.
--
-- request_decide        in the holder's case, the refusal adds a Detail. It says that the organization owner raised the request.
--                       It says that the holder grants it for the organization owner. The code and the declared sentence do not
--                       change. The refusal of a person who raised the request stays as it is.
-- Privileges: a patched function keeps its grants.

do $patch$
declare v_def text := pg_get_functiondef('request_decide(uuid, text, uuid, uuid, text)'::regprocedure);
        v_old text := $a$     and not god_set_aside('agent:request_own_grant', 'approval_requests', p_request) then
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant] This is refused because a person never grants or declines a request that the same person raised.' using errcode = 'P0001';$a$;
        v_new text := $a$     and not god_set_aside('agent:request_own_grant', 'approval_requests', p_request) then
    -- the holder's case: S raised the request, and the holder grants it for S (0196, the review of 2cb808ceb, L-2)
    if r.raised_by is distinct from p_actor then
      raise exception 'ERR_FORBIDDEN: [agent:request_own_grant] This is refused because a person never grants or declines a request that the same person raised. Detail: the organization owner raised this request. The GOD holder grants it for the organization owner.' using errcode = 'P0001';
    end if;
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant] This is refused because a person never grants or declines a request that the same person raised.' using errcode = 'P0001';$a$;
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0196: anchor not found exactly once in request_decide';
  end if;
  execute replace(v_def, v_old, v_new);
end $patch$;
