-- CyberOS SDD — schema v0, part 70: the two latest-row readers 0049 missed order by the insert sequence too (agent review
-- 6130228167, low; REC-AUDIT-004 F-102, the pattern of 0032 and 0049).
-- project_projection_sources chose the published projection by `order by x.created_at desc limit 1`, and package_view listed
-- authorization_history by `order by created_at desc`. created_at is now(), the transaction's start time, so rows written in
-- one transaction or one clock tick came out in any order.
-- - projections gain seq, a sequence number in insert order. Existing rows are numbered by (created_at, id); the backfill runs
--   with the immutability trigger (projections_immutable, 0021/0056) disabled for that one statement, as 0049 did for
--   adapter_migrations; nothing else is written.
-- - project_projection_sources orders the published projection by seq and its package list by (created_at, id); package_view
--   orders authorization_history by seq (authorizations.seq, 0049). Each is redefined from its current definition with only that
--   clause changed (the block fails the migration unless each anchor occurs exactly once). tests/review4_order.test.ts.

alter table projections add column if not exists seq bigint;
create sequence if not exists projections_seq_seq owned by projections.seq;
alter table projections disable trigger projections_immutable;
update projections p set seq = o.n
  from (select id, row_number() over (order by created_at, id) as n from projections) o
 where p.id = o.id and p.seq is null;
alter table projections enable trigger projections_immutable;
select setval('projections_seq_seq', coalesce((select max(seq) from projections), 0) + 1, false);
alter table projections alter column seq set default nextval('projections_seq_seq');
alter table projections alter column seq set not null;
create unique index if not exists projections_seq_key on projections (seq);

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'project_projection_sources(uuid, text, uuid)'::regprocedure,
     $a$order by x.created_at desc limit 1$a$, $a$order by x.seq desc limit 1$a$),
    (2, 'project_projection_sources(uuid, text, uuid)'::regprocedure,
     $a$order by p.created_at)$a$, $a$order by p.created_at, p.id)$a$),
    (3, 'package_view(uuid, uuid)'::regprocedure,
     $a$order by created_at desc) from authorizations$a$, $a$order by seq desc) from authorizations$a$)
  ) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0070: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013). The new sequence is
-- used only by the default of projections.seq, written by the service role's transition functions.
revoke execute on function project_projection_sources(uuid, text, uuid), package_view(uuid, uuid) from public, anon, authenticated;
grant execute on function project_projection_sources(uuid, text, uuid), package_view(uuid, uuid) to service_role;
