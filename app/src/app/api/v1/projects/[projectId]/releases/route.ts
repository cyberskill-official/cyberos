// POST /api/v1/projects/:id/releases {versionLabel, deployedRef, schemaVersion, configSha256, submissionIds[], note?, requestId} — the
// release authority (S, a current member; PRG-138) records a deployed release (T-GUI04-04; AC-30; C-15). Items must be Gate 2-accepted
// submissions of this project. 201 recorded · 401 · 403 not S · 404 not a member or unknown submission · 422 unaccepted, duplicate, bad body.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { recordRelease } from "@/domain/capabilities";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await recordRelease(transitionClient(), requireUuid(projectId, "projectId"), await json(req), actorId), { status: 201 });
});
