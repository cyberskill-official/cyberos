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
  status: "queued" | "refused"; reason: "profile_unavailable" | "cap" | null; job_id: string;
  request: Record<string, unknown>; request_sha256: string;
  allowance: { cap_usd: string; reset_period: string; period: string; reserved_usd: string; settled_usd: string };
};
export const createInferenceRequest = (db: SupabaseClient, a: { conversationId: string; profileId: string | null; operation: string; promptVersion: string; actorId: string; requestId: string }) =>
  call<InferenceRequestResult>(db, "create_inference_request", { p_conversation: a.conversationId, p_profile: a.profileId, p_operation: a.operation, p_prompt_version: a.promptVersion, p_actor: a.actorId, p_request_id: a.requestId });

export const allowanceStatus = (db: SupabaseClient) => call<InferenceRequestResult["allowance"]>(db, "allowance_status", {});

/** HTTP status for a captured request: 202 queued, 423 profile unavailable, 402 cap (architecture §3). */
export const inferenceHttpStatus = (r: InferenceRequestResult) => (r.status === "queued" ? 202 : r.reason === "cap" ? 402 : 423);
