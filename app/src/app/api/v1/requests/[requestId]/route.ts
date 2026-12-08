// GET /api/v1/requests/:requestId — one request, for its raiser and for the person who_grants names (spec REQ-INB-04; ADR-019
// point 2; T-AGT01-02): 200 the request with its derived state and its grant records. 404 for anyone else, and for no such request.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../_lib";
import { requestView } from "../_inbox";

type Ctx = { params: Promise<{ requestId: string }> };

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { requestId } = await ctx.params;
  return NextResponse.json(await requestView(transitionClient(), { requestId: requireUuid(requestId, "requestId"), actorId }),
    { headers: { "cache-control": "no-store" } });
});
