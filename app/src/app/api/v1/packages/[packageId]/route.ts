// GET /api/v1/packages/:packageId: the project of a package, for a current member of that project (spec REQ-RUN-07, AC-RUN-01;
// T-RUN01-03, tasks v0.45, revision v0.31 R7). The runner reads it before each write to a package, so that the results of a work
// item go only to the work item's project. The route calls package_view with the caller and the caller's channel, and answers
// only {id, project_id, title}.
// - 200 {id, project_id, title}.
// - 404 for a caller who is not a current member of the package's project (package_view, C-06-membership), and for no such package.
//   The answer is the same in both cases, so the route does not tell that a package exists (DEC-160).
// - 422 `core:input_shape` for an id that is not a UUID. 401 for no sign-in.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { fromPostgres } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../_lib";

type Ctx = { params: Promise<{ packageId: string }> };

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { packageId } = await ctx.params;
  const { data, error } = await transitionClient().rpc("package_view", { p_package: requireUuid(packageId, "packageId"), p_actor: actorId });
  if (error) throw fromPostgres(error);
  const p = (data as { package: { id: string; project_id: string; title: string } }).package;
  return NextResponse.json({ id: p.id, project_id: p.project_id, title: p.title }, { headers: { "cache-control": "no-store" } });
});
