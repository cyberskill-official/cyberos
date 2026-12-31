// Workstation connector (architecture §7; REQ-AI-08/09). The device token is random, returned once at pairing, and
// only its sha256 is stored; every connector call authenticates by hashing the bearer token. A service identity signed in by its
// credential is its own connector, in a device's place (revision v0.26.2; ADR-016 point 1a; DEC-367): the device routes call the
// `p_actor` overloads of the four connector functions with the identity's users id, and its credential is never hashed as a
// device token (bearer refuses a value with the credential's prefix before hashing anything).
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { CREDENTIAL_PREFIX } from "./identities";
import { GOD_STATUS_NEVER_CODES } from "./god";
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
  // a service credential is that and nothing else (ADR-016 point 1a): never hashed or looked up as a device token
  if (a.slice(7).trimStart().startsWith(CREDENTIAL_PREFIX)) throw new DomainError("UNAUTHENTICATED", "device token required");
  return hashToken(a.slice(7));
}
/** Who holds a connector claim from the route's side: a paired device by its token's hash, or a service identity by its users id
 *  (signed in by its credential, _lib.ts connectorCaller). */
export type Claimant = { tokenHash: string } | { actor: string };
const claimantArgs = (who: Claimant) => ("actor" in who ? { p_actor: who.actor } : { p_token_hash: who.tokenHash });
/** Whether a device token's hash names a paired device that is not revoked (device_token_valid, migration 0144): the module guard
 *  signs a device route's caller in with it before it says anything of a module's state. Read only; a failed read throws. */
export async function deviceTokenValid(db: SupabaseClient, tokenHash: string): Promise<boolean> {
  return (await call<boolean>(db, "device_token_valid", { p_token_hash: tokenHash })) === true;
}
/** The answer of create_pairing_code. The code comes once, in the first answer. A replay of the same request answers
 *  `issued_before` with no code (migration 0193): the person gets a new code. The pairing code part of the workstation screen
 *  (app/devices/DeviceActions.tsx) reads both states, and tests/ui/pairing_code_state.test.ts checks it. */
export type PairingCodeIssue = { status: "issued"; code: string; expires_in_seconds: number } | { status: "issued_before" };
export const createPairingCode = (db: SupabaseClient, actorId: string, requestId: string) => call<PairingCodeIssue>(db, "create_pairing_code", { p_actor: actorId, p_request_id: requestId });
/** A refused exchange (wrong, used or expired code; or, past the ceiling of 0065, a wrong code answered as locked) is returned by the database so
 *  the failure is recorded; it is 403 here, as before. Its code is sdd:pairing_invalid or sdd:pairing_locked, on the never list
 *  (T-GOD02-04c, DEC-403), and leads the message, so the answer carries it as the reason. */
export async function pairDevice(db: SupabaseClient, code: string, name: string, tokenHash: string) {
  const r = await call<{ status: "paired"; device_id: string; user_id: string } | { status: "refused"; reason: string; retry_after_seconds?: number }>(
    db, "pair_device", { p_code: code, p_device_name: name, p_token_hash: tokenHash });
  if (r.status !== "paired") {
    throw new DomainError("FORBIDDEN", r.reason === "sdd:pairing_locked"
      ? `[sdd:pairing_locked] ${GOD_STATUS_NEVER_CODES["sdd:pairing_locked"]} Detail: retry in ${r.retry_after_seconds ?? 600} s (a valid code is never refused for this)`
      : `[sdd:pairing_invalid] ${GOD_STATUS_NEVER_CODES["sdd:pairing_invalid"]} Detail: get a new pairing code on the page "My workstation", then pair again`);
  }
  return r;
}
export const revokeDevice = (db: SupabaseClient, deviceId: string, actorId: string, requestId: string) => call<{ status: "revoked" }>(db, "revoke_device", { p_device: deviceId, p_actor: actorId, p_request_id: requestId });
/** A device's claim carries the material; an identity's carries the material's exact JSON text as `material_text` with its
 *  `material_sha256`, read at the claim by using the queuing act once (ADR-016 point 1a, DEC-368; T-GOD02-05). An identity's job
 *  whose act cannot be used, whose material changed or that no act queued ends `invalid_request`, and the claim answers `none`. */
