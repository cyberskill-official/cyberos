-- Recovery drill class (b), synthetic: a bad migration renames every project and, with the immutability trigger disabled, rewrites decision 1's rationale.
begin;
update public.projects set name = 'CORRUPTED ' || name;
alter table public.decisions disable trigger decisions_immutable;
update public.decisions set rationale = 'CORRUPTED by a bad migration (synthetic)' where id = 'cac0e415-7bdc-4ef8-b805-e074945f1b8d';
alter table public.decisions enable trigger decisions_immutable;
commit;
select clock_timestamp() as t_incident;
