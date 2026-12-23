// Provider keys (T-KEYS01-01; spec §19 REQ-KEY-01 to REQ-KEY-12; ADR-010; migration 0113). A key belongs to one cloud profile's
// slot: the organization's (S) or one member's. It arrives once, is encrypted here with AES-256-GCM under the current key-encryption
// key (config/installation.ts) with the new row's identity as additional data, and is stored only as ciphertext. No function of
// this module returns a key to a caller other than the sender (decryptForSend), and no answer carries the ciphertext.
// The states, causes, events and codes are declared once here (DEC-248 clause 1) and pinned to migration 0113's check constraints
// in tests/value_sets.test.ts.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { InstallationConfigError, providerKeyEncryptionKeys, type ProviderKeks } from "@/config/installation";
import { DomainError, fromPostgres } from "./errors";
import { coreReasonCode, coreRefusalAnswer, type GodCoreCode } from "./god";
import { adapterOf } from "./providers/registry";
import { requireKeyLeftOut } from "@/db/requestHash";

/** A slot's states as every screen shows them (REQ-KEY-07): none and removed are the absence of a row (removed has its history). */
export const SLOT_STATES = ["none", "saved", "invalid", "removed"] as const;
export type SlotState = (typeof SLOT_STATES)[number];
/** The states a stored row can hold (provider_keys_state_check). */
export const STORED_STATES = ["saved", "invalid"] as const satisfies readonly SlotState[];
/** Whose slot (provider_keys_owner_kind_check): the key source a request records (REQ-KEY-05). */
export const OWNER_KINDS = ["organization", "member"] as const;
export type OwnerKind = (typeof OWNER_KINDS)[number];
/** The history's events (provider_key_events_event_check, REQ-KEY-10). */
export const KEY_EVENTS = ["saved", "replaced", "removed", "marked_invalid"] as const;
/** Why a key was removed (provider_key_events_cause_check, REQ-KEY-07): by its owner (the member, or S for the organization's), by
 *  S's withdrawal of member keys, with the owner's admission, by S's removal of one member's key, after a restore, by the
 *  operator's reset when the key-encryption key is lost. */
export const REMOVAL_CAUSES = ["removed_by_owner", "withdrawn", "admission_ended", "removed_by_s", "restored", "kek_unavailable"] as const;
export type RemovalCause = (typeof REMOVAL_CAUSES)[number];
/** The refusal codes of a key action (REQ-KEY-07). Each code names the state that refused the action. `core:not_key_owner` is
 *  remove_provider_key's refusal for an admitted person who is not the key's owner. `core:member_keys_not_allowed` is
 *  save_provider_key's refusal. A GOD act may set each of the two aside (T-GOD02-04c, DEC-398). `core:key_unavailable` means that
 *  no key-encryption key is configured. It is a configuration, not a rule (review of 29e77c747, L3). REQ-KEY-07 names the code
 *  key_unavailable, and DEC-403 qualifies it by its owner, so it is not the job's sdd:key_unavailable. This module answers it after
 *  the authority check (DEC-416), and the key functions do not run. Some refusals answer `core:not_admitted` or `core:not_owner`
 *  (migration 0147, review round 1, M3): a save or a removal by an actor who is not admitted, a save of the organization's key by
 *  anyone but S, and S's member-key permission for anyone but S. keyAnswer answers them in the raised form. */
export const KEY_REFUSALS = ["core:member_keys_not_allowed", "core:key_unavailable", "key_invalid", "core:not_key_owner"] as const;
export type KeyRefusal = (typeof KEY_REFUSALS)[number];
/** The reasons a request on a cloud profile is refused for its key or requester (REQ-KEY-06), among inference_jobs' refusal reasons
 *  (inference.ts REFUSAL_REASONS imports them). */
export const REQUEST_KEY_REFUSALS = ["requester_not_member", "key_unavailable", "key_invalid"] as const;
/** The key module's database functions a route calls that take no actor, declared outside god_operations() here rather than in
 *  god.ts GOD_OUTSIDE_OPERATIONS.noActor, so that only this module and the sender name the secret function (REQ-KEY-08,
 *  tests/api/keys_never_returned.test.ts); tests/god_declaration.test.ts reads both lists (T-GOD02-04a). */
