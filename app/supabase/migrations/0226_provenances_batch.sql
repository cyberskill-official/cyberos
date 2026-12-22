-- CyberOS SDD - schema v0, part 226: one read gives a page the provenance of all its loaded records (pr427-provenance-rest). The
-- number is provisional: the merge gives it the next free number.
--
-- bootstrap_provenances_of(project, rows, actor) returns jsonb
--          for rows, a JSON array of {"table": <row_table>, "id": <row id>}, an object that maps each row id that the bootstrap
--          loader recorded to the same object bootstrap_provenance_of gives for it (source_ref, original_actor, original_at,
--          loaded_by, loaded_at). A row without provenance is not in the object. The same reader rule as bootstrap_provenance_of:
--          a current member of the project or an organization admin; anyone else gets an empty object. At most 500 rows; a
--          rows value that is not an array of such objects is refused with [sdd:input_shape]. Granted to service_role, as
--          bootstrap_provenance_of. The revision page and the delivery page call it once, in place of one read for each record.

create or replace function bootstrap_provenances_of(p_project uuid, p_rows jsonb, p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 500
     or exists (select 1 from jsonb_array_elements(p_rows) x
                 where jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'table') <> 'string' or try_uuid(x->>'id') is null) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: rows must be an array of at most 500 objects {table, id}' using errcode = 'P0001';
  end if;
  if not (is_current_member(p_project, p_actor) or is_org_admin(p_actor)) then return '{}'::jsonb; end if;
  return coalesce((select jsonb_object_agg(p.row_id::text, jsonb_build_object('source_ref', p.source_ref, 'original_actor', u.email,
                            'original_at', p.original_at, 'loaded_by', l.email, 'loaded_at', p.loaded_at))
                     from (select distinct x->>'table' as t, try_uuid(x->>'id') as id from jsonb_array_elements(p_rows) x) r
                     join bootstrap_provenance p on p.project_id = p_project and p.row_table = r.t and p.row_id = r.id
                     join users u on u.id = p.original_actor join users l on l.id = p.loaded_by), '{}'::jsonb);
end $$;
revoke execute on function bootstrap_provenances_of(uuid, jsonb, uuid) from public, anon, authenticated;
grant execute on function bootstrap_provenances_of(uuid, jsonb, uuid) to service_role;
