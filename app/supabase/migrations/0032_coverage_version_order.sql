-- CyberOS SDD — schema v0, part 32: a coverage unit's current version is chosen deterministically (defect coverage-version-order,
-- C-33 bug path, PRG-449; REQ-SRC-03 "history retained", AC-33, AC-42; follow-up of 0009 and 0026).
-- 0009 and 0026 chose a unit's current version by created_at (then id). created_at is now(), the transaction's start time, and id
-- is random, so two versions of one unit written in one transaction, or within one clock tick, were ordered at random: the
-- inventory, the inventory version a Gate 2 decision cites and the version a proof copies could each pick the older one.
-- - coverage_units gains seq, a per-table sequence number in insert order. Writers of a project's units already take the
--   per-project coverage lock (0026), so within a project seq follows commit order as well as insert order.
-- - Existing rows are numbered by (created_at, id), the order 0026 used, so the current version of every existing unit and
--   therefore every existing inventory version are unchanged.
-- - current_coverage_units (0026), coverage_inventory (0009) and record_proof (0026) order by seq. coverage_inventory no longer
--   lists a unit twice when two of its versions share a created_at.

alter table coverage_units add column if not exists seq bigint;
create sequence if not exists coverage_units_seq_seq owned by coverage_units.seq;
update coverage_units c set seq = o.n
  from (select id, row_number() over (order by created_at, id) as n from coverage_units) o
 where c.id = o.id and c.seq is null;
select setval('coverage_units_seq_seq', coalesce((select max(seq) from coverage_units), 0) + 1, false);
alter table coverage_units alter column seq set default nextval('coverage_units_seq_seq');
alter table coverage_units alter column seq set not null;
create unique index if not exists coverage_units_seq_key on coverage_units (seq);
create index if not exists coverage_units_unit_seq_idx on coverage_units (project_id, unit, seq desc);
drop index if exists coverage_units_unit_idx;   -- (project_id, unit, created_at desc): no reader orders by created_at any more

create or replace function current_coverage_units(p_project uuid) returns setof coverage_units language sql stable security definer set search_path = public as $$
  select distinct on (c.unit) c.* from coverage_units c where c.project_id = p_project order by c.unit, c.seq desc;
$$;

-- Current inventory = the current version of each unit, with its last proof; history stays in the table (AC-33). Output as in 0009.
create or replace function coverage_inventory(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('unit', c.unit, 'classification', c.classification, 'rationale', c.rationale, 'provenance', c.provenance, 'eligibility', c.eligibility,
      'last_proof', (select jsonb_build_object('id', p.id, 'kind', p.kind, 'verdict', p.verdict, 'run_manifest_id', p.run_manifest_id, 'at', p.created_at) from proofs p where p.id = c.last_proof_id),
      'versions', (select count(*) from coverage_units x where x.project_id = c.project_id and x.unit = c.unit)) order by c.unit)
    from current_coverage_units(p_project) c), '[]'::jsonb);
end $$;

create or replace function record_proof(p_run uuid, p_verdict text, p_notes text, p_units jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_creator uuid; v_kind text; v_id uuid; u text; v_cu record;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id, created_by, kind into v_project, v_creator, v_kind from run_manifests where id = p_run;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_actor = v_creator then raise exception 'ERR_FORBIDDEN: the proof must be assessed independently of the run creator' using errcode = 'P0001'; end if;
  if p_verdict not in ('pass', 'fail') then raise exception 'ERR_UNPROCESSABLE: verdict must be pass or fail' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || v_project, 0));   -- new unit versions: serialized with Gate 2 (AC-42)
  insert into proofs (project_id, run_manifest_id, kind, verdict, notes, assessed_by) values (v_project, p_run, v_kind, p_verdict, p_notes, p_actor) returning id into v_id;
  for u in select jsonb_array_elements_text(coalesce(p_units, '[]'::jsonb)) loop
    select * into v_cu from coverage_units where project_id = v_project and unit = u order by seq desc limit 1;
    if found then   -- new version of the unit pointing at this proof; history retained
      insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, last_proof_id, created_by)
        values (v_project, u, v_cu.classification, v_cu.rationale, v_cu.provenance || jsonb_build_object('run_manifest_id', p_run), case when p_verdict = 'pass' then v_cu.eligibility else 'ineligible' end, v_id, p_actor);
    end if;
  end loop;
  return log_and_return(p_request_id, 'record_proof', p_actor, jsonb_build_object('status', p_verdict, 'proof_id', v_id));
end $$;
