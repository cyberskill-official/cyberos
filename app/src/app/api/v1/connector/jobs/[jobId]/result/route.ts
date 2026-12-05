// POST {requestId, claimId, proposal, usage?, observed?, warnings?} — stored as an editable AI proposal; 412 stale lease or earlier claim; 422 tool calls; never applied.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { result } from "@/domain/connector";
import { requireUuid } from "@/domain/membership";
import { connectorCaller, handle, json } from "../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ jobId: string }> }) => handle(req, async () => {
  const { jobId } = await ctx.params; const b = await json(req); const requestId = requireUuid(b.requestId, "requestId");
  const claimId = requireUuid(b.claimId, "claimId");
  const { requestId: _omit, claimId: _claim, ...payload } = b; void _omit; void _claim;
  return NextResponse.json(await result(transitionClient(), await connectorCaller(req), requireUuid(jobId, "jobId"), claimId, payload, requestId));
});
