-- T-GOD02-11 (REQ-GOD-09, REQ-DAY-06; AC-105, the email and alert parts; ADR-012 point 8; revision v0.44 item E, DEC-583).
-- 1. notice_observations.god_seq: the entry of the GOD record up to which a person got the email of the unattended GOD acts. Null: the
--    person was not a receiver yet. observed_at can be null now: the turn notice did not reach that person yet.
-- 2. sent_notices.kind: `turn` or `god`. The rows of before are `turn`. The hourly limit of a turn notice reads only its own kind.
-- 3. god_notice_people gives the receivers with their counts; record_god_notice records a start, a send or a failure.
-- 4. ops_god_unattended gives the count of the health check. It writes nothing.
-- The receivers of this moment start at the last entry of now, so no email tells of an act from before. No other stored row changes.

alter table notice_observations add column god_seq bigint check (god_seq >= 0);
alter table notice_observations alter column observed_at drop not null;
alter table sent_notices add column kind text not null default 'turn' check (kind in ('turn', 'god'));
alter table sent_notices alter column kind drop default;   -- each writer names the kind

-- The entries of the acts that were applied at once under a standing statement. Such an entry cites the entry of the grant
-- (propose_god_act), so it is known also after a later act deleted the row of the act.
create function god_unattended_entries() returns table (seq bigint, approver_id uuid)
language sql stable security definer set search_path = public as $$
  select g.seq, g.approver_id from god_record g
   where g.entry_kind = 'act' and (g.cites_seq is not null or exists (select 1 from god_acts a where a.id = g.act_id and a.unattended))
$$;
revoke all on function god_unattended_entries() from public, anon, authenticated, service_role;

-- The last entry before the term of the present organization owner. The first entry that made this person the owner, after the last
-- entry of an owner who is another person, gives it. The first owner of an installation has no such entry: then the time of the row.
create function god_owner_term_start() returns bigint
language sql stable security definer set search_path = public as $$
  with o as (select user_id, effective_from from org_admins where effective_to is null),
  other as (select max(g.seq) as seq from god_record g, o
             where g.entry_kind in ('grant', 'revocation') and g.subject_kind in ('installation_decisions', 'org_admins') and g.holder_id <> o.user_id)
  select coalesce(
    (select min(g.seq) - 1 from god_record g, o, other
      where g.entry_kind = 'grant' and g.subject_kind in ('installation_decisions', 'org_admins') and g.holder_id = o.user_id and g.seq > other.seq),
    greatest((select max(g.seq) from god_record g, o where g.occurred_at < o.effective_from), (select seq from other)), 0)
$$;
revoke all on function god_owner_term_start() from public, anon, authenticated, service_role;

