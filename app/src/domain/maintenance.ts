// Recovery in progress (spec section 13; DEC-126; REC-AUDIT-004 F-024): S's organization-level maintenance flag. The authority is
// set_maintenance and the write functions' guard in migration 0060; this module carries none.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";

export type MaintenanceWindow = { window_id: string; reason: string; started_at: string; started_by: string; ended_at: string | null; ended_by: string | null; end_reason: string | null };
/** maintenance_view: the open window for the banner; `history` (the last 20 windows) for S only. */
export type MaintenanceState = { active: false; history?: MaintenanceWindow[] }
  | { active: true; window_id: string; reason?: string; started_at: string; started_by?: string; history?: MaintenanceWindow[] };   // reason for admitted users, started_by for S (0061)

/** What S can still change while recovery is in progress (REQ-CH-04, REQ-UPD-03, DEC-592; T-CH01-07). The screen says it beside the
 *  state, because a window otherwise refuses each write. */
export const OPEN_DURING_WINDOW = "You can still turn remote MCP off, turn the update check off, turn the entitlement fetch off, and revoke a paired credential.";

export async function setMaintenance(db: SupabaseClient, a: { active: unknown; reason: unknown; actorId: string; requestId: string }) {
  if (typeof a.active !== "boolean") throw new DomainError("UNPROCESSABLE", "active must be a boolean");
  if (a.reason !== undefined && a.reason !== null && typeof a.reason !== "string") throw new DomainError("UNPROCESSABLE", "reason must be text");
  if (typeof a.reason === "string" && a.reason.length > 500) throw new DomainError("UNPROCESSABLE", "reason is at most 500 characters");
  const { data, error } = await db.rpc("set_maintenance", { p_active: a.active, p_reason: a.reason ?? null, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "set" | "cleared" | "unchanged"; active: boolean; window_id?: string };
}
