-- CyberOS SDD - schema v0, part 239: module-improvement notes (T-NOTE01-01).
-- Sources: spec section 32 REQ-NOTE-01 to REQ-NOTE-04, AC-NOTE-01, the matrix row of a note in section 2; plan section 26; R-60;
-- REQ-UI-03 (7) (a repeated request gets the first answer); DEC-248.
-- The number is provisional. The merge takes the next free number.
-- Security-sensitive (access rules, and text that leaves the installation): review it at high effort.
--
-- improvement_notes  one row for each note: the module and its version, the place found, what went wrong, the proposed change and the
--                    evidence. A note is a core record. It is no finding: no function here changes a project's state or a gate.
--                    project_id is null for a note written outside a project. Plan section 26 gives the columns. Four are added:
--                    sent_channel is the channel of the send. edited_by and edited_at show that another person changed the text.
--                    edited_by_other stays true after that, and the project-content rule then reads no project of the writer
--                    (note_sources).
-- object_line_digests
--                    the digests of the lines of one stored file, so the preview compares a note with the files too. The
--                    application reads each file one time and stores the digests here. left_out is true for a file that the rule does
--                    not read: it is larger than the limit, or it is not text. The preview says how many files that are.
-- note_reader        who reads a note: a current member of its project. S reads it only as a member. Outside a project: S.
-- note_hides         true for a text with a character that can hide a part of it on a screen. A write and an edit refuse it.
-- note_state         the one state of a note (notes.ts NOTE_STATES): written, then sent.
-- note_sha256        the digest of what a note says. An edit and a send name it, so nobody edits or sends a text that he did not see.
-- note_brief         a note without its four texts: the answer of a write and of an edit. The request log keeps each answer, and a
--                    person can remove a secret from a note, so the log must not hold the text.
-- write_note         a person or an agent account writes a note: in a project where it is a current member, or outside a project.
-- edit_note          a reader of the note changes its text. A sent note is not changed (core:note_sent).
-- note_sender        who sends a note: an admitted person, in the signed-in browser session only. The list and the send use it.
-- send_notes         marks the notes sent, after the application made the preview and found no flag (src/domain/notes.ts). Only a
--                    person sends (core:note_sender_not_person), and only in the signed-in browser session: each other channel is
--                    refused first, also for a repeated request (core:note_send_needs_session). The row keeps the channel. A note
--                    that was sent before keeps its first sender and time, and the answer is then unchanged. The function makes no
--                    request, and neither does the application: the person opens the issue in his own browser, or takes the export
--                    file.
-- note_preview       the notes for a preview, and the stored files of their projects that have no digests yet.
-- note_content_lines the lines of a note's text that a record or a stored file also holds (REQ-NOTE-02).
-- note_sources       the projects that the rule reads for each note. The access rules come first (REQ-ACC-04, DEC-160): a flag tells
--                    the person who asks that a project holds a line. So the rule reads these projects only:
--                    (a) the project of the note, which each reader of the note reads;
--                    (b) each project where the person who asks is a current member;
--                    (c) the projects of the writer, but only while no other person changed the text. For a membership that ended,
--                        the rule reads only what was made before the end. A kind with no time in its rows does not count then. The
--                        time is that of the row: when a GOD change writes a new text in an old row, the row keeps its time, so the
--                        new text counts too. No function of the application changes a text in that way.
--                    The rule does not see a line of a project that is in none of the three. Such a line can leave with a note, as
--                    R-60 accepts. The answer never names the project of a line.
-- note_records       the kinds of record that the rule reads. A kind with fewer readers than the project's members gives only the rows
--                    that the person who asks can read. tests/api/notes.test.ts names each other table and the reason to leave it out.
-- note_lines         the lines that the rule compares. The characters that draw nothing are removed first, so that one of them in a
--                    line hides no copy. White space becomes one space. The ends of the line are removed, and so are the
--                    marks of a list, a quote or a heading at its start, because a person often pastes a line with such a mark.
--                    A line shorter than 20 characters is left out: it is too common to show a copy. For a row of a Markdown table
--                    each cell is a line too. src/domain/noteText.ts does the same for a stored file and for the note, tested equal.
--                    The rule reads the records as they are at the preview, so a record that changed a moment ago counts.
-- GOD                god_operations() declares write_note and edit_note (god.ts GOD_OPERATIONS). send_notes is outside a GOD act: an act
--                    has no preview, and a note leaves only after one. god_not_a_rule_codes() adds the five facts of notes, and
--                    god_kind_names() names the two tables. No GOD act sends a note (DEC-578): the send is the third term of
--                    the product outside a GOD act. So improvement_notes_send_fixed also refuses a GOD act that marks a note as
--                    sent, or that writes another sender, time or channel of a send. A GOD act can write the other columns, also after
--                    the send, and it can take the mark away. D-082 gives an act no limit there, and the GOD record keeps the change.
-- Privileges: no function has EXECUTE for PUBLIC, anon or authenticated. The route functions have EXECUTE for service_role. No client
-- role and not the service role holds a privilege on the two tables: only the functions of this file write them.