export const KEY_FUNCTIONS_WITHOUT_ACTOR = ["mark_provider_key_invalid", "provider_key_secret"] as const;

// ---------- encryption (ADR-010 point 2) ----------

/** The identity a ciphertext is bound to: copied to another row, another slot or another key-encryption key version, it does not
 *  decrypt. The same string as installer/keys.mjs (tests/keys_crypto.test.ts keeps the two in step). */
export type SlotIdentity = { keyId: string; profileId: string; ownerKind: OwnerKind; ownerUser: string | null; kekVersion: number };
export const slotAad = (s: SlotIdentity) =>
  Buffer.from(`cyberos/provider_keys/v1|${s.keyId}|${s.profileId}|${s.ownerKind}|${s.ownerUser ?? "-"}|${s.kekVersion}`, "utf8");
export type Sealed = { ciphertext: string; nonce: string };
export function seal(plain: string, s: SlotIdentity, kek: Buffer): Sealed {
  const nonce = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", kek, nonce, { authTagLength: 16 });
  c.setAAD(slotAad(s));
  const body = Buffer.concat([c.update(plain, "utf8"), c.final(), c.getAuthTag()]);
  return { ciphertext: body.toString("base64"), nonce: nonce.toString("base64") };
}
/** The plain key, or null when it does not decrypt (another row's ciphertext, a wrong key-encryption key, tampering). */
export function unseal(sealed: Sealed, s: SlotIdentity, kek: Buffer): string | null {
  try {
    const body = Buffer.from(sealed.ciphertext, "base64"), nonce = Buffer.from(sealed.nonce, "base64");
    if (nonce.length !== 12 || body.length < 17) return null;
    const d = createDecipheriv("aes-256-gcm", kek, nonce, { authTagLength: 16 });
    d.setAAD(slotAad(s));
    d.setAuthTag(body.subarray(body.length - 16));
    return Buffer.concat([d.update(body.subarray(0, body.length - 16)), d.final()]).toString("utf8");
  } catch { return null; }
}

/** The configured key-encryption keys, or null: none configured, or a malformed value (reported by its name only, never its value).
 *  Null makes a save and a removal of a key answer core:key_unavailable while the application serves (REQ-KEY-07); they check the
 *  authority first (sm2 C-8, DEC-416). A request that would use a key is refused sdd:key_unavailable (providers/index.ts
 *  answerWithoutKeks). S's member-key permission encrypts and decrypts no key, so it does not need one: S can
 *  allow member keys and withdraw them, which removes the stored member keys (tests/api/keys_authority). REQ-KEY-07 and ADR-010 point 2
 *  say "every key action"; that clause is open for the next revision of the approved text (review of N2b, M-2). */
export function configuredKeks(env: Record<string, string | undefined> = process.env): ProviderKeks | null {
  try { return providerKeyEncryptionKeys(env); }
  catch (e) {
    if (e instanceof InstallationConfigError) { console.error(`provider keys unavailable: ${e.variable} ${e.reason}`); return null; }
    throw e;
  }
}

/** A key's shape as it arrives (REQ-KEY-08): one line of printable ASCII without spaces, 20 to 512 characters. The profile's adapter
 *  asks more in saveKey (requireAdapterShape). The value is never echoed in the error. */
export function requireKeyShape(v: unknown): string {
  if (typeof v !== "string" || !/^[\x21-\x7e]{20,512}$/.test(v)) throw new DomainError("UNPROCESSABLE", "[core:input_shape] key must be one line of 20 to 512 printable characters without spaces");
  return v;
}
/** The shape that the profile's adapter asks of a key (ADR-010 point 3; keys01-review-lows L9), so that a password or a key
 *  of a clearly different form is refused here, before it is stored and sent to the provider. The rule is a loose one: a key of
 *  another provider that has the same first characters passes, and the provider then refuses it. The error names the rule, never the value. An
 *  unknown profile, a profile without a known adapter and an actor who is not admitted go on to save_provider_key, which refuses
 *  them: only an admitted person learns the rule of the profile's provider. */
async function requireAdapterShape(db: SupabaseClient, a: { profileId: string; key: string; actorId: string }): Promise<void> {
  const { data: p, error } = await db.from("profiles").select("adapter").eq("id", a.profileId).maybeSingle();
  if (error) throw fromPostgres(error);
  const rule = adapterOf(p?.adapter)?.keyShape;
  if (!rule || rule.pattern.test(a.key) || !(await admitted(db, a.actorId))) return;
  throw new DomainError("UNPROCESSABLE", `[core:input_shape] key must be a key of this profile's provider: ${rule.words}`);
}

