// GET — what the GUI shows for one AI request (spec §13; migration 0030): its state, the reason when it is unavailable, failed
// or expired, availability events (sleep, disconnect, unload) and whether a paired workstation is connected. Manual work is
// always available. 200 · 401 · 404 not a current member of the job's project.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { jobView } from "@/domain/inference";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../../_lib";
export const GET = (req: Request, ctx: { params: Promise<{ jobId: string }> }) => handle(req, async () => {
  const { jobId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await jobView(transitionClient(), requireUuid(jobId, "jobId"), actorId), { headers: { "cache-control": "no-store" } });
});
