-- CyberOS SDD — schema v0, part 174: the declared codes and the never list of GOD as developer mode (T-GOD03-01; revision v0.29;
-- DEC-427, DEC-429, DEC-507; spec SPEC v0.38 REQ-GOD-05, REQ-GOD-11, AC-89; ADR-016 point 4; plan §24a; baseline v0.11 D-082).
-- Security-sensitive (access rules): reviewed at high effort. The number is provisional: it takes the next free number at merge.
--
-- god_never_set_aside   keeps only the codes of the act's own mechanism, god_record_append_only, credential_expired,
--                       queue_holder_not_identity (T-GOD03-05 removes it) and the two new codes token_created_fixed and
--                       recovery_cancel_not_owner, with the status-form codes as before. god:not_owner, god:session_only,
--                       god:not_corrector, god:not_answerable_changer, god:not_token_revoker and god:direction_expiry_too_far leave it.
-- god_rule_texts        adds those six codes as rule codes that a GOD act names, each with the sentence and the undo note of god.ts
--                       (GOD_CODES, GOD_SETTABLE_CODES). This migration does not make a function ask god_set_aside for them: the
--                       functions that raise them keep their refusals until T-GOD03-02 changes their guards.
-- the sentences         every raise of god:not_owner and god:session_only, and god_not_owner_cause_text, lose the words "also not
--                       by a GOD act". god:god_record_append_only keeps them.
-- cancel_owner_recovery refuses anyone but S with the new code god:recovery_cancel_not_owner (name provisional), which no GOD act
--                       sets aside (DEC-429). T-GOD03-02 adds the case of an S who got the role by a GOD act.
-- Privileges: no grant changes. A patched function keeps its grants.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the never list, declared once (god.ts GOD_NEVER_SET_ASIDE and GOD_STATUS_NEVER_CODES)
create or replace function god_never_set_aside() returns table (code text)
language sql immutable set search_path = public as $$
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
    ('god:queue_holder_not_identity'),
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
    ('agent:request_stale')
$$;
revoke execute on function god_never_set_aside() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_rule_texts and cancel_owner_recovery: each anchor is found exactly once, or the migration stops
do $patch$
declare
  v_def text;
  v_old1 constant text := $a$     ('inference:agent_needs_god', 'A local AI job of an agent account runs only through a GOD act that the account holds.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
  v_new1 constant text := $a$     ('inference:agent_needs_god', 'A local AI job of an agent account runs only through a GOD act that the account holds.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-GOD03-01 (revision v0.29, DEC-427, DEC-507): the god: codes that a GOD act sets aside (god.ts GOD_SETTABLE_CODES)
     ('god:not_owner', 'Only the organization owner grants or revokes GOD.', 'It is not undone by this act. The organization owner, or a later GOD act, grants, revokes or hands over the role again; the installer''s owner recovery gives the installation an organization owner again.'),
     ('god:session_only', 'This act is done only in the organization owner''s signed-in browser session.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('god:not_corrector', 'Only the organization owner records a correction of a GOD record entry.', 'The correction is a new entry of the GOD record. It is never changed or deleted; a later correction cites it.'),
     ('god:not_answerable_changer', 'Only the organization owner gives an agent or service identity another answerable person.', 'The change is kept as written. The organization owner, or a later GOD act, gives the identity another answerable person.'),
     ('god:not_token_revoker', 'Only the direction token''s person and the organization owner revoke the token.', 'It cannot be undone: a revoked direction token stays revoked. The person who directs the agent makes a new token.'),
     ('god:direction_expiry_too_far', 'A direction token lasts at most 90 days from when it is made.', 'The token is revoked on the Organization screen, or it lapses at its expiry.')$a$;
  v_old2 constant text := $a$  if not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner cancels an owner recovery, also not by a GOD act.' using errcode = 'P0001';$a$;
  v_new2 constant text := $a$  if not is_org_admin(p_actor) then   -- 0174 (DEC-429): the cancel's own code, which no GOD act sets aside
    raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] Only the organization owner who did not get the role by a GOD act cancels a pending owner recovery, also not by a GOD act.' using errcode = 'P0001';$a$;
begin
  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old1, ''))) / length(v_old1) <> 1 then raise exception '0174: anchor 1 not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, v_old1, v_new1);
  v_def := pg_get_functiondef('cancel_owner_recovery(uuid, uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then raise exception '0174: anchor 2 not found exactly once in cancel_owner_recovery'; end if;
  execute replace(v_def, v_old2, v_new2);
end $patch$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the sentences of the settable codes: on each line that raises god:not_owner or god:session_only, and on each line of
-- god_not_owner_cause_text, the words ", also not by a GOD act." become ".". The loop reads every routine of schema public whose
-- source holds the words, and it stops when a line that it must change has the words more than once or not at the end of a
-- sentence. At the end, no such line is left.
do $patch$
declare
  r record; v_def text; v_lines text[]; v_line text; v_changed boolean; v_count integer := 0; i integer;
  v_words constant text := ', also not by a GOD act.';
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%also not by a GOD act%' loop
    v_def := pg_get_functiondef(r.oid);
    v_lines := string_to_array(v_def, E'\n');
    v_changed := false;
    for i in 1 .. coalesce(array_length(v_lines, 1), 0) loop
      v_line := v_lines[i];
      if position(v_words in v_line) > 0
         and (v_line like '%[god:not_owner]%' or v_line like '%[god:session_only]%' or r.proname = 'god_not_owner_cause_text') then
        if (length(v_line) - length(replace(v_line, v_words, ''))) / length(v_words) <> 1 then
          raise exception '0174: % has the words more than once on one line', r.proname;
        end if;
        v_lines[i] := replace(v_line, v_words, '.');
        v_changed := true; v_count := v_count + 1;
      end if;
    end loop;
    if v_changed then execute array_to_string(v_lines, E'\n'); end if;
  end loop;
  if v_count = 0 then raise exception '0174: no sentence of god:not_owner or god:session_only was found'; end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.prokind = 'f'
                and (p.prosrc ~ '\[god:(not_owner|session_only)\][^\n]*also not by a GOD act'
                     or (p.proname = 'god_not_owner_cause_text' and p.prosrc like '%also not by a GOD act%'))) then
    raise exception '0174: a sentence of god:not_owner or god:session_only still says "also not by a GOD act"';
  end if;
end $patch$;
