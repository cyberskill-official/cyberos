// POST /api/v1/projects/:id/adapters {adapter, enabled, declared?, requestId} — the approver enables or disables an adapter from the
// catalog for this project and declares the external-tool configuration; each change is a new generation (T-ADAPT01-01/03;
// REQ-ADP-02/04; U-04). 201 · 401 · 403 not the approver · 422 bad body or adapter outside the catalog.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { setAdapterConfig } from "@/domain/projections";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(async () => {
  const { projectId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await setAdapterConfig(transitionClient(), requireUuid(projectId, "projectId"), await json(req), actorId), { status: 201 });
});
