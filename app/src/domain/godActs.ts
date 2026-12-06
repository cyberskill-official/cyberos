// The GOD act on the server (T-GOD02-03; spec SPEC v0.18 §26 REQ-GOD-04, REQ-GOD-05, REQ-GOD-09; ADR-016 point 3; migration 0148).
// A current holder proposes an act; the database builds the statement of the risks from the declared texts (god.ts) and keeps it
// with its digest; the act's approver approves it by naming that digest, or cancels it. An agent not marked unattended carries a
// direction token a signed-in person made for its session; an agent marked unattended is applied at proposal under the standing
// statement. Every check is the database function's; this file shapes the calls and makes the direction token, which, like a
// service credential, is shown once and stored only as its SHA-256. Server-only (node:crypto): god.ts stays importable by screens.
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import { DIRECTION_TOKEN_PREFIX, GOD_CODES, type GodActState, type OverrideRule } from "./god";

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
};

export function proposeGodAct(db: SupabaseClient, a: { operation: string; ruleCodes: string[]; subjectKind: string; subjectId: string; subjectSha256: string;
  args: Record<string, unknown>; directionToken?: string; sessionId?: string; actorId: string; requestId: string }) {
  return call<GodActAnswer>(db, "propose_god_act", {
    p_operation: a.operation, p_rule_codes: a.ruleCodes, p_subject_kind: a.subjectKind, p_subject_id: a.subjectId, p_subject_sha256: a.subjectSha256,
    p_args: a.args, p_direction_token_sha256: a.directionToken === undefined ? null : directionTokenDigest(a.directionToken),
    p_session_id: a.sessionId ?? null, p_actor: a.actorId, p_request_id: a.requestId });
}

/** The approval names the statement's digest. A stale act is answered 412 `statement_stale`, naming its state; the database has
 *  recorded it as stale, so the screen reads that state back. */
export async function approveGodAct(db: SupabaseClient, a: { actId: string; statementSha256: string; actorId: string; requestId: string }) {
  const r = await call<GodActAnswer>(db, "approve_god_act", { p_act: a.actId, p_statement_sha256: a.statementSha256, p_actor: a.actorId, p_request_id: a.requestId });
  if (r.status === "stale") throw new DomainError("STALE", `[god:statement_stale] ${GOD_CODES.statement_stale.sentence}`);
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
 *  answers without it), stored only as its digest. */
export async function createDirectionToken(db: SupabaseClient, a: { identityId: string; sessionId: string; expiresAt: string; actorId: string; requestId: string }) {
  const token = newDirectionToken(), digest = directionTokenDigest(token);
  const r = await call<{ status: "created"; token_id: string; identity_id: string; session_id: string; expires_at: string; token_sha256?: string }>(db,
    "create_direction_token", { p_identity: a.identityId, p_session_id: a.sessionId, p_expires_at: a.expiresAt, p_token_sha256: digest,
      p_actor: a.actorId, p_request_id: a.requestId });
  const { token_sha256, ...rest } = r;
  return { ...rest, token: token_sha256 === digest ? token : null };
}

/** The expiry a person names, or the default; a time in the past is refused by the database. */
export function directionExpiry(v: unknown, now = Date.now()): string {
  if (v === undefined || v === null) return new Date(now + DIRECTION_TOKEN_DEFAULT_MS).toISOString();
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  if (!Number.isFinite(t)) throw new DomainError("UNPROCESSABLE", "expiresAt must be a date and time (ISO 8601)");
  return new Date(t).toISOString();
}

/** An override of a process rule on one exact revision or delivered version, proposed as a GOD act (REQ-J05-04; revision v0.26.5;
 *  T-GOD02-04a review round 1, H1): the operation record_override on the project, the rule overridden as the act's rule code, the
 *  subject record, its digest and the rationale as the inputs. The answer is the proposal with the statement; the act's approver
 *  approves it naming the statement's digest (approveGodAct), and only then is the override recorded. */
export async function proposeOverride(db: SupabaseClient, a: { projectId: string; rule: OverrideRule; subjectKind: "revision" | "delivery"; subjectId: string;
  subjectSha256: string; rationale: string; actorId: string; requestId: string }) {
  const project = await godSubjectDigest(db, { kind: "projects", id: a.projectId, actorId: a.actorId });
  return proposeGodAct(db, { operation: "record_override", ruleCodes: [a.rule], subjectKind: "projects", subjectId: a.projectId,
    subjectSha256: project.subject_sha256, actorId: a.actorId, requestId: a.requestId,
    args: { p_rule: a.rule, p_subject_kind: a.subjectKind, p_subject_id: a.subjectId, p_subject_sha256: a.subjectSha256, p_rationale: a.rationale } });
}
