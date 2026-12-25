-- T-AGT01-02 (revision v0.45, item C; ADR-019 point 2; open item inbox-constitution-path; DEC-248 clause 1): the constitution of a
-- project is the file with the name constitution.md, in any folder and any case. raise_request refuses an approved_text_change for a
-- path with that file name that does not carry `constitution: true`, so the request goes to S and never to the project's approver.
-- This rule is in place of the two paths of migration 0259. The kit checks the same name (sdd/tools/sdd_config.py, check_values).
-- Two cases stay with the project's approver: a path that names the folder of the constitution, and a project with an older kit.
-- A pending request from before this migration for such a path, without the mark, becomes stale, as in 0259: its raiser asks again with
-- the mark, and the request goes to S.
-- The change replaces the named texts in the live definition, and it stops when one of them is not there exactly one time.
do $m$
declare v_def text := pg_get_functiondef('raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)'::regprocedure); p record;
begin
  for p in select * from (values
    ($a$-- a change to sdd/constitution.md or docs/constitution.md (revision v0.43) carries$a$, $a$-- a change to a file with the name constitution.md, in any folder and any case (revision v0.45), carries$a$),
    ($a$so the constitution's path has one spelling$a$, $a$so the last part of the path is the file name$a$),
    ($a$lower(p_subject->>'path') in ('sdd/constitution.md', 'docs/constitution.md')$a$, $a$lower((p_subject->>'path') collate "C") ~ '(^|/)constitution\.md$'$a$),
    ($a$constitution true for sdd/constitution.md and docs/constitution.md'$a$, $a$constitution true for each path with the file name constitution.md, in any case'$a$)) x(old, new)
  loop
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception 'inbox_constitution_name: this text of raise_request is not found exactly one time: %', p.old;
    end if;
    v_def := replace(v_def, p.old, p.new);
  end loop;
  execute v_def;
end $m$;

do $m$
declare n integer;
begin
  update approval_requests set state = 'stale', closed_at = now()
   where state = 'pending' and kind = 'approved_text_change' and lower((subject->>'path') collate "C") ~ '(^|/)constitution\.md$'
     and (subject->'constitution') is distinct from 'true'::jsonb;
  get diagnostics n = row_count;
  raise notice 'inbox_constitution_name: % pending requests for the constitution without its mark are now stale; their raisers ask again', n;
end $m$;
