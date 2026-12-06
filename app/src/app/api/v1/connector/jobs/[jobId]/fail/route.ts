// POST {requestId, claimId, reason, detail?} — the connector reports a job it refused or could not complete (0028): tool-call output,
// invalid request or output, endpoint refused, runtime error, runtime unavailable, route not local, capability missing, assurance unmet. 200 failed (nothing proposed) · 401 · 403 · 409 key reused · 412 lease not held · 422 reason.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { fail } from "@/domain/connector";
import { requireText, requireUuid } from "@/domain/membership";
import { connectorCaller, handle, inFormerWords, json } from "../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ jobId: string }> }) => handle(req, async () => {
  const { jobId } = await ctx.params; const b = await json(req);
  const detail = typeof b.detail === "string" ? b.detail.slice(0, 500) : null;
  // a refusal in its former words, the code in `reason`, so a workstation installed before 0152 classifies it as before (M2)
  return NextResponse.json(await inFormerWords(async () => fail(transitionClient(), await connectorCaller(req), requireUuid(jobId, "jobId"), requireUuid(b.claimId, "claimId"), requireText(b.reason, "reason", 40), detail, requireUuid(b.requestId, "requestId"))));
});
