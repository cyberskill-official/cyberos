-- CyberOS SDD - schema v0, part 167: the answers of revision v0.27.4 for the agent accounts and the approval inbox (T-AGT01-01,
-- T-AGT01-02).
-- Sources: spec SPEC v0.32 REQ-GOD-02, REQ-AGT-01, AC-AGT-01; plan v0.37 row AGT-01; ADR-019 point 1, point 6 and the paragraph
-- "GOD and these rules"; tasks v0.37 T-AGT01-01; revision v0.27.4 (DEC-459 (4), Gate 1 DEC-460, Q1 A) section 4 item 5.
-- For T-AGT01-02: spec SPEC v0.32 REQ-INB-02, REQ-INB-03, REQ-INB-04, AC-INB-01, AC-89; plan v0.37 rows INB-01 and 89; ADR-019
-- points 2 and 3; tasks v0.37 T-AGT01-02; revision v0.27.4 (DEC-459 (1) and (2), Q5, Q6, Q10) section 4 items 1 to 4.
-- The number is provisional. The merge takes the next free number (tasks §36).
-- Security-sensitive (access rules): review it at high effort.
--
-- register_service_identity  the overload with the purpose (0165) refuses an identity of purpose `agent` with `unattended` true:
--                    403 [agent:agent_unattended], and no identity is written. The check comes after the purpose check and
--                    before the form without the purpose runs. It calls god_set_aside on the installation, so a GOD act
--                    of S can register an unattended agent account (Q1 A). The form without the purpose registers a `job`
--                    identity only, so it needs no check. Migration 0165 gave each existing identity the purpose `job`.
-- raise_request      (T-AGT01-02) a new dangerous_merge request makes stale only the pending requests of that kind that the
--                    same raiser raised for the same repository and pull request (DEC-459 (1)). A pending request of another
--                    raiser stays pending.
--                    A new approved_text_change request takes a transaction advisory lock on the project (or none) and the
--                    path. Then it makes stale each earlier pending request of that kind that the same raiser raised for the
--                    same project (or no project) and path, in the same transaction (Q5). made_stale counts them.
--                    After the insert it refuses a request for which who_grants names the raiser: 403
--                    [agent:request_own_grant] (DEC-459 (2)). The refusal rolls back the insert and the stale marks.
-- request_decide     (T-AGT01-02, Q6) grant_request and decline_request check who_grants first (agent:not_request_granter,
--                    a person whom the rule names), then the raiser (agent:request_own_grant), for every kind. Both checks come
--                    before the check that grant_request does not grant an act kind (422). The raiser is refused only when
--                    the rule names the raiser after the raise.
--                    These guards do not call god_set_aside: no GOD act runs the inbox's functions (REQ-GOD-05, AC-89;
--                    revision v0.27.4 Q10) until a revision settles the open item agt01-inbox-setaside.
-- not found          (review of a1022cc16, H1; REQ-GOD-05, DEC-385) raise_request's god_act branch, withdraw_request and
--                    request_decide answer a missing record and a caller who is not a party with two raises: first the
--                    fact core:record_missing, then the rule (god:not_act_party for the act, agent:not_request_party for the
--                    request). Both answer 404, and the 404 gives the caller no reason (DEC-160). Stephen's answer of
--                    2026-12-09 01:31 +07, recorded in progress row PRG-3186, names agent:not_request_party and its sentence.
--                    No approved text names the code yet (pending:agt01-not-request-party-text: ADR-019 point 6 and AC-89).
--                    This closes the open item agt01-inbox-notfound-split.
-- codes              god_rule_texts() adds agent:agent_unattended (agents.ts AGENT_CODES; ADR-019 point 6),
--                    agent:request_own_grant and agent:not_request_party. Each is a settable rule code, not on the never
--                    list (Q1 A).

