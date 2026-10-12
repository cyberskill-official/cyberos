-- CyberOS SDD — schema v0, part 43: apply_proposal locks the proposal row before it checks the status (REC-AUDIT-004 F-090, C-33
-- bug path; AC-08 second half, REQ-J02-04). Redefines apply_proposal (0004, as rewritten by 0036).
-- The status was read without a lock, so two concurrent applies of one proposal id (a direct client or a retry with a new request
-- id) both passed the 'proposed' check: the first saved the draft and set 'applied', the second got a conflict from save_draft,
-- wrote a conflict version of the same content and overwrote the status with 'conflicted' while applied_version stayed set. The
-- select now takes FOR UPDATE on the proposal row (not the conversation), so the second apply waits, reads 'applied' and is refused
-- as already applied. The GUI's double click (two proposals, F-090 verifier note) is a separate item outside this migration.
-- The block fails the migration unless the anchor occurs exactly once. tests/audit4_locks.test.ts (F-090).

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    ('apply_proposal(uuid, jsonb, uuid, uuid)'::regprocedure,
     $a$    from proposals p join conversations c on c.id = p.conversation_id where p.id = p_proposal;$a$,
     $a$    from proposals p join conversations c on c.id = p.conversation_id where p.id = p_proposal for update of p;   -- F-090$a$)) as t(fn, old, new)
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0043: anchor not found exactly once in %', p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function apply_proposal(uuid, jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function apply_proposal(uuid, jsonb, uuid, uuid) to service_role;