-- The receivers of the email (ADR-012 point 8): the organization owner, and each approver of record of an unattended act, if admitted.
-- For each: the count of the entries above the kept number that the receiver
-- answers for (all of the owner's term for the owner), the highest of them, and the start for a person who is new here.
create function god_notice_people(p_now timestamptz default now()) returns jsonb
language sql stable security definer set search_path = public as $$
  with e as materialized (select seq, approver_id from god_unattended_entries()),
  o as (select user_id, god_owner_term_start() as term from org_admins where effective_to is null),
  r as (select user_id from o
        union select approver_id from e)
  select coalesce(jsonb_agg(jsonb_build_object('user_id', u.id, 'email', lower(btrim(u.email)), 'email_on', coalesce(s.email_on, true),
      'god_seq', n.god_seq,
      'start', case when n.god_seq is null then least(
          (select o.term from o where o.user_id = u.id),
          coalesce((select min(g.seq) from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.holder_kind = 'service'
                      and god_approver_of_record(g.seq) = u.id), (select max(g.seq) from god_record g), 0)) end,
      'count', c.n, 'highest', c.top, 'reads_record', is_current_god(u.id, 'session') or is_org_admin(u.id),
      'sent_recently', exists (select 1 from sent_notices x where x.kind = 'god' and x.recipient = lower(btrim(u.email)) and x.outcome = 'sent'
                                 and x.sent_at > coalesce(p_now, now()) - interval '60 minutes')) order by u.id), '[]'::jsonb)
  from r join users u on u.id = r.user_id and u.kind = 'person' and u.admitted_at is not null and u.email is not null
  left join person_notice_settings s on s.user_id = u.id left join notice_observations n on n.user_id = u.id
  cross join lateral (select count(*)::int as n, max(e.seq) as top from e
                       where e.seq > n.god_seq and (e.approver_id = u.id or e.seq > (select o.term from o where o.user_id = u.id))) c
$$;
revoke all on function god_notice_people(timestamptz) from public, anon, authenticated;
grant execute on function god_notice_people(timestamptz) to service_role;

-- One step of the email for one receiver: the kept number, and with an outcome the row of the sent notice. The kept number never goes
-- back. An equal row of the same run is this notice, recorded already (as in record_notice_reach).
create function record_god_notice(p_user uuid, p_seq bigint, p_recipient text default null, p_outcome text default null, p_count integer default null,
                                  p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
declare v_at timestamptz := coalesce(p_now, now());
begin
  perform maintenance_guard();
  if p_user is null or p_seq is null or p_seq < 0 or (p_outcome is null) <> (p_recipient is null) or (p_outcome is null) <> (p_count is null) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a receiver, the entry that is kept, and an outcome with its recipient and count or none of them' using errcode = 'P0001';
  end if;
  if p_outcome is not null then
    insert into sent_notices (kind, recipient, count, outcome, sent_at)
      select 'god', lower(btrim(p_recipient)), p_count, p_outcome, v_at
       where not exists (select 1 from sent_notices n where n.kind = 'god' and n.recipient = lower(btrim(p_recipient)) and n.count = p_count
                            and n.outcome = p_outcome and n.sent_at = v_at);
  end if;
  insert into notice_observations (user_id, last_count, observed_at, god_seq) values (p_user, 0, null, p_seq)
    on conflict (user_id) do update set god_seq = greatest(notice_observations.god_seq, excluded.god_seq);
end $$;
revoke all on function record_god_notice(uuid, bigint, text, text, integer, timestamptz) from public, anon, authenticated;
grant execute on function record_god_notice(uuid, bigint, text, text, integer, timestamptz) to service_role;

-- The count of the health check: the entries of kind `act` in the 30 minutes before the quarter hour of the run, whose act runs
-- unattended or has no row now. occurred_at comes from the clock (append_god_entry) and no act changes an entry.
create function ops_god_unattended(p_now timestamptz default now()) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from god_record g cross join (select date_bin('15 minutes', coalesce(p_now, now()), 'epoch') as at) q
   where g.entry_kind = 'act' and g.occurred_at >= q.at - interval '30 minutes' and g.occurred_at < q.at
     and coalesce((select a.unattended from god_acts a where a.id = g.act_id), true)
$$;
revoke all on function ops_god_unattended(timestamptz) from public, anon, authenticated;
grant execute on function ops_god_unattended(timestamptz) to service_role;

-- Each change below replaces a part of a function in its present text. The part must be there exactly one time.
do $do$
declare x record; v_def text;
begin
  for x in select * from (values
    (1, 'record_notice_reach(uuid, integer, boolean, text, text, timestamptz)'::regprocedure,
$a$    insert into sent_notices (recipient, count, outcome, sent_at)
      select lower(btrim(p_recipient)), p_count, p_outcome, v_at
       where not exists (select 1 from sent_notices n where n.recipient$a$,
$b$    insert into sent_notices (kind, recipient, count, outcome, sent_at)
      select 'turn', lower(btrim(p_recipient)), p_count, p_outcome, v_at
       where not exists (select 1 from sent_notices n where n.kind = 'turn' and n.recipient$b$),
    (2, 'notice_people(timestamptz)'::regprocedure,
     'exists (select 1 from sent_notices n where n.recipient', 'exists (select 1 from sent_notices n where n.kind = ''turn'' and n.recipient')
  ) v(n, fn, was, now) order by n loop
    v_def := pg_get_functiondef(x.fn);
    if (length(v_def) - length(replace(v_def, x.was, ''))) / length(x.was) <> 1 then
      raise exception 'god_notice: anchor % not found exactly once in %', x.n, x.fn;
    end if;
    execute replace(v_def, x.was, x.now);
  end loop;
end $do$;

-- The receivers of this moment start at the last entry of now: the organization owner, and each approver of record of an unattended act
-- or of a grant to an agent, admitted or not. The guard of the module is off for this write only: SDD can be off when this runs.
alter table notice_observations disable trigger notice_observations_module_guard;
insert into notice_observations (user_id, last_count, observed_at, god_seq)
  select u.id, 0, null, coalesce((select max(g.seq) from god_record g), 0)
    from users u
   where u.kind = 'person' and u.id in (
     select user_id from org_admins where effective_to is null
     union select e.approver_id from god_unattended_entries() e
     union select god_approver_of_record(g.seq) from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.holder_kind = 'service')
  on conflict (user_id) do update set god_seq = excluded.god_seq;
alter table notice_observations enable trigger notice_observations_module_guard;
