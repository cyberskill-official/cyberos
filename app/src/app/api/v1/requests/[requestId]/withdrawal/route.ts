// POST /api/v1/requests/:requestId/withdrawal {requestId} — the raiser withdraws its own pending request (spec REQ-INB-03; ADR-019
// point 2; T-AGT01-02): 200 {status: withdrawn, request}; {status: unchanged, request} when it is no longer pending. A request in
// the state `agent:request_not_approvable_now` is the exception: it is withdrawn as a pending one. 404 for anyone but the raiser.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { withdrawRequest } from "../../_inbox";

type Ctx = { params: Promise<{ requestId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { requestId } = await ctx.params;
  return NextResponse.json(await withdrawRequest(transitionClient(), { requestId: requireUuid(requestId, "requestId"), actorId,
    idempotencyKey: requireUuid(b.requestId, "body requestId") }));
});
