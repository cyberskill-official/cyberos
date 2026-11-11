// PUT /api/v1/projects/:projectId/drafts/:draftId  (architecture §3 "Save draft")
// 200 saved · 409 conflict (returns both versions) · 401 · 404 not a member or unknown draft · 422 bad body
import { NextResponse } from "next/server";
import { currentUserId, sessionClient, transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { readDraft, saveDraft, validateSaveBody } from "@/domain/drafts";

type Ctx = { params: Promise<{ projectId: string; draftId: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  const { projectId, draftId } = await ctx.params;
  try {
    const actorId = await currentUserId();
    if (!actorId) throw new DomainError("UNAUTHENTICATED");
    const body = validateSaveBody(await req.json().catch(() => null));
    const result = await saveDraft(transitionClient(), { projectId, draftId, actorId, ...body });
    return NextResponse.json(result, { status: result.status === "conflict" ? 409 : 200 });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function GET(_req: Request, ctx: Ctx) {
  const { projectId, draftId } = await ctx.params;
  try {
    const actorId = await currentUserId();
    if (!actorId) throw new DomainError("UNAUTHENTICATED");
    return NextResponse.json(await readDraft(await sessionClient(), projectId, draftId, actorId));
  } catch (e) {
    return errorResponse(e);
  }
}

function errorResponse(e: unknown) {
  if (e instanceof DomainError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: "INTERNAL" }, { status: 500 });
}
