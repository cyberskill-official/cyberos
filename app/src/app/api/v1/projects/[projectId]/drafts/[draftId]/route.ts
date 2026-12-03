// PUT /api/v1/projects/:projectId/drafts/:draftId  (architecture §3 "Save draft")
// 200 saved · 409 conflict (returns both versions) · 401 · 404 not a member or unknown draft · 422 bad body
// Both methods pass the shared route wrapper and its module guard (T-MOD01-03), which answers errors as this route did.
import { NextResponse } from "next/server";
import { sessionClient, transitionClient } from "@/db/server";
import { readDraft, saveDraft, validateSaveBody } from "@/domain/drafts";
import { actor, handle } from "../../../../../_lib";

type Ctx = { params: Promise<{ projectId: string; draftId: string }> };

export const PUT = (req: Request, ctx: Ctx) => handle(req, async () => {
  const { projectId, draftId } = await ctx.params;
  const actorId = await actor();
  const body = validateSaveBody(await req.json().catch(() => null));
  const result = await saveDraft(transitionClient(), { projectId, draftId, actorId, ...body });
  return NextResponse.json(result, { status: result.status === "conflict" ? 409 : 200 });
});

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const { projectId, draftId } = await ctx.params;
  const actorId = await actor();
  return NextResponse.json(await readDraft(await sessionClient(), projectId, draftId, actorId));
});
