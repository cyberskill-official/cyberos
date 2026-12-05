// GET /api/v1/god/acts/:actId — the act as its holder, its approver and the organization owner read it: its state, the statement
// of the risks and its digest, who holds and who approves, and what the reader may do (spec SPEC v0.18 REQ-GOD-04, REQ-GOD-11;
// T-GOD02-03). 404 for anyone else.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { godActView } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../../_lib";

type Ctx = { params: Promise<{ actId: string }> };

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { actId } = await ctx.params;
  return NextResponse.json(await godActView(transitionClient(), { actId: requireUuid(actId, "actId"), actorId }), { headers: { "cache-control": "no-store" } });
});
