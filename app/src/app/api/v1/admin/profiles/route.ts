// POST /api/v1/admin/profiles {name, runtime, routeClass, modelId, modelDigest?, tier?, evaluationRef, evaluationSha256, evaluatedAt, requestId}
// — S adds a catalog entry with its evaluation record; it starts disabled (T-PLAN03-09; REQ-AI-03, AC-06; 0100). 201 · 403 unless S ·
// 409 name taken · 422 bad body or no evaluation record.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { addCatalogProfile } from "@/domain/inference";
import { actor, handle, json } from "../../../_lib";

export const POST = (req: Request) => handle(async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await addCatalogProfile(transitionClient(), b, actorId, requireUuid(b.requestId, "requestId")), { status: 201 });
});
