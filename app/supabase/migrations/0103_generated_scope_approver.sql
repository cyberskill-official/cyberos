-- CyberOS SDD — schema v0, part 103: leaving generated scope (REQ-SRC-08, AC-59; T-STATE01-01; REC-AUDIT-005 H5, DEC-250).
-- Only the 'generated' classification arms the Gate 2 generated-scope condition (AC-42), and any member could record a version
-- that took a unit out of it, so a delivery changing that unit was accepted "not applicable" without the regeneration proof.
--
-- - Written (record_coverage_unit, the one writer of a unit's version by request): a version that takes a unit whose current
--   version is 'generated' to any other classification needs the current approver; anyone else is refused ERR_FORBIDDEN.
--   Every other coverage change stays open to members. Read after the coverage lock, as record_proof reads the current version.
-- - Used (DEC-248 clause 3): at Gate 2 a unit counts as generated scope unless the version that took it out (the first version
--   after its latest 'generated' one) was recorded by the member who was the approver at that time (approver_at, mirroring
--   evidence_reviewer_at), however that version was written. generated_scope_units is the one derived state: gate2_accept reads
--   it through generated_units_changed and generated_changes, and the delivery view through delivery_generated_scope.
-- Same signatures, security and settings; execute stays with service_role only. tests/source.test.ts, tests/gate2.test.ts,
-- tests/api/coverage.test.ts, tests/coverage_order.test.ts.

create or replace function approver_at(p_project uuid, p_at timestamptz)
 returns uuid
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select user_id from approver_assignments
   where project_id = p_project and effective_from <= p_at and (effective_to is null or effective_to > p_at)
   order by effective_from desc limit 1;
$function$;
revoke execute on function approver_at(uuid, timestamptz) from public, anon, authenticated;
grant execute on function approver_at(uuid, timestamptz) to service_role;

-- The units Gate 2 counts as generated scope (REQ-SRC-08): current version 'generated', or taken out by anyone but the approver
-- of that time.
create or replace function generated_scope_units(p_project uuid)
 returns setof text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select c.unit from current_coverage_units(p_project) c
   where c.classification = 'generated'
      or (select o.created_by is distinct from approver_at(p_project, o.created_at)
            from coverage_units o
           where o.project_id = p_project and o.unit = c.unit
             and o.seq > (select max(g.seq) from coverage_units g where g.project_id = p_project and g.unit = c.unit and g.classification = 'generated')
           order by o.seq limit 1);
$function$;
revoke execute on function generated_scope_units(uuid) from public, anon, authenticated;
grant execute on function generated_scope_units(uuid) to service_role;

create or replace function generated_units_changed(p_project uuid, p_changed text[])
 returns text[]
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(array_agg(distinct u order by u), '{}') from generated_scope_units(p_project) u
   where exists (select 1 from unnest(p_changed) x where units_overlap(x, u));
$function$;
revoke execute on function generated_units_changed(uuid, text[]) from public, anon, authenticated;
grant execute on function generated_units_changed(uuid, text[]) to service_role;

create or replace function generated_changes(p_project uuid, p_changed text[])
 returns text[]
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(array_agg(distinct x order by x), '{}') from unnest(p_changed) x
   where exists (select 1 from generated_scope_units(p_project) u where units_overlap(x, u));
$function$;
revoke execute on function generated_changes(uuid, text[]) from public, anon, authenticated;
grant execute on function generated_changes(uuid, text[]) to service_role;

do $$
declare v_fn constant regprocedure := 'record_coverage_unit(uuid, text, text, text, jsonb, text, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$perform pg_advisory_xact_lock(hashtextextended('coverage:' || p_project, 0));   -- serializes with Gate 2's generated-scope check (AC-42)
$a$;
  v_new constant text := $a$perform pg_advisory_xact_lock(hashtextextended('coverage:' || p_project, 0));   -- serializes with Gate 2's generated-scope check (AC-42)
  if p_classification is distinct from 'generated' and not is_current_approver(p_project, p_actor)
     and (select classification from coverage_units where project_id = p_project and unit = p_unit order by seq desc limit 1) = 'generated' then
    raise exception 'ERR_FORBIDDEN: only the approver takes a unit out of generated scope (REQ-SRC-08)' using errcode = 'P0001';
  end if;
$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0103: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'delivery_generated_scope(uuid, uuid[])'::regprocedure; v_def text;
  v_old constant text := $a$(select jsonb_agg(c.unit order by c.unit) from current_coverage_units(s.project_id) c where c.classification = 'generated')$a$;
  v_new constant text := $a$(select jsonb_agg(u order by u) from generated_scope_units(s.project_id) u)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0103: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
