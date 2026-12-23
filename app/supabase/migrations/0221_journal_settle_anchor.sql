-- CyberOS SDD - schema v0, part 221: a new anchor settles a break of the decision journal's chain (DEC-540 Q1; revision v0.35,
-- plan detection row and T-PLAN02-08; pr348-review-lows L-1, pr351-review-lows L-2; runbook section 3 "Settle a journal break").
-- The number is provisional: the merge gives it the next free number. Stephen pushes it to each database.
--
-- journal  gains the anchor entry. An anchor has the format cyberos/anchor/v1 and no decision. It has the reference of the
--          incident record (incident_ref: the ID of the incident record of runbook section 7). It has from_seq: the entry from
--          which the chain starts again (0: from the genesis hash). Its prev_sha256 is the chain hash of that entry as it is
--          stored. Its row_sha256 is the SHA-256 of "cyberos/anchor/v1", the reference and from_seq, one on each line. Its
--          chain hash is computed as for every entry. A decision entry is as before. The entries stay immutable (0090).
-- settle_journal_break(p_incident_ref text, p_from_seq bigint)
--          the only writer of an anchor. It calls maintenance_guard first, as every write function does (ADR-014; review 1b
--          H-1). It appends the anchor after the last entry and answers its seq and hashes. The operator runs it as
--          service_role (runbook section 3). No other role can run it. The nightly check (src/ops/journal.ts) verifies the chain
--          from the newest anchor and lists every anchor. It raises no alert for the settled break, and it journals the
--          decisions recorded since.
-- journal_anchor_writer
--          a trigger. It refuses an anchor that a role of the API (service_role, authenticated, anon) inserts directly (review
--          1b L-2). settle_journal_break runs as its owner, so its insert passes.

alter table journal alter column decision_id drop not null;
alter table journal add column incident_ref text, add column from_seq bigint;
alter table journal drop constraint journal_format_check;
alter table journal add constraint journal_format_check check (format ~ '^cyberos/decision/v[1-9][0-9]*$' or format = 'cyberos/anchor/v1');
alter table journal add constraint journal_entry_kind check (
  (format = 'cyberos/anchor/v1' and decision_id is null and incident_ref ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' and from_seq >= 0 and from_seq < seq)
  or (format <> 'cyberos/anchor/v1' and decision_id is not null and incident_ref is null and from_seq is null));

create or replace function settle_journal_break(p_incident_ref text, p_from_seq bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_seq bigint; v_prev text; v_row text; v_chain text;
begin
  perform maintenance_guard();
  if p_incident_ref is null or p_incident_ref !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the form this operation takes. Detail: the incident reference is the ID of the incident record (letters, digits, dot, hyphen, underscore; at most 64)' using errcode = 'P0001';
  end if;
  -- one writer at a time: the nightly check appends with plain inserts, so a concurrent append ends in a key conflict and
  -- writes nothing
  lock table journal in share row exclusive mode;
  select coalesce(max(seq), 0) + 1 into v_seq from journal;
  if p_from_seq is null or p_from_seq < 0 or p_from_seq >= v_seq then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the form this operation takes. Detail: the entry from which the chain starts again is 0 (the genesis hash) or the seq of an entry of the journal' using errcode = 'P0001';
  end if;
  if p_from_seq = 0 then v_prev := repeat('0', 64);
  else
    select chain_sha256 into v_prev from journal where seq = p_from_seq;
    if not found then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the form this operation takes. Detail: no journal entry has the seq given' using errcode = 'P0001';
    end if;
  end if;
  v_row := encode(sha256(convert_to('cyberos/anchor/v1' || E'\n' || p_incident_ref || E'\n' || p_from_seq::text, 'UTF8')), 'hex');
  v_chain := encode(sha256(convert_to(v_prev || v_row, 'UTF8')), 'hex');
  insert into journal (seq, decision_id, format, row_sha256, prev_sha256, chain_sha256, incident_ref, from_seq)
    values (v_seq, null, 'cyberos/anchor/v1', v_row, v_prev, v_chain, p_incident_ref, p_from_seq);
  return jsonb_build_object('status', 'anchored', 'seq', v_seq, 'incident_ref', p_incident_ref, 'from_seq', p_from_seq,
    'row_sha256', v_row, 'prev_sha256', v_prev, 'chain_sha256', v_chain);
end $$;

revoke execute on function settle_journal_break(text, bigint) from public, anon, authenticated;
grant execute on function settle_journal_break(text, bigint) to service_role;

-- Only settle_journal_break writes an anchor (review 1b L-2). The function runs as its owner, so its insert passes this trigger.
-- The trigger refuses an anchor that a role of the API inserts directly. The nightly check inserts decision entries only. A
-- restore and the bootstrap load connect as the owner, so they pass too.
create or replace function journal_anchor_writer() returns trigger language plpgsql set search_path = public as $$
begin
  if new.format = 'cyberos/anchor/v1' and current_user in ('service_role', 'authenticated', 'anon') then
    raise exception 'ERR_CONFLICT: [sdd:invariant] This would break an internal invariant of the records, which no act changes: only settle_journal_break writes an anchor of the journal' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function journal_anchor_writer() from public, anon, authenticated;
drop trigger if exists journal_anchor_writer on journal;
create trigger journal_anchor_writer before insert on journal for each row execute function journal_anchor_writer();
