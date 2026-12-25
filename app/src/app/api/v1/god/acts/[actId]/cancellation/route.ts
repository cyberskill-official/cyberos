// POST /api/v1/god/acts/:actId/cancellation {requestId} — the act's holder or the person who directs it cancels a proposed act. The
// organization owner also cancels an agent's act when its direction token is not valid (revision v0.26.8), and an act whose holding
// changed after the proposal (revision v0.44, T-GOD02-10). A cancellation changes nothing else and adds no entry (spec SPEC v0.18 REQ-GOD-04; T-GOD02-03). 200 {status: cancelled} · 409 `act_not_proposed` for an
// act that is not proposed · 404 for anyone else.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { cancelGodAct } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

type Ctx = { params: Promise<{ actId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { actId } = await ctx.params;
  return NextResponse.json(await cancelGodAct(transitionClient(), { actId: requireUuid(actId, "actId"), actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
