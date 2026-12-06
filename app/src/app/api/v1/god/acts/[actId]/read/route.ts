// POST /api/v1/god/acts/:actId/read — an agent identity, with its own credential, takes the record its directed GOD read act names
// (revision v0.26.3, DEC-370; T-GOD02-05). The database uses the act once and reads the subject again inside that use. 200
// {status: read, record, sha256} only when the record's digest is the act's subject digest · 403 `act_not_usable` for an act that is
// unknown, of another holder, not applied, already used, too old, or whose subject changed (nothing is returned, and a used act stays
// used). Nothing of the record is kept.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { readGodAct } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../../../_lib";

type Ctx = { params: Promise<{ actId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { actId } = await ctx.params;
  return NextResponse.json(await readGodAct(transitionClient(), { actId: requireUuid(actId, "actId"), actorId }),
    { headers: { "cache-control": "no-store" } });
});
