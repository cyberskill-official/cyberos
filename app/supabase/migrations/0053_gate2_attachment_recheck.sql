-- CyberOS SDD — schema v0, part 53: Gate 2 rechecks evidence attachments (REC-AUDIT-004 F-028; AC-16; spec section 7 step 3
-- "Missing bytes or contradictory declarations block acceptance"; REQ-J05-02; T-GUI04-02/03).
-- submit_delivery checks that an attachment is bound to the project when it is submitted; nothing checked it again. An object
-- whose project binding was tombstoned (or is missing) after submission could be accepted as evidence nobody can retrieve.
-- acceptance_blockers (0017) gains one blocker per evidence attachment without a live binding in the submission's project; it
-- is what gate2_accept (0026) refuses on and what the delivery view shows, so both follow without redefinition. As every
-- other evidence-sufficiency blocker, only a GOD override of C-12 on the exact version stands in for it.

create or replace function acceptance_blockers(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb; c text; v_verdict text; f record; a record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_out := submission_blockers(p_submission);
  foreach c in array revision_criteria(s.revision_id) loop
    select verdict into v_verdict from assessments where submission_id = p_submission and criterion_id = c order by version desc limit 1;
    if v_verdict is null then v_out := v_out || to_jsonb(format('criterion %s not yet assessed', c));
    elsif v_verdict <> 'satisfied' then v_out := v_out || to_jsonb(format('criterion %s assessed as not satisfied', c));
    end if;
  end loop;
  for f in select fi.seq, fi.text from findings fi where fi.submission_id = p_submission and fi.severity = 'blocking' and finding_status(fi.id) = 'open' order by fi.seq loop
    v_out := v_out || to_jsonb(format('blocking finding F-%s open: %s', f.seq, left(f.text, 120)));
  end loop;
  for a in select ei.criterion_id, ei.object_sha256 from evidence_items ei
            where ei.submission_id = p_submission and ei.object_sha256 is not null
              and not exists (select 1 from object_bindings b where b.sha256 = ei.object_sha256 and b.project_id = s.project_id and b.tombstoned_at is null)
            order by ei.criterion_id, ei.object_sha256 loop
    v_out := v_out || to_jsonb(format('criterion %s evidence attachment %s is no longer bound to this project (tombstoned or missing)', a.criterion_id, left(a.object_sha256, 12)));
  end loop;
  return v_out;
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function acceptance_blockers(uuid) from public, anon, authenticated;
grant execute on function acceptance_blockers(uuid) to service_role;
