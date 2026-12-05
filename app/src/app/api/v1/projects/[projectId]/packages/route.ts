// POST /api/v1/projects/:id/packages {title, requestId} — member-only.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireText, requireUuid } from "@/domain/membership";
import { createPackage } from "@/domain/packages";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await createPackage(transitionClient(), { projectId, title: requireText(b.title, "title"), actorId, requestId: requireUuid(b.requestId, "requestId") }), { status: 201 });
});
