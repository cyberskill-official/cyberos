// POST {requestId, proposal, usage?, observed?} — stored as an editable AI proposal; 412 stale lease; 422 tool calls; never applied.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { bearer, result } from "@/domain/connector";
import { requireUuid } from "@/domain/membership";
import { handle, json } from "../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ jobId: string }> }) => handle(async () => {
  const { jobId } = await ctx.params; const b = await json(req); const requestId = requireUuid(b.requestId, "requestId");
  const { requestId: _omit, ...payload } = b; void _omit;
  return NextResponse.json(await result(transitionClient(), bearer(req), requireUuid(jobId, "jobId"), payload, requestId));
});
