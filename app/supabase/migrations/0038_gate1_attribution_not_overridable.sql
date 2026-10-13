-- CyberOS SDD — schema v0, part 38: at Gate 1 a GOD override of C-10 no longer stands in for the missing contribution declaration
-- (REC-AUDIT-004 F-043, C-33 bug path; C-09: missing attribution blocks the affected gate; C-32: an override applies to the C-10
-- gate conditions, not to C-09; AC-09, AC-10, REQ-J05-04). Redefines gate1_approve (as of 0037).
-- readiness_blockers() lists "no contribution declared (U-06)" among the C-10 blockers, and gate1_approve honoured a cited C-10
-- override on a draft without consulting it, so a revision with no accountable human could be approved; the C-11 own-contribution
-- check (which keys on contributions rows) was then vacuous. Gate 2 already refuses this whatever override is cited (0019, 0026).
-- gate1_approve now refuses a revision with no contribution row whatever override is cited, with the wording of Gate 2; the
-- other readiness blockers stay overridable by C-10. Inserted right after the readiness check, so the check order without an
-- override is unchanged (a draft is still refused as not ready first); the block fails the migration unless the anchor occurs
-- exactly once. tests/audit4_gates.test.ts (F-043).

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    ('gate1_approve(uuid, text, uuid, uuid, uuid)'::regprocedure,
     $a$  if v_current is not null and v_pred is distinct from v_current then$a$,
     $a$  -- Never overridable (C-09, C-32): an accountable human is declared on the revision; a C-10 override above covers readiness
  -- only, never this (F-043). A ready revision always has one (readiness_blockers), so only a cited C-10 reaches it on a draft.
  if not exists (select 1 from contributions where revision_id = p_revision) then
    raise exception 'ERR_UNPROCESSABLE: no contribution declared (U-06, C-09); attribution is never overridden' using errcode = 'P0001';
  end if;
  if v_current is not null and v_pred is distinct from v_current then$a$)) as t(fn, old, new)
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0038: anchor not found exactly once in %', p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function gate1_approve(uuid, text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function gate1_approve(uuid, text, uuid, uuid, uuid) to service_role;
