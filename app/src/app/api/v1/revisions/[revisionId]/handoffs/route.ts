// POST /api/v1/revisions/:id/handoffs {taskIds[], baseRef, patchRef?, fromAgent?, toAgent?, previousId?, requestId} — a member hands
// off authorized work on the current approved revision as ordinary files (T-AIPORT01-01; REQ-HND-01/03; AC-26). 201 · 401 · 403
// non-member · 404 · 412 not the current approved revision or digest changed · 422 paused, task outside the revision, bad body.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { createHandoff } from "@/domain/handoffs";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await createHandoff(transitionClient(), revisionId, await json(req), actorId, new URL(req.url).origin), { status: 201 });
});
