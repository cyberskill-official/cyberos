-- CyberOS SDD — schema v0, part 113: the sign-in hand-over to the application shells (T-APPS01-01; spec v0.14 REQ-APP-03, AC-76;
-- ADR-011 point 4; plan section 18 and section 6 row 76; baseline v0.4 R-18). The number is provisional until the pull request.
--
-- shell_handovers         one row per confirmed hand-over: the SHA-256 (hex) of the random 32-byte code the shell receives, the
--                         challenge the shell sent (base64url of the SHA-256 of its verifier), the user, the lapse (60 seconds
--                         after the confirmation) and the time it was used. The code itself is never stored. No grant: only the
--                         two functions below, as the service role, read or write it (ADR-008).
-- shell_handover_state    the one derived state of a row (DEC-248 (2)): used, lapsed or open; take reads it.
-- shell_handover_issue    the confirmation click on /auth/shell/finish: stores the row for a signed-in user that has a users row
--                         (refused no-user-row otherwise), lapse now() + 60 seconds; rows lapsed for a day are removed on the way.
-- shell_handover_take     /auth/shell/exchange, in one transaction: the row for the code (locked), refused unknown, used or lapsed
--                         by its state, refused verifier when the challenge of the verifier the shell sent is missing or differs;
--                         otherwise marked used and its user returned. A refusal is {status: refused, reason} and writes nothing.

create table if not exists shell_handovers (
  id         uuid primary key default gen_random_uuid(),
  code_hash  text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  challenge  text not null check (challenge ~ '^[A-Za-z0-9_-]{43}$'),
  user_id    uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz,
  check (expires_at > created_at)
);
alter table shell_handovers enable row level security;
revoke all on shell_handovers from public, anon, authenticated, service_role;

create or replace function shell_handover_state(p_used_at timestamptz, p_expires_at timestamptz) returns text
language sql stable set search_path = public as $$
  select case when p_used_at is not null then 'used' when now() >= p_expires_at then 'lapsed' else 'open' end
$$;
revoke execute on function shell_handover_state(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function shell_handover_state(timestamptz, timestamptz) to service_role;

create or replace function shell_handover_issue(p_user uuid, p_challenge text, p_code_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_expires timestamptz;
begin
  perform maintenance_guard();
  if not exists (select 1 from users where id = p_user) then return jsonb_build_object('status', 'refused', 'reason', 'no-user-row'); end if;
  delete from shell_handovers where expires_at < now() - interval '1 day';
  insert into shell_handovers (code_hash, challenge, user_id, expires_at)
    values (p_code_hash, p_challenge, p_user, now() + interval '60 seconds') returning expires_at into v_expires;
  return jsonb_build_object('status', 'issued', 'expires_at', v_expires);
end $$;
revoke execute on function shell_handover_issue(uuid, text, text) from public, anon, authenticated;
grant execute on function shell_handover_issue(uuid, text, text) to service_role;

create or replace function shell_handover_take(p_code_hash text, p_challenge text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row shell_handovers; v_state text;
begin
  perform maintenance_guard();
  select * into v_row from shell_handovers where code_hash = p_code_hash for update;
  if not found then return jsonb_build_object('status', 'refused', 'reason', 'unknown'); end if;
  v_state := shell_handover_state(v_row.used_at, v_row.expires_at);
  if v_state <> 'open' then return jsonb_build_object('status', 'refused', 'reason', v_state); end if;
  if p_challenge is null or p_challenge <> v_row.challenge then return jsonb_build_object('status', 'refused', 'reason', 'verifier'); end if;
  update shell_handovers set used_at = now() where id = v_row.id;
  return jsonb_build_object('status', 'taken', 'user_id', v_row.user_id);
end $$;
revoke execute on function shell_handover_take(text, text) from public, anon, authenticated;
grant execute on function shell_handover_take(text, text) to service_role;
