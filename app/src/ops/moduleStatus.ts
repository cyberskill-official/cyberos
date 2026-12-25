// A module's state with the time it took effect, for a job that must tell its first run after the module was switched on (spec §24
// REQ-MOD-06; ADR-014 point 5; T-MOD01-04). The one read of the database's module_status (migration 0143), which decides the state
// in one place (DEC-248 clause 2): module_state is its state column. `since` is the time of the newest switch, or null when the
// module was never switched and its default applies. `mailVerified` is true when the newest switch recorded that the mail settings had
// been verified before it (revision v0.43; ADR-012 point 3; migration notice_switch_on). The notice job (src/domain/notices.ts runNotices) is its caller.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromPostgres } from "@/domain/errors";
import { MODULE_STATES, type ModuleState } from "@/domain/modules";

export type ModuleStatus = { state: ModuleState; since: Date | null; mailVerified: boolean };

/** module_status(p_module) as one value; throws on a failed read or an answer outside the declared states (never a guess). */
export async function moduleStatus(db: SupabaseClient, id: string): Promise<ModuleStatus> {
  const { data, error } = await db.rpc("module_status", { p_module: id });
  if (error) throw fromPostgres(error);
  const row = (Array.isArray(data) ? data[0] : data) as { state?: unknown; since?: unknown; mail_verified?: unknown } | null;
  if (!row || !(MODULE_STATES as readonly unknown[]).includes(row.state)) throw new Error(`module status: the state of ${id} could not be read`);
  if (row.since !== null && row.since !== undefined && typeof row.since !== "string") throw new Error(`module status: the time of ${id}'s switch could not be read`);
  const since = typeof row.since === "string" ? new Date(row.since) : null;   // PostgREST answers a timestamptz as text
  if (since && Number.isNaN(since.getTime())) throw new Error(`module status: the time of ${id}'s switch could not be read`);
  return { state: row.state as ModuleState, since, mailVerified: row.mail_verified === true };
}
