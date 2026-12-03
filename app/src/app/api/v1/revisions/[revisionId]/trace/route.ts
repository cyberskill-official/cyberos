// GET /api/v1/revisions/:id/trace — policy/ADR → criteria coverage → tasks → reviews/decisions/progress (AC-29).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { traceRevision } from "@/domain/exports";
import { countFirst } from "@/ui/zip";
import { actor, handle } from "../../../../_lib";
export const GET = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params;
  return NextResponse.json(countFirst(await traceRevision(transitionClient(), revisionId, await actor())), {   // the count first (REQ-TEAM-06)
    headers: { "cache-control": "no-store" } });
});