do $patch$
declare v_def text;
  v_old constant text := $a$  perform set_config('cyberos.identity_purpose', p_purpose, true);$a$;
  v_new constant text := $a$  -- an agent account never runs unattended until an approved text allows it (REQ-AGT-01, DEC-459): a rule, so a GOD act
  -- of S sets it aside (revision v0.27.4 Q1 A)
  if p_purpose = 'agent' and coalesce(p_unattended, false) then
    if not god_set_aside('agent:agent_unattended', 'installation', god_installation_id()) then
      raise exception 'ERR_FORBIDDEN: [agent:agent_unattended] This is refused because an agent account does not run unattended until an approved text allows it. Register it without the unattended mark.' using errcode = 'P0001';
    end if;
  end if;
  perform set_config('cyberos.identity_purpose', p_purpose, true);$a$;
  v_old2 constant text := $a$     ('agent:runner_cap_reached', 'This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
  v_new2 constant text := $a$     ('agent:runner_cap_reached', 'This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-AGT01-01 (revision v0.27.4, DEC-459 (4))
     ('agent:agent_unattended', 'This is refused because an agent account does not run unattended until an approved text allows it. Register it without the unattended mark.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
  -- T-AGT01-02
  v_old3 constant text := $a$       and subject->>'repository' = v_subject->>'repository' and subject->'pull_request' = v_subject->'pull_request';
    get diagnostics v_stale = row_count;
  end if;$a$;
  v_new3 constant text := $a$       and subject->>'repository' = v_subject->>'repository' and subject->'pull_request' = v_subject->'pull_request'
       and raised_by = p_actor;   -- only the same raiser's (revision v0.27.4, DEC-459 (1))
    get diagnostics v_stale = row_count;
  elsif p_kind = 'approved_text_change' then
    -- a new digest of a file: each earlier pending request of the same raiser for the same project and path is stale (revision
    -- v0.27.4 Q5). The lock lets one call for a project and path run at a time, so the later call sees the earlier request.
    perform pg_advisory_xact_lock(hashtextextended('inbox:text:' || coalesce(v_project::text, '-') || ':' || (v_subject->>'path'), 0));
    update approval_requests set state = 'stale', closed_at = now()
     where kind = 'approved_text_change' and state = 'pending' and raised_by = p_actor
       and project_id is not distinct from v_project and subject->>'path' = v_subject->>'path';
    get diagnostics v_stale = row_count;
  end if;$a$;
  v_old4 constant text := $a$  returning * into r;
  -- an act that is already recorded closes its request at once$a$;
  v_new4 constant text := $a$  returning * into r;
  -- a person never grants their own request (revision v0.27.4, DEC-459 (2)): nothing stays written
  if who_grants(v_id) = p_actor then
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant] This is refused because a person never grants or declines a request that the same person raised.' using errcode = 'P0001';
  end if;
  -- an act that is already recorded closes its request at once$a$;
  v_old5 constant text := $a$  -- the raiser never grants or declines its own request, a person included: the raiser withdraws it
  if r.raised_by = p_actor or who_grants(p_request) is distinct from p_actor or not exists (select 1 from users where id = p_actor and kind = 'person') then
    raise exception 'ERR_FORBIDDEN: [agent:not_request_granter] This is refused because only the person the rule names grants or declines this request. An agent account never grants or declines a request.' using errcode = 'P0001';
  end if;$a$;
  v_new5 constant text := $a$  -- first the person the rule names, a person (revision v0.27.4 Q6)
  if who_grants(p_request) is distinct from p_actor or not exists (select 1 from users where id = p_actor and kind = 'person') then
    raise exception 'ERR_FORBIDDEN: [agent:not_request_granter] This is refused because only the person the rule names grants or declines this request. An agent account never grants or declines a request.' using errcode = 'P0001';
  end if;
  -- then never the person who asked, when the rule names that person later (revision v0.27.4 Q6)
  if r.raised_by = p_actor then
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant] This is refused because a person never grants or declines a request that the same person raised.' using errcode = 'P0001';
  end if;$a$;
  v_old6 constant text := $a$     ('agent:agent_unattended', 'This is refused because an agent account does not run unattended until an approved text allows it. Register it without the unattended mark.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
  v_new6 constant text := $a$     ('agent:agent_unattended', 'This is refused because an agent account does not run unattended until an approved text allows it. Register it without the unattended mark.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-AGT01-02 (revision v0.27.4, DEC-459 (2) and Q6)
     ('agent:request_own_grant', 'This is refused because a person never grants or declines a request that the same person raised.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- review of a1022cc16, H1 (Stephen 01:31 answers on H1)
     ('agent:not_request_party', 'This is refused because only the person who raised the request and the person the rule names see it.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
  -- review of a1022cc16, H1: one raise for a fact and one for a rule (REQ-GOD-05, DEC-385; Stephen 01:31 answers on H1)
  v_old7 constant text := $a$    if not found or not coalesce(p_actor = a.holder or p_actor = a.directing_user_id or is_org_admin(p_actor), false) then
      raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
    end if;$a$;
  v_new7 constant text := $a$    if not found then   -- a fact: no such act (REQ-GOD-05, DEC-385)
      raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such GOD act' using errcode = 'P0002';
    end if;
    if not coalesce(p_actor = a.holder or p_actor = a.directing_user_id or is_org_admin(p_actor), false) then
      raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
    end if;$a$;
  v_old8 constant text := $a$  if not found or p_actor is null or r.raised_by <> p_actor then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such request of yours' using errcode = 'P0002';
  end if;$a$;
  v_new8 constant text := $a$  if not found then   -- a fact: no such request (REQ-GOD-05, DEC-385)
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such request' using errcode = 'P0002';
  end if;
  -- a rule: only the person who asked withdraws it; anyone else is told only that no such request exists (DEC-160)
  if p_actor is null or r.raised_by <> p_actor then
    raise exception 'ERR_NOT_FOUND: [agent:not_request_party] This is refused because only the person who raised the request and the person the rule names see it.' using errcode = 'P0002';
  end if;$a$;
  v_old9 constant text := $a$  if not found or p_actor is null or (r.raised_by <> p_actor and who_grants(p_request) is distinct from p_actor) then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such request' using errcode = 'P0002';
  end if;$a$;
  v_new9 constant text := $a$  if not found then   -- a fact: no such request (REQ-GOD-05, DEC-385)
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such request' using errcode = 'P0002';
  end if;
  -- a rule: a person who is not a party is told only that no such request exists, as request_view tells them (DEC-160)
  if p_actor is null or (r.raised_by <> p_actor and who_grants(p_request) is distinct from p_actor) then
    raise exception 'ERR_NOT_FOUND: [agent:not_request_party] This is refused because only the person who raised the request and the person the rule names see it.' using errcode = 'P0002';
  end if;$a$;
begin
  v_def := pg_get_functiondef('register_service_identity(text, uuid, boolean, text, timestamptz, text, uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0167: anchor not found exactly once in register_service_identity'; end if;
  execute replace(v_def, v_old, v_new);
  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then raise exception '0167: anchor not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, v_old2, v_new2);
  v_def := pg_get_functiondef('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old3, ''))) / length(v_old3) <> 1 then raise exception '0167: anchor 3 not found exactly once in raise_request'; end if;
  v_def := replace(v_def, v_old3, v_new3);
  if (length(v_def) - length(replace(v_def, v_old4, ''))) / length(v_old4) <> 1 then raise exception '0167: anchor 4 not found exactly once in raise_request'; end if;
  execute replace(v_def, v_old4, v_new4);
  v_def := pg_get_functiondef('request_decide(uuid, text, uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old5, ''))) / length(v_old5) <> 1 then raise exception '0167: anchor not found exactly once in request_decide'; end if;
  execute replace(v_def, v_old5, v_new5);
  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old6, ''))) / length(v_old6) <> 1 then raise exception '0167: anchor 6 not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, v_old6, v_new6);
  v_def := pg_get_functiondef('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old7, ''))) / length(v_old7) <> 1 then raise exception '0167: anchor 7 not found exactly once in raise_request'; end if;
  execute replace(v_def, v_old7, v_new7);
  v_def := pg_get_functiondef('withdraw_request(uuid, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old8, ''))) / length(v_old8) <> 1 then raise exception '0167: anchor not found exactly once in withdraw_request'; end if;
  execute replace(v_def, v_old8, v_new8);
  v_def := pg_get_functiondef('request_decide(uuid, text, uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old9, ''))) / length(v_old9) <> 1 then raise exception '0167: anchor 9 not found exactly once in request_decide'; end if;
  execute replace(v_def, v_old9, v_new9);
end $patch$;
