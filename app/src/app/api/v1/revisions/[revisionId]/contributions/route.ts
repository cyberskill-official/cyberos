// POST /api/v1/revisions/:id/contributions {humanId, kind, agentLabel?, requestId} — attribution is a human (C-09); 422 otherwise.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { declareContribution } from "@/domain/packages";
import { CONTRIBUTION_KINDS, inSet } from "@/domain/valueSets";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  if (!inSet(CONTRIBUTION_KINDS, b.kind)) throw new DomainError("UNPROCESSABLE", "kind must be authored, applied or directed");
  return NextResponse.json(await declareContribution(transitionClient(), { revisionId, humanId: requireUuid(b.humanId, "humanId"), kind: b.kind, agentLabel: typeof b.agentLabel === "string" ? b.agentLabel : null, actorId, requestId: requireUuid(b.requestId, "requestId") }), { status: 201 });
});
