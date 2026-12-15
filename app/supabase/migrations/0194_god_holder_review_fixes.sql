-- CyberOS SDD - schema v0, part 194: the review fixes of ea4d103c1 for the acts that a GOD holder does for the organization owner
-- (T-GOD03-10; baseline v0.11 D-083; spec SPEC v0.38 AC-GOD-07, REQ-INB-04; constitution C-11; ADR-019 point 3; the review of
-- ea4d103c1, findings M-3 and M-4). The number is provisional: it takes the next free number at merge. Security-sensitive (access
-- rules: who grants a request, who decides a gate): reviewed at high effort.
--
-- gate1_approve, gate2_accept  (M-3) the Detail of the C-11 refusal of 0190 says "the organization owner", not the role letter
--                       (plan §6 row 70; tests/team_wording_db.test.ts), and names no migration number.
-- request_decide        (M-4) a GOD holder grants a request for S (0185). The own-grant rule then holds for S too: when S raised
--                       the request, the holder's grant for S is refused with agent:request_own_grant, as S's own grant is.
-- Privileges: a patched function keeps its grants.

create function migration_0194_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0194: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- M-3: the words of the C-11 refusal of a holder
select migration_0194_patch('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)',
$a$Detail: the GOD holder who records the verdict for S has a part in this revision. No other person reviewed its exact digest (0190)'$a$,
$a$Detail: the GOD holder who records the verdict for the organization owner has a part in this revision. No other person reviewed its exact digest'$a$);
select migration_0194_patch('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)',
$a$Detail: the GOD holder who records the acceptance for S has a part in this delivery. No other person reviewed its exact digest (0190)'$a$,
$a$Detail: the GOD holder who records the acceptance for the organization owner has a part in this delivery. No other person reviewed its exact digest'$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- M-4: the own-grant rule holds for the person that a holder grants for
select migration_0194_patch('request_decide(uuid, text, uuid, uuid, text)',
$a$  -- then never the person who asked, when the rule names that person later (revision v0.27.4 Q6)
  if r.raised_by = p_actor and not god_set_aside('agent:request_own_grant', 'approval_requests', p_request) then$a$,
$a$  -- then never the person who asked, when the rule names that person later (revision v0.27.4 Q6). A holder's grant for S is S's
  -- grant, so it is refused too when S raised the request (0194, the review of ea4d103c1, M-4)
  if (r.raised_by = p_actor or r.raised_by = v_grant_owner)
     and not god_set_aside('agent:request_own_grant', 'approval_requests', p_request) then$a$);

drop function migration_0194_patch(text, text, text);
