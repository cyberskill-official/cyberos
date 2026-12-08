-- CyberOS SDD - schema v0, part 168: a GOD change never alters a person's admission, and the undo note of the end of an admission
-- (T-CH01-01).
-- Sources: spec SPEC v0.31 REQ-GOD-05, REQ-KEY-09; plan v0.36 rows GOD-02, 89 and CH-01; ADR-016 point 4; tasks v0.36 T-CH01-01;
-- revision v0.27.3 (DEC-457, Gate 1 DEC-458, Q1 A, Q2 A, Q3 A) items 1 and 2; review of 08908d660, H1 and L5.
-- The number is provisional. The merge takes the next free number.
-- Security-sensitive (access rules): review it at high effort.
--
-- the problem          A GOD change of a person's users row could set admitted_at to null. That ended the admission, but
--                      end_admission did not run, so the person's paired credentials were not revoked (review H1). A GOD
--                      change could also set admitted_at, and so admit a person without admit_user.
-- god_not_owner_cause  A god_change of a users row that names admitted_at or admitted_by gets the cause `user-admission`. So
--                      propose_god_act refuses it [god:not_owner] at proposal, and approve_god_act makes such an act stale.
--                      god:not_owner is on the never list, so no GOD act sets this refusal aside (Q1 A). The check comes after
--                      the check of the organization owner's row, so S's row and a holder's row keep the cause `owner-row`.
--                      A GOD delete of a person's row needs no new check (Q2 A). admit_user and end_admission, run directly or
--                      as a GOD act, are not changed (Q3 A).
-- cause texts          god_not_owner_cause_text and god_raise_not_owner get the sentence of `user-admission` (god.ts
--                      GOD_NOT_OWNER_CAUSES, tested equal).
-- undo note            god_operations() gives end_admission the corrected undo note: S's admit act admits the person again, and
--                      the revoked paired credentials stay revoked (god.ts GOD_OPERATIONS, tested equal). The statement of an
--                      end_admission act includes this note. So an act of that operation that was proposed before this
--                      migration is stale at approval, and its holder proposes it again (revision v0.27.3 section 5).
-- The functions keep their signatures, attributes and grants.

do $patch$
declare v_def text;
  v_old1 constant text := $a$  if p_kind = 'users' and god_is_owner_row(v_id) then return 'owner-row'; end if;$a$;
  v_new1 constant text := $a$  if p_kind = 'users' and god_is_owner_row(v_id) then return 'owner-row'; end if;
  -- an admission starts only by admit_user and ends only by end_admission, each run directly or as a GOD act (revision v0.27.3,
  -- DEC-457): end_admission also revokes the person's paired credentials (REQ-KEY-09)
  if p_kind = 'users' and p_operation = 'god_change' and v_fields ?| array['admitted_at', 'admitted_by'] then
    return 'user-admission';
  end if;$a$;
  v_old2 constant text := $a$    when 'dependent' then$a$;
  v_new2 constant text := $a$    when 'user-admission' then 'A person''s admission starts only when the organization owner admits the person, and ends only when the organization owner ends it, also not by a GOD act.'
    when 'dependent' then$a$;
  v_old3 constant text := $a$  if p_cause = 'dependent' then$a$;
  v_new3 constant text := $a$  if p_cause = 'user-admission' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A person''s admission starts only when the organization owner admits the person, and ends only when the organization owner ends it, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'dependent' then$a$;
  v_old4 constant text := $a$'The record changes in place: the person is admitted again on the Organization screen; the GOD record keeps the fingerprint of what was there before.'$a$;
  v_new4 constant text := $a$'The record changes in place: the organization owner''s admit act admits the person again, and the revoked paired credentials stay revoked; the GOD record keeps the fingerprint of what was there before.'$a$;
begin
  v_def := pg_get_functiondef('god_not_owner_cause(text, text, text, jsonb)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old1, ''))) / length(v_old1) <> 1 then raise exception '0168: anchor not found exactly once in god_not_owner_cause'; end if;
  execute replace(v_def, v_old1, v_new1);
  v_def := pg_get_functiondef('god_not_owner_cause_text(text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then raise exception '0168: anchor not found exactly once in god_not_owner_cause_text'; end if;
  execute replace(v_def, v_old2, v_new2);
  v_def := pg_get_functiondef('god_raise_not_owner(text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old3, ''))) / length(v_old3) <> 1 then raise exception '0168: anchor not found exactly once in god_raise_not_owner'; end if;
  execute replace(v_def, v_old3, v_new3);
  v_def := pg_get_functiondef('god_operations()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old4, ''))) / length(v_old4) <> 1 then raise exception '0168: anchor not found exactly once in god_operations'; end if;
  execute replace(v_def, v_old4, v_new4);
end $patch$;
