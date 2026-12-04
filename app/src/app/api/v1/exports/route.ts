// POST /api/v1/exports {kind, scope:{revisionId, taskIds?} | {projectId} | {revisionId} or {submissionId}, requestId} (architecture §3).
// task-bundle: any member, approved revision only · project-archive: current approver only (404 a non-member, as for an unknown project, DEC-160; 403 a member, U-04).
// review-bundle (DEC-314, Q7; REQ-TEAM-05): the exact revision or delivery version, current approver of a one-person package only.
// The response is the identified export: manifest + files, readable with generic tools; a download header is set.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { exportProjectArchive, exportReviewBundle, exportTaskBundle, requireKind } from "@/domain/exports";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../_lib";
export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const kind = requireKind(b.kind);
  const scope = (b.scope ?? {}) as Record<string, unknown>; const requestId = requireUuid(b.requestId, "requestId");
  const r = kind === "task-bundle"
    ? await exportTaskBundle(transitionClient(), { revisionId: requireUuid(scope.revisionId, "scope.revisionId"), taskIds: Array.isArray(scope.taskIds) ? (scope.taskIds as string[]) : null, actorId, requestId })
    : kind === "review-bundle" ? await reviewBundle(scope, actorId, requestId)
    : await exportProjectArchive(transitionClient(), { projectId: requireUuid(scope.projectId, "scope.projectId"), actorId, requestId });
  if (!r.manifest) throw new DomainError("UNPROCESSABLE", "export produced no manifest");
  return NextResponse.json(r, { status: 201, headers: { "content-disposition": `attachment; filename="${kind}-${r.export_id}.json"`, "cache-control": "no-store" } });
});
/** The review bundle's subject: exactly one of scope.revisionId (a revision in any status) and scope.submissionId (a delivery version). */
function reviewBundle(scope: Record<string, unknown>, actorId: string, requestId: string) {
  if ((scope.revisionId === undefined) === (scope.submissionId === undefined)) throw new DomainError("UNPROCESSABLE", "scope names exactly one of revisionId and submissionId");
  return scope.revisionId !== undefined
    ? exportReviewBundle(transitionClient(), { subjectKind: "revision", subjectId: requireUuid(scope.revisionId, "scope.revisionId"), actorId, requestId })
    : exportReviewBundle(transitionClient(), { subjectKind: "delivery", subjectId: requireUuid(scope.submissionId, "scope.submissionId"), actorId, requestId });
}
