// POST {claimId} — renew the 60 s lease of the claim this device holds; 412 when the lease lapsed, the job moved on or the claim is an earlier one.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { renew } from "@/domain/connector";
import { requireUuid } from "@/domain/membership";
import { connectorCaller, handle, json } from "../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ jobId: string }> }) => handle(req, async () => {
  const { jobId } = await ctx.params; const b = await json(req);
  return NextResponse.json(await renew(transitionClient(), await connectorCaller(req), requireUuid(jobId, "jobId"), requireUuid(b.claimId, "claimId")));
});