create table improvement_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id),
  module text not null check (module ~ '^[a-z][a-z0-9_]{0,39}$'),
  module_version text not null check (module_version ~ '^[0-9A-Za-z][0-9A-Za-z.+-]{0,99}$'),
  place text not null check (length(btrim(place)) between 1 and 500 and place !~ '[\n\r]'),
  problem text not null check (length(btrim(problem)) between 1 and 8000),
  proposal text not null check (length(btrim(proposal)) between 1 and 8000),
  evidence text not null check (length(btrim(evidence)) between 1 and 8000),
  written_by uuid not null references users(id),
  written_at timestamptz not null default now(),
  edited_by uuid references users(id),
  edited_at timestamptz,
  edited_by_other boolean not null default false,
  sent_at timestamptz,
  sent_by uuid references users(id),
  sent_channel text check (sent_channel = 'session'),
  constraint improvement_notes_edited check ((edited_at is null) = (edited_by is null)),
  constraint improvement_notes_sent check ((sent_at is null) = (sent_by is null) and (sent_at is null) = (sent_channel is null))
);
-- No GOD act sends a note (REQ-GOD-05, REQ-CH-06, DEC-578). The mark of a send names a person who sent the note in his own session,
-- so a GOD act does not write a mark: no row gets one, and no mark gets another sender, time or channel. An act can remove a mark.
-- Only write_note adds a row, always without a mark, so an update is the one way to a mark. The code is a fact, so no act sets it
-- aside.
create function improvement_notes_send_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('cyberos.god_act', true), '') <> '' and num_nonnulls(new.sent_at, new.sent_by, new.sent_channel) > 0
     and (new.sent_at, new.sent_by, new.sent_channel) is distinct from (old.sent_at, old.sent_by, old.sent_channel) then
    raise exception 'ERR_FORBIDDEN: [core:note_send_needs_session] A note is sent only in the person''s signed-in browser session, never with a credential. Open the Notes page and send it there.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function improvement_notes_send_fixed() from public, anon, authenticated, service_role;
create trigger improvement_notes_send_fixed before update on improvement_notes for each row execute function improvement_notes_send_fixed();
create index improvement_notes_project on improvement_notes (project_id, written_at desc);
alter table improvement_notes enable row level security;
revoke all on improvement_notes from public, anon, authenticated, service_role;

create table object_line_digests (
  sha256 text primary key references objects(sha256) on delete cascade,
  line_digests text[] not null,
  left_out boolean not null,
  read_at timestamptz not null default now(),
  constraint object_line_digests_left_out check (not left_out or cardinality(line_digests) = 0)
);
alter table object_line_digests enable row level security;
revoke all on object_line_digests from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- what a note is, and who reads it

create function note_state(n improvement_notes) returns text
language sql immutable set search_path = public as $$
  select case when n.sent_at is null then 'written' else 'sent' end
$$;
revoke execute on function note_state(improvement_notes) from public, anon, authenticated, service_role;

create function note_sha256(n improvement_notes) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(god_canonical_json(jsonb_build_object('module', n.module, 'module_version', n.module_version, 'place', n.place,
    'problem', n.problem, 'proposal', n.proposal, 'evidence', n.evidence)), 'UTF8')), 'hex')
$$;
revoke execute on function note_sha256(improvement_notes) from public, anon, authenticated, service_role;

create function note_reader(n improvement_notes, p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(case when n.project_id is null then is_admitted(p_actor) and is_org_admin(p_actor)
                       else is_current_member(n.project_id, p_actor) end, false)
$$;
revoke execute on function note_reader(improvement_notes, uuid) from public, anon, authenticated, service_role;

-- the name shown: an agent account's own name, or a person's display name; never an address
create function note_person_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select s.name from service_identities s where s.user_id = u.id), nullif(btrim(u.display_name), '')) from users u where u.id = p_user
$$;
revoke execute on function note_person_name(uuid) from public, anon, authenticated, service_role;

create function note_json(n improvement_notes) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', n.id, 'project_id', n.project_id, 'project_name', (select p.name from projects p where p.id = n.project_id),
    'module', n.module, 'module_version', n.module_version, 'place', n.place, 'problem', n.problem, 'proposal', n.proposal,
    'evidence', n.evidence, 'state', note_state(n), 'content_sha256', note_sha256(n), 'written_by', n.written_by,
    'written_by_name', note_person_name(n.written_by), 'written_at', n.written_at, 'edited_by', n.edited_by,
    'edited_by_name', note_person_name(n.edited_by), 'edited_at', n.edited_at, 'sent_by', n.sent_by,
    'sent_by_name', note_person_name(n.sent_by), 'sent_at', n.sent_at, 'sent_channel', n.sent_channel)
$$;
revoke execute on function note_json(improvement_notes) from public, anon, authenticated, service_role;

