// The GOD act on the server (T-GOD02-03; spec SPEC v0.18 §26 REQ-GOD-04, REQ-GOD-05, REQ-GOD-09; ADR-016 point 3; migration 0148).
// A current holder proposes an act; the database builds the statement of the risks from the declared texts (god.ts) and keeps it
// with its digest; the act's approver approves it by naming that digest, or cancels it. An agent not marked unattended carries a
// direction token a signed-in person made for its session; an agent marked unattended is applied at proposal under the standing
// statement. Every check is the database function's; this file shapes the calls and makes the direction token, which, like a
// service credential, is shown once and stored only as its SHA-256. Server-only (node:crypto): god.ts stays importable by screens.
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import type { SubjectKind } from "./valueSets";
import { DIRECTION_TOKEN_MAX_DAYS, DIRECTION_TOKEN_PREFIX, GOD_CODES, GOD_CORRECTION_FIELDS, type DirectionTokenState, type GodActState,
  type GodActApprovalState, type GodActUseState, type GodCorrectionField, type OverrideRule } from "./god";
import { isKeyShaped } from "./providers/registry";

/** A new direction token: the prefix and 32 random bytes, base64url. */
export const newDirectionToken = (): string => `${DIRECTION_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
/** The digest the database keeps and matches: SHA-256 of the whole token, lowercase hex. Any other text matches no stored digest,
 *  so it is refused as a missing token (`direction_missing`), never as malformed. */
export const directionTokenDigest = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");
/** How long a direction token lasts when the person names no expiry. The text sets none; one hour covers a working session. */
export const DIRECTION_TOKEN_DEFAULT_MS = 60 * 60 * 1000;

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export type GodActAnswer = {
  status: "proposed" | "applied" | "stale" | "cancelled"; act_id: string; state: GodActState;
  statement?: string; statement_sha256?: string; approver_id?: string | null; entry_seq?: number; approved_by?: string; result?: unknown;
  reason?: string;
};
export type GodActView = {
  act_id: string; state: GodActState; operation: string; rule_codes: string[]; subject_kind: string; subject_id: string; subject_sha256: string;
  statement: string; statement_sha256: string; holder_id: string; holder: string; holder_kind: "person" | "service";
  approver_id: string | null; approver: string | null; directed: boolean; session_id: string | null; unattended: boolean; approved_by: string | null;
  created_at: string; decided_at: string | null; entry_seq: number | null; can_approve: boolean; can_cancel: boolean;
  /** Why approval would make the act stale now, from god_act_stale_reason() (0217, sm2-god-batch DB2-1): null when it is current or
   *  when the act does not wait for this reader. When it is not null, can_approve is false. */
  stale_reason: "statement_stale" | "secret_in_input" | null;
  /** The direction token's state from direction_token_state(), null for an act that carries none (revision v0.26.8). */
  direction_token_state: DirectionTokenState | null;
  /** When a later request used the act, and its use state from god_act_use_state() (state audit of T-GOD02-08, M-1). */
  used_at: string | null; use_state: GodActUseState;
  /** The act's approval state for the reader, from god_act_approval_state(); can_approve is true only for waits (review round 1, M-1). */
  approval_state: GodActApprovalState;
};
/** One direction token as the screens show it (direction_token_json; revision v0.26.8): never its digest. expires_at is the expiry
 *  that counts, at most DIRECTION_TOKEN_MAX_DAYS after the token was made. waiting_acts: beside a token that is not valid, the
 *  proposed acts that carry it (the Organization screen; My account omits them). */
export type DirectionTokenView = {
  token_id: string; identity_id: string; identity_name: string | null; person_id: string; person: string | null; session_id: string;
  created_at: string; expires_at: string; revoked_at: string | null; state: DirectionTokenState;
  waiting_acts?: WaitingAct[];
};
/** A proposed act in a list with the owner's cancel control. holder: in the GOD page's list of the acts whose holding changed. */
export type WaitingAct = { act_id: string; operation: string; subject_kind: string; created_at: string; holder?: string | null };

/** The name of an input that is a whole string of a provider key's shape, at any depth, or null (REQ-GOD-05, REQ-KEY-08; T-GOD02-14).
 *  A best effort: a key inside free text is not found. The declared fields are the database's check (god_secret_fields). A name that is
 *  no plain field name is not given, because it can be the key itself. */
export function keyShapedInput(v: unknown, name = "an input"): string | null {
  if (typeof v === "string") return isKeyShaped(v) ? name : null;
  if (typeof v !== "object" || v === null) return null;
  for (const [k, x] of Object.entries(v)) {
    if (isKeyShaped(k)) return name;
    const found = keyShapedInput(x, Array.isArray(v) || !/^[a-z_][a-z0-9_]{0,62}$/.test(k) ? name : k);
    if (found) return found;
  }
  return null;
}

/** Proposes an act. An input that is a whole provider key is refused here, before the database is called, so nothing keeps it. */
export async function proposeGodAct(db: SupabaseClient, a: { operation: string; ruleCodes: string[]; subjectKind: string; subjectId: string; subjectSha256: string;
  args: Record<string, unknown>; directionToken?: string; sessionId?: string; actorId: string; requestId: string }) {
  const secret = keyShapedInput(a.args);
  if (secret) throw new DomainError("UNPROCESSABLE", `[god:secret_in_input] ${GOD_CODES.secret_in_input.sentence} Detail: ${secret}`);
  return call<GodActAnswer>(db, "propose_god_act", {
    p_operation: a.operation, p_rule_codes: a.ruleCodes, p_subject_kind: a.subjectKind, p_subject_id: a.subjectId, p_subject_sha256: a.subjectSha256,
    p_args: a.args, p_direction_token_sha256: a.directionToken === undefined ? null : directionTokenDigest(a.directionToken),
    p_session_id: a.sessionId ?? null, p_actor: a.actorId, p_request_id: a.requestId });
}

/** The approval names the statement's digest. A stale act is answered 412 `statement_stale`, or `secret_in_input` for an act that was
 *  proposed before migration god_secret_inputs and holds a value that a new act may not hold; the database has
 *  recorded it as stale, so the screen reads that state back. `godAct` names a used GOD act of operation approve_god_act: the
 *  database uses it once for a bearer's approval (revision v0.30, R7; spec REQ-GOD-11). */
export async function approveGodAct(db: SupabaseClient, a: { actId: string; statementSha256: string; actorId: string; requestId: string; godAct?: string }) {
  const r = await call<GodActAnswer>(db, "approve_god_act", { p_act: a.actId, p_statement_sha256: a.statementSha256, p_actor: a.actorId, p_request_id: a.requestId,
    ...(a.godAct !== undefined ? { p_god_act: a.godAct } : {}) });
  const stale = r.reason === "secret_in_input" ? "secret_in_input" : "statement_stale";   // the two answers of god_act_stale_reason()
  if (r.status === "stale") throw new DomainError("STALE", `[god:${stale}] ${GOD_CODES[stale].sentence}`);
  return r;
}

export const cancelGodAct = (db: SupabaseClient, a: { actId: string; actorId: string; requestId: string }) =>
  call<GodActAnswer>(db, "cancel_god_act", { p_act: a.actId, p_actor: a.actorId, p_request_id: a.requestId });

/** A directed agent act's GOD read, delivered at the identity's next request on that act (revision v0.26.3, DEC-370): the database
 *  uses the act once and reads the subject again inside that use. The record comes back only when its digest is the act's subject
 *  digest; a digest that differs is answered `act_not_usable` with nothing returned, and the act stays used. */
export type GodReadAnswer = { status: "read"; act_id: string; kind: string; id: string; record: Record<string, unknown>; sha256: string };
export async function readGodAct(db: SupabaseClient, a: { actId: string; actorId: string }): Promise<GodReadAnswer> {
  const r = await call<GodReadAnswer | { status: "refused"; reason: string }>(db, "use_god_read_act", { p_act: a.actId, p_actor: a.actorId });
  if (r.status !== "read") throw new DomainError("FORBIDDEN", `[god:act_not_usable] ${GOD_CODES.act_not_usable.sentence}`);
  return r;
}

export const godActView = (db: SupabaseClient, a: { actId: string; actorId: string }) =>
  call<GodActView>(db, "god_act_view", { p_act: a.actId, p_actor: a.actorId });

/** The digest a holder names when proposing (spec section 6, REQ-GOD-04): a record's by its id; the installation's for the operation
 *  and its arguments, as the act would name them; a job route's for its path (T-GOD02-04d, revision v0.26.6). Without an operation
 *  the call names three arguments, as before. For queue_inference the answer also has `needs_attestation`: true when the job needs
 *  an attested workstation, so the act names inference:identity_unattested too (T-GOD02-05; ADR-016 point 1a). */
export const godSubjectDigest = (db: SupabaseClient, a: { kind: string; id: string; actorId: string; operation?: string; args?: Record<string, unknown> }) =>
  call<{ subject_kind: string; subject_id: string; subject_sha256: string; needs_attestation?: boolean }>(db, "god_subject_digest", {
    p_kind: a.kind, p_id: a.id, p_actor: a.actorId,
    ...(a.operation !== undefined ? { p_operation: a.operation } : {}), ...(a.args !== undefined ? { p_args: a.args } : {}) });

/** A signed-in person's direction token for one session of an identity (REQ-GOD-09): shown in this answer once (a replayed request
 *  answers without it), stored only as its digest. `godAct` names a used GOD act of operation create_direction_token: the
 *  database uses it once for a bearer's call or an expiry past 90 days (revision v0.30, R7; spec REQ-GOD-11). */
export async function createDirectionToken(db: SupabaseClient, a: { identityId: string; sessionId: string; expiresAt: string; actorId: string; requestId: string; godAct?: string }) {
  const token = newDirectionToken(), digest = directionTokenDigest(token);
  const r = await call<{ status: "created"; token_id: string; identity_id: string; session_id: string; expires_at: string; token_sha256?: string }>(db,
    "create_direction_token", { p_identity: a.identityId, p_session_id: a.sessionId, p_expires_at: a.expiresAt, p_token_sha256: digest,
      p_actor: a.actorId, p_request_id: a.requestId, ...(a.godAct !== undefined ? { p_god_act: a.godAct } : {}) });
  const { token_sha256, ...rest } = r;
  return { ...rest, token: token_sha256 === digest ? token : null };
}

/** The expiry a person names, or the default; a time in the past, or more than DIRECTION_TOKEN_MAX_DAYS ahead, is refused by the
 *  database (`direction_expiry_too_far`; revision v0.26.8). */
export function directionExpiry(v: unknown, now = Date.now()): string {
  if (v === undefined || v === null) return new Date(now + DIRECTION_TOKEN_DEFAULT_MS).toISOString();
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  if (!Number.isFinite(t)) throw new DomainError("UNPROCESSABLE", "expiresAt must be a date and time (ISO 8601)");
  return new Date(t).toISOString();
}
/** The longest a direction token lasts, in milliseconds, for a control that offers an expiry. */
export const DIRECTION_TOKEN_MAX_MS = DIRECTION_TOKEN_MAX_DAYS * 24 * 60 * 60 * 1000;

/** The token's person or the organization owner revokes a direction token (REQ-GOD-09; revision v0.26.8). Anyone else is answered
 *  not found. A token already revoked answers `unchanged`. */
export const revokeDirectionToken = (db: SupabaseClient, a: { tokenId: string; actorId: string; requestId: string }) =>
  call<{ status: "revoked" | "unchanged"; token_id: string; state: "revoked"; revoked_at: string }>(db, "revoke_direction_token",
    { p_token: a.tokenId, p_actor: a.actorId, p_request_id: a.requestId });

/** A person's own direction tokens, for My account (revision v0.26.8). */
export const myDirectionTokens = (db: SupabaseClient, a: { actorId: string }) =>
  call<{ tokens: DirectionTokenView[] }>(db, "my_direction_tokens", { p_actor: a.actorId });

/** The organization owner's correction of a GOD record entry (REQ-GOD-06; revision v0.26.8): one new entry that cites the corrected
 *  entry and carries only the corrected fields and the reason. A field this file does not declare is refused here; the database
 *  checks each field's shape and refuses a value that would clear a column. */
export type GodCorrectionFields = Partial<Record<GodCorrectionField, string | string[]>>;
export function correctionFields(v: unknown): GodCorrectionFields {
  if (v === undefined || v === null) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw new DomainError("UNPROCESSABLE", "fields must be an object of the corrected columns");
  const out: GodCorrectionFields = {};
  for (const [k, x] of Object.entries(v)) {
    if (!(GOD_CORRECTION_FIELDS as readonly string[]).includes(k)) throw new DomainError("UNPROCESSABLE", `fields may name only ${GOD_CORRECTION_FIELDS.join(", ")}`);
    if (typeof x === "string" || (Array.isArray(x) && x.every((c) => typeof c === "string"))) out[k as GodCorrectionField] = x as string | string[];
    else throw new DomainError("UNPROCESSABLE", "each corrected field is text, or the rule codes a list of text; a correction cannot clear a column");
  }
  return out;
}
export const correctGodEntry = (db: SupabaseClient, a: { seq: number; reason: string; fields: GodCorrectionFields; actorId: string; requestId: string }) =>
  call<{ status: "recorded"; entry_seq: number; cites_seq: number; fields: GodCorrectionField[] }>(db, "correct_god_entry",
    { p_seq: a.seq, p_reason: a.reason, p_fields: a.fields, p_actor: a.actorId, p_request_id: a.requestId });

/** The rule codes of an override act (DEC-437). The act always names the chosen rule. record_override's C-06-membership check
 *  refuses a holder that is not a current member of the project. A service identity is a member only when it is a current agent
 *  account (0165), and a person may not be one.
 *  So when the holder is not a current member, the act names C-06-membership too, once (also when the chosen rule is
 *  C-06-membership), and the statement names it. A person's act still waits for its approver. A failed read throws, and then no act
 *  is proposed. The codes are decided here and not in god_subject_digest: that function only computes a subject's digest, the same
 *  for every operation, and the codes are the proposal's input, which propose_god_act checks and the statement names. */
export async function overrideRuleCodes(db: SupabaseClient, a: { projectId: string; rule: OverrideRule; actorId: string }): Promise<string[]> {
  const member = await call<boolean>(db, "is_current_member", { p_project: a.projectId, p_user: a.actorId });
  return member === true || a.rule === "C-06-membership" ? [a.rule] : [a.rule, "C-06-membership"];
}

/** The subject checks of record_override, made before the proposal (sm2-god-batch C-2; REC-AUDIT-006). A subject that is not of the
 *  project answers 404 [sdd:record_missing], and a digest that is not the subject's content digest answers 412
 *  [sdd:subject_changed], as record_override answers at the approval. A revision's content and a delivered version are immutable,
 *  so such an act could never apply and would stay proposed until its holder cancels it. The check runs only for a current GOD
 *  holder, whom record_override lets read any project's subject (C-06-membership set aside, DEC-437); for anyone else
 *  proposeGodAct refuses with its own code, and nothing about the subject is disclosed (DEC-160). */
async function overrideSubjectCheck(db: SupabaseClient, a: { projectId: string; subjectKind: SubjectKind; subjectId: string; subjectSha256: string; actorId: string }) {
  if ((await call<boolean>(db, "is_current_god", { p_user: a.actorId })) !== true) return;
  const { data, error } = await db.from(a.subjectKind === "revision" ? "package_revisions" : "submissions").select("project_id, content_sha256")
    .eq("id", a.subjectId).maybeSingle();
  if (error) throw fromPostgres(error);
  if (!data || data.project_id !== a.projectId) throw new DomainError("NOT_FOUND", "[sdd:record_missing] The record named does not exist.");
  if (data.content_sha256 !== a.subjectSha256) {
    throw new DomainError("STALE", "[sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: subject digest does not match");
  }
}

/** An override of a process rule on one exact revision or delivered version, proposed as a GOD act (REQ-J05-04; revision v0.26.5;
 *  T-GOD02-04a review round 1, H1): the operation record_override on the project, the rule overridden as the act's rule code, the
 *  subject record, its digest and the rationale as the inputs. The answer is the proposal with the statement; the act's approver
 *  approves it naming the statement's digest (approveGodAct), and only then is the override recorded. */
export async function proposeOverride(db: SupabaseClient, a: { projectId: string; rule: OverrideRule; subjectKind: SubjectKind; subjectId: string;
  subjectSha256: string; rationale: string; actorId: string; requestId: string }) {
  await overrideSubjectCheck(db, a);
  const project = await godSubjectDigest(db, { kind: "projects", id: a.projectId, actorId: a.actorId });
  return proposeGodAct(db, { operation: "record_override", ruleCodes: await overrideRuleCodes(db, a), subjectKind: "projects", subjectId: a.projectId,
    subjectSha256: project.subject_sha256, actorId: a.actorId, requestId: a.requestId,
    args: { p_rule: a.rule, p_subject_kind: a.subjectKind, p_subject_id: a.subjectId, p_subject_sha256: a.subjectSha256, p_rationale: a.rationale } });
}
