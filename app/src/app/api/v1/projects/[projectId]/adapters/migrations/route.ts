// POST /api/v1/projects/:id/adapters/migrations {action: dry_run | apply | rollback, adapter, toVersion?, reportSha256?, requestId} —
// the approver moves a project's adapter to another shipped version only through a recorded dry-run (T-ADAPT01-04; REQ-ADP-06; AC-28).
// 201 dry_run/failed (report in the body) · 201 applied · 201 rolled_back · 401 · 403 not the approver · 412 configuration or inputs
// changed since the dry-run · 422 target not shipped, latest dry-run failed or missing, incompatible target, nothing to roll back.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { applyMigration, dryRunMigration, rollbackMigration } from "@/domain/adapterMigration";
import { actor, handle, json } from "../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req); const p = requireUuid(projectId, "projectId");
  const run = b.action === "dry_run" ? dryRunMigration : b.action === "apply" ? applyMigration : b.action === "rollback" ? rollbackMigration : null;
  if (!run) throw new DomainError("UNPROCESSABLE", "action must be dry_run, apply or rollback");
  return NextResponse.json(await run(transitionClient(), p, b, actorId), { status: 201 });
});
