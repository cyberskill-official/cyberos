// POST {revisionId?, name, recipeSha256, allowedInputs, dependencyPins, profileBounds, declaredNetwork, decidingChecks, requestId} — frozen by hash (REQ-SRC-01).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireText, requireUuid } from "@/domain/membership";
import { requireSha } from "@/domain/packages";
import { arr, createGenerationContract, obj } from "@/domain/source";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await createGenerationContract(transitionClient(), { projectId, revisionId: b.revisionId == null ? null : requireUuid(b.revisionId, "revisionId"), name: requireText(b.name, "name", 100), recipeSha256: requireSha(b.recipeSha256, "recipeSha256"),
    allowedInputs: arr(b.allowedInputs, "allowedInputs"), dependencyPins: obj(b.dependencyPins, "dependencyPins"), profileBounds: obj(b.profileBounds, "profileBounds"), declaredNetwork: arr(b.declaredNetwork, "declaredNetwork"), decidingChecks: arr(b.decidingChecks, "decidingChecks"), actorId, requestId: requireUuid(b.requestId, "requestId") }), { status: 201 });
});
