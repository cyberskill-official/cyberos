// POST /api/v1/admin/profiles/:id/enablement {enabled, conditionsSha256, requestId} — S enables a profile after confirming the
// D-022 conditions (the SHA-256 of the text it was shown), or disables it (REQ-DIST-08, REQ-AI-01; 0095). 403 unless S; 404; 422 an enable without the current conditions' SHA-256.
// It is an approval route (modules.ts approvals; REQ-CH-06, DEC-592; T-CH01-07): the reader refuses any bearer 403
// `[channel:approval_needs_session]`, and set_profile_enabled refuses each channel but the session again.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { setProfileEnabled } from "@/domain/inference";
import { actor, handle, json } from "../../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ profileId: string }> }) => handle(req, async () => {
  const { profileId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await setProfileEnabled(transitionClient(), { profileId: requireUuid(profileId, "profileId"), enabled: b.enabled,
    conditionsSha256: b.conditionsSha256, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
