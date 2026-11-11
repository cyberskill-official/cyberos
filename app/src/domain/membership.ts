// Admission, project creation, approver appointment, membership (spec §2 matrix; REQ-ACC-02..04; AC-03).
// Every write is a transition function; this module carries no authority.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function requireUuid(v: unknown, name: string): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new DomainError("UNPROCESSABLE", `${name} must be a UUID`);
  return v;
}
export function requireText(v: unknown, name: string, max = 200): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new DomainError("UNPROCESSABLE", `${name} must be non-empty text (≤ ${max})`);
  return v.trim();
}

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

export const admitUser = (db: SupabaseClient, a: { userId: string; email: string; actorId: string; requestId: string }) =>
  call<{ status: "admitted"; user_id: string }>(db, "admit_user", { p_user: a.userId, p_email: a.email, p_actor: a.actorId, p_request_id: a.requestId });

// First owner without SQL (REQ-DIST-07, AC-DIST-08; ADR-009 Decision 4; migration 0094): called by the sign-in callback as the
// service role. Admits the configured email's first verified sign-in as S while the installation has none, recording the decision;
// every other call is refused with a reason and records nothing.
export type FirstOwnerRefusal = "closed" | "not-configured" | "misconfigured" | "not-a-person" | "unverified" | "other-identity" | "other-email" | "no-user-row";
export type FirstOwnerResult =
  | { status: "admitted"; user_id: string; decision_id: string; method: "first-owner"; decided_at: string }
  | { status: "refused"; reason: FirstOwnerRefusal };
/** `configuredEmail` is the installation configuration's FIRST_OWNER_EMAIL (config/installation.ts), or null when it is not set. */
export const firstOwner = (db: SupabaseClient, a: { userId: string; requestId: string; configuredEmail: string | null }) =>
  call<FirstOwnerResult>(db, "first_owner", { p_actor: a.userId, p_request_id: a.requestId, p_configured_email: a.configuredEmail });

// Later organization admins (REQ-DIST-07 "later owners are appointed only through the GUI by S"; REC-AUDIT-005 db-gates-1#11;
// migration 0109): S appoints an admitted user as S or ends a current S's role; the last current S cannot be ended.
export const appointOrgAdmin = (db: SupabaseClient, a: { userId: string; actorId: string; requestId: string }) =>
  call<{ status: "appointed" | "unchanged"; user_id: string; org_admin_id?: string }>(db, "appoint_org_admin", { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });
export const endOrgAdmin = (db: SupabaseClient, a: { userId: string; actorId: string; requestId: string }) =>
  call<{ status: "ended" | "unchanged"; user_id: string }>(db, "end_org_admin", { p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const createProject = (db: SupabaseClient, a: { name: string; approverId: string; actorId: string; requestId: string }) =>
  call<{ status: "created"; project_id: string; approver_id: string }>(db, "create_project", { p_name: a.name, p_approver: a.approverId, p_actor: a.actorId, p_request_id: a.requestId });

export const appointApprover = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "appointed" | "unchanged"; project_id: string; approver_id: string; previous_approver_id?: string }>(db, "appoint_approver", { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const addMember = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "added" | "unchanged" }>(db, "add_member", { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

export const removeMember = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "removed" | "unchanged" }>(db, "remove_member", { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });

// Evidence reviewer (E) designation — made and changed only by S, with effective-time history (REQ-ACC-07, DEC-073; T-EVID01-05).
export type EvidenceReviewer = { user_id: string; email: string; since: string; designated_by: string } | null;
export const designateEvidenceReviewer = (db: SupabaseClient, a: { projectId: string; userId: string; actorId: string; requestId: string }) =>
  call<{ status: "designated" | "unchanged"; project_id: string; evidence_reviewer_id: string; previous_evidence_reviewer_id?: string | null }>(db, "designate_evidence_reviewer",
    { p_project: a.projectId, p_user: a.userId, p_actor: a.actorId, p_request_id: a.requestId });
export const evidenceReviewerHistory = (db: SupabaseClient, projectId: string, actorId: string) =>
  call<{ current: EvidenceReviewer; history: Array<{ user_id: string; email: string; effective_from: string; effective_to: string | null; designated_by: string; ended_by: string | null }> }>(
    db, "evidence_reviewer_history", { p_project: projectId, p_actor: actorId });
