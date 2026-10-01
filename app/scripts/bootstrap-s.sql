-- One-off bootstrap of the organization role S and the first project (DEC-013 roster; T-PLAN02-04 pending:S-bootstrap-row).
-- Run in the Supabase SQL editor of the MAIN project AFTER Stephen has signed in once (the callback creates the users row).
-- Idempotent: safe to re-run. Contains no secrets.
do $$
declare v_stephen uuid; v_project uuid;
begin
  select id into v_stephen from users where email = 'thai-anh.trinh@cyberskill.world';
  if v_stephen is null then raise exception 'sign in once first: no users row for thai-anh.trinh@cyberskill.world'; end if;

  -- S admits himself (recorded as self-admission; DEC-013 names Stephen as S and first approver)
  update users set admitted_at = coalesce(admitted_at, now()), admitted_by = coalesce(admitted_by, v_stephen) where id = v_stephen;
  if not exists (select 1 from org_admins where user_id = v_stephen and effective_to is null) then
    insert into org_admins (user_id, created_by) values (v_stephen, v_stephen);
  end if;

  -- First project with Stephen as designated approver (DEC-013)
  select id into v_project from projects where name = 'CyberOS — SDD (first project)';
  if v_project is null then
    perform create_project('CyberOS — SDD (first project)', v_stephen, v_stephen, '00000000-0000-4000-8000-00000000b001');
  end if;
  raise notice 'bootstrap ok: S = %, project = %', v_stephen, (select id from projects where name = 'CyberOS — SDD (first project)');
end $$;

-- Demo (demo@cyberskill.world) is admitted and added by S/A through the GUI once Demo has signed in (DEC-013).
