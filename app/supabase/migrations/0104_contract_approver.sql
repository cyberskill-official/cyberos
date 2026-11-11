-- CyberOS SDD — schema v0, part 104: approved generation contract (REQ-SRC-09, AC-60; T-STATE01-02; REC-AUDIT-005 H6, DEC-250).
-- "Approved" was not a recorded state of a contract: any member could bind a contract to a revision, and Gate 2 took any frozen
-- contract of the delivered revision as the approved one, so a submitter could cite a v2 with fewer deciding checks.
--
-- A contract has two states: unbound (revision_id null; any member creates it; no Gate 2 acceptance may cite it) and bound
-- (revision_id set; frozen_at always set). A bound contract is approved for its revision when the member who was the approver at
-- its creation bound it.
-- - Written (create_generation_contract): binding to a revision, whatever the revision's status, needs the current approver;
--   anyone else is refused ERR_FORBIDDEN. Unbound contracts stay open to members.
-- - Used (DEC-248 clause 3; generated_scope_proof): the cited contract must be bound to the delivered revision by the approver of
--   that time (approver_at, 0103), however the row was written; otherwise the generated-scope condition is not met. The delivery
--   view lists only such contracts.
-- Same signatures, security and settings; execute stays with service_role only. tests/source.test.ts, tests/gate2.test.ts,
-- tests/api/generation_contracts.test.ts.

do $$
declare v_fn constant regprocedure := 'create_generation_contract(uuid, uuid, text, text, jsonb, jsonb, jsonb, jsonb, jsonb, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$    if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
$a$;
  v_new constant text := $a$    if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
    if not is_current_approver(p_project, p_actor) then   -- REQ-SRC-09: binding is the approval, whatever the revision's status (0104)
      raise exception 'ERR_FORBIDDEN: only the approver binds a generation contract to a revision' using errcode = 'P0001';
    end if;
  end if;
$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0104: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'generated_scope_proof(uuid, text[], uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$ — it does not belong to the approved revision this delivery implements', k.name, k.version));
  end if;
$a$;
  v_new constant text := $a$ — it does not belong to the approved revision this delivery implements', k.name, k.version));
  elsif k.created_by is distinct from approver_at(s.project_id, k.created_at) then   -- REQ-SRC-09 (0104)
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s was not bound to the approved revision by the approver of that time (REQ-SRC-09)', k.name, k.version));
  end if;
$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0104: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'delivery_generated_scope(uuid, uuid[])'::regprocedure; v_def text;
  v_old constant text := $a$k.revision_id = s.revision_id and k.frozen_at is not null)$a$;
  v_new constant text := $a$k.revision_id = s.revision_id and k.frozen_at is not null and k.created_by = approver_at(s.project_id, k.created_at))$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0104: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
