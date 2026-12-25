// Paired credentials (T-CH01-01; spec §27 REQ-CH-03, REQ-CH-08; ADR-017 point 2; migration paired_credentials). The application
// makes the credential and the pairing code, shows each once and gives the database only its SHA-256 (hex). The database decides
// a credential's validity in one function, paired_credential_refusal; is_valid_credential and resolve_paired_credential read it.
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { channelRefusal, isCredentialSource, PAIRED_CREDENTIAL_PREFIX, type CredentialSource, type CredentialState } from "./channels";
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

// ---------- the pairing flow's endpoints (T-CH01-02; ADR-017 points 5 and 6; RFC 6749, RFC 7636, RFC 8252) ----------

/** The client id of the CLI (`cyberos login`). The CLI is a public client: it has no secret, and PKCE with S256 binds the code to
 *  the CLI that asked for it. Remote MCP clients register their own ids (T-CH01-05). */
export const CLI_CLIENT_ID = "cyberos-cli";
/** The longest `state` the flow carries back unchanged. The application never reads it. */
export const STATE_MAX = 500;
/** A PKCE challenge in the S256 form: 32 bytes of SHA-256 in base64url, unpadded (RFC 7636 section 4.2). */
export const CHALLENGE_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/** Whether an address is a loopback redirect of a native client (RFC 8252 section 7.3): `http`, the host 127.0.0.1 or [::1]
 *  (never the name localhost, RFC 8252 section 8.3), a port, and no user, password or fragment. The CLI listens there for the one-time code. */
export function isLoopbackRedirect(uri: string): boolean {
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  return u.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(u.hostname) && u.port !== ""
    && u.username === "" && u.password === "" && u.hash === "" && uri.length <= 2000;
}

/** The address the browser goes to after the approval: the client's redirect address with the one-time code and the client's
 *  `state` added (RFC 6749 section 4.1.2). The code is shown once, here. */
export function redirectWithCode(redirectUri: string, code: string, state: string | null): string {
  const u = new URL(redirectUri);
  u.searchParams.set("code", code);
  if (state !== null) u.searchParams.set("state", state);
  return u.toString();
}

/** The paired credentials as the screens read them (my_paired_credentials, paired_credentials_admin_view; migration 0174). The
 *  state comes from paired_credential_state(), the one function that decides it. No row holds the credential or its hash. `name`
 *  is what a person reads (paired_credential_name; migration mcp_clients): the label of a CLI credential, or the name of the MCP
 *  client. The `device_label` of a remote MCP credential is the short id of its client, which no screen shows. */
export type PairedCredentialRow = { id: string; name: string; device_label: string; source: CredentialSource; created_at: string; expires_at: string;
  last_used_at: string | null; revoked_at: string | null; revoked_by_email: string | null; state: CredentialState };
export type PairedCredentialAdminRow = PairedCredentialRow & { user_id: string; email: string };

/** What the approval sends: the flow's values that the address of /connect/cli gave the page. */
export type PairingRequest = { clientId: string; redirectUri: string; codeChallenge: string; codeChallengeMethod: "S256"; state: string | null; deviceLabel: string };
/** The query of the approval page, as Next gives it. */
export type FlowParams = Record<string, string | string[] | undefined>;
/** One value of the flow, or null when it is absent. The pages, /connect/authorize and /connect/token read each value here, after
 *  repeatedParameter refused a request that gives a value more than once. */
export const one = (p: FlowParams, k: string): string | null => (typeof p[k] === "string" ? p[k] as string : null);
/** Why a request that gives a parameter more than once is refused, else null (RFC 6749 sections 3.1 and 3.2). Two values of one
 *  parameter have no one meaning. A repeated `resource` is refused too: this installation serves one resource (RFC 8707 section 2). */
export const repeatedParameter = (p: FlowParams): string | null =>
  Object.values(p).some(Array.isArray) ? "it gives a parameter more than once" : null;
/** The parameters of a form body. A repeated one is a list, as in the query that Next gives a page. */
export function flowParamsOf(q: URLSearchParams): FlowParams {
  return Object.fromEntries([...new Set(q.keys())].map((k) => { const all = q.getAll(k); return [k, all.length === 1 ? all[0] : all]; }));
}

/** The CLI's pairing request that the address of /connect/cli gives, or the reason it is not valid. The page checks the values as
 *  /connect/authorize does, so it never offers an approval that the route refuses. */
export function pairingRequestOf(p: FlowParams): PairingRequest | { invalid: string } {
  const repeated = repeatedParameter(p);
  if (repeated) return { invalid: repeated };
  const clientId = one(p, "client_id"), redirectUri = one(p, "redirect_uri"), codeChallenge = one(p, "code_challenge");
  const codeChallengeMethod = one(p, "code_challenge_method"), state = one(p, "state"), device = (one(p, "device") ?? "").trim();
  if (clientId !== CLI_CLIENT_ID) return { invalid: `the client is not the CyberOS CLI (${CLI_CLIENT_ID})` };
  if (!redirectUri || !isLoopbackRedirect(redirectUri)) return { invalid: "the address that gets the code is not a loopback address on this device" };
  if (codeChallengeMethod !== "S256" || !codeChallenge || !CHALLENGE_SHAPE.test(codeChallenge)) return { invalid: "the request has no S256 PKCE challenge" };
  if (state !== null && (state.length < 1 || state.length > STATE_MAX)) return { invalid: `the state does not have 1 to ${STATE_MAX} characters` };
  return { clientId, redirectUri, codeChallenge, codeChallengeMethod: "S256", state, deviceLabel: device.slice(0, 120) || "CLI" };
}

/** The id of the paired credential with this SHA-256, else null (migration 0174). */
export async function pairedCredentialIdOf(db: SupabaseClient, digest: string): Promise<string | null> {
  const { data, error } = await db.rpc("paired_credential_id", { p_hash: digest });
  if (error) throw fromPostgres(error);
  return typeof data === "string" ? data : null;
}
/** Whether the pairing holds this code's SHA-256 (migration 0174). A replayed approve_pairing answers an earlier code's pairing:
 *  the route shows a code in a redirect only when this is true. */
export async function pairingCodeMatches(db: SupabaseClient, pairingId: string, code: string): Promise<boolean> {
  const { data, error } = await db.rpc("pairing_code_matches", { p_pairing: pairingId, p_code_sha256: secretDigest(code) });
  if (error) throw fromPostgres(error);
  return data === true;
}
