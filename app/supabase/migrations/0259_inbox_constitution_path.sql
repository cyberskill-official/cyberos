-- T-AGT01-04 (revision v0.43, item E; ADR-019 point 2; open item inbox-constitution-path; DEC-248 clauses 1 and 2): the constitution
-- of a project is at sdd/constitution.md or at docs/constitution.md. raise_request refuses an approved_text_change for either path
-- that does not carry `constitution: true`, so the request goes to S and never to the project's approver. The mark on another path
-- sends that request to S also, as before.
-- A pending request from before this migration for one of the two paths, without the mark, becomes stale: its raiser asks again with
-- the mark, and the request goes to S. Without this step, the project's approver could still grant it.
-- The change replaces the named texts in the live definition, and it stops when one of them is not there exactly one time.
do $m$
declare v_def text := pg_get_functiondef('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)'::regprocedure); p record;
begin
  for p in select * from (values
    ($a$-- a change to sdd/constitution.md carries$a$, $a$-- a change to sdd/constitution.md or docs/constitution.md (revision v0.43) carries$a$),
    ($a$lower(p_subject->>'path') = 'sdd/constitution.md'$a$, $a$lower(p_subject->>'path') in ('sdd/constitution.md', 'docs/constitution.md')$a$),
    ($a$constitution true for sdd/constitution.md'$a$, $a$constitution true for sdd/constitution.md and docs/constitution.md'$a$)) x(old, new)
  loop
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception 'inbox_constitution_path: this text of raise_request is not found exactly one time: %', p.old;
    end if;
    v_def := replace(v_def, p.old, p.new);
  end loop;
  execute v_def;
end $m$;

do $m$
declare n integer;
begin
  update approval_requests set state = 'stale', closed_at = now()
   where state = 'pending' and kind = 'approved_text_change' and lower(subject->>'path') in ('sdd/constitution.md', 'docs/constitution.md')
     and (subject->'constitution') is distinct from 'true'::jsonb;
  get diagnostics n = row_count;
  raise notice 'inbox_constitution_path: % pending requests for the constitution without its mark are now stale; their raisers ask again', n;
end $m$;
