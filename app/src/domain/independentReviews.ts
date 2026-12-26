// The independent review (spec §23 REQ-TEAM-05, AC-81; ADR-013 point 5; migration 0123): the approver of a one-person package records
// that an agent or a person other than themselves reviewed the exact subject, with the report uploaded through the existing stage and
// bind. Every check is record_independent_review's, in ADR-013's order: this module only shapes the request, so an empty field reaches
// the function and is refused there `[team:independent_review_incomplete]` after the authority checks, never before them.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromPostgres } from "./errors";
import { requireUuid } from "./membership";
import type { SubjectKind } from "./valueSets";

export type { SubjectKind };
export const REVIEWER_KINDS = ["agent", "person"] as const;
export const IDENTITY_MAX = 300;
export const EXAMINED_MAX = 4000;

/** A record as revision_view and delivery_view list it (0123). `counts` is the answer of independent_review_ok, which the gate reads
 *  (0270, DEC-416): true for the one review that the gate counts. */
export type IndependentReview = { id: string; kind: "agent" | "person"; identity: string; examined: string; report_sha256: string; subject_sha256: string; recorded_by: string; recorded_at: string; counts: boolean };

const text = (v: unknown) => (typeof v === "string" ? v : null);
const uuidOrNull = (v: unknown) => (typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : null);

/** The body {subjectSha256, reviewerKind, identity, examined, uploadId, requestId}; a missing or malformed field passes as null. */
export function parseIndependentReview(b: Record<string, unknown>) {
  return { subjectSha256: text(b.subjectSha256), reviewerKind: text(b.reviewerKind), identity: text(b.identity), examined: text(b.examined),
    uploadId: uuidOrNull(b.uploadId), requestId: requireUuid(b.requestId, "requestId") };
}

export async function recordIndependentReview(db: SupabaseClient, a: { kind: SubjectKind; subjectId: string; actorId: string } & ReturnType<typeof parseIndependentReview>) {
  const { data, error } = await db.rpc("record_independent_review", { p_kind: a.kind, p_subject: requireUuid(a.subjectId, "subject"), p_subject_sha256: a.subjectSha256,
    p_reviewer_kind: a.reviewerKind, p_identity: a.identity, p_examined: a.examined, p_upload: a.uploadId, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "recorded"; independent_review_id: string; report_sha256: string; recorded_at: string };
}
