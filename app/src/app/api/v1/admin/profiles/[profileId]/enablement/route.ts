// POST /api/v1/admin/profiles/:id/enablement {enabled, conditionsConfirmed, requestId} — S enables a profile after confirming the
// D-022 conditions, or disables it (REQ-DIST-08, REQ-AI-01; 0095). 403 unless S; 404; 422 an enable without the confirmation.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { setProfileEnabled } from "@/domain/inference";
import { actor, handle, json } from "../../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ profileId: string }> }) => handle(async () => {
  const { profileId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await setProfileEnabled(transitionClient(), { profileId: requireUuid(profileId, "profileId"), enabled: b.enabled,
    conditionsConfirmed: b.conditionsConfirmed, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
