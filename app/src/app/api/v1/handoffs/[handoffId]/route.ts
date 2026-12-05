// GET /api/v1/handoffs/:id — the handoff package files and manifest (members; per-call check). Copies outside CyberOS cannot be recalled.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { handoffFiles } from "@/domain/handoffs";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../_lib";
export const GET = (req: Request, ctx: { params: Promise<{ handoffId: string }> }) => handle(req, async () => {
  const { handoffId: raw } = await ctx.params; const actorId = await actor(); const handoffId = requireUuid(raw, "handoffId");
  return NextResponse.json(await handoffFiles(transitionClient(), handoffId, actorId), { headers: { "content-disposition": `attachment; filename="handoff-${handoffId}.json"` } });
});
