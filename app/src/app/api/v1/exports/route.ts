// POST /api/v1/exports {kind, scope:{revisionId, taskIds?} | {projectId} | {revisionId} or {submissionId}, requestId} (architecture §3).
// task-bundle: any member, approved revision only · project-archive: current approver only (404 a non-member, as for an unknown project, DEC-160; 403 a member, U-04).
// While the module is not entitled, the organization owner exports the project-archive of each project, member or not (REQ-ENT-05, DEC-593; T-ENT01-06).
// review-bundle (DEC-314, Q7; REQ-TEAM-05): the exact revision or delivery version, current approver of a one-person package only.
// The response is the identified export: manifest + files, readable with generic tools; a download header is set. Every manifest
// records the GOD record's head; the complete archive's also the check of the chain against the anchor read outside the database
// (T-GOD02-06, migration 0149). The archive's right (the project's current approver) is checked before that anchor is read, so a
// refused caller causes no read of the store (security review S2); the newest backup is kept for 60 s, and the manifest names the
// backup the check used.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { exportProjectArchive, exportReviewBundle, exportTaskBundle, requireKind } from "@/domain/exports";
import { requireUuid } from "@/domain/membership";
import { supabaseOrigin } from "@/config/installation";
import { mirrorConfigured, vercelBlobExportStore } from "@/db/mirrorStores";
import { installationIdentity, godAnchor, requireArchiveRight } from "@/ops/godRecord";
import { actor, handle, json } from "../../_lib";
export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const kind = requireKind(b.kind);
  const scope = (b.scope ?? {}) as Record<string, unknown>; const requestId = requireUuid(b.requestId, "requestId");
  const r = kind === "task-bundle"
    ? await exportTaskBundle(transitionClient(), { revisionId: requireUuid(scope.revisionId, "scope.revisionId"), taskIds: Array.isArray(scope.taskIds) ? (scope.taskIds as string[]) : null, actorId, requestId })
    : kind === "review-bundle" ? await reviewBundle(scope, actorId, requestId)
    : await projectArchive(requireUuid(scope.projectId, "scope.projectId"), actorId, requestId);
  if (!r.manifest) throw new DomainError("UNPROCESSABLE", "export produced no manifest");
  return NextResponse.json(r, { status: 201, headers: { "content-disposition": `attachment; filename="${kind}-${r.export_id}.json"`, "cache-control": "no-store" } });
});
/** The complete archive: the caller's right first, then the GOD record check's argument (REQ-GOD-07; migration 0149; S2): the anchor
 *  (the newest backup's head, or a confirmed restore entry's; none without the Blob token), every backup held against the record and
 *  the warnings, which the manifest's check records (review round 2, M-A). */
async function projectArchive(projectId: string, actorId: string, requestId: string) {
  const db = transitionClient();
  await requireArchiveRight(db, { projectId, actorId });
  const configured = mirrorConfigured();
  const godAnchorRead = await godAnchor(db, configured ? vercelBlobExportStore() : null, configured ? installationIdentity(supabaseOrigin()) : null, { cached: true });
  return exportProjectArchive(db, { projectId, actorId, requestId, godAnchor: godAnchorRead });
}
/** The review bundle's subject: exactly one of scope.revisionId (a revision in any status) and scope.submissionId (a delivery version). */
function reviewBundle(scope: Record<string, unknown>, actorId: string, requestId: string) {
  if ((scope.revisionId === undefined) === (scope.submissionId === undefined)) throw new DomainError("UNPROCESSABLE", "scope names exactly one of revisionId and submissionId");
  return scope.revisionId !== undefined
    ? exportReviewBundle(transitionClient(), { subjectKind: "revision", subjectId: requireUuid(scope.revisionId, "scope.revisionId"), actorId, requestId })
    : exportReviewBundle(transitionClient(), { subjectKind: "delivery", subjectId: requireUuid(scope.submissionId, "scope.submissionId"), actorId, requestId });
}
