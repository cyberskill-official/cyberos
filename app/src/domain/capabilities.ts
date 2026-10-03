// Target / accepted / deployed and overlap reconciliation (T-GUI04-04; spec v0.3 §4 "Capability and release", REQ-J07-01, §13; AC-30; C-15).
// Every write is a transition function in migration 0020; this module carries no authority. Release authority = S as a current
// project member (PRG-138); reconciliation = the designated approver on one exact capability state.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { requireText, requireUuid } from "./membership";
import { requireSha } from "./packages";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
const CAP = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export function requireCapability(v: unknown): string {
  if (typeof v !== "string" || !CAP.test(v)) throw new DomainError("UNPROCESSABLE", "capabilityId must be 1–64 letters, digits, '.', '_' or '-'");
  return v;
}

export const recordRelease = (db: SupabaseClient, projectId: string, b: Record<string, unknown>, actorId: string) => {
  if (!Array.isArray(b.submissionIds)) throw new DomainError("UNPROCESSABLE", "submissionIds must be an array of ids (may be empty)");
  return call<{ status: "recorded"; release_id: string; seq: number; content_sha256: string; submissions: string[] }>(db, "record_release", {
    p_project: projectId, p_version_label: requireText(b.versionLabel, "versionLabel", 200), p_deployed_ref: requireText(b.deployedRef, "deployedRef", 500),
    p_schema_version: requireText(b.schemaVersion, "schemaVersion", 200), p_config_sha256: requireSha(b.configSha256, "configSha256"),
    p_submissions: b.submissionIds.map((x, i) => requireUuid(x, `submissionIds[${i}]`)),
    p_note: b.note == null || b.note === "" ? null : requireText(b.note, "note", 4000), p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId") });
};

export const reconcileCapability = (db: SupabaseClient, projectId: string, capabilityId: string, b: Record<string, unknown>, actorId: string) =>
  call<{ status: "reconciled"; reconciliation_id: string; version: number; state_sha256: string; accepted_submission_id: string | null }>(db, "reconcile_capability", {
    p_project: projectId, p_capability: requireCapability(capabilityId), p_state_sha256: requireSha(b.stateSha256, "stateSha256"),
    p_accepted_submission: b.acceptedSubmissionId == null || b.acceptedSubmissionId === "" ? null : requireUuid(b.acceptedSubmissionId, "acceptedSubmissionId"),
    p_rationale: requireText(b.rationale, "rationale", 4000), p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId") });
