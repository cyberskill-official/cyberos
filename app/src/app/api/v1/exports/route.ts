// POST /api/v1/exports {kind, scope:{revisionId, taskIds?} | {projectId} | {revisionId} or {submissionId}, requestId} (architecture §3).
// task-bundle: any member, approved revision only · project-archive: current approver only (404 a non-member, as for an unknown project, DEC-160; 403 a member, U-04).
// While the module is not entitled, the organization owner exports the project-archive of each project, member or not (REQ-ENT-05, DEC-593; T-ENT01-06).
// For a project that the owner is not a member of, the POST, the GET of the pages and POST /api/v1/objects/:sha/access need the browser session:
// any other channel gets 403 `channel:approval_needs_session` (DEC-618; T-V048-01 item J). The database decides it.
// {kind: "project-archive", saved: exportId, requestId} records that the browser saved the file of an export of this person (T-ENT01-07).
// review-bundle (DEC-314, Q7; REQ-TEAM-05): the exact revision or delivery version, current approver of a one-person package only.
// The response is the identified export: manifest + files, readable with generic tools; a download header is set. The complete archive can
// be larger than one answer (4.5 MB), so its response is the first page, and GET ?exportId=&from= gives the next ones (T-ENT01-07). Every manifest
// records the GOD record's head; the complete archive's also the check of the chain against the anchor read outside the database
// (T-GOD02-06, migration 0149). The archive's right (the project's current approver) is checked before that anchor is read, so a
// refused caller causes no read of the store (security review S2); the newest backup is kept for 60 s, and the manifest names the
// backup the check used.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { absentObjects, archivePage, exportProjectArchive, exportReviewBundle, exportTaskBundle, recordArchiveSaved, requireKind } from "@/domain/exports";
import { requireUuid } from "@/domain/membership";
import { supabaseOrigin } from "@/config/installation";
import { mirrorConfigured, vercelBlobExportStore } from "@/db/mirrorStores";
import { installationIdentity, godAnchor, requireArchiveRight } from "@/ops/godRecord";
import { actor, handle, json } from "../../_lib";
export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const kind = requireKind(b.kind);
  const scope = (b.scope ?? {}) as Record<string, unknown>; const requestId = requireUuid(b.requestId, "requestId");
  if (kind === "project-archive") {
    if (b.saved !== undefined) return NextResponse.json(await recordArchiveSaved(transitionClient(), { exportId: requireUuid(b.saved, "saved"), actorId, requestId }), { headers: { "cache-control": "no-store" } });
    const page = await projectArchive(requireUuid(scope.projectId, "scope.projectId"), actorId, requestId);
    return NextResponse.json(page, { status: 201, headers: { "cache-control": "no-store" } });
  }
  const r = kind === "task-bundle"
    ? await exportTaskBundle(transitionClient(), { revisionId: requireUuid(scope.revisionId, "scope.revisionId"), taskIds: Array.isArray(scope.taskIds) ? (scope.taskIds as string[]) : null, actorId, requestId })
    : await reviewBundle(scope, actorId, requestId);
  if (!r.manifest) throw new DomainError("UNPROCESSABLE", "export produced no manifest");
  return NextResponse.json(r, { status: 201, headers: { "content-disposition": `attachment; filename="${kind}-${r.export_id}.json"`, "cache-control": "no-store" } });
});
/** The next page of a complete archive that a POST made: GET /api/v1/exports?exportId=&from= (T-ENT01-07). The database checks the right to
 *  the archive for each page, as for the export. */
export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const p = new URL(req.url).searchParams; const from = p.get("from") ?? "0";
  if (!/^\d{1,9}$/.test(from)) throw new DomainError("UNPROCESSABLE", "from is the number of the first part");
  return NextResponse.json(await archivePage(transitionClient(), { exportId: requireUuid(p.get("exportId"), "exportId"), actorId, from: Number(from) }), { headers: { "cache-control": "no-store" } });
});
/** The complete archive: the caller's right first, then the GOD record check's argument (REQ-GOD-07; migration 0149; S2): the anchor
 *  (the newest backup's head, or a confirmed restore entry's; none without the Blob token), every backup held against the record and
 *  the warnings, which the manifest's check records (review round 2, M-A). */
async function projectArchive(projectId: string, actorId: string, requestId: string) {
  const db = transitionClient();
  await requireArchiveRight(db, { projectId, actorId });
  const configured = mirrorConfigured();
  const godAnchorRead = await godAnchor(db, configured ? vercelBlobExportStore() : null, configured ? installationIdentity(supabaseOrigin()) : null, { cached: true });
  const made = await exportProjectArchive(db, { projectId, actorId, requestId, godAnchor: godAnchorRead, absent: await absentObjects(db, projectId, actorId), brief: true });
  return archivePage(db, { exportId: made.export_id, actorId, from: 0 });
}
/** The review bundle's subject: exactly one of scope.revisionId (a revision in any status) and scope.submissionId (a delivery version). */
function reviewBundle(scope: Record<string, unknown>, actorId: string, requestId: string) {
  if ((scope.revisionId === undefined) === (scope.submissionId === undefined)) throw new DomainError("UNPROCESSABLE", "scope names exactly one of revisionId and submissionId");
  return scope.revisionId !== undefined
    ? exportReviewBundle(transitionClient(), { subjectKind: "revision", subjectId: requireUuid(scope.revisionId, "scope.revisionId"), actorId, requestId })
    : exportReviewBundle(transitionClient(), { subjectKind: "delivery", subjectId: requireUuid(scope.submissionId, "scope.submissionId"), actorId, requestId });
}
