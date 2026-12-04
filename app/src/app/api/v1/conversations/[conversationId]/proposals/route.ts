// POST /api/v1/conversations/:id/proposals {baseVersion, content, source?, requestId} — an editable proposal; changes nothing yet.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { propose, requireSource } from "@/domain/discovery";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ conversationId: string }> }) => handle(req, async () => {
  const { conversationId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  if (!Number.isInteger(b.baseVersion) || (b.baseVersion as number) < 0) throw new DomainError("UNPROCESSABLE", "baseVersion must be a non-negative integer");
  if (!b.content || typeof b.content !== "object" || Array.isArray(b.content)) throw new DomainError("UNPROCESSABLE", "content must be an object");
  const r = await propose(transitionClient(), { conversationId, baseVersion: b.baseVersion as number, content: b.content as Record<string, unknown>, source: requireSource(b.source), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
