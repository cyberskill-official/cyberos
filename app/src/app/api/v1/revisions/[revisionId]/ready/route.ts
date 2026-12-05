// POST /api/v1/revisions/:id/ready {subjectSha256, requestId} — 200 ready/unchanged · 412 stale · 422 blocked (blockers listed).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { markReady, requireSha } from "@/domain/packages";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await markReady(transitionClient(), { revisionId, subjectSha256: requireSha(b.subjectSha256), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "blocked" ? 422 : 200 });
});