// ---------- the slot functions (0113) ----------

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
export type KeyRefused = { status: "refused"; reason: KeyRefusal | `core:${GodCoreCode}` };
export type SaveKeyResult = { status: "saved" | "replaced"; state: "saved"; saved_at: string } | KeyRefused;
/** Saves or replaces the organization's key (S) or the actor's own key for a cloud profile: a new row id, generated here before
 *  encrypting, bound into the ciphertext. Answers the slot's state and time only. */
export async function saveKey(db: SupabaseClient, a: { profileId: string; ownerKind: OwnerKind; key: string; actorId: string; requestId: string },
                              keks: ProviderKeks | null = configuredKeks()): Promise<SaveKeyResult> {
  requireKeyLeftOut();   // the request's hash holds no key (ADR-010 point 6; migration 0230)
  if (!keks) return (await saveAuthority(db, a)) ?? { status: "refused", reason: "core:key_unavailable" };
  await requireAdapterShape(db, a);
  const keyId = randomUUID();
  const sealed = seal(a.key, { keyId, profileId: a.profileId, ownerKind: a.ownerKind, ownerUser: a.ownerKind === "member" ? a.actorId : null, kekVersion: keks.current }, keks.keys.get(keks.current)!);
  return call<SaveKeyResult>(db, "save_provider_key", { p_key_id: keyId, p_profile: a.profileId, p_owner_kind: a.ownerKind, p_ciphertext: sealed.ciphertext,
    p_nonce: sealed.nonce, p_kek_version: keks.current, p_actor: a.actorId, p_request_id: a.requestId });
}
/** Authority comes before key availability (sm2 C-8, option B; DEC-416). There is no key-encryption key, so the key function does
 *  not run, and the application checks the authority itself. It checks in the order of save_provider_key. A person who is not
 *  admitted gets core:not_admitted. Anyone but S who saves the organization's key gets core:not_owner. Only a person with the
 *  authority learns that keys are unavailable. Nothing is stored.
 *  This check does not apply a GOD set-aside, so it refuses more than the key function, never less (review round 3, L-2).
 *  It does not check member_keys_allowed: the application reads that only inside the key functions. So a member who saves on a
 *  profile that does not allow member keys gets 503 core:key_unavailable here, not 403 core:member_keys_not_allowed (review round 3, L-1). */
async function saveAuthority(db: SupabaseClient, a: { ownerKind: OwnerKind; actorId: string }): Promise<KeyRefused | null> {
  if (!(await admitted(db, a.actorId))) return { status: "refused", reason: "core:not_admitted" };
  if (a.ownerKind === "organization" && !(await call<boolean>(db, "is_org_admin", { p_user: a.actorId }))) return { status: "refused", reason: "core:not_owner" };
  return null;
}
async function admitted(db: SupabaseClient, actorId: string): Promise<boolean> {
  const { data: u, error } = await db.from("users").select("admitted_at").eq("id", actorId).maybeSingle();
  if (error) throw fromPostgres(error);
  return !!u?.admitted_at;
}
export type RemoveKeyResult = { status: "removed"; state: "removed"; removed_at: string } | { status: "none"; state: "none" } | KeyRefused;
/** Removes a slot's key: by its owner (removed_by_owner) or, for one member's key, by S (removed_by_s). With no key-encryption key
 *  the removal is unavailable, as a save is (REQ-KEY-07; ADR-010 point 2), and it answers core:key_unavailable. But the authority comes
 *  first (DEC-416): the application checks it in the order of remove_provider_key, and a person without the authority gets the 403. */
