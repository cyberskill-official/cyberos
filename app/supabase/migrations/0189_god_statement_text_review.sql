-- CyberOS SDD - schema v0, part 189: the review fixes of fc59262e5 for the statement text of an identity's queue act (T-GOD03-05;
-- revision v0.29; DEC-410, DEC-412; the C-37 review of fc59262e5, finding L-5). The number is provisional: it takes the next free
-- number at merge.
--
-- god_statement      the sentence of an identity's queue_inference act that names inference:identity_unattested had two ideas
--                    in one sentence. It is now two sentences, one idea each (ASD-STE100). god.ts
--                    GOD_STATEMENT_TEXT.queueUnattested has the same text. A statement of an earlier act keeps its text and
--                    its digest.
-- Privileges: a patched function keeps its grants.

create function migration_0189_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0189: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

select migration_0189_patch('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
$a$'The job needs an attested workstation, and no attestation covers an agent. This act names$a$,
$a$'The job needs an attested workstation. No attestation covers an agent. This act names$a$);

drop function migration_0189_patch(text, text, text);
