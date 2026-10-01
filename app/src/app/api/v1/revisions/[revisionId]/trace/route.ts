// GET /api/v1/revisions/:id/trace — policy/ADR → criteria coverage → tasks → reviews/decisions/progress (AC-29).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { traceRevision } from "@/domain/exports";
import { actor, handle } from "../../../../_lib";
export const GET = (_req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(async () => {
  const { revisionId } = await ctx.params;
  return NextResponse.json(await traceRevision(transitionClient(), revisionId, await actor()), { headers: { "cache-control": "no-store" } });
});
