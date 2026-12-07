// Paired credentials (T-CH01-01; spec §27 REQ-CH-03, REQ-CH-08; ADR-017 point 2; migration paired_credentials). The application
// makes the credential and the pairing code, shows each once and gives the database only its SHA-256 (hex). The database decides
// a credential's validity in one function, paired_credential_refusal; is_valid_credential and resolve_paired_credential read it.
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { channelRefusal, isCredentialSource, PAIRED_CREDENTIAL_PREFIX, type CredentialSource } from "./channels";
import { DomainError, fromPostgres } from "./errors";

const PAIRED_SHAPE = /^cyos_pat_[A-Za-z0-9_-]{43}$/;   // 32 bytes in base64url, unpadded: 43 characters

/** A new paired credential: the prefix and 32 random bytes, base64url (REQ-CH-03). */
export const newPairedCredential = (): string => `${PAIRED_CREDENTIAL_PREFIX}${randomBytes(32).toString("base64url")}`;
/** A new one-time pairing code: 32 random bytes, base64url. Only its SHA-256 is stored. */
export const newPairingCode = (): string => randomBytes(32).toString("base64url");
/** Whether a bearer has a paired credential's shape. */
export const isPairedShaped = (token: string): boolean => PAIRED_SHAPE.test(token);
/** The digest the database keeps of a credential or a code: SHA-256 of the whole text, lowercase hex. */
export const secretDigest = (secret: string): string => createHash("sha256").update(secret, "utf8").digest("hex");

/** The person and the source of a valid paired credential. `refusal` is `remote_mcp_off` for a remote MCP credential that is
 *  refused only because S's switch is off. */
export type PairedResolution = { userId: string; source: CredentialSource; refusal: "remote_mcp_off" | null };
/** The resolution of a presented paired credential, or null for any other credential that is not valid. A value that does not
 *  have the credential's shape is never sent to the database. An unknown refusal gives null (fail closed). */
export async function resolvePairedCredential(db: SupabaseClient, credential: string): Promise<PairedResolution | null> {
  if (!isPairedShaped(credential)) return null;
  const { data, error } = await db.rpc("resolve_paired_credential", { p_hash: secretDigest(credential) });
  if (error) throw fromPostgres(error);
  const row = (Array.isArray(data) ? data[0] : data) as { user_id?: unknown; source?: unknown; refusal?: unknown } | null | undefined;
  if (!row || typeof row.user_id !== "string" || !isCredentialSource(row.source)) return null;
  if (row.refusal !== null && row.refusal !== undefined && row.refusal !== "remote_mcp_off") return null;   // fail closed
  return { userId: row.user_id, source: row.source, refusal: row.refusal === "remote_mcp_off" ? "remote_mcp_off" : null };
}

/** The person or S revokes a paired credential; it is refused at its next request (REQ-CH-03). */
export async function revokePairedCredential(db: SupabaseClient, a: { credentialId: string; actorId: string; requestId: string }) {
  const { data, error } = await db.rpc("revoke_paired_credential", { p_credential: a.credentialId, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "revoked" | "unchanged"; credential_id: string; state: "revoked"; revoked_at: string };
}

/** Step 1 of pairing, in the person's browser session (ADR-017 point 2): the database keeps the code's SHA-256 and the PKCE
 *  challenge. The caller shows the code once, in the redirect to the client. */
export async function approvePairing(db: SupabaseClient, a: { code: string; client: string; deviceLabel: string; source: CredentialSource;
  codeChallenge: string; redirectUri: string; actorId: string; requestId: string }) {
  const { data, error } = await db.rpc("approve_pairing", { p_code_sha256: secretDigest(a.code), p_client: a.client, p_device_label: a.deviceLabel,
    p_source: a.source, p_code_challenge: a.codeChallenge, p_redirect_uri: a.redirectUri, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "approved"; pairing_id: string; expires_at: string };
}

/** Step 2 of pairing (ADR-017 points 2, 5 and 6): the one-time code and the PKCE verifier for a new credential, shown once in the
 *  answer. A refused redemption is 401 `[channel:credential_invalid]`, and the code is used up in every case. */
export async function redeemPairingCode(db: SupabaseClient, a: { code: string; codeVerifier: string; client: string; redirectUri: string }) {
  const credential = newPairedCredential();
  const { data, error } = await db.rpc("redeem_pairing_code", { p_code_sha256: secretDigest(a.code), p_code_verifier: a.codeVerifier,
    p_client: a.client, p_redirect_uri: a.redirectUri, p_credential_sha256: secretDigest(credential) });
  if (error) throw fromPostgres(error);
  const r = data as { status: "paired" | "refused"; credential_id?: string; expires_at?: string; source?: CredentialSource };
  if (r.status !== "paired") throw new DomainError("UNAUTHENTICATED", channelRefusal("credential_invalid"));
  return { credential, credential_id: r.credential_id!, expires_at: r.expires_at!, source: r.source! };
}
