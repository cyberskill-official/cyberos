// Selected context, neutral request capture and allowance (REQ-J02-03, REQ-AI-02/06/07; AC-05, AC-07).
// No inference is executed in this wave: no profile is enabled and the shared cap is USD 0 (DEC-021).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
export type RefType = "draft" | "object";
export function requireRefType(v: unknown): RefType {
  if (v !== "draft" && v !== "object") throw new DomainError("UNPROCESSABLE", "refType must be draft or object");
  return v;
}

export const selectContext = (db: SupabaseClient, a: { conversationId: string; refType: RefType; refId: string; actorId: string; requestId: string }) =>
  call<{ status: "selected"; selection_id: string; content_sha256: string }>(db, "select_context", { p_conversation: a.conversationId, p_ref_type: a.refType, p_ref_id: a.refId, p_actor: a.actorId, p_request_id: a.requestId });
export const deselectContext = (db: SupabaseClient, a: { selectionId: string; actorId: string; requestId: string }) =>
  call<{ status: "removed" }>(db, "deselect_context", { p_selection: a.selectionId, p_actor: a.actorId, p_request_id: a.requestId });

export type InferenceRequestResult = {
  status: "queued" | "refused"; reason: "profile_unavailable" | "cap" | "paused" | null; job_id: string;
  request: Record<string, unknown>; request_sha256: string;
  allowance: { cap_usd: string; reset_period: string; period: string; reserved_usd: string; settled_usd: string };
};
export const createInferenceRequest = (db: SupabaseClient, a: { conversationId: string; profileId: string | null; operation: string; promptVersion: string; actorId: string; requestId: string }) =>
  call<InferenceRequestResult>(db, "create_inference_request", { p_conversation: a.conversationId, p_profile: a.profileId, p_operation: a.operation, p_prompt_version: a.promptVersion, p_actor: a.actorId, p_request_id: a.requestId });

export const allowanceStatus = (db: SupabaseClient) => call<InferenceRequestResult["allowance"]>(db, "allowance_status", {});

/** HTTP status for a captured request: 202 queued, 423 profile unavailable or AI paused, 402 cap (architecture §3). */
export const inferenceHttpStatus = (r: InferenceRequestResult) => (r.status === "queued" ? 202 : r.reason === "cap" ? 402 : 423);

/** What the GUI shows for one job (0030; spec §13): waiting / running / completed / failed / expired / cancelled, or
 *  "unavailable" with its reason while no paired workstation of the requester is connected. Never rerouted. */
export type JobView = {
  job_id: string; status: string; state: "waiting" | "unavailable" | "running" | "completed" | "failed" | "expired" | "cancelled" | "refused";
  reason: string | null; failure: { reason: string; detail: string } | null; attempts: number;
  availability: Array<{ at: string; event: "lease_lapsed" | "expired_waiting" | "expired_running"; device_id?: string; detail: string }>;
  expires_at: string | null; proposal_id: string | null; stale_draft: boolean | null; assurance_tier: string | null;
  workstation: { paired_devices: number; last_seen_at: string | null; connected: boolean }; manual_work_available: true;
};
export const jobView = (db: SupabaseClient, jobId: string, actorId: string) => call<JobView>(db, "inference_job_view", { p_job: jobId, p_actor: actorId });
export const cancelJob = (db: SupabaseClient, jobId: string, actorId: string, requestId: string) =>
  call<{ status: "cancelled"; job_id: string; was: string }>(db, "cancel_inference_job", { p_job: jobId, p_actor: actorId, p_request_id: requestId });

/** The installation's profile catalog for S (0095; REQ-DIST-08, REQ-AI-01): the D-022 conditions text and each profile's state. */
export type ProfileCatalog = {
  conditions: string; conditions_sha256: string;
  profiles: Array<{ profile_id: string; name: string; runtime: string; route_class: "local" | "cloud"; model_id: string; paid: boolean; enabled: boolean;
    last_enabled: { at: string; by: string; conditions_sha256: string } | null }>;
};
/** S enables or disables one profile. An enable carries the SHA-256 of the D-022 conditions text S confirmed (profile_catalog_view);
 *  set_profile_enabled refuses it unless that is the current text's. */
export async function setProfileEnabled(db: SupabaseClient, a: { profileId: string; enabled: unknown; conditionsSha256: unknown; actorId: string; requestId: string }) {
  if (typeof a.enabled !== "boolean") throw new DomainError("UNPROCESSABLE", "enabled must be a boolean");
  if (a.conditionsSha256 !== undefined && a.conditionsSha256 !== null && (typeof a.conditionsSha256 !== "string" || !/^[0-9a-f]{64}$/.test(a.conditionsSha256)))
    throw new DomainError("UNPROCESSABLE", "conditionsSha256 must be a SHA-256 in hex");
  return call<{ status: "enabled" | "disabled" | "unchanged"; profile_id: string; enabled: boolean; conditions_sha256?: string | null }>(db, "set_profile_enabled",
    { p_profile: a.profileId, p_enabled: a.enabled, p_conditions_sha256: a.conditionsSha256 ?? null, p_actor: a.actorId, p_request_id: a.requestId });
}
