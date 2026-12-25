// Packages, immutable revisions, contributions, exact-subject review, Gate 1, authorization, progress
// (spec §6; C-09/C-11/C-13/C-14; AC-09..14, AC-18). Every write is a transition function.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "./errors";
import type { AuthorizationState, ContributionKind } from "./valueSets";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
const SHA = /^[0-9a-f]{64}$/;
export function requireSha(v: unknown, name = "subjectSha256"): string {
  if (typeof v !== "string" || !SHA.test(v)) throw new DomainError("UNPROCESSABLE", `${name} must be a 64-hex sha256`);
  return v;
}
export type RevisionContent = { spec_set: unknown; criteria: Array<{ id: string; text: string; check?: string }>; plan: unknown; tasks: unknown[]; policy_version: string; adr_refs?: string[]; open_inputs?: Array<{ id: string; owner?: string }>; capabilities?: Array<string | { id: string; title?: string }> };   // capabilities: T-GUI04-04 (AC-30)
export function requireContent(v: unknown): RevisionContent {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new DomainError("UNPROCESSABLE", "content must be an object");
  return v as RevisionContent;
}

export const createPackage = (db: SupabaseClient, a: { projectId: string; title: string; actorId: string; requestId: string }) =>
  call<{ status: "created"; package_id: string }>(db, "create_package", { p_project: a.projectId, p_title: a.title, p_actor: a.actorId, p_request_id: a.requestId });
export const createRevision = (db: SupabaseClient, a: { packageId: string; predecessorId: string | null; content: RevisionContent; actorId: string; requestId: string }) =>
  call<{ status: "created"; revision_id: string; rev: number; content_sha256: string }>(db, "create_revision", { p_package: a.packageId, p_predecessor: a.predecessorId, p_content: a.content, p_actor: a.actorId, p_request_id: a.requestId });
export const declareContribution = (db: SupabaseClient, a: { revisionId: string; humanId: string; kind: ContributionKind; agentLabel: string | null; actorId: string; requestId: string }) =>
  call<{ status: "declared"; contribution_id: string }>(db, "declare_contribution", { p_revision: a.revisionId, p_human: a.humanId, p_kind: a.kind, p_agent_label: a.agentLabel, p_actor: a.actorId, p_request_id: a.requestId });
export const markReady = (db: SupabaseClient, a: { revisionId: string; subjectSha256: string; actorId: string; requestId: string }) =>
  call<{ status: "ready" | "blocked" | "unchanged"; blockers?: string[]; content_sha256?: string }>(db, "mark_ready", { p_revision: a.revisionId, p_subject_sha256: a.subjectSha256, p_actor: a.actorId, p_request_id: a.requestId });
export const recordReview = (db: SupabaseClient, a: { revisionId: string; subjectSha256: string; examined: string; findings: unknown[]; blocking: number; actorId: string; requestId: string }) =>
  call<{ status: "reviewed"; review_id: string; blocking_count: number }>(db, "record_review", { p_revision: a.revisionId, p_subject_sha256: a.subjectSha256, p_examined: a.examined, p_findings: a.findings, p_blocking: a.blocking, p_actor: a.actorId, p_request_id: a.requestId });
// A Gate 1 or Gate 2 decision's rationale (REQ-J03-07, AC-50): one line, optional at the API, required by the GUI (T-PILOT01-03).
export function optionalRationale(v: unknown): string | null {
  if (v == null || (typeof v === "string" && !v.trim())) return null;
  if (typeof v !== "string" || /[\r\n]/.test(v) || v.trim().length > 500) throw new DomainError("UNPROCESSABLE", "rationale must be one line of text (≤ 500)");
  return v.trim();
}
// a finding of a Gate 1 review is resolved by its raiser or the approver, once (REQ-J03-06, migration 0083)
export const resolveReviewFinding = (db: SupabaseClient, a: { reviewId: string; seq: number; resolution: string; actorId: string; requestId: string }) =>
  call<{ status: "resolved"; resolution_id: string; review_id: string; seq: number }>(db, "resolve_review_finding",
    { p_review: a.reviewId, p_seq: a.seq, p_resolution: a.resolution, p_actor: a.actorId, p_request_id: a.requestId });
export const gate1Approve = (db: SupabaseClient, a: { revisionId: string; subjectSha256: string; actorId: string; requestId: string; overrideId?: string | null; rationale?: string | null }) =>
  call<{ status: "approved" | "already_decided"; decision_id: string; revision_id?: string; subject_sha256?: string; superseded_revision_id?: string | null; verdict?: string; actor_id?: string; decided_at?: string; override_id?: string | null; override_rule?: string | null }>(db, "gate1_approve",
    { p_revision: a.revisionId, p_subject_sha256: a.subjectSha256, p_actor: a.actorId, p_request_id: a.requestId, p_override: a.overrideId ?? null, p_rationale: a.rationale ?? null });   // p_override: a recorded GOD override on this exact digest (T-GOD-02)
export const setAuthorization = (db: SupabaseClient, a: { packageId: string; state: AuthorizationState; reason: string | null; actorId: string; requestId: string }) =>
  call<{ status: "active" | "paused" }>(db, "set_authorization", { p_package: a.packageId, p_state: a.state, p_reason: a.reason, p_actor: a.actorId, p_request_id: a.requestId });
/** The progress statuses, declared once for the app: the route validates against this list and the package screen offers it.
 *  The database declares the same set in progress_reports_status_check; tests/value_sets.test.ts pins the two (DEC-248 clause 1). */
export const PROGRESS_STATUSES = ["not started", "in progress", "blocked", "reported complete"] as const;
export type ProgressStatus = (typeof PROGRESS_STATUSES)[number];
export const isProgressStatus = (v: unknown): v is ProgressStatus => (PROGRESS_STATUSES as readonly unknown[]).includes(v);
export const reportProgress = (db: SupabaseClient, a: { packageId: string; revisionId: string | null; taskRef: string | null; status: ProgressStatus; note: string | null; actorId: string; requestId: string }) =>
  call<{ status: "reported"; report_id: string }>(db, "report_progress", { p_package: a.packageId, p_revision: a.revisionId, p_task_ref: a.taskRef, p_status: a.status, p_note: a.note, p_actor: a.actorId, p_request_id: a.requestId });
