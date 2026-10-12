-- CyberOS SDD — schema v0, part 52: the bind record names its performer, observation time and delivered output digest
-- (REC-AUDIT-004 F-050; DEC-120; spec section 7 step 2 "with performer, tool/environment, observation time and claimed
-- provenance"; AC-15, AC-23).
-- An evidence item that carries an attachment binds a verified object to a criterion of one delivered version: it must name
-- who performed the observation and when, and the submission must identify the delivered version by its output digest, not
-- by the output reference text alone. Evidence without an attachment keeps both fields optional, as before. Enforced by a
-- row trigger on evidence_items (rows are inserted only by submit_delivery, after its submissions row), so every path that
-- records evidence is covered without redefining submit_delivery; the refusal is a domain 422 message.

create or replace function evidence_bind_record_check() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.object_sha256 is null then return new; end if;
  if nullif(btrim(coalesce(new.performer, '')), '') is null then
    raise exception 'ERR_UNPROCESSABLE: evidence for % binds attachment %: name the performer of the observation (spec section 7 step 2)',
      new.criterion_id, left(new.object_sha256, 12) using errcode = 'P0001';
  end if;
  if new.observed_at is null then
    raise exception 'ERR_UNPROCESSABLE: evidence for % binds attachment %: give the observation time (spec section 7 step 2)',
      new.criterion_id, left(new.object_sha256, 12) using errcode = 'P0001';
  end if;
  if (select output_sha256 from submissions where id = new.submission_id) is null then
    raise exception 'ERR_UNPROCESSABLE: a submission that binds attachments identifies the delivered version by its output digest (outputSha256)'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists evidence_bind_record on evidence_items;
create trigger evidence_bind_record before insert on evidence_items for each row execute function evidence_bind_record_check();

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function evidence_bind_record_check() from public, anon, authenticated;
grant execute on function evidence_bind_record_check() to service_role;
