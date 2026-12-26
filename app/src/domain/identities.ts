// Service identities and their credentials (T-GOD02-02; spec SPEC v0.18 REQ-GOD-02; ADR-016 point 1; migration 0147). S registers
// an identity, rotates its credential and retires it; the identity acts in the application as a users row of kind `service`.
//
// The credential: the fixed prefix `cyos_svc_` and 32 random bytes, base64url. It is made here, shown once in the answer of the
// route that made it, and never stored: the database keeps only its SHA-256 (hex). _lib.ts accepts it as `Authorization: Bearer`,
// finds the stored digest by the presented one's and compares the two in constant time (credentialMatches) before it trusts it.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { IdentityPurpose } from "./agents";
import { channelRefusal } from "./channels";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";

/** The fixed prefix that tells a service credential from any other bearer token (a device's, the scheduler's). */
export const CREDENTIAL_PREFIX = "cyos_svc_";
const CREDENTIAL_SHAPE = /^cyos_svc_[A-Za-z0-9_-]{43}$/;   // 32 bytes in base64url, unpadded: 43 characters

/** A new credential: the prefix and 32 random bytes, base64url. */
export const newCredential = (): string => `${CREDENTIAL_PREFIX}${randomBytes(32).toString("base64url")}`;
/** Whether a bearer token has a service credential's shape (the prefix and 43 base64url characters). */
export const isCredentialShaped = (token: string): boolean => CREDENTIAL_SHAPE.test(token);
/** The digest the database keeps: SHA-256 of the whole credential, lowercase hex. */
export const credentialDigest = (credential: string): string => createHash("sha256").update(credential, "utf8").digest("hex");
/** The stored digest against the presented one's, in constant time. */
export function credentialMatches(storedHex: string, presentedHex: string): boolean {
  const a = Buffer.from(storedHex, "hex"), b = Buffer.from(presentedHex, "hex");
  return a.length === 32 && b.length === 32 && timingSafeEqual(a, b);
}

/** The expiry S sets: required, a valid time, in the future; the text sets no upper bound. */
export function requireExpiry(v: unknown): string {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  if (!Number.isFinite(t)) throw new DomainError("UNPROCESSABLE", "expiresAt must be a date and time (ISO 8601)");
  if (t <= Date.now()) throw new DomainError("UNPROCESSABLE", "the credential needs an expiry in the future");
  return new Date(t).toISOString();
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

type Issued = { credential_id: string; expires_at: string; credential_sha256: string };
/** The answer with the credential shown once: only when this call stored it (a replayed request gets the stored answer without it). */
function showOnce<T extends Issued>(r: T, credential: string, digest: string): Omit<T, "credential_sha256"> & { credential: string | null } {
  const { credential_sha256, ...rest } = r;
  return { ...rest, credential: credential_sha256 === digest ? credential : null };
}

/** S registers an identity (REQ-GOD-02). With `purpose`, the call names p_purpose, so it reaches the overload with the purpose
 *  (migration agent_accounts; ADR-019 point 1; T-AGT01-03): `agent` registers an agent account. Without it, the call reaches the
 *  form without the purpose, which registers a `job` identity. Each call is by name: the transition client adds p_channel. */
export async function registerIdentity(db: SupabaseClient, a: { name: string; answerableUserId: string; unattended: boolean; expiresAt: string;
  purpose?: IdentityPurpose; actorId: string; requestId: string }) {
  const credential = newCredential(), digest = credentialDigest(credential);
  const r = await call<Issued & { status: "registered"; identity_id: string; name: string; unattended: boolean }>(db, "register_service_identity", {
    p_name: a.name, p_answerable: a.answerableUserId, p_unattended: a.unattended, ...(a.purpose ? { p_purpose: a.purpose } : {}),
    p_expires_at: a.expiresAt, p_credential_sha256: digest, p_actor: a.actorId, p_request_id: a.requestId });
  return showOnce(r, credential, digest);
}

export async function rotateCredential(db: SupabaseClient, a: { identityId: string; expiresAt: string; actorId: string; requestId: string }) {
  const credential = newCredential(), digest = credentialDigest(credential);
  const r = await call<Issued & { status: "rotated"; identity_id: string }>(db, "rotate_service_credential", {
    p_identity: a.identityId, p_expires_at: a.expiresAt, p_credential_sha256: digest, p_actor: a.actorId, p_request_id: a.requestId });
  return showOnce(r, credential, digest);
}

export const retireIdentity = (db: SupabaseClient, a: { identityId: string; actorId: string; requestId: string }) =>
  call<{ status: "retired" | "unchanged"; identity_id: string; god_revoked?: boolean }>(db, "retire_service_identity",
    { p_identity: a.identityId, p_actor: a.actorId, p_request_id: a.requestId });

/** The organization owner gives an identity that is not retired another admitted answerable person (REQ-GOD-02; revision v0.26.8,
 *  DEC-414). The database updates the identity and keeps one change record in the same transaction; the same person answers
 *  `unchanged`. A GOD act that names god:not_answerable_changer or
 *  god:session_only sets that refusal aside; none sets god:identity_retired aside. */
export const setAnswerablePerson = (db: SupabaseClient, a: { identityId: string; personId: string; actorId: string; requestId: string }) =>
  call<{ status: "changed"; identity_id: string; from_user_id: string; to_user_id: string; change_id: string }
    | { status: "unchanged"; identity_id: string; answerable_user_id: string }>(db, "set_answerable_person",
    { p_identity: a.identityId, p_person: a.personId, p_actor: a.actorId, p_request_id: a.requestId });

/** The identity a presented credential names, or why it is refused: unknown (401 `[channel:agent_credential_unknown]`), or expired, ended or of a retired
 *  identity (401 `[god:credential_expired]`). Looked up by digest, then compared in constant time. */
export async function resolveCredential(db: SupabaseClient, credential: string): Promise<string> {
  if (!isCredentialShaped(credential)) throw new DomainError("UNAUTHENTICATED", channelRefusal("agent_credential_unknown"));
  const digest = credentialDigest(credential);
  const { data, error } = await db.rpc("resolve_service_credential", { p_credential_sha256: digest });
  if (error) throw fromPostgres(error);
  const rows = (Array.isArray(data) ? data : data ? [data] : []) as Array<{ identity: string; credential_sha256: string; usable: boolean }>;
  const row = rows.find((x) => credentialMatches(x.credential_sha256, digest));
  if (!row) throw new DomainError("UNAUTHENTICATED", channelRefusal("agent_credential_unknown"));
  if (!row.usable) throw new DomainError("UNAUTHENTICATED", "[god:credential_expired] This credential has expired or was ended.");
  return row.identity;
}