create function note_brief(n improvement_notes) returns jsonb
language sql stable security definer set search_path = public as $$
  select note_json(n) - 'place' - 'problem' - 'proposal' - 'evidence'
$$;
revoke execute on function note_brief(improvement_notes) from public, anon, authenticated, service_role;

-- the text of a field as it is stored: a line ends with one line feed, and the empty lines at both ends are removed
create function note_field(p_text text) returns text
language sql immutable set search_path = public as $$
  select btrim(replace(replace(p_text, E'\r\n', E'\n'), E'\r', E'\n'), E' \t\n')
$$;
revoke execute on function note_field(text) from public, anon, authenticated, service_role;

-- True when a text has a character that can hide a part of it on a screen. These are the control characters (not the tab and not the end
-- of a line), the line separator U+2028, the paragraph separator U+2029, the direction characters and the tag characters. A tag
-- character carries text that no screen shows. A person decides from the preview, so a write and an edit refuse such a text. The preview
-- flags a stored one. A stored note with such a character stays readable, and an edit removes it. noteText.ts HIDING is tested equal.
create function note_hides(p_text text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_text ~ '[\u0001-\u0008\u000B-\u001F\u007F-\u009F\u2028-\u202E\u2066-\u2069\U000E0000-\U000E007F]', false)
$$;
revoke execute on function note_hides(text) from public, anon, authenticated, service_role;

-- the shape of a note's fields, one definition for write_note and edit_note; notes.ts gives the same limits to the screens
create function note_shape_check(p_module text, p_module_version text, p_place text, p_problem text, p_proposal text, p_evidence text) returns void
language plpgsql immutable set search_path = public as $$
begin
  if coalesce(p_module, '') !~ '^[a-z][a-z0-9_]{0,39}$' or coalesce(p_module_version, '') !~ '^[0-9A-Za-z][0-9A-Za-z.+-]{0,99}$'
     or coalesce(length(p_place), 0) not between 1 and 500 or p_place ~ '[\n\r]'
     or coalesce(length(p_problem), 0) not between 1 and 8000 or coalesce(length(p_proposal), 0) not between 1 and 8000
     or coalesce(length(p_evidence), 0) not between 1 and 8000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a note names a module and its version, the place in one line of 1 to 500 characters, and gives what went wrong, the proposed change and the evidence (1 to 8000 characters each)' using errcode = 'P0001';
  end if;
  if note_hides(p_place) or note_hides(p_problem) or note_hides(p_proposal) or note_hides(p_evidence) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a note has no control character, no line separator (U+2028), no paragraph separator (U+2029), no direction character and no tag character, because these can hide text in the preview' using errcode = 'P0001';
  end if;
end $$;
revoke execute on function note_shape_check(text, text, text, text, text, text) from public, anon, authenticated, service_role;