export async function removeKey(db: SupabaseClient, a: { profileId: string; ownerKind: OwnerKind; ownerUser: string | null; cause: "removed_by_owner" | "removed_by_s"; actorId: string; requestId: string },
                                keks: ProviderKeks | null = configuredKeks()): Promise<RemoveKeyResult> {
  if (!keks) return (await removeAuthority(db, a)) ?? { status: "refused", reason: "core:key_unavailable" };
  return call<RemoveKeyResult>(db, "remove_provider_key", { p_profile: a.profileId, p_owner_kind: a.ownerKind, p_owner_user: a.ownerUser, p_cause: a.cause,
    p_actor: a.actorId, p_request_id: a.requestId });
}
/** The removal's authority with no key-encryption key, as remove_provider_key checks it. Not admitted is core:not_admitted. Then
 *  the organization's key and removed_by_s need S, and removed_by_owner needs the key's owner; else core:not_key_owner, as the key
 *  function answers it (T-GOD02-04c). Like saveAuthority, it applies no GOD set-aside. */
async function removeAuthority(db: SupabaseClient, a: { ownerKind: OwnerKind; ownerUser: string | null; cause: "removed_by_owner" | "removed_by_s"; actorId: string }): Promise<KeyRefused | null> {
  if (!(await admitted(db, a.actorId))) return { status: "refused", reason: "core:not_admitted" };
  const ok = a.ownerKind === "member" && a.cause === "removed_by_owner" ? a.ownerUser === a.actorId : await call<boolean>(db, "is_org_admin", { p_user: a.actorId });
  return ok ? null : { status: "refused", reason: "core:not_key_owner" };
}
/** The sender's mark after a provider's authentication failure, on the row it chose. */
export const markKeyInvalid = (db: SupabaseClient, keyId: string, requestId: string) =>
  call<{ status: "marked" | "unchanged" | "gone" }>(db, "mark_provider_key_invalid", { p_key_id: keyId, p_request_id: requestId });

type SecretRow = { key_id: string; profile_id: string; owner_kind: OwnerKind; owner_user: string | null; provider: string; state: "saved" | "invalid";
  ciphertext: string; nonce: string; kek_version: number };
export type KeyForSend = { ok: true; key: string; provider: string } | { ok: false; code: "key_unavailable" | "key_invalid" };
/** The sender's one read (ADR-010 point 4): the chosen row's key, decrypted in memory for one provider request. A row that is gone
 *  answers key_unavailable, an invalid one key_invalid; a row whose key-encryption key is not configured or that does not decrypt
 *  answers key_unavailable and is reported by slot and time only, never removed. */
export async function decryptForSend(db: SupabaseClient, keyId: string, keks: ProviderKeks | null = configuredKeks()): Promise<KeyForSend> {
  if (!keks) return { ok: false, code: "key_unavailable" };
  const row = await call<SecretRow | null>(db, "provider_key_secret", { p_key_id: keyId });
  if (!row) return { ok: false, code: "key_unavailable" };
  if (row.state === "invalid") return { ok: false, code: "key_invalid" };
  const kek = keks.keys.get(row.kek_version);
  const key = kek ? unseal(row, { keyId: row.key_id, profileId: row.profile_id, ownerKind: row.owner_kind, ownerUser: row.owner_user, kekVersion: row.kek_version }, kek) : null;
  if (key === null) {
    console.error(`provider key unavailable: slot ${row.profile_id}/${row.owner_kind} key-encryption key version ${row.kek_version} ${kek ? "does not decrypt it" : "is not configured"}`);
    return { ok: false, code: "key_unavailable" };
  }
  return { ok: true, key, provider: row.provider };
}

// ---------- the routes' side (T-KEYS01-02, -03) ----------

/** The HTTP status of each refusal code; the body names the code (DEC-248 clause 4). */
export const KEY_REFUSAL_STATUS: Record<KeyRefusal, number> = { "core:not_key_owner": 403, "core:member_keys_not_allowed": 403, key_invalid: 409, "core:key_unavailable": 503 };
const isKeyRefusal = (v: unknown): v is KeyRefusal => typeof v === "string" && (KEY_REFUSALS as readonly string[]).includes(v);
/** A key action's answer: the refusal with its code and status, else the state and time with 200. Never a key. A refusal reason
 *  that is not declared (not in KEY_REFUSALS and not a core code) is a fault of the code, not a state of the slot: the answer is
 *  500 INTERNAL and the server log names the reason (sm2 C-7; DEC-248 clause 4). The log holds the reason code only, never a key. */
