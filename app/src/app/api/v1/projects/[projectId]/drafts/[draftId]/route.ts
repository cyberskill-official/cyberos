// PUT /api/v1/projects/:projectId/drafts/:draftId  (architecture §3 "Save draft")
// 200 saved · 409 conflict (returns both versions) · 401 · 404 not a member or unknown draft · 422 bad body
// GET answers a service identity 403 `core:not_admitted` (it has no session for the read under RLS; T-GOD02-02).
// Both methods pass the shared route wrapper and its module guard (T-MOD01-03), which answers errors as this route did.
import { NextResponse } from "next/server";
import { sessionClient, transitionClient } from "@/db/server";
import { readDraft, saveDraft, validateSaveBody } from "@/domain/drafts";
import { DomainError } from "@/domain/errors";
import { GOD_CORE_CODES } from "@/domain/god";
import { actor, actorIsService, handle } from "../../../../../_lib";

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
  // the read runs under the person's session (RLS); a service identity has none, so it is refused with the declared code of a
  // read only an admitted person makes (T-GOD02-02; REQ-GOD-02), which a GOD act may set aside with T-GOD02-04b or -04c
  if (actorIsService()) throw new DomainError("FORBIDDEN", `[core:not_admitted] ${GOD_CORE_CODES.not_admitted}`);
  return NextResponse.json(await readDraft(await sessionClient(), projectId, draftId, actorId));
});
