// GET /api/v1/god/subjects/:kind/:id — the exact subject's digest, which a GOD act names when it is proposed (spec SPEC v0.18
// REQ-GOD-04, REQ-GOD-05; T-GOD02-03): for a current GOD holder only, the digest and nothing of the record. 403 `not_god_holder`
// for anyone else; 404 for no such record; 422 for a kind a GOD act does not name.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { godSubjectDigest } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../../../_lib";

type Ctx = { params: Promise<{ kind: string; id: string }> };

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { kind, id } = await ctx.params;
  return NextResponse.json(await godSubjectDigest(transitionClient(), { kind, id: requireUuid(id, "id"), actorId }), { headers: { "cache-control": "no-store" } });
});
