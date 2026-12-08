-- CyberOS SDD - schema v0, part 167: the answers of revision v0.27.4 for the agent accounts (T-AGT01-01).
-- Sources: spec SPEC v0.32 REQ-GOD-02, REQ-AGT-01, AC-AGT-01; plan v0.37 row AGT-01; ADR-019 point 1, point 6 and the paragraph
-- "GOD and these rules"; tasks v0.37 T-AGT01-01; revision v0.27.4 (DEC-459 (4), Gate 1 DEC-460, Q1 A) section 4 item 5.
-- The number is provisional. The merge takes the next free number (tasks §36).
-- Security-sensitive (access rules): review it at high effort.
--
-- register_service_identity  the overload with the purpose (0165) refuses an identity of purpose `agent` with `unattended` true:
--                    403 [agent:agent_unattended], and no identity is written. The check comes after the purpose check and
--                    before the form without the purpose runs. It calls god_set_aside on the installation, so a GOD act
--                    of S can register an unattended agent account (Q1 A). The form without the purpose registers a `job`
--                    identity only, so it needs no check. Migration 0165 gave each existing identity the purpose `job`.
-- codes              god_rule_texts() adds agent:agent_unattended (agents.ts AGENT_CODES; ADR-019 point 6).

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
begin
  v_def := pg_get_functiondef('register_service_identity(text, uuid, boolean, text, timestamptz, text, uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0167: anchor not found exactly once in register_service_identity'; end if;
  execute replace(v_def, v_old, v_new);
  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then raise exception '0167: anchor not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, v_old2, v_new2);
end $patch$;
