// POST /api/v1/inference/requests {conversationId, profileId?, operation?, promptVersion?, requestId}
// Composes and captures the neutral request server-side; 202 queued · 423 profile unavailable · 402 cap (USD 0 → any paid profile refused).
// The response always carries the captured request so the user can inspect exactly what would be sent (REQ-J02-03).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { createInferenceRequest, inferenceHttpStatus } from "@/domain/inference";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../_lib";
export const POST = (req: Request) => handle(async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await createInferenceRequest(transitionClient(), {
    conversationId: requireUuid(b.conversationId, "conversationId"),
    profileId: b.profileId == null ? null : requireUuid(b.profileId, "profileId"),
    operation: typeof b.operation === "string" ? b.operation : "discovery.propose",
    promptVersion: typeof b.promptVersion === "string" ? b.promptVersion : "gen-draft-v1",
    actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: inferenceHttpStatus(r), headers: { "cache-control": "no-store" } });
});
