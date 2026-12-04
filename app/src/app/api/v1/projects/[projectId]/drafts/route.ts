// GET /api/v1/projects/:id/drafts — member-only list (404 otherwise); POST — create a draft (member-only).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { createDraft } from "@/domain/drafts";
import { requireText, requireUuid } from "@/domain/membership";
import { projectDrafts } from "@/domain/readpaths";
import { actor, handle, json } from "../../../../_lib";

type Ctx = { params: Promise<{ projectId: string }> };
export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const { projectId } = await ctx.params;
  return NextResponse.json(await projectDrafts(transitionClient(), projectId, await actor()), { headers: { "cache-control": "no-store" } });
});
export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await createDraft(transitionClient(), projectId, requireText(b.title, "title"), actorId, requireUuid(b.requestId, "requestId"));
  return NextResponse.json(r, { status: 201 });
});
