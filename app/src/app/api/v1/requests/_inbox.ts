// The approval inbox on the server (T-AGT01-02; spec SPEC v0.23 §31 REQ-INB-01 to REQ-INB-04, SPEC v0.28 REQ-INB-02 and
// REQ-INB-04; ADR-019 points 2, 3 and 6; migration approval_inbox). Every check is the database function's: who_grants names the
// one person who grants or declines, grant_request and decline_request refuse anyone else and every bearer, and a request whose
// subject changed, or whose raiser no longer passes the checks of a new request, is stale. A request whose GOD act nobody can approve now is
// stale too, but it still takes a decline and a withdrawal. This file only shapes the calls. It is in the dangerous set (governed_paths.py GRANT_ROUTES), as each route of this folder is: it holds the calls
// of grant_request and decline_request. Security-sensitive (access rules).
import type { SupabaseClient } from "@supabase/supabase-js";
import { AGENT_CODES, type GrantDecision, type RequestKind, type RequestState, type StaleCode } from "@/domain/agents";
import { DomainError, fromPostgres } from "@/domain/errors";

/** One request as its raiser and the person who grants it read it (request_json). `state` is the derived state
 *  (request_state): a pending request whose subject changed, whose raiser no longer passes the checks, or whose gate
 *  refuses its subject because the subject is no longer the newest, or whose GOD act nobody can approve now, reads `stale`, and
 *  `stale_code` says why. In the last case the request can wait again. `granter` is who_grants's answer, null when no one grants it now (no current approver, for example). */
export type ApprovalRequest = {
  id: string; kind: RequestKind; project_id: string | null; subject: Record<string, unknown>; subject_sha256: string;
  package_id: string | null; delivery_id: string | null;
  reason: string; if_granted: string; if_declined: string; raised_by: string; raised_by_name: string | null; raised_at: string;
  state: RequestState;
  /** Why the request is stale, else null (STALE_CODES). */
  stale_code: StaleCode | null;
  closed_at: string | null; granter: string | null;
  /** person is the person the grant is recorded for; holder_id the GOD holder who granted it for S, else null (D-083). */
  grants: { id: string; decision: GrantDecision; person: string; holder_id: string | null; at: string; corrects: string | null }[];
  /** Only in the inbox: true when the reader is a current GOD holder who sees the request because S grants it (D-083). The reader
   *  grants it for S, or makes the gate's own act for S, and does not decline it. */
  as_holder?: boolean;
  /** Only in the inbox, beside as_holder (request_holder_may_grant, the rule that the guard of the grant reads): false only when S
   *  raised the request and its kind has no act of its own. It does not say that a direct grant succeeds: a gate kind is granted on
   *  its own screen, an agent holder grants by a GOD act, and the state must be pending. */
  holder_may_grant?: boolean;
};
/** The inbox (the requests who_grants names the actor for, and for a current GOD holder the requests S grants other than a GOD act
 *  request) and the requests the actor raised. */
export type RequestsView = { inbox: ApprovalRequest[]; raised: ApprovalRequest[] };
type Answer = { status: string; request: ApprovalRequest; reason?: string; grant_id?: string; made_stale?: number };

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
/** A status-form refusal of a stale request: the database keeps the request marked stale and answers it; the route answers 412. */
function refusedIfStale(r: Answer): Answer {
  if (r.status === "refused" && r.reason === "agent:request_stale") {
    throw new DomainError("STALE", `[agent:request_stale] ${AGENT_CODES.request_stale}`);
  }
  return r;
}

export const requestsView = (db: SupabaseClient, a: { actorId: string }) =>
  call<RequestsView>(db, "requests_view", { p_actor: a.actorId });

export async function requestView(db: SupabaseClient, a: { requestId: string; actorId: string }): Promise<ApprovalRequest> {
  const r = await call<ApprovalRequest | null>(db, "request_view", { p_request: a.requestId, p_actor: a.actorId });
  if (!r) throw new DomainError("NOT_FOUND");   // not a party of the request, or no such request: the same answer (DEC-160)
  return r;
}

export const raiseRequest = (db: SupabaseClient, a: { kind: string; projectId: string | null; subject: unknown; reason: string;
  ifGranted: string; ifDeclined: string; actorId: string; requestId: string }) =>
  call<Answer>(db, "raise_request", { p_kind: a.kind, p_project: a.projectId, p_subject: a.subject, p_reason: a.reason,
    p_if_granted: a.ifGranted, p_if_declined: a.ifDeclined, p_actor: a.actorId, p_request_id: a.requestId });

export const withdrawRequest = (db: SupabaseClient, a: { requestId: string; actorId: string; idempotencyKey: string }) =>
  call<Answer>(db, "withdraw_request", { p_request: a.requestId, p_actor: a.actorId, p_request_id: a.idempotencyKey });

/** An approval (REQ-CH-06): its route is marked in modules.ts, so the reader refuses any bearer before this runs. */
export const grantRequest = async (db: SupabaseClient, a: { requestId: string; actorId: string; idempotencyKey: string }) =>
  refusedIfStale(await call<Answer>(db, "grant_request", { p_request: a.requestId, p_actor: a.actorId, p_request_id: a.idempotencyKey }));

/** An approval (REQ-CH-06), as grantRequest. A request of an act kind is declined here too; its grant is the act's own. */
export const declineRequest = async (db: SupabaseClient, a: { requestId: string; actorId: string; idempotencyKey: string }) =>
  refusedIfStale(await call<Answer>(db, "decline_request", { p_request: a.requestId, p_actor: a.actorId, p_request_id: a.idempotencyKey }));
