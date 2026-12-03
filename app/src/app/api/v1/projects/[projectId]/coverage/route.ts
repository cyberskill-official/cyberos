// GET — current coverage inventory (AC-31). POST {unit, classification, rationale, provenance?, eligibility?, requestId} — new version of a unit.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireText, requireUuid } from "@/domain/membership";
import { classification, coverageInventory, eligibility, obj, recordCoverageUnit } from "@/domain/source";
import { actor, handle, json } from "../../../../_lib";
type Ctx = { params: Promise<{ projectId: string }> };
export const GET = (req: Request, ctx: Ctx) => handle(req, async () => { const { projectId } = await ctx.params; return NextResponse.json(await coverageInventory(transitionClient(), projectId, await actor()), { headers: { "cache-control": "no-store" } }); });
export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await recordCoverageUnit(transitionClient(), { projectId, unit: requireText(b.unit, "unit", 500), classification: classification(b.classification), rationale: requireText(b.rationale, "rationale", 2000), provenance: obj(b.provenance, "provenance", {}), eligibility: eligibility(b.eligibility), actorId, requestId: requireUuid(b.requestId, "requestId") }), { status: 201 });
});
