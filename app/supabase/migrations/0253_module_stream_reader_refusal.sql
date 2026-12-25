-- T-MOD01-05 leaves (open item read-module-events-not-entitled; ADR-018 point 5): a reader module that is not entitled gets the refusal
-- entitlement_missing with its reason. The module-off refusal tells S to switch the module on, which S cannot do then. The refusal
-- comes before the question to the GOD act, so an act that names module:module_off does not let such a reader read.
-- The change replaces the named text in the live definition, and it stops when that text is not there exactly one time.
do $m$
declare v_def text := pg_get_functiondef('read_module_events(text, bigint, integer)'::regprocedure);
  v_old constant text := $a$  if v_reader_state = 'off' then
$a$;
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'module_stream_reader_refusal: the check of the reader''s state is not found exactly one time';
  end if;
  execute replace(v_def, v_old, v_old || $a$    perform entitlement_refuse(p_reader);   -- a reader that is not entitled: its own code (ADR-018 point 5)
$a$);
end $m$;
