// POST /api/v1/packages/:id/progress {revisionId?, taskRef?, status, note?, requestId} — members; never changes scope or authorization.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { isProgressStatus, PROGRESS_STATUSES, reportProgress } from "@/domain/packages";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ packageId: string }> }) => handle(req, async () => {
  const { packageId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  if (!isProgressStatus(b.status)) throw new DomainError("UNPROCESSABLE", `[sdd:input_shape] status must be one of ${PROGRESS_STATUSES.join(", ")}`);
  return NextResponse.json(await reportProgress(transitionClient(), { packageId, revisionId: b.revisionId == null ? null : requireUuid(b.revisionId, "revisionId"), taskRef: typeof b.taskRef === "string" ? b.taskRef : null, status: b.status, note: typeof b.note === "string" ? b.note : null, actorId, requestId: requireUuid(b.requestId, "requestId") }), { status: 201 });
});
