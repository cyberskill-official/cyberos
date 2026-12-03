// POST /api/v1/revisions/:id/projections {adapter, requestId} — a member projects one approved revision with an enabled adapter
// (T-ADAPT01-01; spec §9 REQ-ADP-03/05; AC-25). 201 published · 200 unchanged (same revision/adapter/version/template/generation) ·
// 401 · 404 non-member or unknown · 412 revision digest or adapter generation changed · 422 not enabled, not approved, validation failed
// (diagnostics returned; nothing published). GET — the revision's projections and adapter states (members).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { projectRevision } from "@/domain/projections";
import { fromPostgres } from "@/domain/errors";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params; const actorId = await actor();
  const r = await projectRevision(transitionClient(), revisionId, await json(req), actorId);
  return NextResponse.json(r, { status: r.status === "published" ? 201 : 200 });
});
export const GET = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params; const actorId = await actor();
  const { data, error } = await transitionClient().rpc("revision_projections", { p_revision: revisionId, p_actor: actorId });
  if (error) throw fromPostgres(error);
  return NextResponse.json(data);
});
