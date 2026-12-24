// POST /api/v1/projects/:id/adapters {adapter, enabled, declared?, requestId} — the approver enables or disables an adapter from the
// catalog for this project and declares the external-tool configuration; each change is a new generation carrying the server's probe
// of the pinned contract against the declaration (T-ADAPT01-01/03; REQ-ADP-02/04; U-04). 201 (probe in the body, compatible or not;
// status `unchanged` and the newest generation when the settings are the same, T-STATE02-09) ·
// 401 · 403 not the approver · 422 bad body or adapter outside the catalog.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { setAdapterConfig } from "@/domain/projections";
import { fromPostgres } from "@/domain/errors";
import { ADAPTER_VERSIONS } from "@/adapters";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await setAdapterConfig(transitionClient(), requireUuid(projectId, "projectId"), await json(req), actorId), { status: 201 });
});
// GET /api/v1/projects/:id/adapters — adapter states, configuration history and what this build ships (describe), members only.
export const GET = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor();
  const { data, error } = await transitionClient().rpc("project_adapters", { p_project: requireUuid(projectId, "projectId"), p_actor: actorId });
  if (error) throw fromPostgres(error);
  return NextResponse.json({ ...data, shipped: Object.values(ADAPTER_VERSIONS).flatMap((vs) => Object.values(vs ?? {}).map((a) => a.describe())) });
});
