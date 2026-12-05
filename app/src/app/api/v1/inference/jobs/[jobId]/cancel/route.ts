// POST {requestId} — the requester cancels a waiting or running AI request (REQ-AI-09); a running connector loses its lease and
// posts nothing. 200 cancelled · 401 · 403 not the requester · 404 · 412 already finished.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { cancelJob } from "@/domain/inference";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ jobId: string }> }) => handle(req, async () => {
  const { jobId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await cancelJob(transitionClient(), requireUuid(jobId, "jobId"), actorId, requireUuid(b.requestId, "requestId")));
});
