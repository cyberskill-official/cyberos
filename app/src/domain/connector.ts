// Workstation connector (architecture §7; REQ-AI-08/09). The device token is random, returned once at pairing, and
// only its sha256 is stored; every connector call authenticates by hashing the bearer token.
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => "cyb_" + randomBytes(32).toString("base64url");
export function bearer(req: Request): string {
  const a = req.headers.get("authorization") ?? "";
  if (!a.startsWith("Bearer ") || a.length < 20) throw new DomainError("UNAUTHENTICATED", "device token required");
  return hashToken(a.slice(7));
}
export const createPairingCode = (db: SupabaseClient, actorId: string, requestId: string) => call<{ status: "issued"; code: string; expires_in_seconds: number }>(db, "create_pairing_code", { p_actor: actorId, p_request_id: requestId });
export const pairDevice = (db: SupabaseClient, code: string, name: string, tokenHash: string) => call<{ status: "paired"; device_id: string; user_id: string }>(db, "pair_device", { p_code: code, p_device_name: name, p_token_hash: tokenHash });
export const revokeDevice = (db: SupabaseClient, deviceId: string, actorId: string, requestId: string) => call<{ status: "revoked" }>(db, "revoke_device", { p_device: deviceId, p_actor: actorId, p_request_id: requestId });
export const claim = (db: SupabaseClient, tokenHash: string) => call<{ status: "claimed" | "busy" | "none"; job_id?: string; lease_seconds?: number; expires_in_seconds?: number; request?: unknown; request_sha256?: string; material?: unknown }>(db, "connector_claim", { p_token_hash: tokenHash });
export const renew = (db: SupabaseClient, tokenHash: string, jobId: string) => call<{ status: "renewed" }>(db, "connector_renew", { p_token_hash: tokenHash, p_job: jobId });
export const result = (db: SupabaseClient, tokenHash: string, jobId: string, body: Record<string, unknown>, requestId: string) => call<{ status: "stored"; proposal_id: string; stale_draft: boolean; applied: false }>(db, "connector_result", { p_token_hash: tokenHash, p_job: jobId, p_result: body, p_request_id: requestId });
/** Fixed reasons a connector reports for a job it refused or could not complete (0028); the job ends 'failed', nothing is proposed. */
export const FAILURE_REASONS = ["tool_call_output", "invalid_request", "invalid_output", "endpoint_refused", "runtime_error"] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];
export const fail = (db: SupabaseClient, tokenHash: string, jobId: string, reason: string, detail: string | null, requestId: string) => call<{ status: "failed"; job_id: string; reason: FailureReason; proposed: false }>(db, "connector_fail", { p_token_hash: tokenHash, p_job: jobId, p_reason: reason, p_detail: detail, p_request_id: requestId });
export const setAiPause = (db: SupabaseClient, projectId: string, paused: boolean, reason: string | null, actorId: string, requestId: string) => call<{ status: "paused" | "active" }>(db, "set_ai_pause", { p_project: projectId, p_paused: paused, p_reason: reason, p_actor: actorId, p_request_id: requestId });
