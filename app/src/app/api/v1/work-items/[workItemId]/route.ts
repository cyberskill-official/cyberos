// GET /api/v1/work-items/:workItemId: one work item for a reader of it (spec REQ-RUN-07; T-RUN01-01): S, the project's approver or
// its agent account. 200 the work item with its derived state. 404 for anyone else, and for no such work item.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../_lib";
import { workItemView } from "../../runners/_runners";

type Ctx = { params: Promise<{ workItemId: string }> };

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { workItemId } = await ctx.params;
  const w = await workItemView(transitionClient(), { workItemId: requireUuid(workItemId, "workItemId"), actorId });
  if (!w) throw new DomainError("NOT_FOUND");   // not a reader, or no such work item: the same answer (DEC-160)
  return NextResponse.json(w, { headers: { "cache-control": "no-store" } });
});