export const claim = (db: SupabaseClient, who: Claimant) => call<{ status: "claimed" | "busy" | "none"; job_id?: string; claim_id?: string; attempt?: number; lease_seconds?: number; expires_in_seconds?: number; request?: unknown; request_sha256?: string; material?: unknown; material_sha256?: string | null; material_text?: string }>(db, "connector_claim", claimantArgs(who));
/** Renew, result and fail name the claim they belong to (0030): a result computed under an earlier claim is stale (412). */
export const renew = (db: SupabaseClient, who: Claimant, jobId: string, claimId: string) => call<{ status: "renewed" }>(db, "connector_renew", { ...claimantArgs(who), p_job: jobId, p_claim: claimId });
export const result = (db: SupabaseClient, who: Claimant, jobId: string, claimId: string, body: Record<string, unknown>, requestId: string) => call<{ status: "stored"; proposal_id: string; stale_draft: boolean; applied: false }>(db, "connector_result", { ...claimantArgs(who), p_job: jobId, p_claim: claimId, p_result: body, p_request_id: requestId });
/** Fixed reasons a connector reports for a job it refused or could not complete (0028); the job ends 'failed', nothing is proposed. */
export const FAILURE_REASONS = ["tool_call_output", "invalid_request", "invalid_output", "endpoint_refused", "runtime_error", "runtime_unavailable", "route_not_local", "capability_missing", "assurance_unmet"] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];
export const fail = (db: SupabaseClient, who: Claimant, jobId: string, claimId: string, reason: string, detail: string | null, requestId: string) => call<{ status: "failed"; job_id: string; reason: FailureReason; proposed: false }>(db, "connector_fail", { ...claimantArgs(who), p_job: jobId, p_claim: claimId, p_reason: reason, p_detail: detail, p_request_id: requestId });
/** Operator attestation of one paired device (tier T2, EVAL-ATTEST-T2; migration 0029): owner only, bound to the connector's config digest. */
export const recordAttestation = (db: SupabaseClient, a: { deviceId: string; runtime: string; configSha256: string; statements: Record<string, unknown>; expiresAt: string | null; actorId: string; requestId: string }) =>
  call<{ status: "attested"; attestation_id: string; device_id: string; config_sha256: string }>(db, "record_attestation", { p_device: a.deviceId, p_runtime: a.runtime, p_config_sha256: a.configSha256, p_statements: a.statements, p_expires_at: a.expiresAt, p_actor: a.actorId, p_request_id: a.requestId });
export const revokeAttestation = (db: SupabaseClient, attestationId: string, actorId: string, requestId: string) => call<{ status: "revoked"; attestation_id: string }>(db, "revoke_attestation", { p_attestation: attestationId, p_actor: actorId, p_request_id: requestId });
/** The states of an attestation in S's listing, declared once (REQ-AI-14; attestation_listing, 0108, derives exactly these:
 *  tests/api/attestation_listing.test.ts). 'current' is what current_attestation returns for the device. */
export const ATTESTATION_STATES = ["current", "superseded", "expired", "revoked"] as const;
export type AttestationState = (typeof ATTESTATION_STATES)[number];
/** One row of the listing: identifiers only, no statements and no project content (REQ-ACC-03). */
export type AttestationRow = { attestation_id: string; device_id: string; device_name: string; owner_id: string; owner_email: string; runtime: string;
  config_sha256: string; attested_at: string; expires_at: string; state: AttestationState; revoked_at: string | null; revoked_by: string | null; revoked_by_email: string | null };
/** Every paired device's attestations, newest first; S only (403 otherwise). */
export const attestationListing = (db: SupabaseClient, actorId: string) => call<{ attestations: AttestationRow[] }>(db, "attestation_listing", { p_actor: actorId });
export const setAiPause = (db: SupabaseClient, projectId: string, paused: boolean, reason: string | null, actorId: string, requestId: string) => call<{ status: "paused" | "active" }>(db, "set_ai_pause", { p_project: projectId, p_paused: paused, p_reason: reason, p_actor: actorId, p_request_id: requestId });
