-- CyberOS SDD — schema v0, part 49: the latest authorization, adapter migration step and proof are chosen deterministically
-- (REC-AUDIT-004 F-102, C-33 bug path; the defect and fix pattern of PRG-449, PRG-459 and migration 0032).
-- Five readers took the latest row by `order by created_at desc, id desc limit 1`. created_at is now(), the transaction's start
-- time, and id is a random uuid, so two rows written in one transaction or one clock tick were ordered at random:
-- current_authorization could return 'active' for a paused package, apply and rollback could read the wrong last step, and the
-- generated-scope proof could be an older one.
-- - authorizations, adapter_migrations and proofs gain seq, a per-table sequence number in insert order, as coverage_units did in
--   0032. Existing rows are numbered by (created_at, id), the order the readers used, so no current answer changes. The backfill
--   of adapter_migrations runs with its immutability trigger (0023) disabled for this one statement; nothing else is written.
-- - current_authorization, apply_adapter_migration, rollback_adapter_migration, delivery_generated_scope and
--   generated_scope_proof order by seq; each is redefined from its current definition with only that clause changed (the block
--   fails the migration unless each anchor occurs exactly once). tests/audit4_order.test.ts (F-102).

alter table authorizations add column if not exists seq bigint;
create sequence if not exists authorizations_seq_seq owned by authorizations.seq;
update authorizations a set seq = o.n
  from (select id, row_number() over (order by created_at, id) as n from authorizations) o
 where a.id = o.id and a.seq is null;
select setval('authorizations_seq_seq', coalesce((select max(seq) from authorizations), 0) + 1, false);
alter table authorizations alter column seq set default nextval('authorizations_seq_seq');
alter table authorizations alter column seq set not null;
create unique index if not exists authorizations_seq_key on authorizations (seq);
create index if not exists authorizations_package_seq_idx on authorizations (package_id, seq desc);

alter table proofs add column if not exists seq bigint;
create sequence if not exists proofs_seq_seq owned by proofs.seq;
update proofs p set seq = o.n
  from (select id, row_number() over (order by created_at, id) as n from proofs) o
 where p.id = o.id and p.seq is null;
select setval('proofs_seq_seq', coalesce((select max(seq) from proofs), 0) + 1, false);
alter table proofs alter column seq set default nextval('proofs_seq_seq');
alter table proofs alter column seq set not null;
create unique index if not exists proofs_seq_key on proofs (seq);
create index if not exists proofs_run_seq_idx on proofs (run_manifest_id, seq desc);

alter table adapter_migrations add column if not exists seq bigint;
create sequence if not exists adapter_migrations_seq_seq owned by adapter_migrations.seq;
alter table adapter_migrations disable trigger adapter_migrations_immutable;
update adapter_migrations m set seq = o.n
  from (select id, row_number() over (order by created_at, id) as n from adapter_migrations) o
 where m.id = o.id and m.seq is null;
alter table adapter_migrations enable trigger adapter_migrations_immutable;
select setval('adapter_migrations_seq_seq', coalesce((select max(seq) from adapter_migrations), 0) + 1, false);
alter table adapter_migrations alter column seq set default nextval('adapter_migrations_seq_seq');
alter table adapter_migrations alter column seq set not null;
create unique index if not exists adapter_migrations_seq_key on adapter_migrations (seq);
create index if not exists adapter_migrations_project_seq on adapter_migrations (project_id, adapter, seq desc);
drop index if exists adapter_migrations_project;   -- (project_id, adapter, created_at desc): no reader orders by created_at any more

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'current_authorization(uuid)'::regprocedure, $a$order by created_at desc, id desc limit 1$a$, $a$order by seq desc limit 1$a$),
    (2, 'apply_adapter_migration(uuid, text, text, text, jsonb, uuid, uuid)'::regprocedure, $a$order by created_at desc, id desc limit 1$a$, $a$order by seq desc limit 1$a$),
    (3, 'rollback_adapter_migration(uuid, text, jsonb, uuid, uuid)'::regprocedure, $a$order by created_at desc, id desc limit 1$a$, $a$order by seq desc limit 1$a$),
    (4, 'delivery_generated_scope(uuid)'::regprocedure, $a$order by p.created_at desc, p.id desc limit 1$a$, $a$order by p.seq desc limit 1$a$),
    (5, 'generated_scope_proof(uuid, text[], uuid, uuid)'::regprocedure, $a$order by x.created_at desc, x.id desc limit 1$a$, $a$order by x.seq desc limit 1$a$)) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0049: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only (0012 default privileges; every redefined function stated, as since 0013).
revoke execute on function current_authorization(uuid), apply_adapter_migration(uuid, text, text, text, jsonb, uuid, uuid),
  rollback_adapter_migration(uuid, text, jsonb, uuid, uuid), delivery_generated_scope(uuid), generated_scope_proof(uuid, text[], uuid, uuid)
  from public, anon, authenticated;
grant execute on function current_authorization(uuid), apply_adapter_migration(uuid, text, text, text, jsonb, uuid, uuid),
  rollback_adapter_migration(uuid, text, jsonb, uuid, uuid), delivery_generated_scope(uuid), generated_scope_proof(uuid, text[], uuid, uuid)
  to service_role;
