// GET /api/v1/projections/:id — the published files of one projection with their manifest (members; per-call check). The bytes
// are an export: copies outside CyberOS cannot be recalled, and nothing in them is authority (C-19).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { fromPostgres } from "@/domain/errors";
import { actor, handle } from "../../../_lib";
export const GET = (req: Request, ctx: { params: Promise<{ projectionId: string }> }) => handle(req, async () => {
  const { projectionId } = await ctx.params; const actorId = await actor();
  const { data, error } = await transitionClient().rpc("projection_files", { p_projection: projectionId, p_actor: actorId });
  if (error) throw fromPostgres(error);
  return NextResponse.json(data, { headers: { "content-disposition": `attachment; filename="projection-${projectionId}.json"` } });
});
