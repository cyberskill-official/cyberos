// POST /api/v1/proposals/:id/discard {requestId} — a proposed or conflicted proposal ends discarded (REQ-J02-07, AC-58); 200 discarded,
// 422 when it is already applied or discarded, 404 for a non-member.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { discardProposal } from "@/domain/discovery";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ proposalId: string }> }) => handle(req, async () => {
  const { proposalId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await discardProposal(transitionClient(), { proposalId, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