-- a reader of the note, or the refusal: not found for each other caller, so an id confirms nothing (DEC-160)
create function note_reader_guard(n improvement_notes, p_actor uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if note_reader(n, p_actor) then return; end if;
  if n.project_id is null then
    if god_set_aside('core:not_owner', 'improvement_notes', n.id) then return; end if;
    raise exception 'ERR_NOT_FOUND: [core:not_owner] Only the organization owner does this.' using errcode = 'P0002';
  end if;
  if god_set_aside('C-06-membership', 'improvement_notes', n.id) then return; end if;
  raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002';
end $$;
revoke execute on function note_reader_guard(improvement_notes, uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- write, edit and send

create function write_note(p_project uuid, p_module text, p_module_version text, p_place text, p_problem text, p_proposal text,
  p_evidence text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; n improvement_notes; v_found boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'write_note', p_actor); if v_resp is not null then return v_resp; end if;
  if p_project is not null then
    perform 1 from projects where id = p_project for key share;   -- before the membership check: remove_member locks it for update
    v_found := found;
    v_resp := replay(p_request_id, 'write_note', p_actor); if v_resp is not null then return v_resp; end if;   -- the wait may have let the first copy end
    if not v_found or p_actor is null or not is_current_member(p_project, p_actor) then
      if not (v_found and god_set_aside('C-06-membership', 'projects', p_project)) then
        raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002';
      end if;
    end if;
  elsif p_actor is null or not (is_admitted(p_actor) or agent_account_current(p_actor)) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
  end if;
  p_place := note_field(p_place); p_problem := note_field(p_problem); p_proposal := note_field(p_proposal); p_evidence := note_field(p_evidence);
  perform note_shape_check(p_module, p_module_version, p_place, p_problem, p_proposal, p_evidence);
  insert into improvement_notes (project_id, module, module_version, place, problem, proposal, evidence, written_by)
  values (p_project, p_module, p_module_version, p_place, p_problem, p_proposal, p_evidence, p_actor) returning * into n;
  return log_and_return(p_request_id, 'write_note', p_actor, jsonb_build_object('status', 'written', 'note', note_brief(n)));
end $$;
revoke execute on function write_note(uuid, text, text, text, text, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function write_note(uuid, text, text, text, text, text, text, uuid, uuid) to service_role;

create function edit_note(p_note uuid, p_expected_sha256 text, p_module text, p_module_version text, p_place text, p_problem text,
  p_proposal text, p_evidence text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; n improvement_notes; v_new improvement_notes; v_found boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'edit_note', p_actor); if v_resp is not null then return v_resp; end if;
  select * into n from improvement_notes where id = p_note for update;
  v_found := found;
  v_resp := replay(p_request_id, 'edit_note', p_actor); if v_resp is not null then return v_resp; end if;   -- the wait may have let the first copy end
  if not v_found then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such note' using errcode = 'P0002';
  end if;
  perform note_reader_guard(n, p_actor);
  if n.sent_at is not null then
    raise exception 'ERR_CONFLICT: [core:note_sent] The note was sent, so its text stays as it is.' using errcode = 'P0001';
  end if;
  if note_sha256(n) is distinct from p_expected_sha256 then
    raise exception 'ERR_STALE: [core:note_changed] A note changed after you read its text, so nothing is done: reload the page and edit the text that is there now' using errcode = 'P0001';
  end if;
  p_place := note_field(p_place); p_problem := note_field(p_problem); p_proposal := note_field(p_proposal); p_evidence := note_field(p_evidence);
  perform note_shape_check(p_module, p_module_version, p_place, p_problem, p_proposal, p_evidence);
  v_new := n;
  v_new.module := p_module; v_new.module_version := p_module_version; v_new.place := p_place; v_new.problem := p_problem;
  v_new.proposal := p_proposal; v_new.evidence := p_evidence;
  if note_sha256(v_new) = note_sha256(n) then
    return log_and_return(p_request_id, 'edit_note', p_actor, jsonb_build_object('status', 'unchanged', 'note', note_brief(n)));
  end if;
  update improvement_notes set module = p_module, module_version = p_module_version, place = p_place, problem = p_problem,
         proposal = p_proposal, evidence = p_evidence, edited_by = p_actor, edited_at = now(),
         edited_by_other = n.edited_by_other or p_actor is distinct from n.written_by
   where id = p_note returning * into n;
  return log_and_return(p_request_id, 'edit_note', p_actor, jsonb_build_object('status', 'edited', 'note', note_brief(n)));
end $$;
revoke execute on function edit_note(uuid, text, text, text, text, text, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function edit_note(uuid, text, text, text, text, text, text, text, uuid, uuid) to service_role;

-- who sends a note: an admitted person, in the signed-in browser session only (REQ-NOTE-02, REQ-CH-06). The send and the may_send of
-- the list use this one function, so the list never offers a send that is refused for the actor or for the channel.
create function note_sender(p_actor uuid, p_via text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_via = 'session' and is_admitted(p_actor) and (select u.kind = 'person' from users u where u.id = p_actor), false)
$$;
revoke execute on function note_sender(uuid, text) from public, anon, authenticated, service_role;

-- The stored answer holds the sent text: the secret scan read it before, and a repeated request must get it again.
-- p_sha256s names the digest of each note of p_notes, in the same order: the text that the application checked and showed
create function send_notes(p_notes uuid[], p_sha256s text[], p_actor uuid, p_request_id uuid, p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; n improvement_notes; v_n int := coalesce(cardinality(p_notes), 0); v_new int := 0; i int;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [core:note_send_needs_session] A note is sent only in the person''s signed-in browser session, never with a credential. Open the Notes page and send it there.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'send_notes', p_actor); if v_resp is not null then return v_resp; end if;
  perform 1 from improvement_notes where id = any(p_notes) order by id for update;   -- one order, so two sends never wait for each other
  v_resp := replay(p_request_id, 'send_notes', p_actor); if v_resp is not null then return v_resp; end if;   -- the wait may have let the first copy end
  if v_n not between 1 and 20 or coalesce(cardinality(p_sha256s), 0) <> v_n or (select count(distinct x) from unnest(p_notes) x) <> v_n then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a send names 1 to 20 notes, each one time, and the text of each' using errcode = 'P0001';
  end if;
  if (select count(*) from improvement_notes where id = any(p_notes)) <> v_n then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such note' using errcode = 'P0002';
  end if;
  for n in select * from improvement_notes where id = any(p_notes) order by id loop
    if not note_reader(n, p_actor) then
      raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such note' using errcode = 'P0002';
    end if;
  end loop;
  if not note_sender(p_actor, p_channel) then
    raise exception 'ERR_FORBIDDEN: [core:note_sender_not_person] Only a person sends a note, after the preview of its text.' using errcode = 'P0001';
  end if;
  if (select count(distinct (module, module_version)) from improvement_notes where id = any(p_notes)) <> 1 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the notes of one send are of one module and one version' using errcode = 'P0001';
  end if;
  for i in 1..v_n loop
    select * into n from improvement_notes where id = p_notes[i];
    if note_sha256(n) is distinct from p_sha256s[i] then
      raise exception 'ERR_STALE: [core:note_changed] A note changed after you read its text, so nothing is done: make the preview again and check the text' using errcode = 'P0001';
    end if;
  end loop;
  update improvement_notes set sent_at = now(), sent_by = p_actor, sent_channel = p_channel where id = any(p_notes) and sent_at is null;
  get diagnostics v_new = row_count;
  return log_and_return(p_request_id, 'send_notes', p_actor, jsonb_build_object('status', case when v_new > 0 then 'sent' else 'unchanged' end,
    'notes', (select jsonb_agg(note_json(m) order by x.k) from unnest(p_notes) with ordinality x(id, k) join improvement_notes m on m.id = x.id)));
end $$;
revoke execute on function send_notes(uuid[], text[], uuid, uuid, text) from public, anon, authenticated;
grant execute on function send_notes(uuid[], text[], uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the reads of the screens and the API

-- the 200 newest notes that the actor reads (of one project, when p_project names it), if there are more, and where the actor writes one.
-- p_before names a note that the actor reads: the answer then has the notes older than it, so each note can be reached
create function notes_view(p_actor uuid, p_project uuid, p_before uuid default null, p_channel text default 'session') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b improvement_notes;
begin
  if p_before is not null then
    select * into b from improvement_notes n where n.id = p_before and note_reader(n, p_actor);
    if not found then
      raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such note' using errcode = 'P0002';
    end if;
  end if;
  return (with x as materialized (select n as note from improvement_notes n
      where (p_project is null or n.project_id = p_project) and (p_before is null or (n.written_at, n.id) < (b.written_at, b.id)) and note_reader(n, p_actor)
      order by n.written_at desc, n.id desc limit 201)
  select jsonb_build_object(
    'notes', coalesce((select jsonb_agg(note_json(m.note) order by (m.note).written_at desc, (m.note).id desc)
       from (select x.note from x order by (x.note).written_at desc, (x.note).id desc limit 200) m), '[]'::jsonb),
    'more', (select count(*) from x) > 200,
    'projects', coalesce((select jsonb_agg(jsonb_build_object('id', p.project_id, 'name', p.name) order by p.name, p.project_id) from my_projects(p_actor) p), '[]'::jsonb),
    'reads_outside', coalesce(is_admitted(p_actor) and is_org_admin(p_actor), false),
    'may_write', coalesce(is_admitted(p_actor) or agent_account_current(p_actor), false),
    'may_send', note_sender(p_actor, p_channel)));
end $$;
revoke execute on function notes_view(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function notes_view(uuid, uuid, uuid, text) to service_role;

create function note_view(p_note uuid, p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select note_json(n) from improvement_notes n where n.id = p_note and note_reader(n, p_actor)
$$;
revoke execute on function note_view(uuid, uuid) from public, anon, authenticated;
grant execute on function note_view(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the project-content rule (REQ-NOTE-02, REQ-NOTE-04; R-60)

-- the projects that the rule reads for each note (k is its place in p_notes). until is null when each record counts. Otherwise only a
-- record made before that time counts. note_preview_guard comes first, so the actor reads each note.
create function note_sources(p_notes uuid[], p_actor uuid) returns table (k int, project uuid, until timestamptz)
language sql stable security definer set search_path = public as $$
  select x.k, x.p, case when bool_or(x.until is null) then null else max(x.until) end from (
    select i.k::int as k, n.project_id as p, null::timestamptz as until
      from unnest(p_notes) with ordinality i(id, k) join improvement_notes n on n.id = i.id where n.project_id is not null
    union all
    select i.k::int, m.project_id, null from unnest(p_notes) with ordinality i(id, k) cross join memberships m
     where m.user_id = p_actor and is_current_member(m.project_id, p_actor)
    union all
    -- an open membership of a writer who is not a current member (an agent account that lapsed) gives no time, so it does not count
    select i.k::int, m.project_id, m.effective_to
      from unnest(p_notes) with ordinality i(id, k) join improvement_notes n on n.id = i.id join memberships m on m.user_id = n.written_by
     where not n.edited_by_other and (m.effective_to is not null or is_current_member(m.project_id, n.written_by))) x
   group by x.k, x.p
$$;
revoke execute on function note_sources(uuid[], uuid) from public, anon, authenticated, service_role;

-- the kinds of record that the rule reads: the table, the column of its project, when the text of a row was made, and who reads a row.
-- made_at and read_by are expressions on the row r; $4 is the person who asks. A null made_at means that the row has no time, so it does
-- not count for a membership that ended. read_by is true when each current member of the project reads the row.
create function note_records() returns table (kind text, project_column text, made_at text, read_by text)
language sql immutable set search_path = public as $$
  values
    ('projects', 'id', 'r.created_at', 'true'),
    ('adapter_configs', 'project_id', 'r.created_at', 'true'),
    ('adapter_migrations', 'project_id', 'r.created_at', 'true'),
    ('answers', 'project_id', 'r.created_at', 'true'),
    ('approver_assignments', 'project_id', 'r.created_at', 'true'),
    ('assessments', 'project_id', 'r.created_at', 'true'),
    ('assumptions', 'project_id', 'r.created_at', 'true'),
    ('authorizations', 'project_id', 'r.created_at', 'true'),
    ('capability_reconciliations', 'project_id', 'r.created_at', 'true'),
    ('context_selections', 'project_id', 'r.created_at', 'true'),
    ('contributions', 'project_id', 'r.created_at', 'true'),
    ('conversations', 'project_id', 'r.created_at', 'true'),
    ('coverage_units', 'project_id', 'r.created_at', 'true'),
    ('decisions', 'project_id', 'r.decided_at', 'true'),
    ('deliveries', 'project_id', 'r.created_at', 'true'),
    ('draft_versions', 'project_id', 'r.created_at', 'true'),
    ('drafts', 'project_id', 'r.created_at', 'true'),
    ('evidence_items', 'project_id', 'r.observed_at', 'true'),
    ('evidence_reviewer_designations', 'project_id', 'r.created_at', 'true'),
    ('exports', 'project_id', 'r.created_at', 'true'),
    ('finding_resolutions', 'project_id', 'r.created_at', 'true'),
    ('findings', 'project_id', 'r.created_at', 'true'),
    ('generation_contracts', 'project_id', 'r.created_at', 'true'),
    ('handoffs', 'project_id', 'r.created_at', 'true'),
    ('independent_reviews', 'project_id', 'r.recorded_at', 'true'),
    ('inference_jobs', 'project_id', 'greatest(r.created_at, r.completed_at, r.cancelled_at)', 'true'),
    ('lessons', 'project_id', 'r.created_at', 'true'),
    ('memberships', 'project_id', 'r.created_at', 'true'),
    ('overrides', 'project_id', 'r.created_at', 'true'),
    ('package_revisions', 'project_id', 'r.created_at', 'true'),
    ('packages', 'project_id', 'r.created_at', 'true'),
    ('progress_reports', 'project_id', 'r.created_at', 'true'),
    ('project_profiles', 'project_id', 'r.selected_at', 'true'),
    ('project_settings', 'project_id', 'r.updated_at', 'true'),
    ('projections', 'project_id', 'r.created_at', 'true'),
    ('proofs', 'project_id', 'r.created_at', 'true'),
    ('proposals', 'project_id', 'r.created_at', 'true'),
    ('questions', 'project_id', 'r.created_at', 'true'),
    ('release_items', 'project_id', 'null::timestamptz', 'true'),
    ('releases', 'project_id', 'r.created_at', 'true'),
    ('review_finding_resolutions', 'project_id', 'r.created_at', 'true'),
    ('reviews', 'project_id', 'r.created_at', 'true'),
    ('run_manifests', 'project_id', 'r.created_at', 'true'),
    ('submission_declarations', 'project_id', 'null::timestamptz', 'true'),
    ('submission_reviews', 'project_id', 'r.created_at', 'true'),
    ('submission_runs', 'project_id', 'null::timestamptz', 'true'),
    ('submissions', 'project_id', 'r.created_at', 'true'),
    -- an approval request: the person who raised it, the person who grants it, and the person who decided it (request_view). A GOD
    -- holder who can grant it for the owner is left out here, because a preview does not know the channel
    ('approval_requests', 'project_id', 'r.raised_at',
     '(r.raised_by = $4 or who_grants(r.id) = $4 or exists (select 1 from request_grants g where g.request_id = r.id and (g.person = $4 or g.holder_id = $4)))'),
    ('work_items', 'project_id', 'r.updated_at', 'work_item_reader(r, $4)')
$$;
revoke execute on function note_records() from public, anon, authenticated, service_role;

-- the notes named, in the order named, or not found when the actor does not read each of them
create function note_preview_guard(p_notes uuid[], p_actor uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(cardinality(p_notes), 0) not between 1 and 20 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a preview names 1 to 20 notes' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(p_notes) x where not exists (select 1 from improvement_notes n where n.id = x and note_reader(n, p_actor))) then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such note' using errcode = 'P0002';
  end if;
end $$;
revoke execute on function note_preview_guard(uuid[], uuid) from public, anon, authenticated, service_role;

-- the stored files that the rule reads for each note. A file that a project removed counts no more: nobody reads it there
create function note_files(p_notes uuid[], p_actor uuid) returns table (k int, sha256 text)
language sql stable security definer set search_path = public as $$
  select distinct s.k, b.sha256 from note_sources(p_notes, p_actor) s join object_bindings b on b.project_id = s.project
   where b.tombstoned_at is null and (s.until is null or b.created_at < s.until)
$$;
revoke execute on function note_files(uuid[], uuid) from public, anon, authenticated, service_role;

-- p_lost names the files that the storage does not have: the application counts them, and they are not in the answer again
create function note_preview(p_notes uuid[], p_actor uuid, p_lost text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform note_preview_guard(p_notes, p_actor);
  return jsonb_build_object(
    'notes', (select jsonb_agg(note_json(n) order by x.k) from unnest(p_notes) with ordinality x(id, k) join improvement_notes n on n.id = x.id),
    -- the files to read now, the smallest first: the application reads them, stores their digests and asks again
    'files', coalesce((select jsonb_agg(jsonb_build_object('sha256', f.sha256, 'size_bytes', f.size_bytes, 'storage_path', f.storage_path) order by f.size_bytes, f.sha256)
       from (select o.sha256, o.size_bytes, o.storage_path from objects o
              where o.sha256 in (select f.sha256 from note_files(p_notes, p_actor) f) and o.sha256 <> all(coalesce(p_lost, '{}'))
                and not exists (select 1 from object_line_digests d where d.sha256 = o.sha256)
              order by o.size_bytes, o.sha256 limit 200) f), '[]'::jsonb));
end $$;
revoke execute on function note_preview(uuid[], uuid, text[]) from public, anon, authenticated;
grant execute on function note_preview(uuid[], uuid, text[]) to service_role;

-- the digests of one stored file's lines, one time: the bytes of a stored file never change, so a second store changes nothing
create function record_object_lines(p_sha256 text, p_line_digests text[], p_left_out boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform maintenance_guard();
  if p_line_digests is null or p_left_out is null or exists (select 1 from unnest(p_line_digests) x where x is null or x !~ '^[0-9a-f]{32}$') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the lines of a file are digests of 32 characters' using errcode = 'P0001';
  end if;
  insert into object_line_digests (sha256, line_digests, left_out)
  select o.sha256, p_line_digests, p_left_out from objects o where o.sha256 = p_sha256   -- a file that a GOD act deleted meanwhile stores nothing
  on conflict (sha256) do nothing;
end $$;
revoke execute on function record_object_lines(text, text[], boolean) from public, anon, authenticated;
grant execute on function record_object_lines(text, text[], boolean) to service_role;

-- the lines of a text that the rule compares (noteText.ts comparedLines, tested equal)
create function note_lines(p_text text) returns setof text
language sql immutable set search_path = public as $$
  -- one pass over the whole text for the white space, so a large record stays fast
  -- the characters that draw nothing are removed before each other step (noteText.ts UNSEEN); a text of ASCII only has none
  with u as (select case when octet_length(p_text) = length(p_text) then p_text else regexp_replace(p_text, '[\u00AD\u034F\u061C\u115F-\u1160\u17B4-\u17B5\u180B-\u180F\u200B-\u200F\u2060-\u2065\u206A-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB\U0001BCA0-\U0001BCA3\U0001D173-\U0001D17A\U000E0080-\U000E0FFF]', '', 'g') end as v),
       a as (select translate(u.v, E'\t\u000b\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000', repeat(' ', 22)) as v from u),
       b as (select case when strpos(a.v, '  ') > 0 then regexp_replace(a.v, ' +', ' ', 'g') else a.v end as v from a),
       -- the marks > - * + # and 1. at the start of a line or of a cell
       l as (select btrim(x.v) as v from b cross join lateral string_to_table(b.v, E'\n') x(v)),
       c as (select l.v from l
             union all
             select btrim(replace(y.v, '\|', '|')) from l cross join lateral regexp_split_to_table(l.v, '(?<!\\)\|') y(v) where left(l.v, 1) = '|'),
       m as (select case when c.v ~ '^[->*+#0-9]' then regexp_replace(c.v, '^(?:> ?|(?:[-*+]|#{1,6}|[0-9]{1,3}[.)]) )+', '') else c.v end as v from c)
  select m.v from m where length(m.v) >= 20
$$;
revoke execute on function note_lines(text) from public, anon, authenticated, service_role;

-- p_lines has one list for each note of p_notes, in the same order: the lines of its text, each one in the form that note_lines gives.
-- found has one list for each note too: its lines that a record or a stored file of its sources holds. A note never gets a flag from
-- the sources of another note of the batch. files_left_out counts the stored files that the rule did not read.
create function note_content_lines(p_notes uuid[], p_lines jsonb, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_projects uuid[]; v_untils timestamptz[]; v_lines text[]; v_hits jsonb := '[]'; v_more jsonb; t record;
begin
  perform note_preview_guard(p_notes, p_actor);
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) <> cardinality(p_notes) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a preview gives one list of lines for each note' using errcode = 'P0001';
  end if;
  select array_agg(s.project order by s.project, s.until), array_agg(s.until order by s.project, s.until) into v_projects, v_untils
    from (select distinct n.project, n.until from note_sources(p_notes, p_actor) n) s;
  select coalesce(array_agg(distinct l.v), '{}') into v_lines from jsonb_array_elements(p_lines) n(v) cross join lateral jsonb_array_elements_text(n.v) l(v);
  for t in select * from note_records() loop
    -- the versions of a draft repeat most of their text, so each different text is read once, in blocks of 200 texts
    execute format('with s as (select distinct u.i, j.v #>> ''{}'' as v
                                 from unnest($1, $2) with ordinality u(project, until, i) join public.%I r on r.%I = u.project
                                      cross join lateral jsonb_path_query(to_jsonb(r), ''strict $.** ? (@.type() == "string")'') j(v)
                                where (u.until is null or %s < u.until) and %s and length(j.v #>> ''{}'') >= 20),
                         b as (select n.i, string_agg(n.v, E''\n'') as v from (select s.i, s.v, row_number() over (partition by s.i) as x from s) n group by n.i, n.x / 200)
                    select jsonb_agg(distinct jsonb_build_object(''i'', b.i, ''l'', l.v)) from b cross join lateral note_lines(b.v) l(v) where l.v = any($3)',
      t.kind, t.project_column, t.made_at, t.read_by) into v_more using v_projects, v_untils, v_lines, p_actor;
    v_hits := v_hits || coalesce(v_more, '[]');
  end loop;
  return jsonb_build_object(
    'found', (select jsonb_agg((select coalesce(jsonb_agg(distinct l.v), '[]'::jsonb) from jsonb_array_elements_text(n.v) l(v)
         where exists (select 1 from jsonb_to_recordset(v_hits) h(i int, l text)
                         join note_sources(p_notes, p_actor) s on s.k = n.k and s.project = v_projects[h.i] and s.until is not distinct from v_untils[h.i]
                        where h.l = l.v)
            or exists (select 1 from note_files(p_notes, p_actor) f join object_line_digests d on d.sha256 = f.sha256
                        where f.k = n.k and left(encode(sha256(convert_to(l.v, 'UTF8')), 'hex'), 32) = any(d.line_digests))) order by n.k)
       from jsonb_array_elements(p_lines) with ordinality n(v, k)),
    'files_left_out', (select count(distinct d.sha256) from note_files(p_notes, p_actor) f join object_line_digests d on d.sha256 = f.sha256 where d.left_out));
end $$;
revoke execute on function note_content_lines(uuid[], jsonb, uuid) from public, anon, authenticated;
grant execute on function note_content_lines(uuid[], jsonb, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the declarations of GOD (god.ts, tested equal)

do $patch$
declare
  v_def text; v_fn text; v_old text; v_new text;
begin
  for v_fn, v_old, v_new in values
    ('god_kind_names()',
     $a$    "approval_requests": "approval requests",$a$,
     $a$    "approval_requests": "approval requests",
    "improvement_notes": "module-improvement notes",
    "object_line_digests": "line fingerprints of stored files",$a$),
    ('god_not_a_rule_codes()',
     $a$    ('core:owner_lock_busy', 'All other writes must stop while this runs, and they did not stop in time.')$a$,
     $a$    ('core:owner_lock_busy', 'All other writes must stop while this runs, and they did not stop in time.'),
    -- T-NOTE01-01: facts of a module-improvement note, so no act sets them aside
    ('core:note_sent', 'The note was sent, so its text stays as it is.'),
    ('core:note_changed', 'A note changed after you read its text, so nothing is done.'),
    ('core:note_sender_not_person', 'Only a person sends a note, after the preview of its text.'),
    ('core:note_send_needs_session', 'A note is sent only in the person''s signed-in browser session, never with a credential. Open the Notes page and send it there.'),
    ('core:note_flagged', 'The preview flags a line of the note, so nothing is sent.')$a$),
    ('god_operations()',
     $a$    ('submit_delivery', 'submit_delivery', 'packages', 'p_package', null, 'none',
     'Submits the delivered version below for the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),$a$,
     $a$    ('submit_delivery', 'submit_delivery', 'packages', 'p_package', null, 'none',
     'Submits the delivered version below for the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('write_note', 'write_note', 'projects', 'p_project', null, 'none',
     'Writes the module-improvement note below in the project named as the subject.',
     'It is not undone by this act: the note is edited until it is sent; it stays in the installation.'),
    ('edit_note', 'edit_note', 'improvement_notes', 'p_note', null, 'change',
     'Changes the text of the module-improvement note named as the subject to the text below.',
     'The record changes in place: a later edit puts another text back until the note is sent; the GOD record keeps the fingerprint of what was there before.'),$a$),
    -- the warnings of a statement (0241; god.ts GOD_LOCK_OUT): a note cannot lock the organization owner out
    ('god_lock_out_decision(text)', $a$'create_direction_token'$a$, $a$'create_direction_token', 'write_note', 'edit_note'$a$)
  loop
    v_def := pg_get_functiondef(v_fn::regprocedure);
    if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0251: anchor not found exactly once in %', v_fn; end if;
    execute replace(v_def, v_old, v_new);
  end loop;
end $patch$;
