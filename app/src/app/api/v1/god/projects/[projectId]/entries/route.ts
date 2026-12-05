// GET /api/v1/god/projects/:projectId/entries — the GOD record's entries whose subject is in the project, for its current members, the
// organization owner and every current GOD holder (spec SPEC v0.18 §26 REQ-GOD-08, AC-GOD-03 "a project member reads the entries
// whose subject is in their project and no other"; ADR-016 point 6; T-GOD02-06; migration 0149). Anyone else 404, as every project
// read answers a non-member (DEC-160).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { godEntriesForProject } from "@/ops/godRecord";
import { actor, handle } from "../../../../../_lib";

type Ctx = { params: Promise<{ projectId: string }> };

export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const { projectId } = await ctx.params;
  return NextResponse.json(await godEntriesForProject(transitionClient(), { projectId: requireUuid(projectId, "projectId"), actorId }), { headers: { "cache-control": "no-store" } });
});
