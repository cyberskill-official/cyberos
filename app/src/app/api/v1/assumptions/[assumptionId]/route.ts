// PATCH /api/v1/assumptions/:id {status: confirmed|retracted, requestId}
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireStatus, setAssumptionStatus } from "@/domain/discovery";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../_lib";
export const PATCH = (req: Request, ctx: { params: Promise<{ assumptionId: string }> }) => handle(req, async () => {
  const { assumptionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await setAssumptionStatus(transitionClient(), { assumptionId, status: requireStatus(b.status), actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