export const keyAnswer = (r: { status: string; reason?: unknown }) => {
  const headers = { "cache-control": "no-store" };
  if (r.status !== "refused") return NextResponse.json(r, { headers });
  if (isKeyRefusal(r.reason)) return NextResponse.json({ ...r, message: REFUSAL_TEXT[r.reason] }, { status: KEY_REFUSAL_STATUS[r.reason], headers });
  const core = coreReasonCode(r.reason);
  if (core) return NextResponse.json({ ...r, ...coreRefusalAnswer(core) }, { status: 403, headers });
  console.error(`key action: undeclared refusal reason ${JSON.stringify(r.reason)}`);
  return NextResponse.json({ error: "INTERNAL" }, { status: 500, headers });
};
/** A key is accepted only in the body of one request, never in an address (REQ-KEY-08): a key route refuses any query string. */
export function noAddressKey(req: Request) {
  if (new URL(req.url).search) throw new DomainError("UNPROCESSABLE", "a key route takes no query string; send the key in the request body only");
}

export type SetMemberKeysResult = { status: "allowed" | "withdrawn"; profile_id: string; allowed: boolean; decision_id: string; removed: number; statement_sha256: string | null }
  | { status: "unchanged"; profile_id: string; allowed: boolean } | KeyRefused;
/** S allows member keys for one cloud profile (the SHA-256 of the statement S was shown) or withdraws them, which removes every member
 *  key of the profile in the same change (0115; REQ-KEY-02, DEC-300). */
export async function setMemberKeys(db: SupabaseClient, a: { profileId: string; allowed: unknown; statementSha256: unknown; actorId: string; requestId: string }) {
  if (typeof a.allowed !== "boolean") throw new DomainError("UNPROCESSABLE", "allowed must be a boolean");
  if (a.statementSha256 != null && (typeof a.statementSha256 !== "string" || !/^[0-9a-f]{64}$/.test(a.statementSha256))) throw new DomainError("UNPROCESSABLE", "statementSha256 must be a SHA-256 in hex");
  return call<SetMemberKeysResult>(db, "set_member_keys", { p_profile: a.profileId, p_allowed: a.allowed, p_statement_sha256: a.statementSha256 ?? null, p_actor: a.actorId, p_request_id: a.requestId });
}

/** A slot as the screens show it (provider_key_slot, 0115): state and time, never a key. */
export type SlotView = { state: "none" } | { state: "saved" | "invalid"; provider: string; saved_at: string } | { state: "removed"; removed_at: string; cause: RemovalCause };
/** S's AI tab (provider_keys_admin_view): per cloud profile, the organization key's slot and the member-key permission. */
export type KeysAdminView = { statement: string; statement_sha256: string; profiles: Array<{ profile_id: string; name: string; provider: string; enabled: boolean;
  organization_key: SlotView; member_keys: { allowed: boolean; last: { method: "member-keys-allowed" | "member-keys-withdrawn"; at: string; by: string } | null };
  /** The member slots holding a key, with the member and the time saved (0116): S's list to remove one (REQ-KEY-10). */
  member_slots: Array<{ user_id: string; email: string; state: "saved" | "invalid"; saved_at: string }> }> };
/** A person's own keys (my_provider_keys_view): each cloud profile that allows member keys, or on which they have a key or history. */
export type MyKeysView = { profiles: Array<{ profile_id: string; name: string; provider: string; enabled: boolean; member_keys_allowed: boolean; slot: SlotView }>;
  history: Array<{ profile_id: string; profile: string; event: (typeof KEY_EVENTS)[number]; cause: RemovalCause | null; at: string; by_self: boolean }> };
/** Plain words for a removal's cause (REQ-UI-02: no code on screen). */
export const CAUSE_TEXT: Record<RemovalCause, string> = {
  removed_by_owner: "removed by its owner", withdrawn: "removed when the organization owner withdrew member keys for this profile",
  admission_ended: "removed when the owner's admission ended", removed_by_s: "removed by the organization owner",
  restored: "removed after a restore of the installation", kek_unavailable: "removed by the operator after the installation's key-encryption key was lost",
};
/** Plain words for each refusal code. */
export const REFUSAL_TEXT: Record<KeyRefusal, string> = {
  "core:not_key_owner": "only the key's owner can do this (the organization owner for the organization's key)",
  "core:member_keys_not_allowed": "the organization owner does not allow members' own keys for this profile",
  "core:key_unavailable": "AI keys are unavailable in this installation (the operator has not configured key encryption)",
  key_invalid: "the provider did not accept this key; replace or remove it",
};
