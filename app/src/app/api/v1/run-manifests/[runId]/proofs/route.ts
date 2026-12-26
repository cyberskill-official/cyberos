// POST {verdict, notes?, units?, requestId} — independent assessment (403 for the run creator); links coverage units (AC-33).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { recordProof } from "@/domain/source";
import { inSet, PROOF_VERDICTS } from "@/domain/valueSets";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ runId: string }> }) => handle(req, async () => {
  const { runId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  if (!inSet(PROOF_VERDICTS, b.verdict)) throw new DomainError("UNPROCESSABLE", "verdict must be pass or fail");
  return NextResponse.json(await recordProof(transitionClient(), { runId, verdict: b.verdict, notes: typeof b.notes === "string" ? b.notes : null, units: Array.isArray(b.units) ? (b.units as string[]) : [], actorId, requestId: requireUuid(b.requestId, "requestId") }), { status: 201 });
});
