-- CyberOS SDD - schema v0, part 214: the retirement trigger clears the core-write mark after its write (agt01-r2-l1; PRG-3124,
-- T-AGT01-01 review round 2 low R2-L1; ADR-014 point 4; DEC-248). The number is provisional: the merge gives it the next free
-- number. Security-sensitive (the module guard, an access rule): review it at high effort.
--
-- service_identity_retired_memberships  as before, and it sets cyberos.core_write back to '' after its update of memberships.
--                Before, the mark stayed set for the rest of the transaction. So a later write in the same transaction passed
--                the module guard under this trigger's name. module_write_allowed reads '' as no mark (nullif). The test rule
--                of tests/db/module_record_guard.test.ts changes with it. A setter sets the mark to its own name or clears it to
--                '', and does nothing else with it.
-- Privileges: as before (a trigger function, no EXECUTE beyond the owner).

CREATE OR REPLACE FUNCTION public.service_identity_retired_memberships()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- a declared core writer (0144, ADR-014 point 4): a retirement ends memberships also while the SDD module is off
  perform set_config('cyberos.core_write', 'service_identity_retired_memberships', true);
  update memberships set effective_to = now(), ended_by = new.retired_by where user_id = new.user_id and effective_to is null;
  perform set_config('cyberos.core_write', '', true);   -- 0214: the mark ends with the write it is for
  return new;
end $function$;
