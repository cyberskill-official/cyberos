// POST /api/v1/proposals/:id/apply {content?, requestId} — applies to the draft via save_draft; 200 applied, 409 conflict.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { applyProposal } from "@/domain/discovery";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ proposalId: string }> }) => handle(req, async () => {
  const { proposalId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  let content: Record<string, unknown> | null = null;
  if (b.content !== undefined && b.content !== null) {
    if (typeof b.content !== "object" || Array.isArray(b.content)) throw new DomainError("UNPROCESSABLE", "content must be an object");
    content = b.content as Record<string, unknown>;
  }
  const r = await applyProposal(transitionClient(), { proposalId, content, actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.proposal_status === "conflicted" ? 409 : 200 });
});
