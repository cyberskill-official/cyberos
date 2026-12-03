// POST /api/v1/projects/:id/profiles {profileId, selected, isDefault, requestId} — the approver selects or deselects an enabled
// catalog profile for the project and names its default, which a request without a profile uses (T-PLAN03-09; U-04, AC-06; 0100).
// 403 not the approver · 404 no such profile · 422 bad body, a disabled profile, or a default that is not selected.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { selectProjectProfile } from "@/domain/inference";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await selectProjectProfile(transitionClient(), { projectId: requireUuid(projectId, "projectId"), profileId: requireUuid(b.profileId, "profileId"),
    selected: b.selected, isDefault: b.isDefault, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
