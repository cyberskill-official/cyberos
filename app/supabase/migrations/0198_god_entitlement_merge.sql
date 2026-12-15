-- CyberOS SDD - schema v0, part 198: the entitlement's kinds and codes stay outside a GOD act after the merge of the GOD-03 lane
-- (T-GOD03-01, T-GOD03-04; revision v0.29; DEC-430; spec REQ-GOD-05, REQ-ENT-04, REQ-UPD-02; ADR-018 point 5). The number is
-- provisional: it takes the next free number at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- The cause      0175 (T-ENT01-01, T-ENT01-03) added the entitlement's tables to god_kind_named() and its codes to
--                god_never_set_aside(). The GOD-03 lane's migrations 0176 to 0197 were written before 0175 and come after it in
--                order. 0176 and 0183 replace god_never_set_aside() and 0178 and 0182 replace god_kind_named(). Each replacement
--                starts from the text before 0175, so the entitlement's items went out of both lists.
-- god_kind_named       0182's text (every table of schema public that has a primary key is a kind), with the four kinds of
--                      0175 kept out again: installation, entitlement_signers, entitlement_files and entitlement_fetch_switches.
--                      app/src/domain/god.ts GOD_KINDS_NEVER_NAMED gives the same list.
-- god_never_set_aside  the list as 0197 leaves it, with the seven entitlement codes of 0175 added again
--                      (app/src/domain/entitlement.ts ENTITLEMENT_NEVER_SET_ASIDE).
-- No data changes. Privileges: CREATE OR REPLACE keeps the grants of each function (no EXECUTE beyond the owner).

-- god_kind_named (0182): no GOD act names the GOD record or the entitlement's rows (REQ-GOD-05, REQ-ENT-04, REQ-UPD-02)
create or replace function god_kind_named(p_kind text)
 returns boolean
 language sql
 stable
 set search_path to 'public'
as $function$
  select p_kind is not null
     and p_kind not in ('god_record', 'installation', 'entitlement_signers', 'entitlement_files', 'entitlement_fetch_switches')
     and god_kind_key(p_kind) is not null
$function$;

-- god_never_set_aside (the list as 0197 leaves it): adds the entitlement's codes again (REQ-ENT-04, REQ-GOD-05)
CREATE OR REPLACE FUNCTION public.god_never_set_aside()
 RETURNS TABLE(code text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('god:statement_not_approved'),
    ('god:god_record_append_only'),
    ('god:standing_statement_missing'),
    ('god:statement_stale'),
    ('god:not_god_holder'),
    ('god:direction_missing'),
    ('god:act_not_usable'),
    ('god:not_act_party'),
    ('god:act_not_proposed'),
    ('god:subject_stale'),
    ('god:holder_not_admitted'),
    ('god:statement_not_for_person'),
    ('god:identity_retired'),
    ('god:direction_not_admitted'),
    ('god:not_direction_maker'),
    ('god:identity_unattended'),
    ('god:credential_expired'),
    -- T-GOD03-01 (revision v0.29, DEC-429): the fixed time of a direction token, and the cancel of a pending owner recovery
    ('god:token_created_fixed'),
    ('god:recovery_cancel_not_owner'),
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member'),
    -- T-AGT01-02: a stale request is never granted (REQ-INB-03)
    ('agent:request_stale'),
    -- T-GOD03-10 (D-083, ADR-019 point 4): an agent account that has a runner does none of the acts of S, also not by a GOD act
    ('agent:runner_owner_act'),
    -- T-ENT01-01 (0175): the entitlement is the entitlement issuer's licence term, not a rule of the installation (REQ-ENT-04)
    ('entitlement:entitlement_missing'),
    ('entitlement:append_only'),
    ('entitlement:file_malformed'),
    ('entitlement:no_installation'),
    ('entitlement:wrong_installation'),
    ('entitlement:key_not_current'),
    ('entitlement:serial_not_newer')
$function$;
