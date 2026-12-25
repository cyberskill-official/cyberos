-- T-GOD02-13 (revision v0.44 item H; spec REQ-GOD-08; ADR-016 point 5). An entry of the GOD record keeps the project of its subject. Before,
-- an entry of an act lost its project when a GOD act deleted the subject and a later one deleted the row of the act. The members of the
-- project then could not read the entry.
-- 1. god_record.subject_project: the project of the entry's subject when the entry is written, or null. Every earlier entry has null: the
--    record is append-only, and no row changes.
-- 2. append_god_entry sets it, whatever the caller passes. For the entry of an act it is the project that the act names, as god_entry_project
--    reads it while the row of the act is there. For another entry it is the project of its subject now. A correction can name only a new kind
--    or only a new id; the other part comes from the entry that it corrects.
-- 3. god_entry_canonical holds the key subject_project only when the value is not null. So the digest of each earlier entry stays the same,
--    and a value that somebody adds or removes later breaks the chain. The installer's godEntryCanonical has the same rule.
-- 4. god_entry_project and god_entry_groups read the column first. For an entry with null they read as before.
-- 5. export_god_record leaves out the key when the value is null. So each exported entry has the keys that its digest covers.

alter table god_record add column subject_project uuid;
comment on column god_record.subject_project is 'The project of the entry''s subject when the entry was written, or null. In the canonical entry only when not null (0246).';

create function migration_0246_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0246: the anchor is not found exactly one time in %: %', p_fn, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- the project of an entry's subject at this time; append_god_entry calls it before the insert
create function god_entry_subject_project(r god_record) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_kind text := r.subject_kind; v_id text := r.subject_id; v_project uuid;
begin
  if r.act_id is not null then
    select a.subject_project into v_project from god_acts a where a.id = r.act_id;
    if found then return v_project; end if;
  end if;
  if r.entry_kind = 'correction' and (v_kind is null) <> (v_id is null) then
    select coalesce(v_kind, c.subject_kind), coalesce(v_id, c.subject_id) into v_kind, v_id from god_entry_chain() c where c.seq = r.cites_seq;
  end if;
  return god_subject_project(v_kind, v_id);
end $$;
revoke all on function god_entry_subject_project(god_record) from public, anon, authenticated, service_role;

select migration_0246_patch('append_god_entry(text, jsonb)', $a$  r.entry_sha256 := god_entry_sha256(r);$a$,
  $a$  r.subject_project := god_entry_subject_project(r);   -- 0246: the subject or the act can be deleted later
  r.entry_sha256 := god_entry_sha256(r);$a$);
select migration_0246_patch('god_entry_canonical(god_record)', $a$'prev_sha256', r.prev_sha256)$a$,
  $a$'prev_sha256', r.prev_sha256)
    || case when r.subject_project is null then '{}'::jsonb else jsonb_build_object('subject_project', r.subject_project) end   -- 0246$a$);
select migration_0246_patch('god_entry_project(god_record)', $a$  if e.act_id is not null then$a$,
  $a$  if e.subject_project is not null then return e.subject_project; end if;   -- 0246: stored with the entry
  if e.act_id is not null then$a$);
select migration_0246_patch('god_entry_groups()', $a$select c.root, god_subject_project(c.kind, c.id)$a$,
  $a$select c.root, coalesce(g.subject_project, god_subject_project(c.kind, c.id))$a$);
select migration_0246_patch('export_god_record(uuid, jsonb)', $a$jsonb_agg(to_jsonb(g) order by g.seq)$a$,
  $a$jsonb_agg(case when g.subject_project is null then to_jsonb(g) - 'subject_project' else to_jsonb(g) end order by g.seq)$a$);

drop function migration_0246_patch(text, text, text);
